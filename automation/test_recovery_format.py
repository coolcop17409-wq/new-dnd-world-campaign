import copy
import json
import unittest
from pathlib import Path
from automation.recovery_format import REGISTRY, normalized_view, object_digest, blob_sha
from automation.recovery_chunks import validate_chunk, make_boundary, compatibility_journal
from automation.rng_gate import validate_rng

ROOT = Path(__file__).resolve().parents[1]

class HistoricalFormatTests(unittest.TestCase):
    def setUp(self):
        self.rows = json.loads(REGISTRY.read_text())
        self.policy = json.loads((ROOT/'automation/recovery/mode.json').read_text())['rng_gate']

    def test_exact_originals_validate_after_format_only_repairs(self):
        for row in self.rows:
            raw = (ROOT/row['path']).read_text()
            original = json.loads(raw)
            view = validate_chunk(row['path'], raw, object_digest(original))
            self.assertEqual(view['events'][0]['event_id'], original['events'][0]['event_id'])
            self.assertEqual(view['source_evidence'], original['source_evidence'])
            self.assertEqual(view['pending_action'], original['pending_action'])
            self.assertEqual(view['recovery_provenance']['original_blob'], row['blob'])
            if row['kind']=='rng_shape':
                validate_rng(view,row['path'],raw,self.policy,set())

    def test_changed_bytes_or_path_cannot_use_historical_repairs(self):
        for row in self.rows:
            raw=(ROOT/row['path']).read_text()
            for path,text in ((row['path'],raw+' '),(row['path']+'x',raw)):
                with self.assertRaises(ValueError):normalized_view(path,text)

    def test_no_new_before_after_without_exact_quote(self):
        rows=[copy.deepcopy(next(r for r in self.rows if r['kind']=='event_fields'))]
        rows[0]['patches'][0]['value']='fabricated event'
        with self.assertRaises(ValueError):
            normalized_view(rows[0]['path'],(ROOT/rows[0]['path']).read_text(),rows)

    def test_rng_conversion_preserves_order_faces_and_annotations(self):
        for row in self.rows:
            if row['kind']!='rng_shape':continue
            raw=(ROOT/row['path']).read_text();original=json.loads(raw)['rng_evidence']
            normalized=normalized_view(row['path'],raw)['rng_evidence']
            receipts=original.get('receipts',[original])
            self.assertEqual([r['batch_id'] for r in receipts],[r['batch_id'] for r in normalized['receipts']])
            for old,new in zip(receipts,normalized['receipts']):
                self.assertEqual(old['generator'],new['generator'])
                for a,b in zip(old['rolls'],new['rolls']):
                    self.assertEqual(a if isinstance(a,dict) else dict(id=a[0],sides=a[1],faces=a[2],**({'original_annotation':a[3]} if len(a)==4 else {})),b)

    def test_repeated_batch_still_rejected(self):
        row=next(r for r in self.rows if r['kind']=='rng_shape')
        raw=(ROOT/row['path']).read_text();view=normalized_view(row['path'],raw)
        seen=set();validate_rng(view,row['path'],raw,self.policy,seen)
        with self.assertRaises(ValueError):validate_rng(view,row['path'],raw,self.policy,seen)

    def test_missing_receipts_are_not_synthesized(self):
        name='PLAY-REC-D356-ORSELD-CAMP-R2-V-ACTION-SURGE-READY-CAPTAIN-DOWN-001'
        path=f'automation/recovery/chunks/D356/{name}.json'
        raw=(ROOT/path).read_text();e=normalized_view(path,raw)
        self.assertEqual(e,json.loads(raw))
        validate_rng(e,path,raw,self.policy,set())
        self.assertEqual(e['rng_evidence'],json.loads(raw)['rng_evidence'])
        fake=[dict(request_id=name,path=path,blob=blob_sha(raw),kind='rng_shape')]
        with self.assertRaises(ValueError):normalized_view(path,raw,fake)

    def test_boundary_retains_original_digest_while_journal_uses_bound_view(self):
        row=next(r for r in self.rows if r['kind']=='creation_parent')
        raw=(ROOT/row['path']).read_text();e=json.loads(raw)
        loader=lambda p:(ROOT/p).read_text()
        b=make_boundary([e],'PLAY-TEST-FORMAT-001','explicit_sync',loader=loader)
        self.assertEqual(b['records'][0]['digest'],object_digest(e))
        j=compatibility_journal(b,loader,{'schema_version':1,'entries':[]},json.loads((ROOT/'automation/recovery/mode.json').read_text()))
        self.assertEqual(j['entries'][0]['base_commit'],row['parent'])
        self.assertEqual(j['entries'][0]['recovery_provenance']['original_digest'],object_digest(e))

if __name__=='__main__':unittest.main()
