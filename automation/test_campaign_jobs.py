import base64
import copy
import hashlib
import json
import unittest
import urllib.parse
import urllib.error
from datetime import datetime, timedelta, timezone

from automation import campaign_jobs as jobs

def http_error(code):
    return urllib.error.HTTPError("https://api.github.com/", code, "test", {}, None)

class FakeAPI:
    repo = jobs.REPO
    def __init__(self):
        self.refs = {"main": "c0"}
        self.commits = {"c0": {}}
        self.prs = []
        self.counter = 0
    def head(self, branch):
        if branch not in self.refs:
            raise http_error(404)
        return self.refs[branch]
    def get_file(self, path, ref="main"):
        data = self.commits[self.refs.get(ref, ref)]
        if path in data:
            text = data[path]
            return {"content": base64.b64encode(text.encode()).decode(), "sha": hashlib.sha1(text.encode()).hexdigest()}
        prefix = path.rstrip("/") + "/"
        names = {p[len(prefix):] for p in data if p.startswith(prefix) and "/" not in p[len(prefix):]}
        return [{"name": n, "type": "file"} for n in sorted(names)] if names else None
    def write(self, branch, expected, files, message):
        if self.head(branch) != expected:
            raise RuntimeError("stale head")
        self.counter += 1
        data = dict(self.commits[expected])
        data.update(files)
        cid = f"c{self.counter}"
        self.commits[cid] = data
        self.refs[branch] = cid
        return cid
    def call(self, method, path, data=None):
        if method == "POST" and path == "git/refs":
            branch = data["ref"].removeprefix("refs/heads/")
            if branch in self.refs:
                raise http_error(422)
            self.refs[branch] = data["sha"]
            return {}
        if method == "GET" and path.startswith("compare/"):
            left, right = path.removeprefix("compare/").split("...", 1)
            branch = urllib.parse.unquote(right)
            base = self.commits[self.refs.get(left, left)]
            target = self.commits[self.refs.get(branch, branch)]
            return {"files": [{"filename": p} for p in sorted(target) if target[p] != base.get(p)]}
        if method == "GET" and path.startswith("pulls?"):
            q = urllib.parse.parse_qs(path.split("?", 1)[1])
            rows = self.prs
            if q.get("state") == ["open"]:
                rows = [p for p in rows if p["state"] == "open"]
            if "head" in q:
                branch = q["head"][0].split(":", 1)[1]
                rows = [p for p in rows if p["head"]["ref"] == branch]
            return copy.deepcopy(rows)
        if method == "POST" and path == "pulls":
            pr = {"number": len(self.prs) + 1, "title": data["title"], "state": "open", "draft": True,
                  "head": {"ref": data["head"], "sha": self.head(data["head"]), "repo": {"full_name": self.repo}},
                  "base": {"ref": data["base"], "repo": {"full_name": self.repo}},
                  "created_at": "2026-12-08T15:07:00Z", "html_url": "https://github.com/test/pr"}
            self.prs.append(pr)
            return copy.deepcopy(pr)
        if method == "PATCH" and path.startswith("pulls/"):
            pr = self.prs[int(path.split("/")[1]) - 1]
            pr.update(data)
            return copy.deepcopy(pr)
        raise AssertionError((method, path))

class JobsTest(unittest.TestCase):
    def setUp(self):
        self.api = FakeAPI()
        self.cfg = {"schema_version":1,"timezone":"America/Los_Angeles","production_enabled":True,
                    "activation_receipt":"JOB-SMOKE-TEST-01",
                    "jobs":{lane:{"enabled":True,"hour":hour,"minute":0} for lane,hour in zip(jobs.LANES,(0,2,4,6,7))}}
        self.now = datetime(2026,12,8,15,7,tzinfo=timezone.utc)
        files={f"{jobs.ROOT}/config.json":jobs.dumps(self.cfg)}
        files.update({jobs.definition(l):"trusted "+l for l in jobs.LANES})
        self.api.write("main", self.api.head("main"), files, "fixture")
    def smoke(self):
        rid=self.cfg["activation_receipt"]
        outcome=jobs.queue(self.api,self.cfg,"smoke",rid,"smoke",now=self.now)
        self.assertEqual(outcome["status"],"dispatched_not_completed")
        _,sha=jobs.load(self.api,jobs.request_path(rid))
        receipt={"request_id":rid,"lane":"smoke","request_sha":sha,"pr_number":1,"status":"complete","verified":True,
                 "completed_at":"2026-12-08T07:00:00+00:00"}
        self.api.write("main",self.api.head("main"),{jobs.result_path(rid):jobs.dumps(receipt)},"smoke fixture receipt")
        return rid
    def test_pause_blocks_even_manual_smoke_and_watchdog_retries(self):
        from unittest.mock import patch
        self.cfg["production_enabled"] = False
        self.api.write("main", self.api.head("main"),
                       {f"{jobs.ROOT}/config.json": jobs.dumps(self.cfg)}, "paused")
        before = copy.deepcopy(vars(self.api))
        with patch.object(jobs, "delivery_watchdog", side_effect=AssertionError("unexpected repair")):
            for event, lane in (("schedule", None), ("push", None), ("workflow_dispatch", "smoke"),
                                ("workflow_dispatch", "atlas")):
                with self.subTest(event=event, lane=lane):
                    result = jobs.dispatch(self.api, event, {"inputs": {"lane": lane}}, self.now)
                    self.assertEqual(result["status"], "repository_dispatch_paused")
                    self.assertEqual(vars(self.api), before)

    def test_gate_and_pause(self):
        self.assertFalse(jobs.activated(self.api,self.cfg))
        self.assertEqual(jobs.queue(self.api,self.cfg,"quests","JOB-MANUAL-TEST","manual",now=self.now)["status"],"gated_or_paused")
        self.assertFalse(self.api.prs)
        self.smoke()
        self.assertTrue(jobs.activated(self.api,self.cfg))
        self.cfg["jobs"]["quests"]["enabled"]=False
        self.assertEqual(jobs.queue(self.api,self.cfg,"quests","JOB-MANUAL-TEST","manual",now=self.now)["status"],"gated_or_paused")
    def test_local_time_and_no_backfill(self):
        winter=datetime(2026,12,8,12,7,tzinfo=timezone.utc)
        summer=datetime(2027,7,8,11,7,tzinfo=timezone.utc)
        self.assertEqual([x[0] for x in jobs.due_ids(self.cfg,winter)],["atlas","estates","quests"])
        self.assertEqual([x[0] for x in jobs.due_ids(self.cfg,summer)],["atlas","estates","quests"])
        after=datetime(2026,12,8,11,tzinfo=timezone.utc)
        self.assertEqual([x[0] for x in jobs.due_ids(self.cfg,winter,after)],["quests"])
    def test_dedup_and_busy(self):
        self.smoke()
        rid="JOB-MANUAL-QUESTS-TEST"
        first=jobs.queue(self.api,self.cfg,"quests",rid,"manual",now=self.now)
        self.assertEqual(first["status"],"dispatched_not_completed")
        req,sha=jobs.load(self.api,jobs.request_path(rid))
        self.assertEqual(req["definition_path"],jobs.definition("quests"))
        self.assertFalse(req["advances_gameplay"])
        self.assertEqual(jobs.queue(self.api,self.cfg,"quests",rid,"manual",now=self.now)["status"],"delivery_pending")
        self.assertEqual(jobs.queue(self.api,self.cfg,"shops","JOB-MANUAL-SHOPS-TEST","manual",now=self.now)["status"],"worker_busy_or_delivery_unknown")
        self.assertEqual(len(self.api.prs),2)
        self.api.write("main",self.api.head("main"),{jobs.result_path(rid):jobs.dumps({"status":"complete"})},"fixture")
        self.assertEqual(jobs.queue(self.api,self.cfg,"quests",rid,"manual",now=self.now)["status"],"terminal")
    def test_command_and_retry_validation(self):
        rid="JOB-MANUAL-TEST"
        value={"schema_version":1,"id":rid,"lane":"shops","advances_gameplay":False}
        self.assertEqual(jobs.command(value,rid,self.cfg),("shops",None))
        for invalid in [dict(value, prompt="untrusted"),dict(value,advances_gameplay=True),dict(value,lane="../x")]:
            with self.assertRaises(ValueError):
                jobs.command(invalid,rid,self.cfg)
        self.smoke()
        with self.assertRaises(ValueError):
            jobs.queue(self.api,self.cfg,"shops",rid,"manual","JOB-MANUAL-UNKNOWN",self.now)
    def test_activation_sha_and_immutable_request(self):
        rid=self.smoke()
        receipt,_=jobs.load(self.api,jobs.result_path(rid))
        receipt["request_sha"]="bad"
        self.api.write("main",self.api.head("main"),{jobs.result_path(rid):jobs.dumps(receipt)},"fixture")
        self.assertFalse(jobs.activated(self.api,self.cfg))
        p=jobs.request_path("JOB-MANUAL-COLLISION")
        jobs.stable_create(self.api,p,{"value":1},"test")
        jobs.stable_create(self.api,p,{"value":1},"test")
        with self.assertRaises(ValueError):
            jobs.stable_create(self.api,p,{"value":2},"test")
    def test_failed_delivery_never_reopens(self):
        self.smoke()
        rid="JOB-MANUAL-QUESTS-TEST"
        jobs.queue(self.api,self.cfg,"quests",rid,"manual",now=self.now)
        self.api.prs[-1]["state"]="closed"
        self.assertEqual(jobs.queue(self.api,self.cfg,"quests",rid,"manual",now=self.now)["status"],"blocked_closed_without_result")
        self.assertEqual(len(self.api.prs),2)

    def test_delivery_timeout_fences_and_retries_once(self):
        self.smoke()
        rid = "JOB-MANUAL-QUESTS-MISSED"
        jobs.queue(self.api, self.cfg, "quests", rid, "manual", now=self.now)
        self.assertIsNone(jobs.delivery_watchdog(self.api, self.cfg, self.now + timedelta(minutes=119)))
        later = self.now + timedelta(hours=2)
        outcome = jobs.delivery_watchdog(self.api, self.cfg, later)
        self.assertEqual(outcome["status"], "dispatched_not_completed")
        retry = outcome["request_id"]
        original, _ = jobs.load(self.api, jobs.result_path(rid))
        self.assertEqual(original["status"], "blocked")
        self.assertFalse(original["verified"])
        self.assertEqual(original["retry_request_id"], retry)
        self.assertEqual(self.api.prs[1]["state"], "open")
        self.assertEqual(outcome["delivery_recovery"]["transport_cleanup"], "deferred_until_idle")
        self.assertIsNone(jobs.cleanup_idle_delivery_fence(self.api))
        req, _ = jobs.load(self.api, jobs.request_path(retry))
        self.assertEqual(req["retry_of"], rid)
        self.assertEqual(jobs.queue(self.api,self.cfg,"quests",rid,"manual",now=later)["status"],"terminal")
        self.api.prs[-1]["created_at"] = later.isoformat()
        self.assertIsNone(jobs.delivery_watchdog(self.api, self.cfg, later + timedelta(minutes=119)))
        exhausted = jobs.delivery_watchdog(self.api,self.cfg,later + timedelta(hours=2))
        self.assertEqual(exhausted["status"], "blocked_delivery_timeout")
        self.assertIsNone(exhausted["retry_request_id"])
        self.assertEqual(len(self.api.prs),3)
        self.assertEqual(jobs.queue(self.api,self.cfg,"shops","JOB-MANUAL-NEXT","manual",now=later)["status"],"dispatched_not_completed")
        # The pending next job prevents a close wake from being sent.
        self.assertIsNone(jobs.cleanup_idle_delivery_fence(self.api))
        self.api.write("main",self.api.head("main"),{jobs.result_path("JOB-MANUAL-NEXT"):jobs.dumps({"status":"complete"})},"fixture result")
        cleaned = jobs.cleanup_idle_delivery_fence(self.api)
        self.assertEqual(cleaned["status"],"idle_delivery_cleanup")
        self.assertEqual(self.api.prs[1]["state"],"closed")
        self.assertEqual(len(self.api.prs),4)

    def test_claimed_or_concurrent_work_is_never_retried(self):
        self.smoke()
        rid = "JOB-MANUAL-QUESTS-CLAIMED"
        jobs.queue(self.api,self.cfg,"quests",rid,"manual",now=self.now)
        receipt = {"status":"running","claim_expires_at":(self.now + timedelta(minutes=30)).isoformat()}
        self.api.write("main",self.api.head("main"),{jobs.result_path(rid):jobs.dumps(receipt)},"claim")
        outcome = jobs.delivery_watchdog(self.api,self.cfg,self.now + timedelta(hours=3))
        self.assertEqual(outcome["status"],"blocked_expired_claim")
        self.assertEqual(jobs.load(self.api,jobs.result_path(rid))[0],receipt)
        self.assertEqual(len(self.api.prs),2)

    def test_concurrent_claim_fails_fence(self):
        self.smoke()
        rid = "JOB-MANUAL-QUESTS-RACE"
        jobs.queue(self.api,self.cfg,"quests",rid,"manual",now=self.now)
        write = self.api.write
        def racing_write(branch, expected, files, message):
            if message.startswith("Fence unclaimed"):
                write("main",self.api.head("main"),{jobs.result_path(rid):jobs.dumps({"status":"running"})},"claim wins")
            return write(branch,expected,files,message)
        self.api.write = racing_write
        with self.assertRaises(RuntimeError):
            jobs.delivery_watchdog(self.api,self.cfg,self.now + timedelta(hours=3))
        self.assertEqual(jobs.load(self.api,jobs.result_path(rid))[0]["status"],"running")
        self.assertEqual(len(self.api.prs),2)

    def test_delivery_changed_pins_do_not_auto_retry(self):
        self.smoke()
        rid = "JOB-MANUAL-QUESTS-STALE"
        jobs.queue(self.api,self.cfg,"quests",rid,"manual",now=self.now)
        self.api.write("main",self.api.head("main"),{jobs.definition("quests"):"new instructions"},"changed")
        # Fake compare models a two-dot diff; real GitHub three-dot compare
        # ignores unrelated changes on main after the original branch point.
        call = self.api.call
        def compare(method,path,data=None):
            if method == "GET" and path.startswith("compare/"):
                return {"files":[{"filename":f"{jobs.ROOT}/transport/{rid}.json"}]}
            return call(method,path,data)
        self.api.call = compare
        outcome = jobs.delivery_watchdog(self.api,self.cfg,self.now + timedelta(hours=3))
        self.assertEqual(outcome["status"],"blocked_delivery_timeout")
        self.assertIsNone(outcome["retry_request_id"])
        self.assertEqual(len(self.api.prs),2)

if __name__ == "__main__":
    unittest.main()
