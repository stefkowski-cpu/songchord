import contextlib
import importlib.util
import io
import unittest
from pathlib import Path
from types import SimpleNamespace
import urllib.request
import urllib.error

spec = importlib.util.spec_from_file_location("diagnose_search", Path(__file__).resolve().parents[1] / "nas/diagnose-search.py")
diagnose = importlib.util.module_from_spec(spec)
spec.loader.exec_module(diagnose)


class DiagnoseTests(unittest.TestCase):
    def test_preview_gates_and_private_output(self):
        def fetch(url, budget):
            self.assertEqual(budget, 8)
            if "blocked" in url:
                raise RuntimeError("Webseite nicht abrufbar (HTTP 403). PRIVATE")
            return url, "text/html", url

        srv = SimpleNamespace(
            search_with_ai=lambda title, artist, config: [
                {"url": "https://ready.example/private"},
                {"url": "https://blocked.example/private"},
                {"url": "https://unclear.example/private"},
            ],
            fetch_document=fetch,
            page_lines=lambda source, ctype: ([source], ""),
            preview_sheet=lambda lines, heading: {
                "status": "unclear" if "unclear" in lines[0] else "ready",
                "chords": ["C", "G"], "excerpt": ""},
        )
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            diagnose.diagnose(srv, {"openai_api_key": "SECRET"})
        text = output.getvalue()
        self.assertIn("ready.example: IMPORTKANDIDAT", text)
        self.assertIn("blocked.example: nicht abrufbar (HTTP 403)", text)
        self.assertIn("unclear.example: kein erkanntes Akkordblatt", text)
        self.assertIn("Geeignete Importkandidaten: 1", text)
        self.assertIn("Davon ohne optionale Textprobe: 1", text)
        for word in ("SECRET", "PRIVATE", "/private"):
            self.assertNotIn(word, text)

    def test_http_status_is_preserved_and_wrapper_restored(self):
        original = urllib.request.urlopen
        def fail(*args, **kwargs):
            raise urllib.error.HTTPError("https://example.com/SECRET", 401, "SECRET", {}, None)
        urllib.request.urlopen = fail
        try:
            srv = SimpleNamespace(search_with_ai=lambda *args: urllib.request.urlopen("https://example.com"))
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                diagnose.diagnose(srv, {"openai_api_key": "SECRET"})
            self.assertIn("OpenAI HTTP-Status: 401", output.getvalue())
            self.assertNotIn("SECRET", output.getvalue())
            self.assertIs(urllib.request.urlopen, fail)
        finally:
            urllib.request.urlopen = original


if __name__ == "__main__":
    unittest.main()
