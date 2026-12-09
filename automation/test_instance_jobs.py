import unittest
from automation.instance_jobs import route
from automation import campaign_jobs as jobs

class InstanceRouteTest(unittest.TestCase):
    def setUp(self):
        self.profile = {"campaign_id":"valenthia","activation_path":"engine/activation.json","experience_path":"campaigns/valenthia/experience.json"}
        self.registry = {"schema_version":1,"instances":{"valenthia":{"profile_path":"campaigns/valenthia/profile.json","activation_path":"engine/activation.json","experience_path":"campaigns/valenthia/experience.json","worker_scope":"legacy_valenthia","production_enabled":True},"fixture":{"production_enabled":False,"worker_scope":"fixture"}}}
    def test_exact_identity(self):
        self.assertEqual(route(self.registry,"valenthia","quests",lambda p:(self.profile,"a"*40))["campaign_id"],"valenthia")
    def test_no_fixture_or_unported_worker(self):
        with self.assertRaisesRegex(ValueError,"not activated"):
            route(self.registry,"fixture","atlas",lambda p:(self.profile,"a"*40))
        self.registry["instances"]["fixture"]["production_enabled"]=True
        with self.assertRaisesRegex(ValueError,"not verified"):
            route(self.registry,"fixture","atlas",lambda p:(self.profile,"a"*40))
    def test_wrong_profile_or_bad_command(self):
        with self.assertRaisesRegex(ValueError,"identity"):
            route(self.registry,"valenthia","maintenance",lambda p:({"campaign_id":"other"},"a"*40))
        with self.assertRaisesRegex(ValueError,"unported"):
            jobs.command({"schema_version":1,"id":"JOB-MANUAL-X","lane":"quests","advances_gameplay":False,"campaign_id":"fixture"},"JOB-MANUAL-X",{"campaign_id":"valenthia"})
