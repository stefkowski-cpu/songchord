import importlib.util
import json
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.parse import quote
from urllib.request import Request, urlopen
from urllib.error import HTTPError

spec = importlib.util.spec_from_file_location('server', Path(__file__).resolve().parents[1] / 'nas' / 'server.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class DuckDuckGoTests(unittest.TestCase):
    def test_extract_real_result_links_only(self):
        target = "https://chords.example/artist/song?q=one&v=two"
        fixture = (
            '<a class="result__a" href="//duckduckgo.com/l/?uddg=' + quote(target, safe='') + '&amp;rut=xyz">Song <b>Chords</b></a>'
            '<a class="result__a" href="https://other.example/song">Other version</a>'
            '<a class="result__a" href="https://other.example/song">Duplicate</a>'
            '<a class="result__a" href="//duckduckgo.com/l/?uddg=http%3A%2F%2F127.0.0.1%2F">private</a>'
            '<a class="result__a" href="javascript:alert(1)">bad</a>'
            '<a class="result__a" href="https://duckduckgo.com/y.js?ad=1">ad</a>'
            '<a class="nav" href="https://bad.example/">navigation</a>'
            '<script>alert(1)</script>'
        )
        with patch.object(server,'fetch_document',return_value=(fixture,"text/html","https://html.duckduckgo.com/html/")) as fetch:
            results = server.search_duckduckgo("own artist & song chords lyrics")
            self.assertEqual(results,[{"title":"Song Chords","url":target},{"title":"Other version","url":"https://other.example/song"}])
            self.assertIn("q=own+artist+%26+song+chords+lyrics",fetch.call_args.args[0])
            self.assertEqual(fetch.call_count,1)

    def test_refusal_no_retry(self):
        with patch.object(server,'fetch_document',side_effect=server.APIError(422,"Webseite nicht abrufbar (HTTP 202).")) as fetch:
            with self.assertRaises(server.APIError) as err:
                server.search_duckduckgo("test")
            self.assertIn("HTTP 202",str(err.exception))
            self.assertEqual(fetch.call_count,1)
        with patch.object(server,'fetch_document',return_value=("<form>challenge</form>","text/html","https://html.duckduckgo.com/html/")):
            with self.assertRaises(server.APIError):
                server.search_duckduckgo("test")

    def test_endpoint_auth_and_no_openai(self):
        httpd=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        token='s'*43
        httpd.config={'token':token,'allowed_origins':[]}
        httpd.search_lock=threading.Lock()
        t=threading.Thread(target=httpd.serve_forever,daemon=True);t.start()
        url='http://127.0.0.1:%s/songchord/api/browser-search'%httpd.server_port
        def post(auth,payload):
            headers={'Content-Type':'application/json'}
            if auth: headers['Authorization']='Bearer '+token
            return urlopen(Request(url,headers=headers,data=json.dumps(payload).encode()))
        try:
            with self.assertRaises(HTTPError) as e:
                post(False,{'query':'test'})
            self.assertEqual(e.exception.code,401)
            with self.assertRaises(HTTPError) as e:
                post(True,{'query':''})
            self.assertEqual(e.exception.code,400)
            with patch.object(server,'search_duckduckgo',return_value=[{'title':'Test','url':'https://example.com/song'}]) as search, patch.object(server,'search_with_ai') as ai:
                with post(True,{'query':'test song chords lyrics'}) as response:
                    self.assertEqual(json.load(response),{'provider':'DuckDuckGo','results':[{'title':'Test','url':'https://example.com/song'}]})
                search.assert_called_once_with('test song chords lyrics')
                ai.assert_not_called()
        finally:
            httpd.shutdown();httpd.server_close();t.join()


if __name__ == '__main__':
    unittest.main()
