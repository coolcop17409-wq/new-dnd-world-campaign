"""Synthetic scenes only. Never write a gameplay recovery from these fixtures."""
import csv
import json
import re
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
            original = q.git("rev-parse", f"{second}:{prefix.as_posix()}/two.json")
            save(q.FOLDER / "reviews/two.json", dict(request_id="two", basis="Verified accepted scene.", quest_delivery=supplement))
            hook_file = root / q.FOLDER / "hooks.csv"
            hook_file.write_text(hook_file.read_text().replace("ready", "retired"))
            commit("repair evidence and retire hook prospectively")
            arcs, hooks, edges, state, area, _, checkpoint = q.evaluate()
            self.assertEqual(checkpoint, "D430-c")
            self.assertEqual(state["a"]["misses"], 2)
            self.assertTrue(any("DEVELOPMENT FAILURE" in msg for msg in q.findings(arcs, hooks, edges, state, area)))
            self.assertEqual(q.git("rev-parse", f"HEAD:{prefix.as_posix()}/two.json"), original)
            q.pinned_hooks.cache_clear()

    def test_checked_in_baseline_has_real_sources_and_reproducible_packet(self):
        arcs, hooks, edges = q.catalogue()
        base = q.jsonfile(q.FOLDER / "baseline.json")
        for row in base["records"]:
            q.event_source(row["source"])
        self.assertTrue(all(h["arc"] in arcs for h in hooks.values()))
        self.assertTrue(edges)


def city_portfolios(root):
    """Resolve each city's actual registered principal and support owners."""
    portfolios = {}
    folder = root / "prep/dm-only/city-adventures"
    navigation = root / "prep/dm-only/adventures/cities"
    for index in sorted(navigation.glob("*.md")):
        for section in re.split(r"(?m)^## ", index.read_text(encoding="utf-8"))[1:]:
            match = re.search(
                r"\*\*Principal adventure:\*\* [^\n]*?\(\.\./\.\./city-adventures/([a-z0-9-]+)\.md\)",
                section)
            if not match:
                continue
            city = match.group(1)
            if city in portfolios:
                raise ValueError("Duplicate city portfolio: " + city)
            links = set(re.findall(r"\(\.\./\.\./city-adventures/([^()#]+\.md)(?:#[^()]*)?\)", section))
            owners = {folder / link for link in links if not link.startswith("reviews/")}
            if folder / (city + ".md") not in owners or not all(p.is_file() for p in owners):
                raise ValueError("Missing city portfolio source: " + city)
            portfolios[city] = owners
    return portfolios


def markdown_sections(text):
    """Read heading scopes without requiring a particular level or exact title."""
    headings = list(re.finditer(r"(?m)^(#{1,6})\s+(.+)$", text))
    sections = []
    for index, heading in enumerate(headings):
        level = len(heading[1])
        end = next((other.start() for other in headings[index + 1:]
                    if len(other[1]) <= level), len(text))
        sections.append((heading[2], text[heading.end():end]))
    return sections


def narrative_words(text):
    # Links and headings establish routing, not playable content. Table cells,
    # labelled paragraphs and ordinary prose are all legitimate authoring forms.
    text = re.sub(r"\[[^\]]*\]\([^)]*\)", "", text)
    text = re.sub(r"(?m)^#{1,6}[^\n]*", "", text)
    return len(re.findall(r"\b[\w’'-]+\b", text))


def substantive_entries(text):
    """Count separate definitions, not a contents list or repeated subheadings."""
    headings = list(re.finditer(r"(?m)^(#{1,6})\s+(.+)$", text))
    if headings:
        level = min(len(h[1]) for h in headings)
        starts = [h for h in headings if len(h[1]) == level]
        entries = [(h[2], text[h.end():starts[i + 1].start() if i + 1 < len(starts) else len(text)])
                   for i, h in enumerate(starts)]
        prelude = text[:starts[0].start()]
    else:
        entries = []
        prelude = text
    # Several city owners use bold named entries or a situation matrix before
    # their first subheading. Do not count labels inside an already counted node.
    for paragraph in re.split(r"\n\s*\n", prelude):
        label = re.match(r"\s*(?:[-*]\s+)?\*\*([^\n]+?)\*\*", paragraph)
        if label:
            entries.append((label[1], paragraph[label.end():]))
    for row in prelude.splitlines():
        if row.startswith("|"):
            cells = row.strip("| ").split("|")
            if len(cells) >= 2:
                entries.append((cells[0], " ".join(cells[1:])))
    return {re.sub(r"[^\w]+", " ", name).strip().casefold()
            for name, body in entries if narrative_words(body) >= 40}


def city_structure_findings(city, documents):
    """Lower-bound content safeguards, not a narrative score or G2/G3 approval.

    The author may organize prose as chapters, a situation network, tables or
    linked support packets. Reviews/indices cannot stand in for actual scenes.
    """
    sections = [section for text in documents.values() for section in markdown_sections(text)]
    principal = next(text for path, text in documents.items()
                     if path.name == city + ".md" and path.parent.name == "city-adventures")
    situations = [(title, body) for title, body in markdown_sections(principal)
                  if re.search(r"situation|chapters|opening.*progress|network.*(?:sequence|adventures)|keyed (?:sites|places)|site keys", title, re.I)]
    # The broadest matched section contains its nested headings; counting just
    # one eligible network prevents counting the same scene twice.
    scene_counts = [len(substantive_entries(body)) for _, body in situations
                    if narrative_words(body) >= 300]
    findings = []
    if not scene_counts or max(scene_counts) < 3:
        findings.append("at least three substantive situation definitions in the principal adventure")
    situation_text = "\n".join(body for _, body in situations)
    if not re.search(r"\b(?:alternative|bypass|withdraw|retreat|decline|leave|instead|either)\b", situation_text, re.I):
        findings.append("player alternatives or withdrawal within the situation network")

    independent = [(title, body) for title, body in sections
                   if re.search(r"other adventures|independent adventure|independent.*(?:portfolio|slate)", title, re.I)]
    side_entries = set().union(*(substantive_entries(body) for _, body in independent)) if independent else set()
    if len(side_entries) < 4:
        findings.append("at least four substantive independent adventure definitions, including registered supplements")

    mechanics = "\n".join(body for title, body in sections if re.search(
        r"mechanic|danger|hazard|encounter|combat|rules|opposition.*provenance|at play", title, re.I))
    if narrative_words(mechanics) < 100 or len(set(re.findall(
            r"\b(?:AC|HP|DC|save|attack|cover|terrain|movement|concentration|initiative)\b", mechanics, re.I))) < 3:
        findings.append("substantive encounter mechanics and tactical conditions")
    if not re.search(r"\b(?:G3|preflight|pre-activation|activation|attending.party|actual.party)\b", mechanics, re.I):
        findings.append("actual-party encounter preparation gate")

    aftermath = "\n".join(body for title, body in sections if re.search(
        r"afterward|aftermath|ending|closure|outcome|consequence|lasting|independent.*(?:progress|movement|clock|time)|resolutions", title, re.I))
    if narrative_words(aftermath) < 80:
        findings.append("substantive independent progression, outcomes or aftermath")
    return findings


class CityAdventureCoverageTests(unittest.TestCase):
    def test_city_adventures_retain_substantive_play_structure(self):
        for city, owners in city_portfolios(q.ROOT).items():
            with self.subTest(city=city):
                documents = {path: path.read_text(encoding="utf-8") for path in owners}
                self.assertEqual(city_structure_findings(city, documents), [])

    def test_names_and_review_labels_cannot_replace_actual_adventures(self):
        # Regression for the earlier routing-only tests: every name, channel,
        # rule label and review can survive while the adventure itself is gone.
        _, hooks, _ = q.catalogue()
        with (q.ROOT / "prep/dm-only/npcs/city-cast.csv").open(newline="", encoding="utf-8") as source:
            cast = list(csv.DictReader(source))
        tokens = "\n".join([row["name"] for row in cast]
                           + [h[key] for h in hooks.values() for key in ("actor", "channel")]
                           + ["2014 Monster Manual", "G3 AC HP DC cover", "C01 T01"])
        for city, owners in city_portfolios(q.ROOT).items():
            with self.subTest(city=city):
                findings = city_structure_findings(city, {path: tokens for path in owners})
                self.assertTrue(any("situation definitions" in item for item in findings))
                self.assertTrue(any("independent adventure definitions" in item for item in findings))
                self.assertTrue(any("encounter mechanics" in item for item in findings))
                self.assertTrue(any("aftermath" in item for item in findings))

    def test_losing_main_situations_is_not_hidden_by_a_large_side_portfolio(self):
        # Keep the rest of a substantial real portfolio, including its source
        # labels and review. A large word count elsewhere cannot replace the
        # principal adventure's missing playable situations.
        city = "bellhaven"
        owners = city_portfolios(q.ROOT)[city]
        documents = {path: path.read_text(encoding="utf-8") for path in owners}
        principal = q.ROOT / "prep/dm-only/city-adventures/bellhaven.md"
        original = documents[principal]
        candidates = [(title, body) for title, body in markdown_sections(original)
                      if re.search(r"chapters|situation", title, re.I)
                      and len(substantive_entries(body)) >= 3]
        self.assertTrue(candidates, "The mutation needs a real multi-situation owner")
        for _, body in candidates:
            documents[principal] = documents[principal].replace(body, "\nNames, links and review retained.\n")
        self.assertTrue(any("situation definitions" in item
                            for item in city_structure_findings(city, documents)))

    def test_city_cast_names_and_spoken_forms(self):
        root = q.ROOT
        portfolios = city_portfolios(root)
        with (root / "prep/dm-only/npcs/city-cast.csv").open(newline="", encoding="utf-8") as source:
            cast = list(csv.DictReader(source))
        self.assertTrue(cast)
        full_names = set()
        spoken = set()
        names_by_city = {}
        for person in cast:
            city = person["city"]
            name = person["name"].strip().casefold()
            familiar = person["spoken_name"].strip().casefold()
            self.assertTrue(name and familiar)
            self.assertNotIn(name, full_names, "Repeated full city name")
            self.assertNotIn((city, familiar), spoken, "Ambiguous spoken name in the same city")
            full_names.add(name)
            spoken.add((city, familiar))
            self.assertIn(city, portfolios)
            self.assertIn(root / person["owner"], portfolios[city])
            names_by_city.setdefault(city, set()).add(person["name"])
        # The same familiar name in distant cities is legitimate. Use the full
        # established name/role when both identities are relevant to a scene.
        maps = {p.stem for p in (root / "content/city-maps").glob("*.json")}
        self.assertEqual(set(names_by_city), maps)
        for city, names in names_by_city.items():
            with self.subTest(city=city):
                text = "\n".join(p.read_text(encoding="utf-8") for p in portfolios[city])
                for name in names:
                    self.assertIn(name.casefold(), text.casefold(), f"{city}: missing cast member {name}")

    def test_established_cities_have_local_delivery_and_clock_owners(self):
        root = q.ROOT
        cities = {path.stem for path in (root / "content/city-maps").glob("*.json")}
        self.assertTrue(cities)
        folder = root / "prep/dm-only/city-adventures"
        portfolios = city_portfolios(root)
        self.assertEqual(set(portfolios), cities)
        registered = set().union(*portfolios.values())
        self.assertEqual(sum(map(len, portfolios.values())), len(registered),
                         "A city document belongs to multiple portfolios")
        actual = {p for p in folder.rglob("*.md")
                  if p != folder / "README.md" and "reviews" not in p.relative_to(folder).parts}
        self.assertEqual(registered, actual, "Unregistered or missing city support owner")
        arcs, hooks, edges = q.catalogue()
        with (root / "prep/dm-only/quest-delivery/news-channels.csv").open(newline="", encoding="utf-8") as stream:
            news = list(csv.DictReader(stream))
        with (root / "prep/dm-only/world-development/faction-plans.csv").open(newline="", encoding="utf-8") as stream:
            plans = list(csv.DictReader(stream))
        self.assertIn("campaign/continuity/city-adventure-rubric.md", (folder / "README.md").read_text())
        for city in sorted(cities):
            with self.subTest(city=city):
                arc = "city-" + city
                owner = arcs[arc]["owner"]
                self.assertEqual(root / owner, folder / (city + ".md"))
                corpus = "\n".join(p.read_text(encoding="utf-8") for p in portfolios[city])
                local = [h for h in hooks.values() if h["arc"] == arc and h["readiness"] == "ready"]
                self.assertGreaterEqual(len({h["actor"] for h in local}), 2)
                self.assertGreaterEqual(len({h["channel"] for h in local}), 2)
                for h in local:
                    self.assertIn(city, h["regions"].split())
                    self.assertNotIn("party", h["regions"].split())
                    self.assertTrue(h["opening"].strip() and h["condition"].strip())
                    # The delivery table owns the current exact wording. The
                    # relevant named source must exist in the registered city
                    # portfolio, not necessarily in the old principal paragraph.
                    self.assertTrue(h["opening"] in corpus or h["channel"].replace("’", "'").casefold() in corpus.replace("’", "'").casefold()
                                    or h["actor"] in corpus, f"{city}: ungrounded hook {h['id']}")
                    self.assertIn(h, q.reachable(hooks, {"region": city, "access": [h["actor"]]}))
                    self.assertNotIn(h, q.reachable(hooks, {"region": city, "access": []}))
                self.assertTrue(any(n["arc"] == arc and root / n["owner"] in portfolios[city] and
                                    n["source_hook"] in {h["id"] for h in local} for n in news))
                self.assertTrue(any(root / p["source"] in portfolios[city] and city in p["regions"].split()
                                    for p in plans))
                # Every registered independent local delivery ID must route to
                # the correct portfolio, even when its owner is a supplement.
                for key, record in arcs.items():
                    if key == arc or key.startswith(arc + "-"):
                        self.assertIn(root / record["owner"], portfolios[city], key)
                self.assertIn("2014", corpus)
                self.assertRegex(corpus, r"(?:Monster Manual|MM\b|monster-manual|bestiary)")
                self.assertNotIn("**T01 ·", (root / owner).read_text())
                review = (folder / "reviews" / (city + ".md")).read_text(encoding="utf-8")
                # Verify evidence exists for every rubric dimension and desk
                # trace, allowing table rows or labelled narrative, not fixed
                # headings. Structural evidence does not certify the score,
                # replace G2/G3 or assert that a hypothetical test passed.
                for position in range(1, 13):
                    self.assertRegex(review, rf"(?m)^\|\s*C{position:02}(?:\s|\|).*\|")
                    self.assertRegex(review, rf"(?m)^(?:\|\s*|\s*[-*]?\s*\*\*|\s*[-*]\s+)T{position:02}(?:\s|[.·:|*]).+")


if __name__ == "__main__":
    unittest.main()
