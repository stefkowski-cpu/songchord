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
        meta = {"title":"Own test song","artist":"Test","key":"Am","capo":2,"ranges":[{"start":2,"end":3}]}
        with patch.object(server.urllib.request, "urlopen", return_value=FakeResponse(meta)):
            result = server.extract_with_ai(["Menu","Am    F","Own test lyrics","Footer"],"Test",{"openai_api_key":"fake"})
            self.assertEqual(result["text"],"Am    F\nOwn test lyrics")
            self.assertEqual(result["capo"],2)
        meta["ranges"] = [{"start":1,"end":99}]
        with patch.object(server.urllib.request, "urlopen", return_value=FakeResponse(meta)):
            with self.assertRaises(server.APIError):
                server.extract_with_ai(["test"],"Test",{"openai_api_key":"fake"})
    def test_pairing_one_time_ttl_limit_and_replacement(self):
        pairing = server.DevicePairing()
        issued = pairing.issue()
        self.assertRegex(issued["code"], r"^[0-9]{6}$")
        self.assertEqual(issued["expiresIn"], 300)
        pairing.redeem(issued["code"])
        with self.assertRaises(server.APIError) as err:
            pairing.redeem(issued["code"])
        self.assertEqual(err.exception.status,410)
        issued = pairing.issue()
        wrong = "123456" if issued["code"] != "123456" else "654321"
        for attempt in range(5):
            with self.assertRaises(server.APIError) as err:
                pairing.redeem(wrong)
            self.assertEqual(err.exception.status,429 if attempt == 4 else 400)
        with self.assertRaises(server.APIError):
            pairing.redeem(issued["code"])
        issued = pairing.issue()
        with patch.object(server.time, "monotonic", return_value=pairing.expires):
            with self.assertRaises(server.APIError) as err:
                pairing.redeem(issued["code"])
            self.assertEqual(err.exception.status,410)
        with patch.object(server.secrets, "randbelow", side_effect=[123456, 654321]):
            first, second = pairing.issue(), pairing.issue()
        with self.assertRaises(server.APIError):
            pairing.redeem(first["code"])
        pairing.redeem(second["code"])

    def test_pairing_http(self):
        httpd=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        token='b'*43
        origin='https://stefkowski-cpu.github.io'
        httpd.config={'token':token,'allowed_origins':[origin]}
        httpd.library=self.db
        httpd.pairing=server.DevicePairing()
        t=threading.Thread(target=httpd.serve_forever,daemon=True);t.start()
        base='http://127.0.0.1:%s/songchord/api/'%httpd.server_port
        def post(path, payload, headers=None):
            h={'Origin':origin,'Content-Type':'application/json'}
            h.update(headers or {})
            return urlopen(Request(base+path,headers=h,data=json.dumps(payload).encode()))
        try:
            with self.assertRaises(HTTPError) as err:
                post('pair/create',{})
            self.assertEqual(err.exception.code,401)
            with post('pair/create',{}, {'Authorization':'Bearer '+token}) as r:
                code=json.load(r)['code']
                self.assertEqual(r.headers['Cache-Control'],'no-store')
            with self.assertRaises(HTTPError) as err:
                post('pair/redeem',{'code':code},{'Origin':'https://evil.example'})
            self.assertEqual(err.exception.code,403)
            with post('pair/redeem',{'code':code}) as r:
                self.assertEqual(json.load(r),{'token':token})
                self.assertEqual(r.headers['Cache-Control'],'no-store')
            with self.assertRaises(HTTPError) as err:
                post('pair/redeem',{'code':code})
            self.assertEqual(err.exception.code,410)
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
