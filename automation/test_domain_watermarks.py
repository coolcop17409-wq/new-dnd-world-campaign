import unittest
from automation.domain_watermarks import plan,receipt

class WatermarkTests(unittest.TestCase):
    def setUp(self):
        self.config={"domains":{"a":{"selectors":["a/**"],"dependency_selectors":["code.py"],"validators":[["check"]]},"b":{"selectors":["b/**"],"dependency_selectors":[],"validators":[["check-b"]]},"manual":{"selectors":["m/**"],"dependency_selectors":[],"validators":[]}},"global_dependencies":["policy"]}
        self.head={"baseline_checkpoint":"CP0","baseline_request_id":"BASE","turns":[]}
        self.tree={"a/a":"aaa","b/b":"bbb","m/m":"mmm","code.py":"ccc","policy":"ppp"}
        self.checks=[{"argv":["check"],"exit_code":0,"output_sha256":"f"*64}]
    def runplan(self,previous=None,checkpoint="CP0"):
        return plan(self.head,checkpoint,self.tree,self.config,previous or {})
    def seal(self):
        return receipt("a",self.runplan()["a"],"a"*40,self.checks)
    def test_initial_checks_required(self):
        r=self.runplan();self.assertEqual(r["a"]["status"],"VALIDATION_REQUIRED");self.assertEqual(r["manual"]["status"],"SOURCE_REVIEW_REQUIRED")
    def test_same_sources_reuse(self):
        self.assertEqual(self.runplan({"a":self.seal()})["a"]["status"],"UNCHANGED_VERIFIED")
    def test_unrelated_domain_change(self):
        p=self.seal();self.tree["b/b"]="new";self.assertEqual(self.runplan({"a":p})["a"]["status"],"UNCHANGED_VERIFIED")
    def test_source_change_or_removal_invalidates(self):
        p=self.seal();del self.tree["a/a"];r=self.runplan({"a":p})["a"];self.assertEqual(r["status"],"VALIDATION_REQUIRED");self.assertIn("a/a",r["changed_paths"])
    def test_validator_change_invalidates(self):
        p=self.seal();self.tree["code.py"]="new";self.assertEqual(self.runplan({"a":p})["a"]["status"],"VALIDATION_REQUIRED")
    def test_pending_event_blocks_only_affected(self):
        p=self.seal();self.head["turns"]=[{"request_id":"T1","destination_checkpoint":"CP1","event_ids":["E1"],"owner_paths":["b/b"]}]
        r=self.runplan({"a":p});self.assertEqual(r["a"]["status"],"UNCHANGED_VERIFIED");self.assertEqual(r["b"]["status"],"PENDING_PROJECTION")
        with self.assertRaises(ValueError):receipt("b",r["b"],"a"*40,[])
    def test_new_covered_turn_invalidates(self):
        p=self.seal();self.head["turns"]=[{"request_id":"T1","destination_checkpoint":"CP1","event_ids":["E1"],"owner_paths":["a/a"]}]
        self.assertEqual(self.runplan({"a":p},"CP1")["a"]["status"],"VALIDATION_REQUIRED")
    def test_failed_or_incomplete_checks_never_seal(self):
        with self.assertRaises(ValueError):receipt("a",self.runplan()["a"],"a"*40,[{"argv":["check"],"exit_code":1}])
    def test_bad_cutoff_rejects(self):
        with self.assertRaises(ValueError):self.runplan(checkpoint="OTHER")

if __name__=="__main__":unittest.main()
