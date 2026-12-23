import csv
import json
import tempfile
import unittest
from pathlib import Path

import lab


class LocalTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.files = self.root / 'source'
        (self.files / 'sub').mkdir(parents=True)
        (self.files / 'sub' / 'biner.bin').write_bytes(bytes(range(256)))
        self.snapshot = self.root / 'snapshot'
        self.out = self.root / 'restored'

    def test_http_outage_and_restore(self):
        self.assertEqual(lab.drill()['results'], [200, 'refused', 200, True])

    def test_no_overwrite_or_recursion(self):
        with self.assertRaises(ValueError):
            lab.copy_verified(self.files, self.files / 'backup')
        lab.copy_verified(self.files, self.snapshot)
        with self.assertRaises(FileExistsError):
            lab.copy_verified(self.snapshot, self.files, True)
        lab.copy_verified(self.snapshot, self.out, True)
        self.assertEqual((self.out / 'sub/biner.bin').read_bytes(), bytes(range(256)))

    def test_modified_snapshot_refused_before_write(self):
        lab.copy_verified(self.files, self.snapshot)
        (self.snapshot / 'data/sub/biner.bin').write_bytes(b'changed')
        with self.assertRaisesRegex(ValueError, 'integrity'):
            lab.copy_verified(self.snapshot, self.out, True)
        self.assertFalse(self.out.exists())

    def test_missing_empty_directory_is_detected(self):
        (self.files / 'empty').mkdir()
        self.assertEqual(lab.copy_verified(self.files, self.snapshot), 1)
        (self.snapshot / 'data/empty').rmdir()
        with self.assertRaisesRegex(ValueError, 'integrity'):
            lab.copy_verified(self.snapshot, self.out, True)
        self.assertFalse(self.out.exists())

    def test_monitor_targets_and_ports(self):
        services = json.loads((lab.ROOT / 'monitoring/services.json').read_text())
        targets = {(s['host'], s['port']) for s in services}
        self.assertEqual(targets, {('10.42.70.20', 8080), ('10.42.70.10', 53), ('10.42.70.10', 445)})
        with (lab.ROOT / 'network/switch.csv').open() as f:
            ports = list(csv.DictReader(f))
        self.assertEqual(len({p['port'] for p in ports}), len(ports))
        self.assertEqual({p['connection'] for p in ports if p['vlan']=='70'}, {'DC01','WEB01','MON01'})


if __name__ == '__main__':
    unittest.main()
