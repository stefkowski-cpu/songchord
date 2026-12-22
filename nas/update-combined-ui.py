#!/usr/bin/env python3
"""Transactional UI/icon-only deployment from the known v37/v38 states."""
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
UI = ("index.html", "sw.js")
ICONS = ("manifest.json", "icon.svg", "icon-180.png", "icon-192.png", "icon-512.png")
UNCHANGED = ("songchord-nas.js", "nas/server.py")
KNOWN_UI = {
    ("2ab3c34a700bf5f08d9a92a19b63d9f1dc8e90e45001d40f888852b0616cc9eb",
     "912b170db4c5b94e00df310d025695526215a8e76e02cf5bc14e6651573c5086"): "V37",
    ("9b32ffd48cc69bf4de1adae3200eabf2c8b7af3fc45fed8679b0a75de960e1c3",
     "693a9e57d9c71a3272f04f1e8ea1528d4b2a2ec394e8b57d5e17bafd9b6ba48c"): "V38 Live-Transponierung",
    ("3787403f88b0d6f96abc7f1e533119ac0c4ee27045bb1893dd8f5f0756800b70",
     "847671d338c16bfdd8738d4ec81d2cce7543368cad888759298a6565efc6f68f"): "V38 Katalog (Claude)",
}
ICON_NEW = {
    "manifest.json":"90fecc6443e1b95bc3dbdb76cee3b36c7aebe55c45831e2ca0006b408fb5c098",
    "icon.svg":"6dc25ddd66671845233d2e77299bda7404f5e4b59b8572d8ac212cd8b993fcb6",
    "icon-180.png":"8ad67d6670e0ae4138d36a74c1ba8095b3c8e1cbb3e81947cdc9525f74d6c894",
    "icon-192.png":"5287875e1e040d6e9d3cc209ae4fd6ecccb3a15082e0806f289c974453ab67e6",
    "icon-512.png":"82ca15e91d77a1dfa8ca3c6f044019d94dd734c8bd12016358fe3b043e697d39",
}
ICON_OLD = {
    "manifest.json":"c2f3c44ed2b3b7fd8d0d371e4a12913d855e71a7017901588cc794239446788d",
    "icon.svg":"937c2bed9ee4db0e759640596f825d85e5b645a235dbd07297afef1e9f766160",
    "icon-180.png":"fc2ca11f1b91a6faecf2a14060c7a00fa8ca368f521f9402602bf080e54d11a6",
    "icon-192.png":"84956d05366dd867f5469d7d05373ea945318ad62374762a075b809810c24f76",
    "icon-512.png":"ef50d6f96e28ec482fdb2c1afdb87bb5431191cf5f66f25f98b09d35808707da",
}

def digest(data):
    return hashlib.sha256(data).hexdigest()

def download(base, name, limit):
    with urllib.request.urlopen(base+name, timeout=30) as response:
        data = response.read(limit+1)
    if len(data) > limit:
        raise RuntimeError("Datei zu gross: "+name)
    return data

def metadata(path):
    s = path.stat()
    return (s.st_uid, s.st_gid, stat.S_IMODE(s.st_mode))

def snapshot(name, optional=False):
    path = APP / name
    if path.is_symlink() or (path.exists() and not path.is_file()):
        raise RuntimeError("Unerwarteter Dateipfad: "+name)
    if not path.exists():
        if optional:
            return None, None
        raise RuntimeError("Datei fehlt: "+name)
    return path.read_bytes(), metadata(path)

def prepare_file(data, meta):
    """Prepare same-filesystem replacement, verifying metadata before any target changes."""
    uid, gid, mode = meta
    fd, filename = tempfile.mkstemp(prefix=".songchord-v39-", dir=str(APP))
    path = Path(filename)
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
            handle.flush()
            info = os.fstat(handle.fileno())
            if (info.st_uid, info.st_gid) != (uid, gid):
                os.fchown(handle.fileno(), uid, gid)
            os.fchmod(handle.fileno(), mode)
            os.fsync(handle.fileno())
        if metadata(path) != meta or digest(path.read_bytes()) != digest(data):
            raise RuntimeError("Datei oder Metadaten konnten nicht vorbereitet werden.")
        return path
    except Exception:
        path.unlink(missing_ok=True)
        raise

def verify_path(name, data, meta):
    path = APP / name
    if path.is_symlink() or not path.is_file() or metadata(path) != meta or digest(path.read_bytes()) != digest(data):
        raise RuntimeError("Dateipruefung nach Kopie fehlgeschlagen: "+name)

def deploy(base):
    if DATA.is_symlink() or DATA.stat().st_mode & 0o077:
        raise RuntimeError("Privater NAS-Ordner ist nicht ausreichend geschuetzt.")
    if APP.is_symlink() or not APP.is_dir():
        raise RuntimeError("Unerwarteter App-Ordner.")
    manifest = json.loads(download(base, "nas/deploy-manifest.json", 16384))
    for name in UNCHANGED:
        value, _ = snapshot(name)
        if digest(value) != manifest[name]["sha256"]:
            print(name+": "+digest(value), flush=True)
            raise RuntimeError("V37-Backend oder Client abweichend. Keine Dateien geaendert. Kein automatischer Neustart.")
    print("OK: V37-Backend und Synchronisations-JavaScript unveraendert", flush=True)
    old = {name:snapshot(name, optional=name=="icon.svg") for name in UI+ICONS}
    current = tuple(digest(old[name][0]) for name in UI)
    expected_ui = tuple(manifest[name]["sha256"] for name in UI)
    if current == expected_ui:
        print("OK: V39-Oberflaeche bereits installiert", flush=True)
    elif current in KNOWN_UI:
        print("OK: Vorhandener Stand: "+KNOWN_UI[current], flush=True)
    else:
        for i,name in enumerate(UI):
            print(name+": "+current[i], flush=True)
        raise RuntimeError("Unbekannter oder gemischter UI-Stand. Keine Dateien geaendert.")
    for name in ICONS:
        data,_ = old[name]
        if data is not None and digest(data) not in (ICON_OLD[name],ICON_NEW[name]):
            print(name+": "+digest(data), flush=True)
            raise RuntimeError("Unbekannter Icon-/Manifest-Stand. Keine Dateien geaendert.")
    expected = {name:manifest[name]["sha256"] for name in UI}
    expected.update(ICON_NEW)
    with tempfile.TemporaryDirectory(dir=str(DATA), prefix="v39-stage-") as workdir:
        temp_dir = Path(workdir)
        # Verify ALL downloads before the first target replacement.
        staged = {}
        for name in UI+ICONS:
            data = download(base,name,2*1024*1024)
            (temp_dir/name).write_bytes(data)
            if digest((temp_dir/name).read_bytes()) != expected[name]:
                raise RuntimeError("SHA-256-Pruefung fehlgeschlagen: "+name)
            staged[name] = data
            print("OK: Download und SHA-256: "+name, flush=True)
        # A missing SVG is created with the metadata of the existing PNG.
        metas = {name:old[name][1] or old["icon-192.png"][1] for name in UI+ICONS}
        changed = [name for name in UI+ICONS if old[name][0] != staged[name]]
        if not changed:
            print("Alle sieben Dateien bereits aktuell.", flush=True)
            return
        backup = Path(tempfile.mkdtemp(dir=str(DATA),prefix="songchord-v39-backup-"))
        for name in UI+ICONS:
            if old[name][0] is not None:
                (backup/name).write_bytes(old[name][0])
        (backup/"file-metadata.json").write_text(json.dumps({name:old[name][1] for name in UI+ICONS},indent=2))
        print("OK: Sicherung: "+str(backup), flush=True)
        replacements, rollback, applied = {}, {}, []
        try:
            # Prepare every new file and every rollback file with existing ownership/mode.
            for name in changed:
                replacements[name] = prepare_file(staged[name],metas[name])
                if old[name][0] is not None:
                    rollback[name] = prepare_file(old[name][0],old[name][1])
            # Abort if a known file changed while preparing the transaction.
            for name in UI+ICONS:
                if snapshot(name, optional=name=="icon.svg") != old[name]:
                    raise RuntimeError("Dateistand inzwischen geaendert: "+name)
            for phase in (UI,ICONS):
                for name in phase:
                    if name in changed:
                        os.replace(str(replacements[name]),str(APP/name))
                        applied.append(name)
                    verify_path(name,staged[name],metas[name])
                    print("OK: Installiert und geprueft: "+name,flush=True)
                if phase == UI:
                    print("OK: Schritt 1 Oberflaeche verifiziert; jetzt Icons/Manifest.",flush=True)
            for name in UNCHANGED:
                if digest(snapshot(name)[0]) != manifest[name]["sha256"]:
                    raise RuntimeError("Unveraenderter Backend-Dateistand konnte nicht bestaetigt werden.")
        except Exception as error:
            failed = []
            for name in reversed(applied):
                try:
                    if old[name][0] is None:
                        (APP/name).unlink()
                    else:
                        os.replace(str(rollback[name]),str(APP/name))
                        verify_path(name,*old[name])
                except Exception:
                    failed.append(name)
            if failed:
                raise RuntimeError("Rollback unvollstaendig: "+", ".join(failed)+". Sicherung: "+str(backup)) from error
            if applied:
                print("OK: Vorheriger UI-/Icon-Stand wiederhergestellt.",flush=True)
            raise RuntimeError(str(error)) from error
        finally:
            for path in list(replacements.values())+list(rollback.values()):
                path.unlink(missing_ok=True)

def main():
    os.umask(0o077)
    if len(sys.argv)!=2 or not re.fullmatch(r"[a-f0-9]{40}",sys.argv[1]):
        sys.exit("Gepinnter GitHub-Commit erforderlich.")
    base="https://raw.githubusercontent.com/stefkowski-cpu/songchord/"+sys.argv[1]+"/"
    try:
        deploy(base)
    except Exception as error:
        sys.exit("ABBRUCH: "+str(error))
    print("OK: Keine Server-, Datenbank- oder Konfigurationsdateien geaendert. Kein Neustart. Keine KI-Aufrufe.")
    print("SONGCHORD V39 - KATALOG, ICONS UND LIVE-TRANSPONIERUNG ERFOLGREICH AKTUALISIERT")

if __name__=="__main__":
    main()
