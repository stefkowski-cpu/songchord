import importlib.util
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import json

spec = importlib.util.spec_from_file_location('server', Path(__file__).resolve().parents[1] / 'nas' / 'server.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)

class Tests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db = server.Library(Path(self.temp.name) / "test.sqlite3")
    def tearDown(self):
        self.temp.cleanup()
    def test_revision_and_image(self):
        old = self.db.get()
        p = dict(old, songs=[{"id":"test","title":"Test","sections":[],"image":"data:image/jpeg;base64,QQ=="}])
        self.assertEqual(self.db.commit(p)["version"],1)
        self.assertEqual(self.db.get()["songs"],p["songs"])
        with self.assertRaises(server.APIError) as e:
            self.db.commit(p)
        self.assertEqual(e.exception.status,409)
        self.assertEqual(self.db.get()["songs"],p["songs"])
        with self.db.connect() as c:
            self.assertEqual(c.execute("select count(*) from history").fetchone()[0],1)
    def test_reject_unsafe_id(self):
        with self.assertRaises(server.APIError):
            self.db.commit(dict(self.db.get(),songs=[{"title":"Test","id":"x');evil()","sections":[]}]))
    def test_private_url_rejected(self):
        for url in ('http://127.0.0.1/','http://[::1]/','http://192.168.1.1/','http://169.254.169.254/','file:///etc/passwd','http://example.com:1234/'):
            with self.subTest(url=url), self.assertRaises(server.APIError):
                server.public_target(url)
    def test_pre_alignment(self):
        lines,title=server.page_lines('<html><title>Test</title><nav>Menu</nav><pre>Am    F\nTest song\n\nG\nMore</pre><footer>footer</footer></html>','text/html')
        self.assertEqual(lines,['Am    F','Test song','','G','More'])
    def test_ai_line_selection(self):
        class FakeResponse:
            def __init__(self, value):
                self.value = value
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False
            def read(self, _):
                return json.dumps({"status":"completed","output":[{"type":"message","content":[{"type":"output_text","text":json.dumps(self.value)}]}]}).encode()
        meta = {"title":"Own test song","artist":"Test","key":"Am","capo":2,"ranges":[{"start":2,"end":4}]}
        with patch.object(server.urllib.request, "urlopen", return_value=FakeResponse(meta)):
            result = server.extract_with_ai(["Menu","Am    F","Advertisement","Own test lyrics","Footer"],"Test",{"openai_api_key":"fake"})
            self.assertEqual(result["text"],"Am    F\nOwn test lyrics")
            self.assertEqual(result["capo"],2)
        meta["ranges"] = [{"start":1,"end":99}]
        with patch.object(server.urllib.request, "urlopen", return_value=FakeResponse(meta)):
            with self.assertRaises(server.APIError):
                server.extract_with_ai(["test"],"Test",{"openai_api_key":"fake"})
    def test_search_citations_only(self):
        class FakeResponse:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def read(self, _):
                return json.dumps({"status":"completed","output":[
                    {"type":"web_search_call","action":{"type":"search"}},
                    {"type":"message","content":[{"type":"output_text","text":"Untrusted free text https://fake.example/",
                    "annotations":[
                        {"type":"url_citation","url":"https://songs.example/chords#top","title":"Test song chords"},
                        {"type":"url_citation","url":"https://songs.example/chords","title":"duplicate"},
                        {"type":"url_citation","url":"http://127.0.0.1/","title":"private"},
                        {"type":"url_citation","url":"javascript:alert(1)","title":"bad"},
                        {"type":"url_citation","url":"https://other.example/song","title":"Another version"}
                    ]}]}]}).encode()
        with patch.object(server.urllib.request, "urlopen", return_value=FakeResponse()) as call:
            results = server.search_with_ai("Test", "Artist", {"openai_api_key":"fake"})
            self.assertEqual([r["url"] for r in results], ["https://songs.example/chords","https://other.example/song"])
            payload = json.loads(call.call_args.args[0].data)
            self.assertEqual(payload["tools"], [{"type":"web_search"}])
            self.assertFalse(payload["store"])
            self.assertEqual(payload["max_tool_calls"],2)
        with self.assertRaises(server.APIError):
            server.search_with_ai("", "", {"openai_api_key":"fake"})

    def test_image_metadata_and_dimensions(self):
        html = """<html><meta property="og:image" content="/logo.png"><meta name="twitter:image" content="/artist-cover.jpg"><script type="application/ld+json">{"@type":"MusicRecording","image":{"url":"https://img.example/album.png"}}</script></html>"""
        self.assertEqual(server.image_candidates(html,"text/html","https://song.example/path"),[
            "https://img.example/album.png","https://song.example/artist-cover.jpg"])
        png = b"\x89PNG\r\n\x1a\n" + (13).to_bytes(4,"big") + b"IHDR" + (192).to_bytes(4,"big") * 2
        self.assertEqual(server.image_dimensions(png,"image/png"),(192,192))
        self.assertEqual(server.image_dimensions(b"<svg>","image/png"),(0,0))
        with patch.object(server, "fetch_resource", return_value=(png,"image/png",None,"https://img.example/album.png")) as fetch:
            data = server.choose_song_image(html,"text/html","https://song.example/path",[])
            self.assertTrue(data["image"].startswith("data:image/png;base64,"))
            self.assertEqual(data["imageSource"],"https://song.example/path")
            self.assertEqual(fetch.call_args.args[0],"https://img.example/album.png")
        with patch.object(server, "fetch_resource", return_value=(b"<html>","image/png",None,"https://img.example/album.png")):
            self.assertEqual(server.choose_song_image(html,"text/html","https://song.example/path",[]),{})

    def test_catalog_exact_artist_title_only(self):
        identifier = "76df3287-6cda-33eb-8e9a-044b5e15ffdd"
        response = {"recordings":[{"title":"Test Song","artist-credit":[{"name":"Other"}],"releases":[{"id":identifier}]},
                     {"title":"Test Song","artist-credit":[{"name":"Correct Artist"}],"releases":[{"id":identifier,"status":"Official"}]}]}
        with patch.object(server,"fetch_resource",return_value=(json.dumps(response).encode(),"application/json",None,"https://musicbrainz.org")):
            with patch.object(server,"load_song_image",return_value={"image":"data:image/jpeg;base64,AA==","imageSource":"https://musicbrainz.org/release/"+identifier}) as load:
                self.assertEqual(server.catalog_cover("Test Song","Wrong Artist",server.time.monotonic()+10),{})
                load.assert_not_called()
                self.assertIn("image",server.catalog_cover("Test Song","Correct Artist",server.time.monotonic()+10))
                self.assertIn("/front-250", load.call_args.args[0])

    def test_search_endpoint_auth(self):
        httpd=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        token='s'*43
        origin='https://stefkowski-cpu.github.io'
        httpd.config={'token':token,'allowed_origins':[origin],'openai_api_key':'fake'}
        httpd.library=self.db
        httpd.search_lock=threading.Lock()
        httpd.last_search=0
        t=threading.Thread(target=httpd.serve_forever,daemon=True);t.start()
        url='http://127.0.0.1:%s/songchord/api/search'%httpd.server_port
        def post(headers):
            return urlopen(Request(url,headers=dict(headers,**{'Content-Type':'application/json','Origin':origin}),data=b'{"title":"Test","artist":"Artist"}'))
        try:
            with self.assertRaises(HTTPError) as err: post({})
            self.assertEqual(err.exception.code,401)
            with patch.object(server,"search_with_ai",return_value=[{"title":"Test","url":"https://song.example/"}]) as search:
                with post({'Authorization':'Bearer '+token}) as response:
                    self.assertEqual(json.load(response)["results"][0]["title"],"Test")
                with self.assertRaises(HTTPError) as err:
                    post({'Authorization':'Bearer '+token})
                self.assertEqual(err.exception.code,429)
                search.assert_called_once()
        finally:
            httpd.shutdown();httpd.server_close();t.join()

    def test_preview_endpoint_auth(self):
        httpd=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        token='q'*43
        httpd.config={'token':token,'allowed_origins':[]}
        httpd.library=self.db
        httpd.search_lock=threading.Lock()
        t=threading.Thread(target=httpd.serve_forever,daemon=True);t.start()
        url='http://127.0.0.1:%s/songchord/api/preview'%httpd.server_port
        def post(auth, payload):
            return urlopen(Request(url,headers={'Authorization':auth,'Content-Type':'application/json'},data=json.dumps(payload).encode()))
        try:
            with self.assertRaises(HTTPError) as err: post('',{'urls':['https://song.example/song']})
            self.assertEqual(err.exception.code,401)
            with self.assertRaises(HTTPError) as err: post('Bearer '+token,{'urls':[]})
            self.assertEqual(err.exception.code,400)
            with patch.object(server,"preview_sources",return_value=[{"url":"https://song.example/song","status":"ready"}]):
                with post('Bearer '+token,{'urls':['https://song.example/song']}) as res:
                    self.assertEqual(json.load(res)["previews"][0]["status"],"ready")
        finally:
            httpd.shutdown();httpd.server_close();t.join()

    def test_preview_keeps_all_results_and_limits_excerpt(self):
        def fetch(url, budget=8):
            if "blocked" in url:
                raise server.APIError(422,"blocked")
            if "unclear" in url:
                return "<title>Other result</title><p>No chords</p>", "text/html", url
            return ("<title>Actual title - Own artist</title><pre>[Verse]\nAm F\n"
                    "We walk a little way through the garden at night\nG C\n"
                    "Our lanterns are glowing\n[Chorus]\nAdvertisement</pre>", "text/html", url)
        urls=["https://blocked.example/song","https://good.example/song","https://unclear.example/song"]
        with patch.object(server,"fetch_document",side_effect=fetch) as call:
            previews=server.preview_sources(urls+["http://127.0.0.1/","javascript:alert(1)"])
            self.assertEqual(call.call_count,3)
        self.assertEqual([p["url"] for p in previews],urls)
        self.assertEqual([p["status"] for p in previews],["unavailable","ready","unclear"])
        self.assertEqual(previews[1]["heading"],"Actual title - Own artist")
        self.assertEqual(previews[1]["chords"],["Am","C","F","G"])
        self.assertEqual(previews[1]["sections"],["Verse","Chorus"])
        self.assertEqual(len(previews[1]["excerpt"].split()),8)
        self.assertNotIn("lines",previews[1])

    def test_auto_import_compares_and_skips_ads(self):
        class FakeResponse:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def read(self, _):
                return json.dumps({"status":"completed","output":[{"type":"message","content":[
                    {"type":"output_text","text":json.dumps(meta)}]}]}).encode()
        # Entirely original test song with two arrangements, ad and comments.
        fixtures = {
            "https://first.example/song":"<title>Test Song - Own Artist</title><pre>C\nWe walk in the garden\nF\nWe watch the moon rise</pre>",
            "https://second.example/song":"<title>Test Song - Own Artist</title><pre>[Verse 1]\n  Am      F\nWe walk in the garden\nAdvertisement\n   G        C\nWe watch the moon rise\n[Chorus]\n[G]Our path is bright\n[F]Our hands are warm\nRate this tab</pre>",
            "https://third.example/song":"<title>Test Song - Own Artist</title><p>We walk in the garden</p>"
        }
        def fetch(url, budget=9):
            if url not in fixtures:
                raise server.APIError(422,"blocked")
            return fixtures[url], "text/html", url
        meta = {"source_index":1,"title":"Test Song","artist":"Own Artist","key":"Am","capo":2,
                "ranges":[{"start":1,"end":3},{"start":5,"end":10}]}
        with patch.object(server,"fetch_document",side_effect=fetch), patch.object(server.urllib.request,"urlopen",return_value=FakeResponse()) as call, patch.object(server,"choose_song_image",return_value={"image":"data:image/jpeg;base64,AA=="}):
            result = server.auto_import("Test Song","Own Artist",["https://blocked.example/song",*fixtures],{"openai_api_key":"fake"})
            self.assertEqual(result["sourceUrl"],"https://second.example/song")
            self.assertEqual(result["sourcesChecked"],2)
            self.assertEqual(result["text"],"[Verse 1]\n  Am      F\nWe walk in the garden\n   G        C\nWe watch the moon rise\n[Chorus]\n[G]Our path is bright\n[F]Our hands are warm")
            self.assertEqual(result["capo"],2)
            self.assertIn("image",result)
            source_input = json.loads(json.loads(call.call_args.args[0].data)["input"])
            self.assertEqual(len(source_input["sources"]),2)
            resolved = server.auto_import("own artist tset song","",list(fixtures),{"openai_api_key":"fake"},free_query=True)
            self.assertEqual(resolved["title"],"Test Song")
            self.assertEqual(resolved["artist"],"Own Artist")
            self.assertEqual(resolved["sourceUrl"],"https://second.example/song")
            query_input = json.loads(json.loads(call.call_args.args[0].data)["input"])
            self.assertEqual(query_input["requested_query"],"own artist tset song")
            meta["artist"]="Wrong Artist"
            with self.assertRaises(server.APIError) as err:
                server.auto_import("Test Song","Own Artist",list(fixtures),{"openai_api_key":"fake"})
            self.assertEqual(err.exception.status,422)
            meta["artist"]="Own Artist"
            meta["ranges"]=[{"start":1,"end":99}]
            with self.assertRaises(server.APIError):
                server.auto_import("Test Song","Own Artist",list(fixtures),{"openai_api_key":"fake"})

    def test_auto_import_endpoint(self):
        httpd=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        token='a'*32
        httpd.config={'token':token,'allowed_origins':[],'openai_api_key':'fake'}
        httpd.library=self.db
        httpd.import_lock=threading.Lock()
        httpd.last_import=0
        t=threading.Thread(target=httpd.serve_forever,daemon=True);t.start()
        url='http://127.0.0.1:%s/songchord/api/auto-import'%httpd.server_port
        def post(auth):
            return urlopen(Request(url,headers={'Content-Type':'application/json','Authorization':auth},
                data=b'{"title":"Test","artist":"Test Artist","urls":["https://song.example/song"]}'))
        try:
            with self.assertRaises(HTTPError) as err: post('')
            self.assertEqual(err.exception.code,401)
            with patch.object(server,"auto_import",return_value={"text":"Test","sourceUrl":"https://song.example/song"}) as imported:
                with post('Bearer '+token) as response:
                    self.assertEqual(json.load(response)["sourceUrl"],"https://song.example/song")
                imported.assert_called_once()
                self.assertEqual(self.db.get()["songs"],[])
        finally:
            httpd.shutdown();httpd.server_close();t.join()

    def test_family_code(self):
        pairing = server.DevicePairing(self.db)
        def status(call, value):
            with self.assertRaises(server.APIError) as err:
                call(value)
            return err.exception.status
        self.assertEqual(status(pairing.redeem, "Sonne 42"), 409)
        for bad in ("abc", "x" * 33, "111111", "123456", "      ", None, 5):
            self.assertEqual(status(pairing.set_code, bad), 400)
        pairing.set_code("Sonne 42")
        self.assertNotIn("sonne", self.db.get_setting("family_code"))
        for good in ("Sonne 42", " sonne  42 ", "Sonne 42"):
            pairing.redeem(good)
        server.DevicePairing(self.db).redeem("sonne 42")  # survives a restart
        pairing.set_code("Garten77")
        for _ in range(pairing.MAX_FAILURES):
            self.assertEqual(status(pairing.redeem, "Sonne 42"), 400)
        self.assertEqual(status(pairing.redeem, "Garten77"), 429)
        with patch.object(server.time, "monotonic", return_value=server.time.monotonic() + pairing.WINDOW + 1):
            pairing.redeem("Garten77")

    def test_pairing_http(self):
        httpd=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        token='b'*43
        origin='https://stefkowski-cpu.github.io'
        httpd.config={'token':token,'allowed_origins':[origin]}
        httpd.library=self.db
        httpd.pairing=server.DevicePairing(self.db)
        t=threading.Thread(target=httpd.serve_forever,daemon=True);t.start()
        base='http://127.0.0.1:%s/songchord/api/'%httpd.server_port
        def post(path, payload, headers=None):
            h={'Origin':origin,'Content-Type':'application/json'}
            h.update(headers or {})
            return urlopen(Request(base+path,headers=h,data=json.dumps(payload).encode()))
        try:
            with self.assertRaises(HTTPError) as err:
                post('pair/code',{'code':'Sonne 42'})
            self.assertEqual(err.exception.code,401)
            code='Sonne 42'
            with post('pair/code',{'code':code}, {'Authorization':'Bearer '+token}) as r:
                self.assertEqual(json.load(r),{'ok':True})
                self.assertEqual(r.headers['Cache-Control'],'no-store')
            with self.assertRaises(HTTPError) as err:
                post('pair/redeem',{'code':code},{'Origin':'https://evil.example'})
            self.assertEqual(err.exception.code,403)
            with post('pair/redeem',{'code':code}) as r:
                self.assertEqual(json.load(r),{'token':token})
                self.assertEqual(r.headers['Cache-Control'],'no-store')
            with self.assertRaises(HTTPError) as err:
                post('pair/redeem',{'code':'falsch'})
            self.assertEqual(err.exception.code,400)
        finally:
            httpd.shutdown();httpd.server_close();t.join()

    def test_http_and_auth(self):
        httpd=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        token='a'*32
        httpd.config={'token':token,'allowed_origins':['https://stefkowski-cpu.github.io']}
        httpd.library=self.db
        t=threading.Thread(target=httpd.serve_forever,daemon=True);t.start()
        base='http://127.0.0.1:%s/songchord/'%httpd.server_port
        try:
            with self.assertRaises(HTTPError) as err: urlopen(base+'api/library')
            self.assertEqual(err.exception.code,401)
            headers={'Authorization':'Bearer '+token,'Origin':'https://stefkowski-cpu.github.io'}
            with urlopen(Request(base+'api/library',headers=headers)) as r:
                self.assertEqual(r.headers['Cache-Control'],'no-store')
                self.assertEqual(r.headers['Access-Control-Allow-Origin'],headers['Origin'])
                data=json.load(r)
            data['songs']=[{'id':'one','title':'Song','sections':[]}]
            with urlopen(Request(base+'api/library',headers=dict(headers,**{'Content-Type':'application/json'}),data=json.dumps(data).encode())) as r:
                self.assertEqual(json.load(r)['version'],1)
            with self.assertRaises(HTTPError) as err: urlopen(Request(base+'api/library',headers=dict(headers,Origin='https://evil.example')))
            self.assertEqual(err.exception.code,403)
            with self.assertRaises(HTTPError) as err: urlopen(base+'nas/config.example.json')
            self.assertEqual(err.exception.code,404)
        finally:
            httpd.shutdown();httpd.server_close();t.join()

if __name__ == '__main__': unittest.main()
