"""Read-only package and staged export tests; no actual campaign or events."""
import copy
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from automation.campaign_preparation import ROOT, CATALOGUE, load, package_snapshot, prepare

def seed():
    return {"campaign_id": "fixture-preparation-staged", "mode": "staged",
            "approval_basis": "SYNTHETIC test only; no live gameplay",
            "setting_baseline": "new-unnamed-world-v1", "modules": [],
            "clock": {"day": 1, "minute": 540},
            "player": {"id": "hero", "actor": {"name": "Fixture hero", "controller": "player",
                         "hp": {"current": 9, "max": 9}, "purse_cp": 100, "ac": 12, "resources": {}}},
            "character_basis": "Synthetic approved fixture", "character_overrides": None,
            "scene": {"id": "fixture-place", "location": "Ilarath", "phase": "exploration",
                      "description": "Synthetic fixture", "pending": "Choose next action", "present": ["hero"]},
            "scene_basis": "Synthetic fixture scene", "position": {"x": 0, "y": 0},
            "supplies": {"ration_days": 3, "feed_days": 0}, "starting_discoveries": [],
            "starting_factions": [], "starting_npcs": [],
            "starting_adventures": [{"id": "continental-or-c02-v1", "basis": "Synthetic consideration"},
                                    {"id": "regional-or-vy-w-v1", "basis": "Synthetic same station"}],
            "preferences": load(ROOT, Path("campaigns/valenthia/experience.json"))["preferences"],
            "preparation": {"era": "Synthetic setting era", "era_basis": "Fixture only",
                            "allowed_geography_ids": ["atlas.ilarath.41384903"],
                            "starting_location_id": "atlas.ilarath.41384903",
                            "world_conditions": [], "actor_conditions": [], "faction_conditions": [],
                            "initial_relationships": [], "initial_knowledge": [], "conditional_hooks": [],
                            "conditional_schemes": []}}

class CampaignPreparationTests(unittest.TestCase):
    def test_all_catalogue_roots_have_source_pinned_draft_snapshots(self):
        rows = load(ROOT, CATALOGUE)["templates"]
        self.assertGreaterEqual(len(rows), 126)
        for row in rows:
            p = package_snapshot(ROOT, row["id"], rows)
            self.assertEqual(p["pins"][row["source"]["path"]], row["source"]["blob"])
        self.assertTrue(package_snapshot(ROOT, "city-gorvath-v1")["holds"])

    def test_kestrel_reuse_and_no_automatic_discovery_or_gameplay(self):
        p = prepare(seed(), "a"*40)
        self.assertEqual(p["canonical_definition_ids"].count("regional-or-vy-w-v1"), 1)
        self.assertEqual(p["packages"][0]["reuses_template_id"], "regional-or-vy-w-v1")
        self.assertFalse(p["production_activation_allowed"])
        self.assertFalse(p["actual_gameplay_advanced"])
        self.assertTrue(p["adoption_holds"])
        self.assertEqual(p["seed"]["starting_discoveries"], [])

    def test_wrong_site_and_existing_instance_rejected(self):
        x = seed()
        x["scene"]["location"] = "Other place"
        with self.assertRaisesRegex(ValueError, "location ID mismatch"):
            prepare(x, "a"*40)
        x = seed()
        x["campaign_id"] = "valenthia"
        with self.assertRaisesRegex(ValueError, "new campaign ID"):
            prepare(x, "a"*40)

    def test_exact_preparation_cli_and_isolated_staged_export(self):
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            raw = folder / "seed.json"
            prepared = folder / "preparation.json"
            out = folder / "export"
            raw.write_text(json.dumps(seed()), encoding="utf-8")
            p = subprocess.check_output(["python3", "-m", "automation.campaign_preparation", str(raw)],
                                        cwd=ROOT, text=True)
            prepared.write_text(p, encoding="utf-8")
            checked = subprocess.check_output(["python3", "-m", "automation.campaign_preparation",
                                               str(prepared), "--verify"], cwd=ROOT, text=True)
            self.assertEqual(json.loads(checked)["status"], "verified")
            subprocess.check_output(["node", "engine/init-campaign.mjs", str(prepared), str(out)],
                                    cwd=ROOT, text=True)
            base = out / "campaigns/fixture-preparation-staged"
            self.assertEqual(json.loads((base / "activation.json").read_text())["mode"], "staged")
            live = json.loads((base / "live/current.json").read_text())
            self.assertEqual(live["revision"], 0)
            self.assertEqual(live["state"]["schemes"], {})
            self.assertEqual(json.loads((base / "prep/preparation.json").read_text()), json.loads(p))
            self.assertFalse((ROOT / "campaigns/fixture-preparation-staged").exists())
            changed = json.loads(p)
            changed["source_pins"]["content/adventure-templates/index.json"] = "0"*40
            prepared.write_text(json.dumps(changed), encoding="utf-8")
            with self.assertRaises(subprocess.CalledProcessError):
                subprocess.check_output(["python3", "-m", "automation.campaign_preparation",
                                         str(prepared), "--verify"], cwd=ROOT, stderr=subprocess.STDOUT)
