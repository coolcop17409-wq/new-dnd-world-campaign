import copy,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from automation import quest_delivery as q

class QuestCacheTests(unittest.TestCase):
    def test_digest_stable_and_changes_detected(self):
        p={"state":{"a":1},"seen_events":["E"]}
        self.assertEqual(q.cache_digest(p),q.cache_digest(dict(reversed(list(p.items())))))
        self.assertNotEqual(q.cache_digest(p),q.cache_digest({**p,"seen_events":["F"]}))
    def test_invalid_cache_falls_back(self):
        with tempfile.TemporaryDirectory() as td,patch.object(q,"ROOT",Path(td)):
            f=Path(td)/q.CACHE_PATH;f.parent.mkdir();f.write_text('{"schema_version":1,"digest":"invalid","payload":{}}')
            self.assertIsNone(q.reusable_cache({}))
    def test_actual_full_incremental_parity(self):
        # Checked-in accepted evidence only; derived cache written to a temp path.
        full=q.evaluate()
        with tempfile.TemporaryDirectory() as td,patch.object(q,"CACHE_PATH",Path(td)/"cache.json"):
            cached=q.evaluate(write_cache=True)
            inc=q.evaluate(use_cache=True)
            self.assertEqual(q.cache_digest(full),q.cache_digest(cached))
            self.assertEqual(q.cache_digest(full),q.cache_digest(inc))
            self.assertIsNotNone(q.reusable_cache(full[0]))
