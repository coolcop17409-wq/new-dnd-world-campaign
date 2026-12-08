"""Independent synthetic owner compatibility regression on the actual Day 462 baseline."""
import importlib.util, json, shutil, tempfile, unittest, sys
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from automation import build_dashboard as dash, sync_validate
spec=importlib.util.spec_from_file_location("owner_bridge",ROOT/"engine/owner-bridge.py")
B=importlib.util.module_from_spec(spec);spec.loader.exec_module(B)
CHAR="data/characters/events.csv"
class Tests(unittest.TestCase):
    def setUp(self):
        self.raw=(ROOT/CHAR).read_bytes();self.sha=B.blob(self.raw)
    def leg(self, id="SYNTHETIC-V2-CHAR-001", kind="currency", target="purse_cp",delta="-100"):
        row=dict(event_id=id,campaign_day="462",owner="Valenthia",record_type=kind,target=target,delta=delta,absolute_value="",evidence="SYNTHETIC ONLY; test of legacy consumer",status="posted")
        return dict(id=id,owner_path=CHAR,source_event="SYNTHETIC-ACCEPTED",status="candidate_not_posted",validation_basis="isolated compatibility test",row=row)
    def apply(self,legs,raw=None,sha=None):
        return B.append_candidate(CHAR,self.raw if raw is None else raw,self.sha if sha is None else sha,legs,["SYNTHETIC-ACCEPTED"])
    def test_append_and_retry(self):
        a,count=self.apply([self.leg()]);self.assertEqual(count,1);self.assertTrue(a.startswith(self.raw))
        b,again=self.apply([self.leg()],a,B.blob(a));self.assertEqual((b,again),(a,0))
    def test_stale_blob(self):
        with self.assertRaises(ValueError):self.apply([self.leg()],sha="0"*40)
    def test_changed_retry(self):
        a,_=self.apply([self.leg()])
        with self.assertRaises(ValueError):self.apply([self.leg(delta="-200")],a,B.blob(a))
    def test_unlinked_leg(self):
        l=self.leg();l["source_event"]="UNACCEPTED"
        with self.assertRaises(ValueError):self.apply([l])
    def test_no_unapproved_owner(self):
        l=self.leg();l["owner_path"]="campaign/continuity/campaign-state.md"
        with self.assertRaises(ValueError):self.apply([l])
    def test_schema_mismatch(self):
        l=self.leg();del l["row"]["owner"]
        with self.assertRaises(ValueError):self.apply([l])
    def test_complete_batch_required(self):
        with self.assertRaises(ValueError):B.candidate_batch({},[self.leg()],["SYNTHETIC-ACCEPTED"])
    def test_actual_legacy_consumer(self):
        original=json.loads((ROOT/"dashboard/dashboard.json").read_text())
        before=next(x for x in original["party"] if x["name"]=="Valenthia")
        before_ration=next(x for x in original["inventory"]["Valenthia"] if x["item"]=="Rations (1 day)")
        a,n=self.apply([self.leg(),self.leg("SYNTHETIC-V2-CHAR-002","inventory","Rations (1 day)","-1")])
        self.assertEqual(n,2)
        _,rows=B.parse(a);self.assertEqual(sync_validate.character_schema(rows),[])
        with tempfile.TemporaryDirectory() as td:
            t=Path(td);shutil.copytree(ROOT/"trackers",t/"trackers");p=t/CHAR;p.parent.mkdir(parents=True);p.write_bytes(a)
            with patch.object(dash,"ROOT",t),patch.object(dash,"CSV",t/"trackers/csv"):
                payload={"campaign_day":462,"party":[dash.character(g,name,g+"-character.csv",g+"-inventory.csv") for g,name in (("v","Valenthia"),("cirren","Cirren"),("fenar","Fenar"))],"inventory":{name:dash.inventory(g,g+"-inventory.csv") for g,name in (("v","Valenthia"),("cirren","Cirren"),("fenar","Fenar"))}}
                dash.apply_character_events(payload)
            v=next(x for x in payload["party"] if x["name"]=="Valenthia");ration=next(x for x in payload["inventory"]["Valenthia"] if x["item"]=="Rations (1 day)")
            self.assertEqual(v["purse_cp"],before["purse_cp"]-100)
            self.assertEqual(float(ration["qty"]),float(before_ration["qty"])-1)
        self.assertEqual((ROOT/CHAR).read_bytes(),self.raw)
if __name__=="__main__":unittest.main(verbosity=2)
