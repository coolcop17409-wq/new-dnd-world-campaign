"""Compatibility CLI and live connector must use the same hierarchy semantics."""
import copy
import json
import subprocess
import unittest
from automation.geographic_scope import ROOT, HIERARCHY, build, candidate_tags, candidates, resolve


class GeographicScopeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = build()

    def test_city_and_atlas_ids_preserved(self):
        self.assertEqual(len(self.index["cities"]), 34)
        self.assertEqual(self.index["cities"]["ilarath"], "atlas.ilarath.41384903")
        self.assertIn("city.ilarath.site.basin-audience-hall", self.index["nodes"])
        self.assertEqual(resolve(self.index, "city.caereth.site.mercy-steps-hospice"),
                         "atlas.mercy-steps-hospice.2300d664")
        self.assertEqual(self.index["authority"], HIERARCHY)

    def test_country_query_finds_city_without_eligibility(self):
        scope, tags = candidate_tags(self.index, "Ilvaran")
        self.assertEqual(scope, "world.state.ilvaran")
        self.assertIn("ilarath", tags)
        local = candidates(self.index, "atlas.ilarath.41384903", "factions")
        broader = candidates(self.index, scope, "factions")
        self.assertEqual(len(local["candidates"]), 7)
        self.assertEqual({x["id"] for x in local["candidates"]},
                         {x["id"] for x in broader["candidates"]})
        self.assertTrue(all(x["eligibility"] == "not_evaluated" for x in broader["candidates"]))

    def test_maritime_state_does_not_leak_city_across_continents(self):
        _, arden = candidate_tags(self.index, "Arden")
        _, namarra = candidate_tags(self.index, "Namarra")
        _, talassar = candidate_tags(self.index, "Talassar")
        self.assertIn("talaris", arden)
        self.assertNotIn("merovar", arden)
        self.assertIn("merovar", namarra)
        self.assertNotIn("talaris", namarra)
        self.assertTrue({"talaris", "merovar"} <= set(talassar))

    def test_ambiguous_and_unknown_labels_fail(self):
        ambiguous = copy.deepcopy(self.index)
        ambiguous["nodes"]["world.state.ilvaran"]["tags"].append("synthetic-common-name")
        ambiguous["nodes"]["atlas.ilarath.41384903"]["tags"].append("synthetic-common-name")
        with self.assertRaisesRegex(ValueError, "ambiguous"):
            resolve(ambiguous, "synthetic-common-name")
        with self.assertRaisesRegex(ValueError, "Unknown"):
            resolve(self.index, "invented-place-fixture")
        # A city-state is a single identity now, rather than two colliding names.
        self.assertEqual(resolve(self.index, "Allhaven"), "atlas.allhaven.e1357ddf")

    def test_site_context_includes_ancestors_without_sibling_cities_or_access(self):
        identity, tags = candidate_tags(self.index, "city.ilarath.site.basin-audience-hall")
        self.assertIn("ilarath", tags)
        self.assertIn("ilvaran", tags)
        self.assertNotIn("orsaven", tags)
        self.assertNotIn("present", self.index["nodes"][identity])
        self.assertNotIn("discovered", self.index["nodes"][identity])

    def test_stale_generated_view_cannot_bypass_hierarchy_sources(self):
        stale = copy.deepcopy(self.index)
        stale["source_pins"][HIERARCHY] = "0" * 40
        with self.assertRaisesRegex(ValueError, "Stale geographic source pin"):
            candidates(stale, "Ilvaran", "factions")
        with self.assertRaisesRegex(ValueError, "canonical hierarchy"):
            candidates({**self.index, "authority": "other.json"}, "Ilvaran", "factions")

    def test_legacy_ids_and_held_navigation_are_preserved_without_new_authority(self):
        self.assertEqual(resolve(self.index, "geo.polity.ilvaran"), "world.state.ilvaran")
        self.assertEqual(resolve(self.index, "geo.region.arden"), "world.continent.arden")
        self.assertEqual(resolve(self.index, "geo.jurisdiction.dunwall"), "atlas.dunwall-crossing.db40cd03")
        self.assertIn("geo.polity.bracken-march", self.index["nodes"])
        self.assertTrue(any(n.get("baseline_selection") == "held" for n in self.index["nodes"].values()))
        altered = copy.deepcopy(self.index)
        altered["nodes"]["atlas.ilarath.41384903"]["parent_ids"] = []
        with self.assertRaisesRegex(ValueError, "differs from canonical"):
            candidates(altered, "Ilvaran", "factions")

    def test_live_connector_and_cli_candidate_parity(self):
        # Separate implementations share one canonical graph. Test the useful
        # country, city, site, city-state and divided maritime-state boundaries.
        scopes = ["Ilvaran", "Ilarath", "Orsaven", "Arden", "Namarra", "Talassar", "Allhaven",
                  "city.ilarath.site.basin-audience-hall"]
        code = '''const fs=require("fs");const load=p=>new Function("return "+fs.readFileSync("engine/"+p,"utf8"))();const A=load("legacy-adapter.js")(),G=load("geography.js")(),F=load("information-network.js")(A),X=load("interfaces.js")(A,F,G);const graph=G.compile(JSON.parse(fs.readFileSync("world/geography/hierarchy-v1.json","utf8")));const raw=fs.readFileSync("prep/dm-only/world-development/faction-plans.csv","utf8"),scopes=JSON.parse(process.argv[1]);console.log(JSON.stringify(Object.fromEntries(scopes.map(scope=>[scope,X.rows("faction",raw,{regions:[scope]},graph).map(x=>x.id).sort()]))));'''
        actual = json.loads(subprocess.check_output(["node", "-e", code, json.dumps(scopes)], cwd=ROOT))
        for scope in scopes:
            self.assertEqual(sorted(x["id"] for x in candidates(self.index, scope, "factions")["candidates"]),
                             actual[scope], scope)


if __name__ == "__main__":
    unittest.main()
