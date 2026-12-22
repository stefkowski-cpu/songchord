"""Deployment only touches verified UI/manifest/icon files, without changing metadata."""
import contextlib
import hashlib
import importlib.util
import io
import json
import os
import stat
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('update_combined_ui',Path(__file__).resolve().parents[1]/'nas'/'update-combined-ui.py')
ui = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ui)

class CombinedUITests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.data=Path(self.temp.name)
        self.app=self.data/'app'
        (self.app/'nas').mkdir(parents=True)
        self.original={n:('old:'+n).encode() for n in ui.UI+ui.ICONS+ui.UNCHANGED}
        self.new={n:('new:'+n).encode() for n in ui.UI+ui.ICONS}
        self.new.update({n:self.original[n] for n in ui.UNCHANGED})
        for i,(name,content) in enumerate(self.original.items()):
            path=self.app/name
            path.write_bytes(content)
            path.chmod(0o640 if i%2 else 0o644)
        self.meta={n:ui.metadata(self.app/n) for n in self.original}
        self.config=self.data/'config.https.json';self.config.write_bytes(b'private')
        self.db=self.data/'songchord.sqlite3';self.db.write_bytes(b'database')
        hashdata=ui.digest
        self.manifest={n:{'sha256':hashdata(self.new[n])} for n in ui.UI+ui.UNCHANGED}
        self.old_icons={n:hashdata(self.original[n]) for n in ui.ICONS}
        self.new_icons={n:hashdata(self.new[n]) for n in ui.ICONS}
        self.known={tuple(hashdata(self.original[n]) for n in ui.UI):'V37'}
    def tearDown(self):
        self.temp.cleanup()
    def deploy(self, bad=None, replace=None):
        def fetch(base,name,limit):
            if name=='nas/deploy-manifest.json':return json.dumps(self.manifest).encode()
            if name==bad:return b'corrupt'
            return self.new[name]
        buf=io.StringIO()
        with patch.object(ui,'DATA',self.data),patch.object(ui,'APP',self.app),                 patch.object(ui,'KNOWN_UI',self.known),patch.object(ui,'ICON_OLD',self.old_icons),                 patch.object(ui,'ICON_NEW',self.new_icons),patch.object(ui,'download',side_effect=fetch),                 contextlib.redirect_stdout(buf):
            if replace:
                with patch.object(ui.os,'replace',side_effect=replace):ui.deploy('fake')
            else:ui.deploy('fake')
        return buf.getvalue()
    def assert_original(self):
        for n,b in self.original.items():
            self.assertEqual((self.app/n).read_bytes(),b)
            self.assertEqual(ui.metadata(self.app/n),self.meta[n])
    def test_update_preserves_permissions_and_ownership(self):
        output=self.deploy()
        for n,b in self.new.items():
            self.assertEqual((self.app/n).read_bytes(),b)
            self.assertEqual(ui.metadata(self.app/n),self.meta[n])
        self.assertIn('Schritt 1 Oberflaeche verifiziert',output)
        self.assertLess(output.index('Schritt 1 Oberflaeche verifiziert'),output.index('Installiert und geprueft: manifest.json'))
        self.assertEqual(self.config.read_bytes(),b'private')
        self.assertEqual(self.db.read_bytes(),b'database')
        backup=list(self.data.glob('songchord-v39-backup-*'))
        self.assertEqual(len(backup),1)
        self.assertEqual({p.name for p in backup[0].iterdir()},set(ui.UI+ui.ICONS+('file-metadata.json',)))
        self.assertIn('bereits aktuell',self.deploy())
    def test_bad_icon_hash_blocks_every_change(self):
        with self.assertRaisesRegex(RuntimeError,'SHA-256'):
            self.deploy(bad='icon-512.png')
        self.assert_original()
    def test_unknown_backend_blocks(self):
        (self.app/'nas/server.py').write_bytes(b'unknown')
        with self.assertRaisesRegex(RuntimeError,'Backend'):
            self.deploy()
        self.assertEqual((self.app/'index.html').read_bytes(),self.original['index.html'])
    def test_unknown_ui_blocks(self):
        (self.app/'index.html').write_bytes(b'unknown')
        with self.assertRaisesRegex(RuntimeError,'UI-Stand'):
            self.deploy()
        self.assertEqual((self.app/'sw.js').read_bytes(),self.original['sw.js'])
        self.assertEqual((self.app/'icon-192.png').read_bytes(),self.original['icon-192.png'])
    def test_unknown_icon_blocks(self):
        (self.app/'icon-512.png').write_bytes(b'unknown')
        with self.assertRaisesRegex(RuntimeError,'Icon-/Manifest-Stand'):
            self.deploy()
        self.assertEqual((self.app/'index.html').read_bytes(),self.original['index.html'])
    def test_icon_missing_gets_png_metadata(self):
        (self.app/'icon.svg').unlink()
        self.deploy()
        self.assertEqual(ui.metadata(self.app/'icon.svg'),self.meta['icon-192.png'])
        self.assertEqual((self.app/'icon.svg').read_bytes(),self.new['icon.svg'])
    def test_rollback_after_second_phase_failure(self):
        replace=os.replace;fail_once=[True]
        def fail(src,dst):
            if Path(dst).name=='icon-192.png' and fail_once[0]:
                fail_once[0]=False
                raise OSError('simulated replacement failure')
            return replace(src,dst)
        with self.assertRaisesRegex(RuntimeError,'simulated'):
            self.deploy(replace=fail)
        self.assert_original()
        self.assertEqual(self.config.read_bytes(),b'private')
        self.assertEqual(self.db.read_bytes(),b'database')
    def test_rollback_removes_new_svg(self):
        (self.app/'icon.svg').unlink()
        replace=os.replace;fail_once=[True]
        def fail(src,dst):
            if Path(dst).name=='icon-512.png' and fail_once[0]:
                fail_once[0]=False
                raise OSError('simulated replacement failure')
            return replace(src,dst)
        with self.assertRaisesRegex(RuntimeError,'simulated'):
            self.deploy(replace=fail)
        self.assertFalse((self.app/'icon.svg').exists())
        self.assertEqual((self.app/'index.html').read_bytes(),self.original['index.html'])
