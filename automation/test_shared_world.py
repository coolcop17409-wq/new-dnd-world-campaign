"""Reusable baseline integrity and geographic isolation regressions."""
import copy
import json
import tempfile
import unittest
from pathlib import Path

from automation.build_shared_world import ROOT, BASELINE, HIERARCHY, blob, build
from automation.validate_shared_world import validate_hierarchy, verify, verify_source

class SharedWorldTest(unittest.TestCase):
    def setUp(self):
        self.hierarchy = json.loads((ROOT / HIERARCHY).read_text())

    def test_current_world_and_reproducible_curation(self):
        result = verify()
        self.assertEqual(result["city_maps"], 34)
        self.assertEqual(result["kinds"]["state"] + result["kinds"]["city_state"], 29)
        self.assertEqual(result["kinds"]["continent"], 3)
        self.assertGreater(result["actors"], 6)
        self.assertGreater(result["factions"], 5)
        self.assertEqual(result["minor_polities"], 150)
        for path, content in build().items():
            self.assertEqual((ROOT / path).read_text(), content, path)

    def test_duplicate_alias_unknown_parent_and_cycle_rejected(self):
        duplicate = copy.deepcopy(self.hierarchy)
        duplicate["nodes"][1]["aliases"].append(duplicate["nodes"][0]["name"].upper())
        with self.assertRaisesRegex(ValueError, "Ambiguous"):
            validate_hierarchy(duplicate)
        unknown = copy.deepcopy(self.hierarchy)
        unknown["nodes"][0]["parent_ids"].append("world.unknown")
        with self.assertRaisesRegex(ValueError, "Unknown parent"):
            validate_hierarchy(unknown)
        cycle = copy.deepcopy(self.hierarchy)
        cycle["nodes"][0]["parent_ids"].append(cycle["nodes"][0]["id"])
        with self.assertRaisesRegex(ValueError, "cycle"):
            validate_hierarchy(cycle)

    def test_ilvaran_finds_ilarath_but_does_not_imply_access(self):
        nodes = validate_hierarchy(self.hierarchy)
        self.assertEqual(nodes["atlas.ilarath.41384903"]["parent_ids"], ["world.state.ilvaran"])
        self.assertNotIn("accessible", nodes["atlas.ilarath.41384903"])
        self.assertNotIn("discovered", nodes["atlas.ilarath.41384903"])

    def test_multicontinent_state_does_not_make_foreign_city_local(self):
        nodes = validate_hierarchy(self.hierarchy)
        def descendants(identity):
            found = {identity}
            while True:
                updated = found | {i for i, n in nodes.items() if set(n["parent_ids"]) & found}
                if updated == found:
                    return found
                found = updated
        arden = descendants("world.continent.arden")
        talassar = descendants("world.state.talassar")
        cities = self.hierarchy["city_ids"]
        self.assertIn(cities["talaris"], arden)
        self.assertNotIn(cities["merovar"], arden)
        self.assertIn(cities["talaris"], talassar)
        self.assertIn(cities["merovar"], talassar)

    def test_unmapped_regional_entry_remains_held(self):
        nodes = validate_hierarchy(self.hierarchy)
        holds = self.hierarchy["holds"]
        self.assertTrue(holds)
        self.assertTrue(all(nodes[h["id"]]["parent_ids"] == [] for h in holds))
        bad = copy.deepcopy(self.hierarchy)
        bad["holds"] = []
        with self.assertRaisesRegex(ValueError, "Unexplained"):
            validate_hierarchy(bad)

    def test_no_played_state_in_definition(self):
        bad = copy.deepcopy(self.hierarchy)
        bad["nodes"][0]["visited"] = True
        with self.assertRaisesRegex(ValueError, "Played state"):
            validate_hierarchy(bad)
        baseline = json.loads((ROOT / BASELINE).read_text())
        self.assertFalse(any(k in r for r in baseline["actors"] for k in ("alive", "resources", "relationships", "knowledge", "scheme_progress")))

    def test_all_adopted_minors_and_existing_atlas_ids_remain_resolvable(self):
        from automation.build_shared_world import POLITIES, MINOR, compat_slug
        nodes = validate_hierarchy(self.hierarchy)
        labels = {s for n in nodes.values() for s in [n["id"], *n["aliases"]]}
        atlas = json.loads((ROOT / "content/atlas-index.json").read_text())
        self.assertFalse(set(atlas["entries"]) - labels)
        polities = json.loads((ROOT / POLITIES).read_text())
        for name in polities["minor"]:
            identity = "geo.polity." + compat_slug(name).removeprefix("the-")
            self.assertEqual(nodes[identity]["source"]["path"], MINOR)
            self.assertEqual(len(nodes[identity]["parent_ids"]), 1)
        self.assertIn("geo.polity.ilvaran", nodes["world.state.ilvaran"]["aliases"])
        self.assertIn("geo.jurisdiction.dunwall", nodes[self.hierarchy["city_ids"]["dunwall"]]["aliases"])

    def test_campaign_specific_atlas_locators_are_not_independent_seed(self):
        nodes = validate_hierarchy(self.hierarchy)
        identity = "atlas.v-s-awakening-tomb.baa6ea33"
        self.assertEqual(nodes[identity]["baseline_selection"], "held")
        baseline = json.loads((ROOT / BASELINE).read_text())
        self.assertNotIn(identity, {x["id"] for x in baseline["geography"]})
        self.assertTrue(any(n["kind"] == "place" and n.get("baseline_selection") == "held" for n in nodes.values()))

    def test_source_pins_anchors_and_paths_are_guarded(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            path = root / "world.md"
            path.write_text("A sourced identity\n")
            source = {"path": "world.md", "blob": blob(path.read_bytes()), "anchor": "identity"}
            verify_source(root, source)
            path.write_text("Changed source\n")
            with self.assertRaisesRegex(ValueError, "Stale"):
                verify_source(root, source)
            source["path"] = "../world.md"
            with self.assertRaisesRegex(ValueError, "Unsafe"):
                verify_source(root, source)
            source = {"path": "world.md", "blob": blob(path.read_bytes()), "anchor": "missing"}
            with self.assertRaisesRegex(ValueError, "anchor"):
                verify_source(root, source)

if __name__ == "__main__":
    unittest.main()
