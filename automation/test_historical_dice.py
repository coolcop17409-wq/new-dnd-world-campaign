import copy
import json
import unittest
from pathlib import Path
from automation.rng_gate import HISTORICAL_TRANSCRIPTS, validate_rng, VOID_IDS

ROOT = Path(__file__).resolve().parents[1]

class HistoricalDiceTests(unittest.TestCase):
    def setUp(self):
        self.rows = json.loads(HISTORICAL_TRANSCRIPTS.read_text())
        self.policy = {'version': 1}

    def test_only_eight_reviewed_originals_and_all_batches_preserved(self):
        self.assertEqual(len(self.rows), 8)
        seen = set()
        for row in self.rows:
            raw = (ROOT/row['path']).read_text(); entry = json.loads(raw)
            before = copy.deepcopy(entry)
            validate_rng(entry, row['path'], raw, self.policy, seen)
            self.assertEqual(entry, before)
            self.assertFalse(row['execution_authenticated'])
        self.assertEqual(len(seen), sum(len(r['batch_ids']) for r in self.rows))

    def test_modified_bytes_path_or_faces_refused(self):
        for row in self.rows:
            raw = (ROOT/row['path']).read_text(); entry = json.loads(raw)
            for path, text in ((row['path'], raw+' '), (row['path']+'x', raw)):
                with self.assertRaises(ValueError):
                    validate_rng(entry, path, text, self.policy, set())
            entry['rng_evidence'] = {'status': 'no_rolls', 'reason': 'invented'}
            with self.assertRaises(ValueError):
                validate_rng(entry, row['path'], raw, self.policy, set())

    def test_duplicates_are_atomic_and_unknown_transcripts_still_block(self):
        row = self.rows[0]; raw = (ROOT/row['path']).read_text(); e = json.loads(raw)
        seen = {row['batch_ids'][-1]}; before = seen.copy()
        with self.assertRaises(ValueError):validate_rng(e,row['path'],raw,self.policy,seen)
        self.assertEqual(seen,before)
        e['request_id'] = 'NEW-UNREVIEWED-ROLL'
        with self.assertRaises(ValueError):validate_rng(e,'new',json.dumps(e),self.policy,set())

    def test_voided_fabricated_rolls_cannot_be_admitted(self):
        row = self.rows[0]; raw = (ROOT/row['path']).read_text(); e = json.loads(raw)
        e['request_id'] = next(iter(VOID_IDS))
        with self.assertRaisesRegex(ValueError,'Voided'):
            validate_rng(e,row['path'],raw,self.policy,set())
