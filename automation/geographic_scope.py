"""Source-grounded geographic candidate routing. Never establish scene eligibility.

Compatibility CLI over world/geography/hierarchy-v1.json. The runtime JSON is a
regenerable view, not a second geography owner. Names, IDs, aliases and containment
come only from the canonical source-pinned hierarchy used by the live connector.
"""
from __future__ import annotations
import argparse
import csv
import hashlib
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if __package__ in {None, ""}:
    sys.path.insert(0, str(ROOT))
from automation.validate_shared_world import validate_hierarchy, verify_source

OUTPUT = Path("runtime/GEOGRAPHIC_SCOPE.json")
HIERARCHY = "world/geography/hierarchy-v1.json"
TABLES = {
    "factions": "prep/dm-only/world-development/faction-plans.csv",
    "hooks": "prep/dm-only/quest-delivery/hooks.csv",
    "news": "prep/dm-only/quest-delivery/news-channels.csv",
}


def slug(value):
    """Legacy display slug helper; never use fuzzy matching for containment."""
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", value.casefold())
                  .encode("ascii", "ignore").decode()).strip("-")


def normal(value):
    if not isinstance(value, str) or not value.strip():
        raise ValueError("Geographic scope requires a nonempty name or ID")
    return re.sub(r"\s+", "-", value.strip().lower())


def git_blob(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()


def build(root=ROOT):
    root = Path(root)
    raw = (root / HIERARCHY).read_bytes()
    hierarchy = json.loads(raw)
    canonical = validate_hierarchy(hierarchy)
    cache = {}
    for node in canonical.values():
        for source in [node["source"], node.get("identity_source"), node.get("city_map"),
                       *node.get("parent_sources", {}).values()]:
            if source:
                verify_source(root, source, cache)
    for hold in hierarchy["holds"]:
        verify_source(root, hold["source"], cache)
    # Keep the former dictionary-shaped navigation API; never synthesize edges
    # from a city's presence on a regional map or from an atlas status label.
    nodes = {}
    for identity, node in canonical.items():
        nodes[identity] = {**node, "tags": sorted({normal(node["name"]),
                                                  *(normal(a) for a in node["aliases"])})}
    return {
        "schema_version": 1,
        "scope": "dm_candidate_navigation_only",
        "authority": HIERARCHY,
        "source_pins": {HIERARCHY: git_blob(raw), **{p: value[0] for p, value in sorted(cache.items())}},
        "nodes": nodes,
        "cities": hierarchy["city_ids"],
        "holds": hierarchy["holds"],
        "limits": "Derived from the canonical hierarchy. Preserves source IDs and aliases; ancestry/descendancy is candidate relevance only. No inferred travel, sovereignty, discovery, actor presence, hook readiness, actual news or eligibility. Held navigation identities are not approved independent-campaign starting definitions.",
    }


def resolve(index, scope):
    nodes = index["nodes"]
    if scope in nodes:
        return scope
    token = normal(scope)
    matches = [k for k, v in nodes.items() if token in v.get("tags", [])]
    if len(matches) != 1:
        raise ValueError(f"Unknown or ambiguous geographic scope {scope!r}; choose exact ID: {matches[:12]}")
    return matches[0]


def _ancestors(nodes, identity):
    found, active = set(), set()
    def visit(current):
        if current not in nodes:
            raise ValueError("Unknown geographic parent: " + current)
        if current in active:
            raise ValueError("Geographic containment cycle: " + current)
        active.add(current)
        for parent in nodes[current]["parent_ids"]:
            if parent not in found:
                visit(parent)
                found.add(parent)
        active.remove(current)
    visit(identity)
    return found


def candidate_tags(index, scope):
    identity = resolve(index, scope)
    nodes = index["nodes"]
    # Symmetric ancestry for context; do not expand descendants of ancestors.
    # A city's state may be relevant, but that does not include sibling cities.
    related = {identity, *_ancestors(nodes, identity)}
    related.update(key for key in nodes if identity in _ancestors(nodes, key))
    tags = {tag for key in related for tag in [key, *nodes[key].get("tags", [])]}
    return identity, sorted(tags)


def _verify_index(index, root):
    if index.get("authority") != HIERARCHY:
        raise ValueError("Regenerate geographic view from the canonical hierarchy")
    for path, pin in index["source_pins"].items():
        relative = Path(path)
        file = (root / relative).resolve()
        if relative.is_absolute() or ".." in relative.parts or not file.is_relative_to(root.resolve()) or not file.is_file():
            raise ValueError("Unsafe or missing geographic source: " + path)
        if git_blob(file.read_bytes()) != pin:
            raise ValueError("Stale geographic source pin: " + path)
    if index != build(root):
        raise ValueError("Generated geographic view differs from canonical hierarchy")


def candidates(index, scope, kind, root=ROOT):
    root = Path(root)
    _verify_index(index, root)
    identity, tags = candidate_tags(index, scope)
    path = TABLES[kind]
    raw = (root / path).read_bytes()
    rows = list(csv.DictReader(raw.decode("utf-8").splitlines()))
    nodes = index["nodes"]
    ancestors = {key: _ancestors(nodes, key) for key in nodes}
    result = []
    for row in rows:
        matching, direct = set(), False
        for tag in row["regions"].split():
            if tag in nodes:
                location = tag
            else:
                hits = [key for key, node in nodes.items() if normal(tag) in node.get("tags", [])]
                if len(hits) > 1:
                    raise ValueError("Ambiguous geographic row tag; use a stable ID: " + tag)
                if not hits:
                    continue
                location = hits[0]
            if location == identity or identity in ancestors[location] or location in ancestors[identity]:
                matching.add(tag)
                direct = direct or location == identity
        if matching:
            result.append({"id": row["id"], "matching_tags": sorted(matching),
                           "scope_match": "direct" if direct else "descendant_or_local_context",
                           "eligibility": "not_evaluated"})
    return {"scope_id": identity, "source": path, "blob": git_blob(raw), "candidate_tags": tags,
            "geography_pin": {"path": HIERARCHY, "blob": index["source_pins"][HIERARCHY]},
            "candidates": result, "eligibility": "not_evaluated; verify actual travel, access, knowledge, time and readiness"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scope")
    parser.add_argument("--kind", choices=TABLES, default="factions")
    parser.add_argument("--write", action="store_true", help="Generate DM-only navigation view from exact sources")
    args = parser.parse_args()
    index = build()
    if args.write:
        (ROOT / OUTPUT).write_text(json.dumps(index, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    if args.scope:
        print(json.dumps(candidates(index, args.scope, args.kind), indent=2))
    else:
        print(json.dumps({"cities": len(index["cities"]), "nodes": len(index["nodes"]),
                          "source_pins": len(index["source_pins"]), "limits": index["limits"]}))


if __name__ == "__main__":
    main()
