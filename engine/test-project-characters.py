"""Actual source replay for deterministic production character projection."""
import importlib.util,json,sys,unittest,tempfile,shutil
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
spec=importlib.util.spec_from_file_location("project_characters",ROOT/"engine/project-characters.py");P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
DIR=ROOT/"reports/runtime-v2/production"
class Tests(unittest.TestCase):
    def setUp(self):
        self.e=json.loads((DIR/"fixture-entry.json").read_text())
        self.raw=(ROOT/P.CHAR).read_bytes();self.initial=P.payload()
    def test_actual_before_and_legacy_replay(self):
        result=P.build([self.e],self.raw,P.bridge.blob(self.raw),self.initial)
        self.assertEqual(len(result["legs"]),2);self.assertEqual(result["unhandled"],[])
        candidate=result["candidate"]["bytes"]
        _,rows=P.bridge.parse(candidate);self.assertEqual(P.sync_validate.character_schema(rows),[])
        with tempfile.TemporaryDirectory() as td:
            t=Path(td);shutil.copytree(ROOT/"trackers",t/"trackers");p=t/P.CHAR;p.parent.mkdir(parents=True);p.write_bytes(candidate)
            with patch.object(P.dash,"ROOT",t),patch.object(P.dash,"CSV",t/"trackers/csv"):
                after=P.payload()
            self.assertEqual(P.counter(after,"Valenthia","currency","purse_cp"),353801)
            self.assertEqual(P.counter(after,"Valenthia","inventory","Rations (1 day)"),11)
        self.assertEqual((ROOT/P.CHAR).read_bytes(),self.raw)
    def test_stale_before_rejected(self):
        self.e["runtime_v2"]["operations"][0]["before"]=1
        with self.assertRaises(ValueError):P.build([self.e],self.raw,P.bridge.blob(self.raw),self.initial)
    def test_stale_blob_rejected(self):
        with self.assertRaises(ValueError):P.build([self.e],self.raw,"0"*40,self.initial)
    def test_unhandled_owner_effect_reported(self):
        op=self.e["runtime_v2"]["operations"][0];op["path"]=["actors","v","level"]
        r=P.build([self.e],self.raw,P.bridge.blob(self.raw),self.initial)
        self.assertEqual(len(r["unhandled"]),1)
if __name__=="__main__":unittest.main(verbosity=2)
