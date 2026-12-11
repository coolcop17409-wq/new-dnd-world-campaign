import unittest
from automation.geographic_scope import build, candidate_tags, candidates, resolve

class GeographicScopeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = build()

    def test_city_and_atlas_ids_preserved(self):
        self.assertEqual(len(self.index["cities"]), 34)
        self.assertEqual(self.index["cities"]["ilarath"], "atlas.ilarath.41384903")
        self.assertIn("city.ilarath.site.basin-audience-hall", self.index["nodes"])

    def test_country_query_finds_city_without_eligibility(self):
        scope, tags = candidate_tags(self.index, "Ilvaran")
        self.assertEqual(scope, "geo.polity.ilvaran")
        self.assertIn("ilarath", tags)
        local = candidates(self.index, "atlas.ilarath.41384903", "factions")
        broader = candidates(self.index, scope, "factions")
        self.assertTrue(local["candidates"])
        self.assertTrue({x["id"] for x in local["candidates"]} <= {x["id"] for x in broader["candidates"]})
        self.assertTrue(all(x["eligibility"] == "not_evaluated" for x in broader["candidates"]))

    def test_maritime_state_does_not_leak_city_across_continents(self):
        _, arden = candidate_tags(self.index, "geo.region.arden")
        _, namarra = candidate_tags(self.index, "geo.region.namarra")
        _, talassar = candidate_tags(self.index, "geo.polity.talassar")
        self.assertIn("talaris", arden)
        self.assertNotIn("merovar", arden)
        self.assertIn("merovar", namarra)
        self.assertNotIn("talaris", namarra)
        self.assertTrue({"talaris", "merovar"} <= set(talassar))

    def test_ambiguous_and_unknown_labels_fail(self):
        with self.assertRaisesRegex(ValueError, "ambiguous"):
            resolve(self.index, "Allhaven")
        with self.assertRaisesRegex(ValueError, "Unknown"):
            resolve(self.index, "invented-place-fixture")

    def test_site_does_not_assert_access_or_knowledge(self):
        id, tags = candidate_tags(self.index, "city.ilarath.site.basin-audience-hall")
        self.assertIn("ilarath", tags)
        self.assertNotIn("ilvaran", tags)
        self.assertNotIn("present", self.index["nodes"][id])
