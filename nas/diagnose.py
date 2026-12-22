#!/usr/bin/env python3
"""Read-only health check for the H15 SongChord NAS. Changes nothing, prints no secrets."""
import getpass
import hashlib
import json
import os
import re
import socket
import ssl
import sys
import urllib.error
import urllib.request
from pathlib import Path

DATA = Path(sys.argv[1] if len(sys.argv) > 1 else "/volume1/songchord-data")
APP = DATA / "app"
CONFIG = DATA / "config.https.json"
CA = "/volume1/tutorboard-ai/certs/ca.crt"
RAW = "https://raw.githubusercontent.com/stefkowski-cpu/songchord/main/"
PUBLIC = "https://songchord-heim.synology.me:8794"
PAGES = "https://stefkowski-cpu.github.io"


def show(label, value):
    print("%-22s %s" % (label + ":", value), flush=True)


def attempt(label, action):
    try:
        show(label, action())
    except urllib.error.HTTPError as error:
        show(label, "FEHLER HTTP %s" % error.code)
    except Exception as error:
        show(label, "FEHLER %s: %s" % (type(error).__name__, str(error)[:160]))


def fetch(url, headers=None, context=None, method="GET"):
    request = urllib.request.Request(url, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(request, timeout=8, context=context) as response:
            return response.status, response.headers, response.read(25 * 1024 * 1024)
    except urllib.error.HTTPError as error:
        return error.code, error.headers, b""


def folder():
    info = DATA.stat()
    return "Rechte %o, Besitzer-ID %s" % (info.st_mode & 0o777, info.st_uid)


def processes():
    found = []
    for proc in Path("/proc").iterdir():
        try:
            args = (proc / "cmdline").read_bytes().split(b"\0") if proc.name.isdigit() else []
            if any(arg.endswith(b"server.py") for arg in args) and str(DATA).encode() in b" ".join(args):
                found.append("PID %s (Benutzer-ID %s)" % (proc.name, proc.stat().st_uid))
        except OSError:
            pass
    return ", ".join(found) or "LAEUFT NICHT"


def versions():
    status, _, body = fetch(RAW + "nas/deploy-manifest.json")
    if status != 200:
        raise RuntimeError("GitHub antwortet mit HTTP %s" % status)
    result = []
    for name, entry in json.loads(body).items():
        value = hashlib.sha256((APP / name).read_bytes()).hexdigest()
        state = "aktuell" if value == entry["sha256"] else "aelter" if value in entry["previous"] else "UNBEKANNT " + value[:12]
        result.append(name + "=" + state)
    return ", ".join(result)


def local_api(config):
    host = config.get("bind", "")
    if host in ("", "0.0.0.0"):
        host = "192.168.178.2"
    secure = bool(config.get("tls_cert"))
    context = ssl.create_default_context(cafile=CA) if secure else None
    url = "%s://%s:%s/songchord/api/library" % ("https" if secure else "http", host, config.get("port", 8766))
    status, _, body = fetch(url, {"Authorization": "Bearer " + config["token"]}, context)
    if status != 200:
        return "FEHLER HTTP %s" % status
    book = json.loads(body)
    return "OK, %d Songs, Stand %s" % (len(book["songs"]), book["version"])


def public_api():
    status, headers, _ = fetch(PUBLIC + "/songchord/api/library", {"Origin": PAGES})
    allowed = headers.get("Access-Control-Allow-Origin") == PAGES
    return "HTTP %s (401 ist richtig), App-Freigabe %s" % (status, "ok" if allowed else "FEHLT")


def openai(config):
    if not config.get("openai_api_key"):
        return "KEIN API-KEY EINGETRAGEN"
    model = config.get("openai_model", "gpt-5.4-mini")
    status, _, _ = fetch("https://api.openai.com/v1/models/" + model, {"Authorization": "Bearer " + config["openai_api_key"]})
    return "%s: HTTP %s (200 ist richtig; Guthaben wird nicht geprueft)" % (model, status)


def log_tail():
    with (DATA / "https-server.log").open("rb") as handle:
        handle.seek(max(0, handle.seek(0, 2) - 65536))
        lines = handle.read().decode("utf-8", "replace").splitlines()
    lines = [line for line in lines if line.strip() and "HTTP request from" not in line][-12:]
    text = "\n  ".join(lines)
    return "\n  " + re.sub(r"(Bearer\s+|sk-)\S+", r"\1***", text) if lines else "leer"


def main():
    print("--- SONGCHORD DIAGNOSE (nur lesen) ---")
    show("Benutzer", "%s (ID %s)" % (getpass.getuser(), os.getuid()))
    show("Python", sys.version.split()[0])
    attempt("Datenordner", folder)
    attempt("Dienst", processes)
    attempt("Dateien", versions)
    try:
        config = json.loads(CONFIG.read_text(encoding="utf-8"))
    except Exception as error:
        show("Konfiguration", "FEHLER %s" % type(error).__name__)
        config = None
    if config:
        origins = config.get("allowed_origins", [])
        show("Konfiguration", "Port %s, GitHub-App %s, Heim-Adresse %s" % (
            config.get("port"), "ok" if PAGES in origins else "FEHLT", "ok" if PUBLIC in origins else "FEHLT"))
        attempt("NAS direkt", lambda: local_api(config))
        attempt("OpenAI", lambda: openai(config))
    attempt("Heim-Adresse zeigt auf", lambda: socket.gethostbyname("songchord-heim.synology.me"))
    attempt("Heim-Adresse", public_api)
    attempt("Protokoll", log_tail)
    print("--- ENDE ---")


if __name__ == "__main__":
    main()
