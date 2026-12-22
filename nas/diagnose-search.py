#!/usr/bin/env python3
"""Read-only live diagnostic using the installed SongChord search and preview."""
import importlib.util
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

DATA = Path("/volume1/songchord-data")
QUERY = "beatles hey jude"


def failure_label(exc):
    # Never print an upstream exception, URL, response body or credentials.
    message = str(exc)
    code = re.search(r"HTTP\s+(\d{3})", message)
    if code:
        return "HTTP " + code.group(1)
    if "Format" in message:
        return "nicht unterstuetztes Format"
    if "langsam" in message:
        return "Zeitlimit"
    if "groß" in message:
        return "Datei zu gross"
    if "Weiterleitung" in message:
        return "Weiterleitung fehlgeschlagen"
    if "geladen" in message:
        return "Abruf/Netzwerk fehlgeschlagen"
    if "Adressen" in message:
        return "Adresse nicht zulaessig"
    return type(exc).__name__


def inspect_source(server, item):
    host = urllib.parse.urlsplit(item["url"]).hostname or "unbekannt"
    # Domains only; no source text or full URLs in the report.
    host = re.sub(r"[^a-zA-Z0-9.:-]", "", host)[:253]
    try:
        source, ctype, _ = server.fetch_document(item["url"], budget=8)
        lines, heading = server.page_lines(source, ctype)
        preview = server.preview_sheet(lines, heading)
        count = len(preview.get("chords", []))
        sample = bool(preview.get("excerpt"))
        ready = preview.get("status") == "ready" and count > 0
        label = "IMPORTKANDIDAT" if ready else "kein erkanntes Akkordblatt"
        return (ready, sample, "{}: {}; Akkorde: {}; Textprobe: {}".format(
            host, label, count, "ja" if sample else "nein"))
    except Exception as exc:
        return (False, False, host + ": nicht abrufbar (" + failure_label(exc) + ")")


def diagnose(server, config):
    print("=== SONGCHORD SUCHTEST ===", flush=True)
    print("Suchbegriff: " + QUERY, flush=True)
    if not config.get("openai_api_key"):
        print("Kein API-Key in der vorhandenen NAS-Konfiguration.")
        return
    statuses = []
    original = urllib.request.urlopen

    def observe(*args, **kwargs):
        try:
            response = original(*args, **kwargs)
            statuses.append(response.getcode())
            return response
        except urllib.error.HTTPError as exc:
            statuses.append(exc.code)
            raise

    urllib.request.urlopen = observe
    try:
        results = server.search_with_ai(QUERY, "", config)
    except Exception as exc:
        print("KI-Suche fehlgeschlagen: " + failure_label(exc))
        if statuses:
            print("OpenAI HTTP-Status: " + ", ".join(str(s) for s in statuses))
        return
    finally:
        urllib.request.urlopen = original
    if statuses:
        print("OpenAI HTTP-Status: " + ", ".join(str(s) for s in statuses))
    print("Gefundene Webseiten: " + str(len(results)), flush=True)
    if not results:
        print("Keine verwertbaren URL-Zitate vom KI-Suchdienst erhalten.")
        return
    with ThreadPoolExecutor(max_workers=4) as executor:
        checks = list(executor.map(lambda item: inspect_source(server, item), results[:6]))
    for _, _, message in checks:
        print(message)
    print("Geeignete Importkandidaten: " + str(sum(ready for ready, _, _ in checks)))
    print("Davon ohne optionale Textprobe: " + str(sum(ready and not sample for ready, sample, _ in checks)))
    print("Keine Songs importiert oder geaendert. Kein KI-Import ausgefuehrt.")


def main():
    sys.dont_write_bytecode = True
    try:
        config = json.loads((DATA / "config.https.json").read_text(encoding="utf-8"))
        spec = importlib.util.spec_from_file_location("songchord_installed", DATA / "app/nas/server.py")
        server = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(server)
        diagnose(server, config)
    except Exception as exc:
        print("Suchdiagnose nicht ausfuehrbar: " + type(exc).__name__)
        sys.exit(1)


if __name__ == "__main__":
    main()
