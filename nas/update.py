#!/usr/bin/env python3
"""Transactional application-only deploy to the existing private H15 SongChord NAS."""
import hashlib
import importlib.util
import json
import os
import re
import signal
import ssl
import stat
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

DATA = Path("/volume1/songchord-data")
APP = DATA / "app"
CONFIG = DATA / "config.https.json"
PYTHON = "/usr/bin/python3"
CA = "/volume1/tutorboard-ai/certs/ca.crt"
FILES = ("index.html", "songchord-nas.js", "sw.js", "nas/server.py")


def digest(content):
    return hashlib.sha256(content).hexdigest()


def find_processes():
    result = []
    for proc in Path("/proc").iterdir():
        if not proc.name.isdigit():
            continue
        try:
            args = (proc / "cmdline").read_bytes().split(b"\0")
            if (proc.stat().st_uid == os.getuid()
                and str(CONFIG).encode() in args
                and any(arg.endswith(b"server.py") for arg in args)
                and os.readlink(str(proc / "cwd")) == str(APP)):
                result.append(int(proc.name))
        except OSError:
            pass
    return result


def stop_server(pid):
    os.kill(pid, signal.SIGTERM)
    for _ in range(60):
        if pid not in find_processes():
            return
        time.sleep(0.1)
    raise RuntimeError("SongChord konnte nicht beendet werden.")


def start_server():
    with (DATA / "https-server.log").open("ab") as log:
        return subprocess.Popen(
            [PYTHON, str(APP / "nas/server.py"), "--config", str(CONFIG)],
            cwd=str(APP), stdin=subprocess.DEVNULL, stdout=log,
            stderr=subprocess.STDOUT, start_new_session=True)


def check_library(settings, search=False):
    origin = next((o for o in settings["allowed_origins"] if o == "https://songchord-heim.synology.me:8794"), settings["allowed_origins"][0])
    ctx = ssl.create_default_context(cafile=CA)
    base = "https://192.168.178.2:8789/songchord/api/"
    headers = {"Authorization": "Bearer " + settings["token"], "Origin": origin}
    req = urllib.request.Request(base + "library", headers=headers)
    with urllib.request.urlopen(req, context=ctx, timeout=5) as response:
        if response.headers.get("Access-Control-Allow-Origin") != origin:
            raise RuntimeError("NAS-Freigabe fehlt.")
        book = json.load(response)
    if not isinstance(book.get("songs"), list) or not book.get("serverId"):
        raise RuntimeError("Unbekannte Songbibliothek.")
    if search:
        for endpoint, body in (("search", b'{"title":"","artist":""}'),
                               ("preview", b'{"urls":[]}'),
                               ("browser-search", b'{"query":""}')):
            req = urllib.request.Request(base + endpoint, data=body,
                                         headers=dict(headers, **{"Content-Type":"application/json"}))
            try:
                urllib.request.urlopen(req, context=ctx, timeout=5)
            except urllib.error.HTTPError as error:
                if error.code != 400:
                    raise RuntimeError("Neue KI-API nicht erreichbar: " + endpoint) from None
            else:
                raise RuntimeError("KI-API hat ungueltige Anfrage nicht abgewiesen.")
    return book


def atomic_write(path, data, mode):
    with tempfile.NamedTemporaryFile(dir=str(path.parent), prefix=".songchord-update-", delete=False) as handle:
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


def download(base, name, limit):
    with urllib.request.urlopen(base + name, timeout=20) as response:
        content = response.read(limit + 1)
    if len(content) > limit:
        raise RuntimeError("Unerwartet grosse Datei: " + name)
    return content


def main():
    os.umask(0o077)
    sys.dont_write_bytecode = True
    if len(sys.argv) != 2 or not re.fullmatch(r"[a-f0-9]{40}", sys.argv[1]):
        sys.exit("Gepinnter GitHub-Commit erforderlich.")
    if DATA.stat().st_mode & 0o077:
        sys.exit("Abbruch: Privater NAS-Ordner ist nicht ausreichend geschuetzt.")
    settings = json.loads(CONFIG.read_bytes())
    pids = find_processes()
    if len(pids) != 1:
        sys.exit("Abbruch: SongChord-Prozess nicht eindeutig.")
    before = check_library(settings)
    commit = sys.argv[1]
    base = "https://raw.githubusercontent.com/stefkowski-cpu/songchord/" + commit + "/"
    manifest = json.loads(download(base, "nas/deploy-manifest.json", 16384))
    if set(manifest) != set(FILES):
        sys.exit("Abbruch: Unbekanntes Update-Manifest.")
    staged, previous, modes = {}, {}, {}
    for name in FILES:
        path = APP / name
        if path.is_symlink():
            sys.exit("Abbruch: Unerwarteter Dateipfad: " + name)
        previous[name] = path.read_bytes()
        modes[name] = stat.S_IMODE(path.stat().st_mode)
        expected = manifest[name]
        if digest(previous[name]) not in expected["previous"] + [expected["sha256"]]:
            sys.exit("Abbruch: Unerwarteter lokaler Stand: " + name)
        staged[name] = download(base, name, 1024*1024)
        if digest(staged[name]) != expected["sha256"]:
            sys.exit("Abbruch: Dateipruefung fehlgeschlagen: " + name)
        print("OK:", name, flush=True)
    compile(staged["nas/server.py"], "nas/server.py", "exec")
    if all(previous[k] == staged[k] for k in FILES):
        print("Update bereits installiert.")
        print("Gespeicherte Songs:", len(before["songs"]))
        return
    if not settings.get("openai_api_key"):
        sys.exit("Abbruch: Kein API-Key in der vorhandenen Konfiguration.")
    # Stage and test the actual failed song before any installed file changes.
    with tempfile.TemporaryDirectory(dir=str(DATA), prefix=".preview-test-") as directory:
        test_path = Path(directory) / "server.py"
        test_path.write_bytes(staged["nas/server.py"])
        spec = importlib.util.spec_from_file_location("songchord_update_test", str(test_path))
        backend = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(backend)
        preview = backend.preview_sheet(["[Verse]", "Am F", "Our lanterns are glowing",
            "Advertisement", "G C", "The stars light our way"], "Original NAS Test")
        if preview["status"] != "ready" or set(preview["chords"]) != {"Am","F","G","C"}:
            sys.exit("Vorschautest fehlgeschlagen. Bestehende App unveraendert.")
        print("OK: Akkordvorschau und vorhandener API-Key", flush=True)
        print("=== LIVE-IMPORTTEST: Lady Gaga - Poker Face ===", flush=True)
        try:
            # Exercise the exact automatic production path first, including its
            # independent fallback search if the initial top five are unsuitable.
            result = backend.auto_import_discover("Poker Face", "Lady Gaga", settings, trace=lambda message: print(message, flush=True))
            chords, lyrics = backend.sheet_counts(result["text"].splitlines())
            host = backend.urllib.parse.urlsplit(result["sourceUrl"]).hostname
            if chords < 2 or lyrics < 2:
                raise backend.NoSuitableSheet("KI-Import liefert kein nutzbares Akkordblatt.")
            print("OK: Automatischer KI-Import; Quelle:", host, "; Akkorde:", chords, "; Textzeilen:", lyrics, flush=True)
            print("Pruefe direkten Import genau dieser Quelle ...", flush=True)
            raw, ctype, final_url = backend.fetch_document(result["sourceUrl"])
            lines, heading = backend.page_lines(raw, ctype)
            direct = backend.extract_with_ai(backend.prepare_sheet_lines(lines), heading, settings, "Poker Face", "Lady Gaga")
            chords, lyrics = backend.sheet_counts(direct["text"].splitlines())
            if chords < 2 or lyrics < 2:
                raise backend.NoSuitableSheet("Direktimport liefert kein nutzbares Akkordblatt.")
            print("OK: Direkter KI-Import; Quelle:", backend.urllib.parse.urlsplit(final_url).hostname,
                  "; Akkorde:", chords, "; Textzeilen:", lyrics, flush=True)
            print("OK: Kein Song gespeichert. Live-Importtest bestanden.", flush=True)
        except backend.APIError as exc:
            print("IMPORTTEST FEHLGESCHLAGEN:", str(exc), flush=True)
            sys.exit("Vorhandener Stand bleibt unveraendert. Keine Dateien ersetzt.")
        except Exception as exc:
            print("IMPORTTEST FEHLGESCHLAGEN:", type(exc).__name__, flush=True)
            sys.exit("Vorhandener Stand bleibt unveraendert. Keine Dateien ersetzt.")

    backup = Path(tempfile.mkdtemp(dir=str(DATA), prefix="app-backup-"))
    for name, old in previous.items():
        path = backup / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(old)
    new_process = None
    modified = False
    try:
        # Only the one previously verified SongChord server is stopped.
        stop_server(pids[0])
        modified = True
        for name in FILES:
            atomic_write(APP / name, staged[name], modes[name])
        new_process = start_server()
        time.sleep(3)
        after = check_library(settings, search=True)
        if after["serverId"] != before["serverId"]:
            raise RuntimeError("Bibliothek unerwartet gewechselt.")
    except Exception:
        if new_process and new_process.poll() is None:
            new_process.terminate()
            new_process.wait(timeout=10)
        if modified:
            for name in FILES:
                atomic_write(APP / name, previous[name], modes[name])
        if not find_processes():
            start_server()
        sys.exit("Update fehlgeschlagen. Vorherigen Anwendungsstand wiederhergestellt: " + str(backup))
    print("OK: Konfiguration, Familiencode, API-Key und Datenbank unveraendert")
    print("Gespeicherte Songs:", len(after["songs"]))
    print("SONGCHORD V36 - IMPORT UND RUECKNAVIGATION ERFOLGREICH AKTUALISIERT")


if __name__ == "__main__":
    main()
