"""Test the exact new envelope through current legacy consumers without writes to owners."""
import json,os,sys,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from automation.recovery_chunks import chunk_content,validate_boundary,compatibility_journal,make_boundary
from automation.recovery_batch import build,verify
from automation.recovery_journal import digest
from automation.runtime_cutoff import load_local
from automation import auto_sync_submit as submit
from automation.npc_scheme_review import verify_for_save
DIR=ROOT/"reports/runtime-v2/production"
def read(p):return json.loads((DIR/p).read_text())
class Tests(unittest.TestCase):
    def setUp(self):
        self.e=read("fixture-entry.json")
        self.b=read("fixture-boundary.json")
        self.cutoff=load_local()
        self.raw=chunk_content(self.e)
        self.mode=json.loads((ROOT/"automation/recovery/mode.json").read_text())
    def test_digest_and_boundary_roundtrip(self):
        self.assertEqual(digest(self.e),self.b["records"][0]["digest"])
        self.assertEqual(make_boundary([self.e],self.b["request_id"],self.b["reason"]),self.b)
        self.assertEqual(validate_boundary(self.b,lambda p:self.raw),[self.e])
    def test_legacy_schema_rng_and_projection(self):
        journal=compatibility_journal(self.b,lambda p:self.raw,{"schema_version":1,"entries":[]},self.mode)
        request=build(journal,self.b["request_id"],self.e["base_commit"],[],cutoff=self.cutoff)
        self.assertEqual(request["depends_on"],[self.cutoff["request_id"]])
        self.assertEqual(request["events"],self.e["events"])
        self.assertEqual(request["runtime_turns"],{self.e["request_id"]:self.e["runtime_v2"]})
        self.assertTrue(verify(journal,request,[],cutoff=self.cutoff))
    def test_stale_cutoff_does_not_satisfy_dependency(self):
        journal={"schema_version":1,"entries":[self.e]}
        broken=dict(self.cutoff,checkpoint="WRONG")
        with self.assertRaises(ValueError):build(journal,self.b["request_id"],self.e["base_commit"],[],cutoff=broken)
    def test_exact_cutoff_loader(self):
        self.assertEqual(self.cutoff["last_recovery_id"],self.e["depends_on"][0])
    def test_live_prior_prs_read_only(self):
        token=os.environ.get("GITHUB_TOKEN")
        if not token: self.skipTest("No read-only GitHub API token")
        api=submit.API(os.environ["GITHUB_REPOSITORY"],token)
        prior,retired=submit.priors(api,submit.pulls(api))
        journal=compatibility_journal(self.b,lambda p:self.raw,{"schema_version":1,"entries":[]},self.mode)
        request=build(journal,self.b["request_id"],self.e["base_commit"],prior,retired,cutoff=self.cutoff)
        self.assertTrue(verify(journal,request,prior,retired,cutoff=self.cutoff))
        self.assertEqual(request["events"],self.e["events"])
        print("ACTUAL_PRIOR_TRANSPORTS",len(prior),"superseded",len(retired),"dependency",request["depends_on"])
if __name__=="__main__":unittest.main(verbosity=2)
