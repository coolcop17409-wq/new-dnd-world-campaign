"""Replay accepted quest evidence. The only writable outputs are DM-only views."""
import argparse
import csv
import io
import json
import re
import subprocess
import sys
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FOLDER = Path("prep/dm-only/quest-delivery")
PACKET = ROOT / "runtime/QUEST_DELIVERY.md"
TRIGGERS = {"npc", "arrival", "closure", "return", "rest", "journey", "planning"}
INACTIVE = {"deferred", "declined", "closed"}
PLAY = {"introduced", "accepted", "discovered", "progress", "deferred", "declined", "resumed", "closed"}
GATE = {"missed", "ineligible", "other-opening", "protected"}
DAY = re.compile(r"^D(\d+)(?:-|$)")


def need(ok, message):
    if not ok:
        raise ValueError(message)


def jsonfile(path):
    return json.loads((ROOT / path).read_text())


def day_of(key):
    match = DAY.match(key)
    need(match, f"undated checkpoint {key}")
    return int(match[1])


def strings(value):
    return isinstance(value, list) and all(isinstance(s, str) and s.strip() for s in value) and len(value) == len(set(value))


def table(name, text=None):
    if text is None:
        text = (ROOT / FOLDER / name).read_text()
    rows = list(csv.DictReader(io.StringIO(text)))
    need(all(all(v and v.strip() for v in r.values()) for r in rows), f"empty field in {name}")
    return rows


def keyed(rows):
    result = {r["id"]: r for r in rows}
    need(len(result) == len(rows), "duplicate catalogue ID")
    return result


@lru_cache(maxsize=128)
def event_source(source):
    path, sep, eid = source.partition("#")
    need(sep and re.fullmatch(r"automation/recovery/chunks/D\d+/[A-Z0-9-]+\.json", path), f"invalid evidence source {source}")
    chunk = jsonfile(path)
    need(chunk["mode"] == "accepted_play" and any(
        e.get("accepted") is True and e["event_id"] == eid for e in chunk["events"]
    ), f"no accepted event at {source}")
    return eid


def catalogue():
    arcs = keyed(table("arcs.csv"))
    hooks = keyed(table("hooks.csv"))
    edges = table("connections.csv")
    for arc in arcs.values():
        need(arc["scale"] in {"major", "regional"} and (ROOT / arc["owner"]).is_file(), f"invalid owner/scale {arc['id']}")
    for h in hooks.values():
        need(h["arc"] in arcs and h["readiness"] in {"ready", "blocked", "retired"} and set(h["triggers"].split()) <= TRIGGERS, f"bad hook {h['id']}")
    for e in edges:
        need(e["arc"] in arcs and (e["type"] != "arc" or e["node"] in arcs), f"orphan connection {e}")
        if "#" in e["source"]:
            event_source(e["source"])
        else:
            need((ROOT / e["source"]).is_file(), f"missing connection source {e['source']}")
    return arcs, hooks, edges


def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args], text=True).strip()


@lru_cache(maxsize=64)
def pinned_hooks(blob):
    return keyed(table("hooks.csv", git("cat-file", "blob", blob)))


def historical_hooks(base):
    need(re.fullmatch("[0-9a-f]{40}", base), "missing immutable base commit")
    return pinned_hooks(git("rev-parse", "--verify", f"{base}:{FOLDER}/hooks.csv"))


def fresh():
    return dict(status="unintroduced", last_intro=None, last_progress=None, misses=0, total_misses=0,
                last_miss=None, days=0, hold=None, last_event=None)


def update(state, kind, source, day, note):
    """A recovered event is a pointer, never a prepared opening."""
    status = state["status"]
    if kind == "resumed":
        need(status in {"deferred", "declined"}, "resume requires a player hold or refusal")
        state["status"] = state.pop("held_status")
        state["hold"] = None
    elif kind == "missed":
        need(status not in INACTIVE, "inactive arc counted as a miss")
        state["misses"] += 1
        state["total_misses"] += 1
        state["last_miss"] = (day, source, note)
        return
    else:
        need(status not in INACTIVE, f"{kind} on {status} arc; resolve actual re-engagement first")
        if kind == "introduced":
            state["last_intro"] = (day, source)
            if status == "unintroduced":
                state["status"] = "offered"
        elif kind in {"deferred", "declined"}:
            state["held_status"] = status
            state["status"] = kind
            state["hold"] = note
        else:
            need(kind in {"accepted", "discovered", "progress", "closed"}, f"unknown outcome {kind}")
            need(kind != "accepted" or status in {"offered", "active"}, "acceptance without an introduction")
            state["status"] = "closed" if kind == "closed" else "active"
            state["last_progress"] = (day, source)
            if kind == "discovered" and not state["last_intro"]:
                state["last_intro"] = (day, source)
            state["days"] = 0
    state["misses"] = 0
    state["last_event"] = source


def scope(value):
    need(isinstance(value, dict) and isinstance(value.get("region"), str) and value["region"].strip()
         and strings(value.get("access")) and value.get("focus") in {"open", "player-focus"}, "invalid regional availability")
    if value["focus"] == "player-focus":
        need(str(value.get("reason") or "").strip(), "player focus needs the actual choice")
    return {k: value[k] for k in ("region", "access", "focus")}


def reachable(hooks, area):
    return [h for h in hooks.values() if h["readiness"] == "ready" and
            (area["region"] in h["regions"].split() or "party" in h["regions"].split())
            and h["actor"] in area["access"]]


def elapse(state, hooks, area, elapsed):
    need(elapsed >= 0, "backward campaign clock")
    if area["focus"] == "open":
        for arc in {h["arc"] for h in reachable(hooks, area)}:
            if state[arc]["status"] not in INACTIVE:
                state[arc]["days"] += elapsed


def review(entry, receipt, state, hooks, area, clock):
    """Apply one original atomically in caller; read eligibility as of its pinned prep."""
    end = day_of(entry["destination_checkpoint"])
    need(day_of(entry["source_checkpoint"]) == clock, "review clock differs from source")
    need(isinstance(receipt, dict) and isinstance(receipt.get("scenes"), list), "missing quest_delivery.scenes")
    scenes = receipt["scenes"]
    end_area = scope(receipt) if "region" in receipt else area
    if not scenes:
        need(clock == end and area == end_area and str(receipt.get("ordinary") or "").strip(),
             "ordinary turn needs a reason and cannot cross a day or change availability")
    accepted = {e["event_id"]: e for e in entry["events"] if e.get("accepted") is True}
    events = set(accepted)
    quest_events = {eid for eid, e in accepted.items() if "campaign/continuity/quests.md" in e.get("owner_paths", [])}
    covered = set()
    need(clock == end or any("rest" in s["triggers"] or "journey" in s["triggers"] or "arrival" in s["triggers"]
                             for s in scenes), "elapsed days require a time or travel check")
    if scenes and "region" not in receipt:
        end_area = scope(scenes[-1])
    used_scenes = set()
    used_outcomes = set()
    for scene in scenes:
        at, anchor = scene["day"], scene["event"]
        triggers, actors = scene["triggers"], scene["actors"]
        need(type(at) is int and clock <= at <= end and anchor in events and anchor not in used_scenes,
             "scene needs a distinct accepted event in causal day order")
        need(strings(triggers) and set(triggers) <= TRIGGERS and triggers and strings(actors), "invalid scene trigger/actors")
        used_scenes.add(anchor)
        covered.add(anchor)
        elapse(state, hooks, area, at - clock)
        area, clock = scope(scene), at
        need(set(actors) <= set(area["access"]), "scene actor outside accessible sources")
        eligible = {h["arc"] for h in reachable(hooks, area) if h["actor"] in actors
                    and set(h["triggers"].split()).intersection(triggers) and state[h["arc"]]["status"] not in INACTIVE}
        outside = scene.get("untracked", [])
        need(strings(outside) and set(outside) <= quest_events, "untracked openings require accepted public quest events")
        covered.update(outside)
        decisions = defaultdict(list)
        for row in scene["checks"]:
            arc, kind = row["arc"], row["outcome"]
            note = row.get("reason", "")
            need(arc in state and kind in PLAY | GATE, "unknown arc/outcome")
            eid = row.get("event", anchor)
            need(eid in events and isinstance(note, str) and note.strip(), "decision lacks accepted evidence/reason")
            covered.add(eid)
            if kind in PLAY:
                owners = accepted[eid].get("owner_paths", [])
                need(any(p.startswith("campaign/continuity/") for p in owners), "private-only event cannot establish player delivery")
            if kind == "missed":
                need(area["focus"] == "open", "player-directed downtime counted as a miss")
            if kind in GATE:
                need(arc in eligible and not decisions[arc], "noneligible or repeated opportunity")
            if kind in PLAY:
                need(not (set(decisions[arc]) & GATE), "played and skipped the same opening")
            pair = (arc, kind, eid)
            need(pair not in used_outcomes, "duplicate outcome in the same recovery")
            used_outcomes.add(pair)
            decisions[arc].append(kind)
            if kind in PLAY or kind == "missed":
                update(state[arc], kind, entry["request_id"] + "#" + eid, at, note)
        missing = eligible - decisions.keys()
        need(not missing, "missing decision for matched arcs: " + ", ".join(sorted(missing)))
        if any("other-opening" in kinds for kinds in decisions.values()):
            need(outside or any(set(kinds) & PLAY for kinds in decisions.values()), "competing opening has no actual delivery")
    need(quest_events <= covered, "quest owner event lacks a scene or disposition: " + ", ".join(sorted(quest_events - covered)))
    elapse(state, hooks, area, end - clock)
    need(area == end_area, "record final location/access changes as a scene")
    return end_area, end


def suffix(baseline, checkpoint):
    commit = baseline["cutover_commit"]
    need(re.fullmatch("[0-9a-f]{40}", commit), "invalid adoption commit")
    entries = {}
    changes = git("diff", "--name-status", "--no-renames", commit, "--", "automation/recovery/chunks").splitlines()
    for line in changes:
        status, path = line.split("\t", 1)
        need(status == "A", f"original recovery changed at {path}; inspect accepted evidence")
        if not path.endswith(".json"):
            continue
        e = jsonfile(path)
        rid = e["request_id"]
        need(e["mode"] == "accepted_play" and rid == Path(path).stem and rid not in entries, f"invalid original {path}")
        e["_original_path"] = path
        entries[rid] = e
    # Explicit accepted corrections may select a replacement at a fork. Keep both originals.
    correction = ROOT / FOLDER / "supersessions.json"
    if correction.exists():
        for rid, row in jsonfile(correction).items():
            need(rid in entries and row["replacement"] in entries and rid != row["replacement"]
                 and row["basis"].strip(), f"unresolved supersession {rid}")
            event_source(row["source"])
            del entries[rid]
    by_source = defaultdict(list)
    for e in entries.values():
        by_source[e["source_checkpoint"]].append(e)
    ordered = []
    seen = set()
    while checkpoint in by_source:
        children = by_source.pop(checkpoint)
        need(len(children) == 1, f"fork at {checkpoint}; reconcile accepted branch before grading")
        child = children[0]
        need(child["destination_checkpoint"] not in seen and child["destination_checkpoint"] != checkpoint, "checkpoint cycle")
        seen.add(checkpoint)
        ordered.append(child)
        checkpoint = child["destination_checkpoint"]
    need(len(ordered) == len(entries), "disconnected accepted suffix; reconcile recovery order before grading")
    return ordered


def evaluate():
    arcs, hooks, edges = catalogue()
    state = {arc: fresh() for arc in arcs}
    base = jsonfile(FOLDER / "baseline.json")
    clock, area = base["day"], scope(base)
    checkpoint = jsonfile(base["anchor"])["destination_checkpoint"]
    need(clock == day_of(checkpoint), "wrong initial clock")
    for row in sorted(base["records"], key=lambda r: r["day"]):
        event_source(row["source"])
        need(row["arc"] in state and row["day"] <= clock, "invalid historical snapshot")
        update(state[row["arc"]], row["outcome"], row["source"], row["day"], "verified opening inventory")
    seen_events = set()
    for entry in suffix(base, checkpoint):
        rid = entry["request_id"]
        try:
            eids = [e["event_id"] for e in entry["events"]]
            need(len(set(eids)) == len(eids) and not seen_events.intersection(eids), "duplicate accepted event ID")
            seen_events.update(eids)
            receipt = entry.get("quest_delivery")
            repair = ROOT / FOLDER / "reviews" / (rid + ".json")
            if repair.exists():
                supplement = jsonfile(repair)
                need(supplement["request_id"] == rid and supplement["basis"].strip(), "unattributed evidence review")
                receipt = supplement["quest_delivery"]
            need(isinstance(receipt, dict), "missing quest_delivery receipt")
            revision = receipt.get("catalog_commit", entry["base_commit"])
            if revision == entry["base_commit"] and re.fullmatch("[0-9a-f]{40}", revision):
                # A live base can cite the preceding gameplay rather than the later adoption commit.
                exists = subprocess.run(["git", "-C", str(ROOT), "cat-file", "-e", f"{revision}:{FOLDER}/hooks.csv"],
                                        stderr=subprocess.DEVNULL)
                if exists.returncode:
                    created = git("log", "-1", "--diff-filter=A", "--format=%H", "--", entry["_original_path"])
                    need(created, "original creation commit missing")
                    revision = git("rev-parse", created + "^")
            area, clock = review(entry, receipt, state, historical_hooks(revision), area, clock)
        except (KeyError, TypeError, ValueError) as exc:
            raise ValueError(f"{rid}: {exc}; repair from accepted evidence") from exc
        checkpoint = entry["destination_checkpoint"]
    return arcs, hooks, edges, state, area, clock, checkpoint


def findings(arcs, hooks, edges, state, area):
    available = reachable(hooks, area)
    viable = {h["arc"] for h in available if state[h["arc"]]["status"] not in INACTIVE}
    messages = []
    if len(viable) < 3:
        messages.append(f"REPLENISH {area['region']}: {len(viable)} distinct reachable storylines; prepare at least three.")
    for arc, s in state.items():
        if s["status"] in INACTIVE:
            continue
        if s["misses"] >= 2:
            messages.append(f"DELIVERY FAILURE {arc}: {s['misses']} consecutive eligible misses; correct next compatible scene.")
        elif s["misses"]:
            messages.append(f"PRIORITY {arc}: one eligible miss; carry into next compatible scene.")
        if arcs[arc]["scale"] != "major":
            continue
        routes = [h for h in hooks.values() if h["arc"] == arc and h["readiness"] == "ready"]
        groups = {r["channel"] for r in routes}
        if not groups:
            messages.append(f"DEVELOPMENT FAILURE {arc}: no reachable prepared entry point.")
        elif len(groups) < 2:
            messages.append(f"CONNECTION GAP {arc}: prepare an independent entry point.")
        if len({e["node"] for e in edges if e["arc"] == arc}) < 2:
            messages.append(f"HISTORY GAP {arc}: connect a second established person, place, faction or adventure.")
        if s["days"] >= 20 and arc in viable:
            messages.append(f"REVIEW {arc}: {s['days']} available campaign days without substantive progress.")
    return messages


def packet(arcs, hooks, edges, state, area, clock, checkpoint):
    issues = findings(arcs, hooks, edges, state, area)
    rows = [h for h in reachable(hooks, area) if state[h["arc"]]["status"] not in INACTIVE]
    rows.sort(key=lambda h: -state[h["arc"]]["misses"])
    lines = ["# Quest delivery · DM only", "", f"Accepted through `{checkpoint}` · Day {clock} · {area['region']}.",
             "Prepared openings. Verify speaker, fit and knowledge at the actual scene. Carry outstanding player holds across regions.", ""]
    for h in rows:
        lines.append(f"- **{h['id']}** ({h['arc']}, {state[h['arc']]['status']}; {h['actor']}; {h['triggers']}) — {h['opening']} {h['condition']}")
    lines += ["", "## Watchdog", "", *(issues or ["No threshold crossed in the recorded scope."])]
    for arc, s in state.items():
        if s["status"] in INACTIVE:
            lines.append(f"- {arc}: {s['status']}. {s['hold'] or arcs[arc]['blocker']}")
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="refresh the compact current-region file")
    parser.add_argument("--actions", action="store_true", help="annotate diagnostic thresholds in GitHub Actions")
    parser.add_argument("--report", action="store_true", help="include the full private arc-by-arc tracking record")
    args = parser.parse_args()
    arcs, hooks, edges, state, area, clock, checkpoint = evaluate()
    result = packet(arcs, hooks, edges, state, area, clock, checkpoint)
    if args.write:
        PACKET.write_text(result)
    print(result)
    if args.actions:
        for message in findings(arcs, hooks, edges, state, area):
            print("::warning::" + message.replace("%", "%25").replace("\n", "%0A").replace("\r", "%0D"))
    if args.report:
        for arc, s in state.items():
            print(json.dumps(dict(arc=arc, **s, chapter=arcs[arc]["chapter"], blocker=arcs[arc]["blocker"],
                entries=[(h["id"], h["actor"], h["regions"]) for h in hooks.values() if h["arc"] == arc]), ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError, TypeError, subprocess.CalledProcessError) as exc:
        sys.exit(f"Quest delivery evidence incomplete: {exc}")
