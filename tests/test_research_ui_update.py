import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('updater', Path(__file__).parents[1] / 'nas/update-research-ui.py')
up = importlib.util.module_from_spec(spec)
spec.loader.exec_module(up)


class ResearchUpdate(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        data = Path(self.temp.name)
        app = data / 'app'
        app.mkdir()
        (app / 'nas').mkdir()
        self.old = {n: (n + '-old').encode() for n in up.FILES}
        self.new = {n: (n + '-new').encode() for n in up.FILES}
        fixed = {n: n.encode() for n in up.UNCHANGED}
        for n, b in {**self.old, **fixed}.items():
            (app / n).write_bytes(b)
            (app / n).chmod(0o640)
        self.manifest = {n: {'sha256': up.digest(b)} for n, b in {**self.new, **fixed}.items()}
        self.app = app
        self.patch = patch.multiple(up, DATA=data, APP=app, BASE={n: up.digest(b) for n,b in self.old.items()},
                                   TARGET={n: up.digest(b) for n,b in self.new.items()},
                                   UNCHANGED={n: up.digest(b) for n,b in fixed.items()},
                                   download=lambda _, n: json.dumps(self.manifest).encode() if n.endswith('json') else self.new[n])
        self.patch.start()
        self.addCleanup(self.patch.stop)

    def test_install_idempotence_and_mode(self):
        up.deploy('a'*40)
        up.deploy('a'*40)
        for n,b in self.new.items():
            self.assertEqual((self.app/n).read_bytes(), b)
            self.assertEqual((self.app/n).stat().st_mode & 0o777, 0o640)
        self.assertEqual(len(list(self.app.parent.glob('v86-ui-backup-*'))), 1)

    def test_unknown_stand_fails_closed(self):
        (self.app/'index.html').write_bytes(b'unknown')
        with self.assertRaises(RuntimeError):
            up.deploy('a'*40)
        self.assertEqual((self.app/'index.html').read_bytes(), b'unknown')
        self.assertEqual((self.app/'sw.js').read_bytes(), self.old['sw.js'])

    def test_rollback_on_second_replace_failure(self):
        real = os.replace
        def flaky(a,b):
            if Path(b).name == 'sw.js':
                raise OSError('simulated failure')
            return real(a,b)
        with patch.object(up.os,'replace',side_effect=flaky), self.assertRaises(OSError):
            up.deploy('a'*40)
        for n,b in self.old.items():
            self.assertEqual((self.app/n).read_bytes(), b)


if __name__ == '__main__':
    unittest.main()
