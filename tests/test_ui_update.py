"""Verify frontend-only deployment never rewrites server or credentials."""
import contextlib
import hashlib
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('update_ui', Path(__file__).resolve().parents[1] / 'nas' / 'update-ui.py')
ui = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ui)


class UITests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.data = Path(self.temp.name)
        self.app = self.data / 'app'
        (self.app / 'nas').mkdir(parents=True)
        self.original = {'index.html': b'old page', 'sw.js': b'old sw',
                         'songchord-nas.js': b'unchanged client', 'nas/server.py': b'unchanged server'}
        self.new = dict(self.original, **{'index.html': b'new page', 'sw.js': b'new sw'})
        for name, value in self.original.items():
            (self.app / name).write_bytes(value)
        self.config = self.data / 'config.https.json'
        self.config.write_bytes(b'private config')
        self.db = self.data / 'songchord.sqlite3'
        self.db.write_bytes(b'private database')
        sha = lambda data: hashlib.sha256(data).hexdigest()
        self.manifest = {name: {'sha256': sha(self.new[name]), 'previous': [sha(value)]} for name,value in self.original.items()}

    def tearDown(self):
        self.temp.cleanup()

    def run_update(self, simulate=None):
        def fetch(base, name, limit):
            if name == 'nas/deploy-manifest.json':
                return json.dumps(self.manifest).encode()
            return self.new[name]
        with patch.object(ui,'DATA',self.data), patch.object(ui,'APP',self.app), \
                patch.object(ui,'download',side_effect=fetch), patch.object(sys,'argv',['update-ui.py','a'*40]), contextlib.redirect_stdout(io.StringIO()):
            if simulate:
                with patch.object(ui,'atomic_write',side_effect=simulate):
                    ui.main()
            else:
                ui.main()

    def test_only_ui_replaced(self):
        self.run_update()
        for name, value in self.new.items():
            self.assertEqual((self.app/name).read_bytes(),value)
        self.assertEqual(self.config.read_bytes(),b'private config')
        self.assertEqual(self.db.read_bytes(),b'private database')
        backups=list(self.data.glob('ui-backup-*'))
        self.assertEqual(len(backups),1)
        self.assertEqual({p.name for p in backups[0].iterdir()},{'index.html','sw.js'})

    def test_previous_preview_client_preserved(self):
        older_client=b'previous preview client'
        older_server=b'previous preview server'
        (self.app/'songchord-nas.js').write_bytes(older_client)
        (self.app/'nas/server.py').write_bytes(older_server)
        fingerprints=(hashlib.sha256(older_client).hexdigest(),hashlib.sha256(older_server).hexdigest())
        with patch.object(ui,'COMPATIBLE_PREVIEW',fingerprints):
            self.run_update()
        self.assertEqual((self.app/'index.html').read_bytes(),b'new page')
        self.assertEqual((self.app/'sw.js').read_bytes(),b'new sw')
        self.assertEqual((self.app/'songchord-nas.js').read_bytes(),older_client)
        self.assertEqual((self.app/'nas/server.py').read_bytes(),older_server)

    def test_current_server_with_known_older_client_preserved(self):
        older_client=b'known compatible search client'
        (self.app/'songchord-nas.js').write_bytes(older_client)
        fingerprint=hashlib.sha256(older_client).hexdigest()
        with patch.object(ui,'COMPATIBLE_CURRENT_SERVER_CLIENTS',(fingerprint,)):
            self.run_update()
        self.assertEqual((self.app/'index.html').read_bytes(),b'new page')
        self.assertEqual((self.app/'sw.js').read_bytes(),b'new sw')
        self.assertEqual((self.app/'songchord-nas.js').read_bytes(),older_client)
        self.assertEqual((self.app/'nas/server.py').read_bytes(),self.original['nas/server.py'])

    def test_mismatch_aborts_before_modifications(self):
        (self.app/'nas/server.py').write_bytes(b'different release')
        with self.assertRaises(SystemExit):
            self.run_update()
        self.assertEqual((self.app/'index.html').read_bytes(),b'old page')
        self.assertEqual((self.app/'sw.js').read_bytes(),b'old sw')
        self.assertEqual((self.app/'nas/server.py').read_bytes(),b'different release')

    def test_rollback_on_write_error(self):
        original_write=ui.atomic_write
        def fail_second(path, data, mode):
            if path.name=='sw.js' and data==b'new sw':
                raise OSError('simulated failure')
            original_write(path,data,mode)
        with self.assertRaises(SystemExit):
            self.run_update(fail_second)
        for name,value in self.original.items():
            self.assertEqual((self.app/name).read_bytes(),value)


if __name__ == '__main__':
    unittest.main()
