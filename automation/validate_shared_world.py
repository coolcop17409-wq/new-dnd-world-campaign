"""Read-only integrity checks for the definition-only baseline and geography.

Pins prove which source was curated, not truth, readiness, access or current state.
"""
from __future__ import annotations
import json
import re
from collections import Counter
from pathlib import Path

from automation.build_shared_world import ROOT, BASELINE, HIERARCHY, blob

KINDS = {"continent", "state", "city_state", "region", "city", "settlement", "district", "site", "place", "polity", "locator_scope"}
PIN = re.compile(r"[0-9a-f]{40}\Z")
IDENTITY = re.compile(r"[a-z0-9][a-z0-9._-]*\Z")
STATE_KEYS = {"alive", "dead", "current_hp", "purse", "resources", "current_position", "scheme_progress", "discovered", "accepted", "visited", "events", "outcomes", "relationships", "knowledge"}

def nonempty(value):
    return isinstance(value, str) and bool(value.strip())

def verify_source(root, source, cache=None):
    cache = {} if cache is None else cache
    if not isinstance(source, dict) or not all(nonempty(source.get(k)) for k in ("path", "blob", "anchor")):
        raise ValueError("Incomplete shared source reference")
    relative = Path(source["path"])
    path = (root / relative).resolve()
    if relative.is_absolute() or ".." in relative.parts or not path.is_relative_to(root.resolve()) or not path.is_file():
        raise ValueError("Unsafe or missing source: " + source["path"])
    if source["path"] not in cache:
        data = path.read_bytes()
        cache[source["path"]] = (blob(data), data.decode("utf-8"))
    actual, text = cache[source["path"]]
    if not PIN.fullmatch(source["blob"]) or source["blob"] != actual:
        raise ValueError("Stale source pin: " + source["path"])
    if source["anchor"] not in text:
        raise ValueError("Missing source anchor: " + source["path"])


def validate_hierarchy(doc):
    if doc.get("schema_version") != 1 or not isinstance(doc.get("nodes"), list) or not doc["nodes"] or not isinstance(doc.get("holds"), list):
        raise ValueError("Unsupported or empty geography hierarchy")
    nodes = {}; lookup = {}
    for node in doc["nodes"]:
        identity = node.get("id")
        if not isinstance(identity, str) or not IDENTITY.fullmatch(identity) or identity in nodes:
            raise ValueError("Invalid or duplicate geography identity")
        if not nonempty(node.get("name")) or node.get("kind") not in KINDS:
            raise ValueError("Invalid geography name or kind: " + identity)
        if not isinstance(node.get("parent_ids"), list) or len(set(node["parent_ids"])) != len(node["parent_ids"]) or not isinstance(node.get("aliases"), list):
            raise ValueError("Invalid parent or alias list: " + identity)
        for label in [identity, node["name"], *node["aliases"]]:
            if not nonempty(label):
                raise ValueError("Empty geography label")
            key = " ".join(label.split()).casefold()
            if key in lookup and lookup[key] != identity:
                raise ValueError("Ambiguous geography label: " + label)
            lookup[key] = identity
        if STATE_KEYS.intersection(node):
            raise ValueError("Played state cannot enter a geography definition")
        nodes[identity] = node
    visiting = set(); visited = set()
    def visit(identity):
        if identity not in nodes:
            raise ValueError("Unknown parent: " + identity)
        if identity in visiting:
            raise ValueError("Geography cycle: " + identity)
        if identity in visited:
            return
        visiting.add(identity)
        for parent in nodes[identity]["parent_ids"]:
            visit(parent)
        visiting.remove(identity); visited.add(identity)
    for identity in nodes:
        visit(identity)
    hold_ids = set()
    for hold in doc["holds"]:
        if hold.get("id") not in nodes or not nonempty(hold.get("reason")) or hold["id"] in hold_ids:
            raise ValueError("Invalid or repeated geography hold")
        hold_ids.add(hold["id"])
    for node in nodes.values():
        if node["kind"] in {"city", "city_state", "settlement", "district", "site", "place", "polity"} and not node["parent_ids"] and node["id"] not in hold_ids:
            raise ValueError("Unexplained unparented settlement/site: " + node["id"])
    return nodes


def verify(root=ROOT):
    hierarchy = json.loads((root / HIERARCHY).read_text())
    baseline = json.loads((root / BASELINE).read_text())
    nodes = validate_hierarchy(hierarchy)
    cache = {}
    for node in nodes.values():
        verify_source(root, node["source"], cache)
        for name in ("identity_source", "city_map"):
            if name in node:
                verify_source(root, node[name], cache)
        for parent, source in node.get("parent_sources", {}).items():
            if parent not in node["parent_ids"]:
                raise ValueError("Parent source does not describe an edge")
            verify_source(root, source, cache)
    for hold in hierarchy["holds"]:
        verify_source(root, hold["source"], cache)
    if baseline.get("id") != "new-unnamed-world-v2" or baseline.get("schema_version") != 1 or baseline.get("scope") != "curated_reusable_seed":
        raise ValueError("Unexpected world baseline")
    ref = baseline.get("geography_catalog", {})
    if ref.get("path") != HIERARCHY or ref.get("blob") != blob((root / HIERARCHY).read_bytes()):
        raise ValueError("Baseline geography catalogue pin mismatch")
    ids = {}
    for section in ("facts", "geography", "actors", "factions"):
        rows = baseline.get(section)
        if not isinstance(rows, list) or not rows:
            raise ValueError("Empty baseline section " + section)
        ids[section] = set()
        for row in rows:
            identity = row.get("id")
            if not isinstance(identity, str) or not IDENTITY.fullmatch(identity) or identity in ids[section]:
                raise ValueError("Invalid or duplicate " + section + " identity")
            ids[section].add(identity)
            if STATE_KEYS.intersection(row):
                raise ValueError("Played state cannot enter reusable " + section)
            verify_source(root, row["source"], cache)
            field = "text" if section == "facts" else "name"
            if not nonempty(row.get(field)):
                raise ValueError("Empty shared definition")
            if section in {"actors", "factions"} and not nonempty(row.get("definition")):
                raise ValueError("Missing independent identity/motive definition")
            if section == "geography" and (identity not in nodes or row["name"] != nodes[identity]["name"] or row["source"] != nodes[identity]["source"]):
                raise ValueError("Baseline geography does not match hierarchy")
    if ids["geography"] != {identity for identity, node in nodes.items() if node.get("baseline_selection") != "held"}:
        raise ValueError("Baseline geography coverage mismatch")
    for actor in baseline["actors"]:
        if actor.get("faction") is not None and actor["faction"] not in ids["factions"]:
            raise ValueError("Unknown reusable actor faction")
    for faction in baseline["factions"]:
        if any(g not in nodes for g in faction.get("geography_ids", [])):
            raise ValueError("Unknown faction geography")
    expected_cities = {json.loads(p.read_text())["city_id"] for p in (root / "content/city-maps").glob("*.json")}
    if set(hierarchy.get("city_ids", {})) != expected_cities:
        raise ValueError("Mapped city coverage mismatch")
    for cid, identity in hierarchy["city_ids"].items():
        if identity not in nodes or nodes[identity]["kind"] not in {"city", "city_state"}:
            raise ValueError("Invalid mapped city reference: " + cid)
    return {"baseline": baseline["id"], "geography_nodes": len(nodes), "kinds": dict(Counter(n["kind"] for n in nodes.values())), "city_maps": len(expected_cities), "actors": len(ids["actors"]), "factions": len(ids["factions"]), "facts": len(ids["facts"]), "source_files_verified": len(cache), "geography_holds": len(hierarchy["holds"]), "baseline_geography": len(ids["geography"]), "atlas_locators_held_from_new_seed": sum(n.get("baseline_selection") == "held" for n in nodes.values()), "minor_polities": sum(n.get("classification") == "minor" for n in nodes.values()), "no_gameplay": True, "limits": "Structural and source-pin verification only; no readiness, travel/access, starting mutable conditions or actual campaign adoption certified."}

if __name__ == "__main__":
    print(json.dumps(verify(), indent=2))
