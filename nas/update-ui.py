#!/usr/bin/env python3
"""Deploy only two static UI assets; never restart or reconfigure SongChord."""
import hashlib
import json
import os
import re
import stat
import sys
import tempfile
import urllib.request
from pathlib import Path

DATA = Path("/volume1/songchord-data")
APP = DATA / "app"
FILES = ("index.html", "sw.js")
UNCHANGED = ("songchord-nas.js", "nas/server.py")
# Previous preview release, with known matching client and server fingerprints.
COMPATIBLE_PREVIEW = (
    "c7579cc44b0442ceda9dc6e3480b4cf06272a719449b34bcf83bd580d6162cda",
    "9103321c6136599cea948a0787b7b27c099f0f027b1fc82dab88672e5fdef32d",
)
# v26/v29 preview client and v30 directory-search client use the same
# search/preview/import API as v31. This UI does not call autoImport.
COMPATIBLE_CURRENT_SERVER_CLIENTS = (
    "4f682d167df7ce444371f1747c29c95223333feda7e72b2ee6f1d18a87ff8687",
    "26d1da9a0b1ecddedf2af52209fc1d202b501b9d0175fc386ed79d2a126be132",
)


def digest(content):
    return hashlib.sha256(content).hexdigest()


def read_verified_path(name):
    path = APP / name
    if path.is_symlink() or not path.is_file():
        raise RuntimeError("Unerwarteter Dateipfad: " + name)
    return path.read_bytes(), stat.S_IMODE(path.stat().st_mode)


def download(base, name, limit):
    with urllib.request.urlopen(base + name, timeout=30) as response:
        content = response.read(limit + 1)
    if len(content) > limit:
        raise RuntimeError("Datei zu gross: " + name)
    return content


def atomic_write(path, data, mode):
    with tempfile.NamedTemporaryFile(dir=str(path.parent), prefix=".songchord-ui-", delete=False) as handle:
        temp = Path(handle.name)
        try:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
            temp.chmod(mode)
            os.replace(str(temp), str(path))
        finally:
            if temp.exists():
                temp.unlink()


def main():
    os.umask(0o077)
    if len(sys.argv) != 2 or not re.fullmatch(r"[a-f0-9]{40}", sys.argv[1]):
        sys.exit("Gepinnter GitHub-Commit erforderlich.")
    if DATA.stat().st_mode & 0o077:
        sys.exit("Abbruch: Privater NAS-Ordner ist nicht ausreichend geschuetzt.")
    base = "https://raw.githubusercontent.com/stefkowski-cpu/songchord/" + sys.argv[1] + "/"
    manifest = json.loads(download(base, "nas/deploy-manifest.json", 16384))
    actual = tuple(digest(read_verified_path(name)[0]) for name in UNCHANGED)
    current = tuple(manifest[name]["sha256"] for name in UNCHANGED)
    if actual == current:
        print("OK: Songauswahl-Stand erkannt", flush=True)
    elif actual[0] == COMPATIBLE_PREVIEW[0] and actual[1] in (COMPATIBLE_PREVIEW[1], current[1]):
        print("OK: Vorschau-Stand erkannt; kompatible UI, kein Backend-Update", flush=True)
    elif actual[0] in COMPATIBLE_CURRENT_SERVER_CLIENTS and actual[1] == current[1]:
        print("OK: Kompatibler Such-Stand erkannt; kein Backend-Update", flush=True)
    else:
        for name, fingerprint in zip(UNCHANGED, actual):
            print(name + ": " + fingerprint, flush=True)
        sys.exit("Abbruch: Unbekannter oder gemischter Dateistand. Keine Datei geaendert.")
    staged, previous, modes = {}, {}, {}
    for name in FILES:
        previous[name], modes[name] = read_verified_path(name)
        entry = manifest[name]
        if digest(previous[name]) not in entry["previous"] + [entry["sha256"]]:
            sys.exit("Abbruch: Unerwarteter lokaler UI-Dateistand: " + name + ". Keine Datei geaendert.")
        staged[name] = download(base, name, 1024*1024)
        if digest(staged[name]) != entry["sha256"]:
            sys.exit("Abbruch: Dateipruefung fehlgeschlagen: " + name)
    if staged == previous:
        print("UI-Update bereits installiert.")
    else:
        backup = Path(tempfile.mkdtemp(dir=str(DATA), prefix="ui-backup-"))
        for name in FILES:
            (backup / name).write_bytes(previous[name])
        try:
            # Write the page first, then the new service worker/cache version.
            for name in FILES:
                atomic_write(APP / name, staged[name], modes[name])
                if digest((APP / name).read_bytes()) != manifest[name]["sha256"]:
                    raise RuntimeError("UI-Dateipruefung nach Kopie fehlgeschlagen.")
                print("OK:", name, flush=True)
        except Exception:
            for name in FILES:
                atomic_write(APP / name, previous[name], modes[name])
            sys.exit("UI-Update fehlgeschlagen. Vorherige Oberflaeche wiederhergestellt: " + str(backup))
    print("OK: NAS-Server und Synchronisations-JavaScript unveraendert; kein Neustart")
    print("SONGKATALOG UND NEUER SONG ERFOLGREICH AKTUALISIERT")


if __name__ == "__main__":
    main()
