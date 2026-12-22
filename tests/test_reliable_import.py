import importlib.util
import json
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("server", Path(__file__).resolve().parents[1] / "nas" / "server.py")
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)

class ReliableImportTests(unittest.TestCase):
    def setUp(self):
        self.config = {"openai_api_key":"test-key"}
        self.urls = ["https://source%d.example/song" % i for i in range(6)]
        self.hits = [{"url":u, "title":"Test song"} for u in self.urls]
    def test_auto_same_five_and_no_extra_search_on_success(self):
        expected = {"text":"Am F\nOriginal text"}
        with patch.object(server,"search_duckduckgo",return_value=self.hits) as ddg, patch.object(server,"auto_import",return_value=expected) as run, patch.object(server,"search_with_ai") as ai:
            self.assertEqual(server.auto_import_discover("Test song","Own artist",self.config),expected)
            ddg.assert_called_once_with("Own artist Test song chords lyrics")
            run.assert_called_once_with("Test song","Own artist",self.urls[:5],self.config,free_query=False,trace=None)
            ai.assert_not_called()
    def test_bounded_fallback_and_no_repeat_of_same_urls(self):
        expected = {"text":"Am F\nOriginal text"}
        with patch.object(server,"search_duckduckgo",return_value=self.hits[:5]), patch.object(server,"auto_import",side_effect=[server.NoSuitableSheet("blocked sources"),expected]) as run, patch.object(server,"search_with_ai",return_value=self.hits) as ai:
            self.assertEqual(server.auto_import_discover("Test song","Own artist",self.config),expected)
            self.assertEqual(run.call_args_list[1].args[2],self.urls[5:])
            self.assertEqual(run.call_count,2)
            ai.assert_called_once()
    def test_no_retry_after_model_refusal_or_http_error(self):
        with patch.object(server,"search_duckduckgo",return_value=self.hits), patch.object(server,"auto_import",side_effect=server.APIError(422,"model refused")), patch.object(server,"search_with_ai") as ai:
            with self.assertRaisesRegex(server.APIError,"model refused"):
                server.auto_import_discover("Test song","Own artist",self.config)
            ai.assert_not_called()
    def test_parser_inline_and_measure_separators(self):
        lines,heading=server.page_lines('<title>Original Test</title><p><span class="chord"><b>Am</b></span>Original words <span class="chord">F</span>here</p><p>| G | C | x2</p><p>More test words</p>',"text/html")
        self.assertIn("[Am]Original words [F]here",lines)
        self.assertIn((4,2),[server.sheet_counts([line for line in lines if line != "Original Test"])])
        self.assertNotIn("|",server.canonical_chord_row("| G | C | x2"))
    def test_tolerate_metadata_variants_not_other_songs(self):
        self.assertEqual(server.song_identity("Hey Jude (Remastered 2015)"),server.song_identity("Hey Jude"))
        self.assertEqual(server.song_identity("The Beatles",True),server.song_identity("Beatles, The",True))
        self.assertNotEqual(server.song_identity("Different song"),server.song_identity("Test song"))
    def test_candidates_not_cut_at_four(self):
        def fetch(url,budget=9):
            if url != self.urls[-1]: raise server.APIError(422,"HTTP 403")
            return "<pre>Am F\nOriginal text\nG C\nMore original text</pre>","text/html",url
        with patch.object(server,"fetch_document",side_effect=fetch) as f:
            pages=server.candidate_documents(self.urls)
            self.assertEqual(len(pages),1)
            self.assertEqual(pages[0]["url"],self.urls[-1])
            self.assertEqual(f.call_count,6)
    def test_structured_failure_explicit(self):
        class Fake:
            def __init__(self,val):self.val=val
            def __enter__(self):return self
            def __exit__(self,*args):return False
            def read(self,_):return json.dumps(self.val).encode()
        with patch.object(server.urllib.request,"urlopen",return_value=Fake({"status":"incomplete","incomplete_details":{"reason":"max_output_tokens"}})):
            with self.assertRaisesRegex(server.APIError,"Ausgabelimit"):
                server.model_selection({},self.config,1,"KI-Seitenimport")
        with patch.object(server.urllib.request,"urlopen",return_value=Fake({"status":"completed","output":[{"type":"message","content":[{"type":"refusal","refusal":"No"}]}]})):
            with self.assertRaisesRegex(server.APIError,"nicht bestaetigt"):
                server.model_selection({},self.config,1,"KI-Seitenimport")
    def test_duckduckgo_top_five(self):
        parser=server.DuckDuckGoResults()
        parser.feed("".join('<a class="result__a" href="%s">Source</a>'%u for u in self.urls))
        self.assertEqual([x["url"] for x in parser.results],self.urls[:5])
