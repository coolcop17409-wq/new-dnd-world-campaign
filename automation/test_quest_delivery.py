"""Synthetic scenes only. Never write a gameplay recovery from these fixtures."""
import csv
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from automation import quest_delivery as q


class QuestWatchdogTests(unittest.TestCase):
    def test_local_catalogue_scale_keeps_owner_and_scale_guards(self):
        with tempfile.TemporaryDirectory() as td, patch.object(q, "ROOT", Path(td)):
            owner = Path(td) / "local.md"
            owner.write_text("A voluntary local activity.")
            arc = dict(id="local", scale="local", owner="local.md")
            with patch.object(q, "table", side_effect=lambda name: [arc] if name == "arcs.csv" else []):
                self.assertIn("local", q.catalogue()[0])
                arc["scale"] = "unknown"
                with self.assertRaisesRegex(ValueError, "invalid owner/scale"):
                    q.catalogue()
                arc["scale"] = "local"
                owner.unlink()
                with self.assertRaisesRegex(ValueError, "invalid owner/scale"):
                    q.catalogue()

    def test_local_openings_do_not_replace_substantial_storylines(self):
        self.arcs["c"]["scale"] = "local"
        issues = q.findings(self.arcs, self.hooks, self.edges, self.state, self.area)
        self.assertTrue(any("2 distinct reachable storylines" in s for s in issues))
        self.state["c"]["misses"] = 2
        issues = q.findings(self.arcs, self.hooks, self.edges, self.state, self.area)
        self.assertTrue(any("DELIVERY FAILURE c:" in s for s in issues))
        self.assertFalse(any("CONNECTION GAP c:" in s for s in issues))

    def setUp(self):
        self.arcs = {i: {"id": i, "scale": "major", "chapter": "next", "blocker": "none"} for i in "abc"}
        self.hooks = {
            i + channel: dict(id=i + channel, arc=i, actor=i, regions="r", channel=channel,
                              triggers="npc arrival rest", readiness="ready")
            for i in self.arcs for channel in ["witness", "archive"]
        }
        self.edges = [dict(arc=i, node=node) for i in self.arcs for node in ["person", "site"]]
        self.state = {i: q.fresh() for i in self.arcs}
        self.area = dict(region="r", access=list("abc"), focus="open")
        self.day = 10

    def play(self, outcomes=(), actors=("a",), *, through=None, area=None, triggers=("npc",), private=False):
        end = self.day if through is None else through
        area = self.area if area is None else area
        event = dict(event_id="E", accepted=True, owner_paths=[
            "prep/dm-only/secret.md" if private else "campaign/continuity/session-log.md"])
        entry = dict(source_checkpoint=f"D{self.day}-s", destination_checkpoint=f"D{end}-d",
                     request_id="test", events=[event])
        scene = dict(area, event="E", day=end, actors=list(actors), triggers=list(triggers),
                     checks=[dict(arc=arc, outcome=kind, reason="specific observed reason") for arc, kind in outcomes])
        self.area, self.day = q.review(entry, {"scenes": [scene]}, self.state, self.hooks, self.area, self.day)

    def alerts(self):
        return "\n".join(q.findings(self.arcs, self.hooks, self.edges, self.state, self.area))

    def test_one_then_two_real_misses_then_delivery(self):
        self.play([("a", "missed")])
        self.assertIn("PRIORITY a", self.alerts())
        self.play([("a", "missed")])
        self.assertIn("DELIVERY FAILURE a", self.alerts())
        self.assertIsNone(self.state["a"]["last_intro"])
        self.play([("a", "introduced"), ("a", "accepted")])
        self.assertEqual(self.state["a"]["total_misses"], 2)
        self.assertEqual(self.state["a"]["misses"], 0)
        self.assertEqual(self.state["a"]["status"], "active")
        self.assertNotIn("FAILURE", self.alerts())

    def test_quiet_insufficient_knowledge_and_competing_delivery(self):
        self.play([("a", "ineligible")])
        self.play([("a", "other-opening"), ("b", "discovered")], ("a", "b"))
        self.assertEqual(self.state["a"]["total_misses"], 0)
        with self.assertRaisesRegex(ValueError, "no actual delivery"):
            self.play([("a", "other-opening")])

    def test_available_days_and_paused_periods(self):
        self.play([], (), through=29, triggers=("rest",))
        self.assertNotIn("REVIEW a", self.alerts())
        self.play([], (), through=30, triggers=("rest",))
        self.assertIn("20 available campaign days", self.alerts())
        self.play([("a", "introduced"), ("a", "deferred")])
        self.play([], (), through=130, triggers=("rest",))
        self.assertNotIn("REVIEW a:", self.alerts())
        self.assertEqual(self.state["a"]["days"], 20)
        self.play([("a", "resumed")])
        self.assertEqual(self.state["a"]["status"], "offered")
        self.play([("a", "progress")])
        self.assertEqual(self.state["a"]["days"], 0)

    def test_estate_focus_and_travel_exclude_time(self):
        focus = dict(self.area, focus="player-focus", reason="Chosen season at the estate.")
        self.play([], (), area=focus)
        self.play([], (), through=110, area=dict(self.area, focus="open", region="away"), triggers=("arrival",))
        self.play([], (), through=180, area=dict(self.area, region="r"), triggers=("arrival",))
        self.assertEqual(self.state["a"]["days"], 0)

    def test_refusal_and_closure_are_suppressed(self):
        self.play([("a", "introduced"), ("a", "declined")])
        self.play([])
        with self.assertRaisesRegex(ValueError, "inactive|declined"):
            self.play([("a", "introduced")])
        self.play([("a", "resumed"), ("a", "accepted"), ("a", "closed")])
        self.assertNotIn("a", {x for x in self.state if self.state[x]["status"] not in q.INACTIVE})
        with self.assertRaisesRegex(ValueError, "resume requires"):
            self.play([("a", "resumed")])

    def test_count_distinct_available_arcs_and_independent_routes(self):
        self.assertEqual(self.alerts(), "")
        self.area["access"] = ["a", "b"]
        self.assertIn("2 distinct", self.alerts())
        self.hooks["awitness"]["readiness"] = "blocked"
        self.assertIn("CONNECTION GAP a", self.alerts())
        self.hooks["aarchive"]["readiness"] = "retired"
        self.assertIn("DEVELOPMENT FAILURE a", self.alerts())
        self.edges = [e for e in self.edges if e["node"] == "site"]
        self.assertIn("HISTORY GAP a", self.alerts())

    def test_missing_records_are_detectable_and_never_counted_as_a_miss(self):
        with self.assertRaisesRegex(ValueError, "missing decision"):
            self.play([])
        self.assertIsNone(self.state["a"]["last_miss"])
        with self.assertRaisesRegex(ValueError, "without an introduction"):
            self.play([("a", "accepted")])
        with self.assertRaisesRegex(ValueError, "private-only"):
            self.play([("a", "introduced")], private=True)

    def test_empty_receipt_only_for_ordinary_gameplay(self):
        entry = dict(source_checkpoint="D10-s", destination_checkpoint="D10-d", events=[], request_id="test")
        for receipt in (None, {}, {"scenes": []}):
            with self.assertRaises(ValueError):
                q.review(entry, receipt, self.state, self.hooks, self.area, self.day)
        receipt = {"scenes": [], "ordinary": "Continuing the same combat round."}
        self.assertEqual(q.review(entry, receipt, self.state, self.hooks, self.area, self.day), (self.area, 10))
        entry["events"] = [dict(event_id="quest", accepted=True, owner_paths=["campaign/continuity/quests.md"])]
        with self.assertRaisesRegex(ValueError, "quest owner event"):
            q.review(entry, receipt, self.state, self.hooks, self.area, self.day)
        entry["destination_checkpoint"] = "D11-d"
        with self.assertRaises(ValueError):
            q.review(entry, receipt, self.state, self.hooks, self.area, self.day)

    def test_replay_depends_on_checkpoint_order_and_rejects_gaps_and_forks(self):
        base = {"cutover_commit": "e" * 40}
        rows = {"A.json": dict(mode="accepted_play", request_id="A", source_checkpoint="start", destination_checkpoint="next"),
                "B.json": dict(mode="accepted_play", request_id="B", source_checkpoint="next", destination_checkpoint="end")}
        with (
            tempfile.TemporaryDirectory() as td,
            patch.object(q, "ROOT", Path(td)),
            patch.object(q, "git", return_value="A\tB.json\nA\tA.json"),
            patch.object(q, "jsonfile", side_effect=rows.__getitem__),
        ):
            self.assertEqual([r["request_id"] for r in q.suffix(base, "start")], ["A", "B"])
            rows["B.json"]["source_checkpoint"] = "start"
            with self.assertRaisesRegex(ValueError, "fork"):
                q.suffix(base, "start")
            rows["B.json"]["source_checkpoint"] = "elsewhere"
            with self.assertRaisesRegex(ValueError, "disconnected"):
                q.suffix(base, "start")

    def test_replay_actual_git_history_and_repair_without_changing_original(self):
        with tempfile.TemporaryDirectory() as td, patch.object(q, "ROOT", Path(td)):
            root = Path(td)
            def commit(message):
                q.git("add", ".")
                q.git("commit", "-qm", message)
                return q.git("rev-parse", "HEAD")

            def save(path, data):
                target = root / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(json.dumps(data))

            q.git("init", "-q")
            q.git("config", "user.name", "Test")
            q.git("config", "user.email", "test@example.invalid")
            prefix = Path("automation/recovery/chunks/D430")
            save(prefix / "anchor.json", {"destination_checkpoint": "D430-a"})
            cutover = commit("pre-adoption gameplay")
            (root / q.FOLDER).mkdir(parents=True)
            owner = "outline.md"
            (root / owner).write_text("Synthetic source.")
            for name, rows in [
                ("arcs", [dict(id="a", title="Example", scale="major", owner=owner, chapter="Next", blocker="None")]),
                ("connections", [dict(arc="a", node="port", type="place", relationship="access", source=owner)]),
                ("hooks", [dict(id="local", arc="a", channel="witness", regions="r", actor="a",
                                triggers="npc", opening="Ask.", condition="At port.", readiness="ready")])
            ]:
                with (root / q.FOLDER / (name + ".csv")).open("w") as f:
                    writer = csv.DictWriter(f, rows[0], lineterminator="\n")
                    writer.writeheader()
                    writer.writerows(rows)
            save(q.FOLDER / "baseline.json", dict(self.area, anchor=str(prefix / "anchor.json"), day=430,
                                                  cutover_commit=cutover, records=[]))
            commit("adopt the first queue")
            def turn(rid, source, dest, base, with_receipt):
                event = dict(event_id=rid, accepted=True, owner_paths=["campaign/continuity/session-log.md"])
                receipt = {"scenes": [dict(self.area, triggers=["npc"], actors=["a"], day=430, event=rid,
                    checks=[dict(arc="a", outcome="missed", reason="Compatible scene passed.")])]}
                entry = dict(request_id=rid, mode="accepted_play", events=[event], source_checkpoint=source,
                             destination_checkpoint=dest, base_commit=base)
                if with_receipt:
                    entry["quest_delivery"] = receipt
                save(prefix / (rid + ".json"), entry)
                return receipt, commit(rid)
            _, first = turn("one", "D430-a", "D430-b", cutover, True)
            supplement, second = turn("two", "D430-b", "D430-c", first, False)
            with self.assertRaisesRegex(ValueError, "two: missing quest_delivery"):
                q.evaluate()
            original = q.git("rev-parse", f"{second}:{prefix}/two.json")
            save(q.FOLDER / "reviews/two.json", dict(request_id="two", basis="Verified accepted scene.", quest_delivery=supplement))
            hook_file = root / q.FOLDER / "hooks.csv"
            hook_file.write_text(hook_file.read_text().replace("ready", "retired"))
            commit("repair evidence and retire hook prospectively")
            arcs, hooks, edges, state, area, _, checkpoint = q.evaluate()
            self.assertEqual(checkpoint, "D430-c")
            self.assertEqual(state["a"]["misses"], 2)
            self.assertTrue(any("DEVELOPMENT FAILURE" in msg for msg in q.findings(arcs, hooks, edges, state, area)))
            self.assertEqual(q.git("rev-parse", f"HEAD:{prefix}/two.json"), original)
            q.pinned_hooks.cache_clear()

    def test_checked_in_baseline_has_real_sources_and_reproducible_packet(self):
        arcs, hooks, edges = q.catalogue()
        base = q.jsonfile(q.FOLDER / "baseline.json")
        for row in base["records"]:
            q.event_source(row["source"])
        self.assertTrue(all(h["arc"] in arcs for h in hooks.values()))
        self.assertTrue(edges)


class CityAdventureCoverageTests(unittest.TestCase):
    def test_city_cast_names_and_spoken_forms(self):
        root = q.ROOT
        with (root / "prep/dm-only/npcs/city-cast.csv").open(newline="") as source:
            cast = list(csv.DictReader(source))
        self.assertTrue(cast)
        for column in ("name", "spoken_name"):
            values = [person[column].strip().casefold() for person in cast]
            self.assertNotIn("", values)
            self.assertEqual(len(values), len(set(values)), "Repeated city " + column)

        names_by_city = {}
        for person in cast:
            city = person["city"]
            self.assertEqual(person["owner"], f"prep/dm-only/city-adventures/{city}.md")
            names_by_city.setdefault(city, set()).add(person["name"])
        maps = {p.stem for p in (root / "content/city-maps").glob("*.json")}
        self.assertEqual(set(names_by_city), maps)
        for city, names in names_by_city.items():
            with self.subTest(city=city):
                text = (root / f"prep/dm-only/city-adventures/{city}.md").read_text()
                for name in names:
                    self.assertIn(name, text, f"{city}: missing cast member {name}")
                profiles = text.split("## People to play\n", 1)[1].split("\n## ", 1)[0]
                for line in profiles.splitlines():
                    if line.startswith("**"):
                        name = line[2:].split(",", 1)[0]
                        self.assertIn(name, names, f"{city}: unlisted principal {name}")

    def test_established_cities_have_local_delivery_and_clock_owners(self):
        root = q.ROOT
        cities = {path.stem for path in (root / "content/city-maps").glob("*.json")}
        self.assertTrue(cities)
        folder = root / "prep/dm-only/city-adventures"
        self.assertEqual({path.stem for path in folder.glob("*.md")} - {"README"}, cities)
        arcs, hooks, _ = q.catalogue()
        with (root / "prep/dm-only/quest-delivery/news-channels.csv").open(newline="") as stream:
            news = list(csv.DictReader(stream))
        with (root / "prep/dm-only/world-development/faction-plans.csv").open(newline="") as stream:
            plans = list(csv.DictReader(stream))
        for city in sorted(cities):
            with self.subTest(city=city):
                arc = "city-" + city
                owner = arcs[arc]["owner"]
                self.assertEqual(root / owner, folder / (city + ".md"))
                text = (root / owner).read_text()
                local = [h for h in hooks.values() if h["arc"] == arc and h["readiness"] == "ready"]
                self.assertGreaterEqual(len({h["actor"] for h in local}), 2)
                self.assertGreaterEqual(len({h["channel"] for h in local}), 2)
                for h in local:
                    self.assertIn(city, h["regions"].split())
                    self.assertNotIn("party", h["regions"].split())
                    self.assertIn(h["opening"], text)
                    self.assertIn(h, q.reachable(hooks, {"region": city, "access": [h["actor"]]}))
                    self.assertNotIn(h, q.reachable(hooks, {"region": city, "access": []}))
                self.assertTrue(any(n["arc"] == arc and n["owner"] == owner and
                                    n["source_hook"] in {h["id"] for h in local} for n in news))
                self.assertTrue(any(p["source"] == owner and city in p["regions"].split() for p in plans))
                self.assertIn("campaign/continuity/city-adventure-rubric.md",
                              (folder / "README.md").read_text())
                review = (folder / "reviews" / (city + ".md")).read_text()
                for heading in ("## Arrival", "## Behind the trouble", "## Chapters",
                                "## Running the danger", "## Afterward", "## Other adventures"):
                    self.assertIn(heading, text)
                self.assertIn("**The adventure.** ", text)
                chapters = text.split("## Chapters", 1)[1].split("## Running the danger", 1)[0]
                chapter_titles = [line for line in chapters.splitlines() if line.startswith("### ")]
                self.assertGreaterEqual(len(set(chapter_titles)), 3)
                self.assertIn("**If the party gets ahead.**", chapters)
                danger = text.split("## Running the danger", 1)[1].split("## Afterward", 1)[0]
                self.assertIn("#preparing-an-encounter-for-the-attending-party", danger)
                self.assertIn("**At play.**", danger)
                sides = text.split("## Other adventures", 1)[1].split("## Map and encounter references", 1)[0]
                self.assertGreaterEqual(sum(line.startswith("### ") for line in sides.splitlines()), 4)
                self.assertIn("2014 *Monster Manual*", text)
                self.assertNotIn("**T01 ·", text)
                for position in range(1, 13):
                    self.assertIn(f"| C{position:02} |", review)
                    self.assertIn(f"**T{position:02} ·", review)


if __name__ == "__main__":
    unittest.main()
