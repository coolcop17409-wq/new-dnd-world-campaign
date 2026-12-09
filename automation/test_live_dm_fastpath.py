import json
import re
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
def read(path):return (ROOT/path).read_text(encoding="utf-8")
class LiveDMContractTests(unittest.TestCase):
    def test_startup_contract_has_one_chunked_recovery_route(self):
        for p in ("README.md","AGENTS.md","campaign/continuity/readme.md"):
            txt=read(p)
            self.assertIn("runtime/LIVE_DM_FAST_PATH.md",txt)
            self.assertIn("immutable",txt.lower())
        self.assertIn("create_file",read("runtime/LIVE_DM_FAST_PATH.md"))
        self.assertIn("one immutable",read("AGENTS.md").lower())
        self.assertNotIn("do not perform GitHub writing",read("AGENTS.md"))
        self.assertNotIn("Each response with new accepted play appends exactly one guarded recovery entry in",read("campaign/continuity/readme.md"))
    def test_cache_cannot_outrank_owners_or_newer_chunks(self):
        cache=read("runtime/SCENE_CACHE_SPEC.md")
        self.assertIn("not canon",cache.lower())
        self.assertIn("immutable",cache.lower())
        self.assertIn("source_pins",cache)
        self.assertIn("NPC",cache)
        self.assertIn("Invalidate",cache)
    def test_source_router_does_not_replace_rules(self):
        index=read("runtime/SCOPED_RULES_INDEX.md")
        for required in ("rules-combat-recovery.md","rules-dm-procedures.md","rules-travel-communication.md","rules-quest-design.md"):
            self.assertIn(required,index)
        self.assertIn("remain authoritative",index)
    def test_region_brief_still_distinguishes_play_and_prep(self):
        brief=read("runtime/REGION_PREP.md")
        # Regional content rotates. Verify the acceptance boundary against its source.
        pin = re.search(r"Latest accepted (\S+) · (automation/recovery/chunks/[^\s]+\.json)", brief)
        self.assertIsNotNone(pin, "The region brief needs its accepted recovery source")
        chunk = json.loads(read(pin.group(2)))
        self.assertEqual(chunk["mode"], "accepted_play")
        self.assertEqual(chunk["destination_checkpoint"], pin.group(1))
        self.assertRegex(brief.lower(), r"(?:unaccepted|not accepted|unintroduced|unplayed)")
        self.assertIn("nonauthoritative",brief.lower())
    def test_optional_diagnostics_only_metadata(self):
        code=read("automation/fastplay_diagnostics.py")
        self.assertIn("explicit_user_or_local_tool_trace_only",code)
        self.assertIn("source_evidence",code)
        self.assertNotIn("requests.get(",code)

def test_adjudication_integrity_is_routed_through_existing_systems(self):
        policy_id="OOC-DM-INDEPENDENCE-20261208-001"
        policy="campaign/continuity/rules-adjudication-integrity.md"
        for p in ("README.md","AGENTS.md","campaign/continuity/readme.md",
                  "campaign/continuity/rules.md","campaign/continuity/rules-dm-procedures.md",
                  "campaign/continuity/rules-quest-design.md","campaign/continuity/rules-estate-economy.md",
                  "runtime/LIVE_DM_FAST_PATH.md","runtime/SCOPED_RULES_INDEX.md",
                  "engine/LIVE_RUNTIME.md","automation/jobs/definitions/quests.md",
                  "automation/jobs/definitions/maintenance.md","prep/dm-only/quest-delivery/README.md"):
            with self.subTest(path=p):
                self.assertIn(policy_id,read(p))
                self.assertIn("rules-adjudication-integrity.md",read(p))
        text=read(policy)
        for phrase in ("Disagreement alone is not a correction","normally prospective",
                       "No outcome-shopping or retroactive balancing","No compensatory rewards or punishment",
                       "correct a demonstrated error even when correcting it disadvantages V",
                       "Respect final explicit owner decisions","not played events",
                       "not a ninth numerical rating","no gameplay write"):
            self.assertIn(phrase,text)
