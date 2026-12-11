import json
import unittest

from automation.build_npc_active import CACHE, FOCUS, PRIVATE, ROOT, read, render, rows, validate, validate_contacts, profile_focus, PUBLIC


class RecurringNPCPacketTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.actors = validate()
        cls.cache = read(CACHE)

    def test_missing_focus_clears_roster(self):
        packet = render("A different scene", self.actors)
        self.assertIn("No scene focus pinned", packet)
        self.assertNotIn("](../data/npcs/profiles/", packet)

    def scene(self, focus):
        return focus["checkpoint"] + "\n<!-- npc-focus\n" + json.dumps(focus) + "\n-->"

    def test_private_or_unregistered_actors_cannot_enter_packet(self):
        from automation.build_npc_active import ROOT
        source = next((ROOT / "automation/recovery/chunks/D404").glob("*LEVEL8-COMPLETE*"))
        focus = {"source": str(source.relative_to(ROOT)), "checkpoint": json.loads(source.read_text())["destination_checkpoint"],
                 "present": ["unregistered-fixture"], "reachable": []}
        with self.assertRaisesRegex(ValueError, "disclosed profile"):
            render(self.scene(focus), self.actors)
        self.assertNotIn("prep/dm-only", render(self.cache, self.actors))

    def test_private_registry_is_excluded_and_known_titles_use_disclosed_profiles(self):
        private_ids = {row["npc_id"] for row in rows(PRIVATE, "registry.csv")}
        self.assertTrue(private_ids.isdisjoint(self.actors))
        focus = json.loads(FOCUS.search(self.cache).group(1))
        focus["reachable"] = []
        for actor, row in self.actors.items():
            if row["profile"] and (ROOT / PRIVATE / (actor + ".md")).is_file():
                focus["present"] = [actor]
                packet = render(self.scene(focus), self.actors)
                self.assertIn("../" + row["profile"], packet)
                self.assertNotIn("prep/dm-only", packet)

    def test_registered_tier_c_may_retain_explicit_contact_evidence(self):
        actor = {"profile": "", "tier": "C"}
        validate_contacts({"minor": actor}, [{"npc_id": "minor", "v_contact": "unmet", "evidence": "Unintroduced fixture", "source": "README.md"}])

    def test_profile_without_contact_history_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Missing contact records"):
            validate_contacts({"unseen": {"profile": "example.md"}}, [])

    def test_mismatched_checkpoint_cannot_reuse_old_roster(self):
        focus = {"source": "campaign/continuity/campaign-state.md", "checkpoint": "unrelated-checkpoint-fixture",
                 "present": [], "reachable": []}
        with self.assertRaisesRegex(ValueError, "checkpoint mismatch"):
            render(self.scene(focus), self.actors)

    def test_one_contact_cannot_be_both_present_and_remote(self):
        match = FOCUS.search(self.cache)
        if match is None:
            self.skipTest("Live cache currently has no focus")
        focus = json.loads(match.group(1))
        focus["present"] = focus["reachable"] = [next(k for k, v in self.actors.items() if v["profile"])]
        with self.assertRaisesRegex(ValueError, "duplicate focused NPC"):
            render(self.scene(focus), self.actors)

class ProfileLocatorTests(unittest.TestCase):
    def test_grouped_private_section_requires_exact_unique_actor(self):
        row = {"npc_id": "dunrath-fixture", "name": "Fixture",
               "profile": "prep/dm-only/npcs/dunrath-cast.md"}
        good = "## dunrath-fixture — Fixture (B)\n\nWants safe work and may decline unsafe offers.\n"
        self.assertIn("safe work", profile_focus(row, PRIVATE, good))
        with self.assertRaises(ValueError):
            profile_focus(row, PRIVATE, good + "\n" + good)
        with self.assertRaises(ValueError):
            profile_focus(row, PRIVATE, good.replace("dunrath-fixture", "dunrath-other"))
        with self.assertRaises(ValueError):
            profile_focus(row, PUBLIC, good)

    def test_private_table_requires_name_not_a_mention(self):
        row = {"npc_id": "kithring-fixture", "name": "Fixture",
               "profile": "prep/dm-only/city-adventures/kithring/city-life.md"}
        good = "| KITH-FIXTURE / Fixture — guide | Wants safe routes. | Own ropes and a willing crew. |"
        self.assertIn("Own ropes", profile_focus(row, PRIVATE, good))
        with self.assertRaises(ValueError):
            profile_focus(row, PRIVATE, "| KITH-OTHER / Other — guide | Mentions Fixture. | Own ropes. |")

    def test_private_focus_variants_cannot_relax_public_schema(self):
        row = {"npc_id": "fixture", "name": "Fixture", "profile": "prep/dm-only/npcs/fixture.md"}
        body = "# Fixture\n\n**Focus and ambition.** Wants safe work and independent choices."
        self.assertIn("safe work", profile_focus(row, PRIVATE, body))
        with self.assertRaises(ValueError):
            profile_focus({**row, "profile": "data/npcs/profiles/fixture.md"}, PUBLIC, body)
        with self.assertRaises(ValueError):
            profile_focus(row, PRIVATE, body.replace("# Fixture", "# Wrong person"))

