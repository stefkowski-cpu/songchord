#!/usr/bin/env python3
"""Strict v85 -> v86 UI-only updater; run only at the operator's request."""
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile
import urllib.request

DATA = Path("/volume1/songchord-data")
APP = DATA / "app"
FILES = ("index.html", "sw.js")
BASE = {
    "index.html": "e5dab6a23fb605978915a8dfd2dc613f2ab61c2531ffe3ab0f9c2ac570897f0d",
    "sw.js": "d2e7409169428cfcb66713078cc8ce24a2b5a0c64233136289241369234177a9",
}
TARGET = {
    "index.html": "a979709824e490debfa2218f0bb351c7094c0d1ae67246b455ef8e9e5b85eb16",
    "sw.js": "a54fc02319a52e71d91625c9d5cbda9d4c17ca09d3771fce1f8bb395defaefc9",
}
UNCHANGED = {
    "songchord-nas.js": "2aee50da85258dfe2efbec53ad0bc6b3ec5a1cda37b1572ff52bbbbe2f765193",
    "nas/server.py": "fc51c2187a610f1552ccc9df0361ee785b64823b92490b5140e4ca521790b4b4",
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def snapshot(name):
    p = APP / name
    if p.is_symlink() or not p.is_file():
        raise RuntimeError("Unerwarteter Dateipfad: " + name)
    info = p.stat()
    return p.read_bytes(), (info.st_uid, info.st_gid, stat.S_IMODE(info.st_mode))


def download(base, name):
    with urllib.request.urlopen(base + name, timeout=30) as resp:
        data = resp.read(1024 * 1024 + 1)
    if len(data) > 1024 * 1024:
        raise RuntimeError("Datei zu gross: " + name)
    return data


def prepare(data, meta):
    fd, filename = tempfile.mkstemp(prefix=".songchord-v86-", dir=str(APP))
    p = Path(filename)
    try:
        with os.fdopen(fd, "wb") as out:
            out.write(data)
            out.flush()
            info = os.fstat(out.fileno())
            if (info.st_uid, info.st_gid) != meta[:2]:
                os.fchown(out.fileno(), *meta[:2])
            os.fchmod(out.fileno(), meta[2])
            os.fsync(out.fileno())
        info = p.stat()
        if (info.st_uid, info.st_gid, stat.S_IMODE(info.st_mode)) != meta or p.read_bytes() != data:
            raise RuntimeError("Datei oder Dateirechte konnten nicht vorbereitet werden")
        return p
    except Exception:
        p.unlink(missing_ok=True)
        raise


def deploy(commit):
    if not re.fullmatch(r"[a-f0-9]{40}", commit):
        raise RuntimeError("Gepinnter Commit erforderlich")
    if DATA.is_symlink() or DATA.stat().st_mode & 0o077 or APP.is_symlink() or not APP.is_dir():
        raise RuntimeError("Unerwarteter oder nicht ausreichend geschuetzter NAS-Ordner")
    for name, sha in UNCHANGED.items():
        current = digest(snapshot(name)[0])
        if current != sha:
            raise RuntimeError("Abweichender Client/Server: " + name + " " + current)
    old = {name: snapshot(name) for name in FILES}
    hashes = {name: digest(old[name][0]) for name in FILES}
    if hashes == TARGET:
        print("OK: V86 bereits installiert; keine Aenderung.")
        return
    if hashes != BASE:
        raise RuntimeError("Unbekannter/gemischter UI-Stand: " + json.dumps(hashes))
    base = "https://raw.githubusercontent.com/stefkowski-cpu/songchord/" + commit + "/"
    manifest = json.loads(download(base, "nas/deploy-manifest.json"))
    for name, sha in {**TARGET, **UNCHANGED}.items():
        if manifest[name]["sha256"] != sha:
            raise RuntimeError("Manifest stimmt nicht: " + name)
    staged = {name: download(base, name) for name in FILES}
    for name, data in staged.items():
        if digest(data) != TARGET[name]:
            raise RuntimeError("Download-Pruefsumme falsch: " + name)
    print("OK: V85, Client/Server und Downloads geprueft", flush=True)
    backup = Path(tempfile.mkdtemp(dir=str(DATA), prefix="v86-ui-backup-"))
    for name, (data, _) in old.items():
        (backup / name).write_bytes(data)
    (backup / "metadata.json").write_text(json.dumps({n: m for n, (_, m) in old.items()}, indent=2))
    print("Backup: " + str(backup), flush=True)
    new, rollback, applied = {}, {}, []
    try:
        for name in FILES:
            new[name] = prepare(staged[name], old[name][1])
            rollback[name] = prepare(*old[name])
        for name in FILES:
            if snapshot(name) != old[name]:
                raise RuntimeError("Datei wurde parallel veraendert: " + name)
        for name, sha in UNCHANGED.items():
            if digest(snapshot(name)[0]) != sha:
                raise RuntimeError("Client/Server wurde parallel veraendert: " + name)
        for name in FILES:
            os.replace(new[name], APP / name)
            applied.append(name)
            if snapshot(name) != (staged[name], old[name][1]):
                raise RuntimeError("Nachkontrolle fehlgeschlagen: " + name)
            print("OK: " + name, flush=True)
    except Exception:
        for name in reversed(applied):
            os.replace(rollback[name], APP / name)
        print("Abbruch; bereits ersetzte UI-Dateien zurueckgesichert.", flush=True)
        raise
    finally:
        for p in list(new.values()) + list(rollback.values()):
            p.unlink(missing_ok=True)
    print("OK: Server, Datenbank, Konfiguration und Synchronisations-JavaScript unveraendert. Kein Neustart.")
    print("SONGCHORD V86 UI ERFOLGREICH AKTUALISIERT")


if __name__ == "__main__":
    os.umask(0o077)
    try:
        if len(sys.argv) != 2:
            raise RuntimeError("Gepinnter Commit erforderlich")
        deploy(sys.argv[1])
    except Exception as error:
        sys.exit("Abbruch: " + str(error))
