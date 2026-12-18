import tempfile
import unittest
from datetime import date
from pathlib import Path
from render import cutoff, render


class Migration(unittest.TestCase):
    def test_calendar_months(self):
        for start, expected in [
            ("2026-12-17", "2027-02-18T00:00:00+01:00"),
            ("2027-01-31", "2027-04-01T00:00:00+02:00"),
            ("2027-12-31", "2028-03-01T00:00:00+01:00"),
        ]:
            self.assertEqual(cutoff(date.fromisoformat(start)).isoformat(), expected)

    def test_export_is_static_and_limited_to_the_transition(self):
        with tempfile.TemporaryDirectory() as root:
            src = Path(root)
            output = src / 'out'
            for lang in ('de', 'en', 'fr', 'es', 'it'):
                d = src / lang
                d.mkdir()
                (d / 'main.js').write_text('arsnova-export-until')
                (d / 'index.csr.html').write_text(f'<head><base href="/{lang}/"></head>')
                (d / 'safety-worker.js').write_text('unregister')
                (d / 'ngsw-worker.js').write_text('register')
            render(date(2026, 12, 17), src, output)
            conf = (output / 'site.conf').read_text()
            self.assertIn('2027-02-17', conf)
            self.assertNotIn('2027-02-18', conf)
            self.assertIn('auth_basic_user_file', conf)
            self.assertEqual(conf.count('listen 443 ssl http2;'), 2)
            self.assertEqual(conf.count('listen [::]:443 ssl http2;'), 2)
            self.assertNotIn('http2 on;', conf)
            legacy = conf.split('root /var/www/arsnova-export;')[1]
            self.assertNotIn('proxy_pass', legacy)
            self.assertNotIn('$request_uri', legacy)
            for d in (output / 'export').iterdir():
                self.assertIn('2027-02-18T00:00:00+01:00', (d / 'export.html').read_text())
                self.assertFalse((d / 'ngsw-worker.js').exists())
                self.assertTrue((d / 'safety-worker.js').exists())
            (src / 'de/main.js').write_text('outdated')
            with self.assertRaises(ValueError):
                render(date(2026, 12, 17), src, output)
