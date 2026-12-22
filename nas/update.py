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
    origin = "https://songchord-heim.synology.me:8794"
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
                               ("auto-import", b'{"title":"","artist":"","urls":[]}')):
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
    # Exercise the actual new web-search API using the key already held on NAS.
    with tempfile.TemporaryDirectory(dir=str(DATA), prefix=".search-test-") as directory:
        test_path = Path(directory) / "server.py"
        test_path.write_bytes(staged["nas/server.py"])
        spec = importlib.util.spec_from_file_location("songchord_update_test", str(test_path))
        backend = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(backend)
        print("Pruefe KI-Websuche mit vorhandenem API-Key ...", flush=True)
        try:
            results = backend.search_with_ai("The Greatest", "Billie Eilish", settings)
        except backend.APIError as exc:
            if isinstance(exc.__context__, urllib.error.HTTPError):
                print("OpenAI HTTP-Fehler:", exc.__context__.code)
            sys.exit("KI-Suchtest fehlgeschlagen. Bestehende App unveraendert.")
        if not results:
            sys.exit("Keine belegten Suchtreffer im Test. Bestehende App unveraendert.")
        print("OK: KI-Websuche - The Greatest / Billie Eilish, Treffer:", len(results), flush=True)
        for hit in results:
            print("  Quelle:", backend.urllib.parse.urlsplit(hit["url"]).hostname, flush=True)
        print("Pruefe KI-Bereinigung von zwei eigenen Test-Akkordblaettern ...", flush=True)
        # Original, deliberately short synthetic sheets. Validate the real API's
        # comparison and ad removal without printing or storing song content.
        sheets = [
            {"url":"https://example.com/short", "heading":"Garden Test - NAS Test",
             "lines":["[Verse]", "C", "We walk through the garden", "F", "The stars light our way"]},
            {"url":"https://example.org/full", "heading":"Garden Test - NAS Test",
             "lines":["[Verse]", "Am       F", "We walk through the garden",
                      "Advertisement", "Download our app now", "G        C",
                      "The stars light our way", "[Chorus]", "[Am]Our little lantern glows",
                      "[F]We follow where it goes", "Rate this tab"]}
        ]
        try:
            chosen, draft = backend.choose_sheet_with_ai(sheets, "Garden Test", "NAS Test", settings)
            chords, lyrics = backend.sheet_counts(draft["text"].splitlines())
            if (chosen != 1 or chords < 4 or lyrics < 4 or
                any(x.lower() in draft["text"].lower() for x in
                    ("Advertisement", "Download our app", "Rate this tab"))):
                raise ValueError("unexpected extraction")
        except (backend.APIError, ValueError):
            sys.exit("KI-Bereinigungstest fehlgeschlagen. Bestehende App unveraendert.")
        print("OK: richtige Version, Akkorde, Textzeilen, Werbung entfernt", flush=True)
        print("Pruefe Erreichbarkeit gefundener Songseiten ...", flush=True)
        pages = backend.candidate_documents([hit["url"] for hit in results])
        print("The Greatest: abrufbare Seiten mit Akkord-/Textstruktur:", len(pages), flush=True)
        if not pages:
            print("Hinweis: Songseiten blockiert oder Format nicht geeignet. App-Update bleibt moeglich.", flush=True)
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
    print("KI-DIREKTIMPORT ERFOLGREICH AKTUALISIERT")


if __name__ == "__main__":
    main()
