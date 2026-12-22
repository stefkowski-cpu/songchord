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
    with tempfile.NamedTemporaryFile(dir=str(path.parent), prefix=".songchord-review-", delete=False) as handle:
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
    if actual != current:
        sys.exit("Abbruch: SongChord V37-Backend oder Client abweichend. Keine Datei geaendert.")
    print("OK: Unveraenderter SongChord V37-Client und NAS-Server", flush=True)
    staged, previous, modes = {}, {}, {}
    for name in FILES:
        previous[name], modes[name] = read_verified_path(name)
        entry = manifest[name]
        # Accept the exact prior UI version or the already installed new file.
        if digest(previous[name]) not in entry["previous"][-1:] + [entry["sha256"]]:
            sys.exit("Abbruch: Unerwarteter lokaler UI-Dateistand: " + name + ". Keine Datei geaendert.")
        staged[name] = download(base, name, 1024*1024)
        if digest(staged[name]) != entry["sha256"]:
            sys.exit("Abbruch: Dateipruefung fehlgeschlagen: " + name)
    if staged == previous:
        print("UI-Update bereits installiert.")
    else:
        backup = Path(tempfile.mkdtemp(dir=str(DATA), prefix="review-backup-"))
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
    print("SONGCHORD V38 - IMPORTVORSCHAU MIT LIVE-TRANSPONIERUNG ERFOLGREICH AKTUALISIERT")


if __name__ == "__main__":
    main()
