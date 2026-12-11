"""Source-grounded geographic candidate routing. Never establish scene eligibility."""
from __future__ import annotations
import argparse
import csv
import hashlib
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = Path("runtime/GEOGRAPHIC_SCOPE.json")
ATLAS = "content/atlas-index.json"
POLITIES = "content/atlas-editorial/polities.json"
BASELINE = "world/baselines/new-unnamed-world-v1.json"
GEOGRAPHY = "world/politics/geography-seats.md"
TABLES = {
    "factions": "prep/dm-only/world-development/faction-plans.csv",
    "hooks": "prep/dm-only/quest-delivery/hooks.csv",
    "news": "prep/dm-only/quest-delivery/news-channels.csv",
}
# Existing source labels, not new sovereign entities or actual control.
STATE_LABELS = {
    "drusk-confederacy": "drusk",
    "dunwall-veyran-occupation": None,
}


def slug(value):
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", value.casefold())
                  .encode("ascii", "ignore").decode()).strip("-")


def git_blob(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()


def build(root=ROOT):
    root = Path(root)
    pins, nodes, cities = {}, {}, {}

    def source(path):
        raw = (root / path).read_bytes()
        pins[str(path)] = git_blob(raw)
        return json.loads(raw)

    def node(id, kind, name, path, **extra):
        if id in nodes:
            raise ValueError(f"Duplicate geographic ID: {id}")
        nodes[id] = {"kind": kind, "name": name, "source": str(path), **extra}
        return id

    def region(name, path):
        key = "geo.region." + slug(name)
        if not name or not slug(name):
            raise ValueError("Empty source region")
        if key not in nodes:
            node(key, "region", name, path, tags=[slug(name)])
        elif nodes[key]["name"] != name:
            raise ValueError(f"Region ID collision: {name}")
        return key

    atlas, polities, baseline = source(ATLAS), source(POLITIES), source(BASELINE)
    for name in polities["regions"]:
        region(name, POLITIES)
    state_by_label = {}
    for kind in ("major", "minor"):
        for name in polities[kind]:
            token = slug(name)
            key = node("geo.polity." + token.removeprefix("the-"), "polity", name, POLITIES,
                       classification=kind, tags=sorted({token, token.removeprefix("the-")}))
            for alias in nodes[key]["tags"]:
                if alias in state_by_label:
                    raise ValueError(f"Polity alias collision: {alias}")
                state_by_label[alias] = key

    # Exact existing shared faction IDs for alternate state labels. They do not
    # grant authority, knowledge or a relationship in any campaign.
    for f in baseline["factions"]:
        key = state_by_label.get(slug(f["name"]))
        if key is None and f["id"] in state_by_label:
            key = state_by_label[f["id"]]
        if key:
            nodes[key]["tags"] = sorted(set(nodes[key]["tags"] + [f["id"]]))
            state_by_label[f["id"]] = key

    for id, record in atlas["entries"].items():
        node(id, "place", record["name"], ATLAS, regions=[region(record["region"], ATLAS)],
             visibility=record["visibility"], tags=[slug(record["name"])])

    for path in sorted((root / "content/city-maps").glob("*.json")):
        rel = path.relative_to(root).as_posix()
        city = source(rel)
        cid = city["city_id"]
        matches = [k for k, v in atlas["entries"].items() if v["name"] == city["parent_world_name"]]
        if len(matches) != 1:
            raise ValueError(f"Missing or ambiguous city atlas parent: {cid}")
        aid = matches[0]
        if cid in cities or nodes[aid]["kind"] != "place":
            raise ValueError(f"Duplicate city: {cid}")
        source_region = city.get("region", atlas["entries"][aid]["region"])
        regions = sorted(set(nodes[aid]["regions"] + [region(source_region, rel)]))
        state = city.get("state")
        if cid == "orsaven" and state is None:
            # The v1 map predates state fields; the exact curated canon supplies
            # the missing jurisdiction rather than a name-based guess.
            facts = [f for f in baseline["facts"] if f["id"] == "river-trade"]
            if len(facts) != 1 or "capital of Ossent" not in facts[0]["text"]:
                raise ValueError("Orsaven polity evidence missing")
            state = "Ossent"
        if not state:
            raise ValueError(f"Missing city polity label: {cid}")
        label = slug(state)
        canonical = STATE_LABELS.get(label, label)
        if canonical is None:
            pid = node("geo.jurisdiction." + cid, "jurisdiction", state, rel, tags=[cid])
        else:
            pid = state_by_label.get(canonical)
            if not pid:
                raise ValueError(f"Unmapped city polity {state}: {cid}")
        # Region membership of a city is independent of the full territorial
        # extent of its polity; maritime polities may span multiple landmasses.
        nodes[aid].update(kind="city", city_id=cid, map_source=rel, regions=regions,
                          polity=pid, polity_source_label=state,
                          tags=sorted({cid, slug(city["city_name"]), *nodes[aid]["tags"]}))
        cities[cid] = aid
        districts = {}
        for d in city["districts"]:
            did = d["id"]
            districts[did] = node(f"city.{cid}.district.{did}", "district", d["name"], rel,
                                  city=aid, atlas_local_id=did, tags=[did])
        for s in city["locations"]:
            sid = s["id"]
            parent = s.get("district") or s.get("zone")
            node(f"city.{cid}.site.{sid}", "site", s["name"], rel, city=aid,
                 district=districts.get(parent), atlas_local_id=sid, source_district=parent,
                 tags=[sid])
    # Do not convert atlas 'Location open', regional source labels, political
    # prose, or incomplete minor-polity maps into invented containment.
    return {"schema_version": 1, "scope": "dm_candidate_navigation_only", "source_pins": pins,
            "nodes": nodes, "cities": cities,
            "limits": "Preserves map IDs and exact source labels; no inferred travel, sovereignty, discovery, actor presence, hook readiness or eligibility."}


def resolve(index, scope):
    nodes = index["nodes"]
    if scope in nodes:
        return scope
    token = slug(scope)
    matches = [k for k, v in nodes.items() if token in v.get("tags", [])]
    if len(matches) != 1:
        raise ValueError(f"Unknown or ambiguous geographic scope {scope!r}; choose exact ID: {matches[:12]}")
    return matches[0]


def candidate_tags(index, scope):
    id = resolve(index, scope)
    nodes = index["nodes"]
    n = nodes[id]
    tags = set(n.get("tags", []))
    if n["kind"] == "region":
        # Never traverse from region through a polity into a city on another
        # continent. Only exact recorded geographic city/place membership.
        for v in nodes.values():
            if id in v.get("regions", []):
                tags.update(v.get("tags", []))
    elif n["kind"] in {"polity", "jurisdiction"}:
        for v in nodes.values():
            if v.get("polity") == id:
                tags.update(v.get("tags", []))
    elif n["kind"] in {"district", "site"}:
        tags.update(nodes[n["city"]]["tags"])
    return id, sorted(tags)


def candidates(index, scope, kind, root=ROOT):
    id, tags = candidate_tags(index, scope)
    path = TABLES[kind]
    raw = (Path(root) / path).read_bytes()
    rows = list(csv.DictReader(raw.decode("utf-8").splitlines()))
    direct = set(index["nodes"][id].get("tags", []))
    result = []
    for row in rows:
        matching = set(row["regions"].split()) & set(tags)
        if matching:
            result.append({"id": row["id"], "matching_tags": sorted(matching),
                           "scope_match": "direct" if direct & matching else "descendant_or_local_context",
                           "eligibility": "not_evaluated"})
    return {"scope_id": id, "source": path, "blob": git_blob(raw), "candidate_tags": tags,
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
