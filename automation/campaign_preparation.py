"""Inventory explicit independent campaign inputs and exact draft dependencies.

This does not make a quest offered/accepted, initialize a live writer, import
another campaign's state, or certify a draft package as adoption-ready. This
compatibility report is never an initializer input. Adoption uses the single
engine/adventure-packages.js gate via engine/prepare-campaign.mjs.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path
from .geographic_scope import build as geography
from .shared_adventure_packages import ROOT, LIB, blob, load, verify_pin, LEGACY_LINK

BASELINE = Path("world/baselines/new-unnamed-world-v1.json")
CATALOGUE = LIB / "index.json"
CORE = ("rulesets/dnd5e-2014/base.json", "world/setting-rules/new-unnamed-world.json",
        "rulesets/portable-adjudication.md", "world/economy-models/grain-into-gold-inspired-v1.json")
KINDS = ("world_conditions", "actor_conditions", "faction_conditions",
         "initial_relationships", "initial_knowledge", "conditional_hooks", "conditional_schemes")


def need(condition, message):
    if not condition:
        raise ValueError(message)


def text(value):
    return isinstance(value, str) and bool(value.strip())


def json_hash(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True,
                                     separators=(",", ":")).encode()).hexdigest()


def exact(root, path):
    p = Path(path)
    need(not p.is_absolute() and ".." not in p.parts, f"Unsafe dependency {path}")
    f = (root / p).resolve()
    need(f.is_relative_to(root.resolve()) and f.is_file(), f"Missing dependency {path}")
    return blob(f)


def package_snapshot(root, template_id, catalogue=None):
    """Inventory known roots and explicit/mapped dependencies, not semantic closure."""
    root = Path(root)
    rows = catalogue if catalogue is not None else load(root, CATALOGUE)["templates"]
    by_id = {x["id"]: x for x in rows}
    need(len(by_id) == len(rows) and template_id in by_id, "Unknown or duplicate template ID")
    template = by_id[template_id]
    source = template["source"]
    verify_pin(root, source)
    pins = {source["path"]: source["blob"]}
    matches = [(p, load(root, p.relative_to(root))) for p in (root / LIB).rglob("*.dependencies.json")]
    matches = [(p, m) for p, m in matches if m.get("template_id") == template_id]
    need(len(matches) <= 1, "Duplicate dependency manifest identity")
    manifest_path = matches[0][0].relative_to(root) if matches else Path(source["path"]).with_suffix(".dependencies.json")
    manifest = None
    if (root / manifest_path).is_file():
        manifest = load(root, manifest_path)
        need(manifest["template_id"] == template_id, "Manifest ID mismatch")
        need(all(manifest["root"][k] == source[k] for k in ("path", "blob")), "Manifest root mismatch")
        pins[manifest_path.as_posix()] = exact(root, manifest_path)
        for dep in manifest["shared_dependencies"]:
            verify_pin(root, dep)
            need(dep["path"] not in pins, "Duplicate manifest dependency")
            pins[dep["path"]] = dep["blob"]
    # The city inventory is an exact one-to-one converted source mapping. Pin
    # its existing support files even when semantic dependency review is held.
    if source["path"].startswith("content/adventure-templates/city-v1/"):
        inv_path = LIB / "city-v1/inventory.json"
        inv = load(root, inv_path)
        pins[inv_path.as_posix()] = exact(root, inv_path)
        city = Path(source["path"]).stem
        prefix = f"content/adventure-templates/city-v1/packets/{city}/"
        for item in inv["files"]:
            if item["path"].startswith(prefix):
                verify_pin(root, item)
                need(item["path"] not in pins or pins[item["path"]] == item["blob"],
                     "Mapped support pin differs from manifest")
                pins[item["path"]] = item["blob"]
    legacy = []
    for path in sorted(pins):
        if not path.endswith(".md"):
            continue
        for line, value in enumerate((root / path).read_text(encoding="utf-8").splitlines(), 1):
            for m in LEGACY_LINK.finditer(value):
                legacy.append({"source": path, "line": line, "target": m.group(1),
                               "classification": "provenance_or_operational_review_required"})
    holds = []
    if not manifest:
        holds.append("No explicit reviewed dependency closure manifest.")
    else:
        if manifest["status"] != "adoption_ready":
            holds.append("Package remains draft; independent adoption and readiness review required.")
        holds.extend(manifest.get("review_required", []))
        holds.extend("Unresolved operational link: " + (v if isinstance(v, str) else json.dumps(v, sort_keys=True))
                     for v in manifest.get("unresolved_operational_links", []))
    if legacy:
        holds.append("Legacy references require semantic classification; history is not an operational dependency.")
    # Even an empty list of structural holds is not authority to activate.
    return {"template_id": template_id, "root": dict(source), "pins": dict(sorted(pins.items())),
            "status": "draft_review" if holds else "structurally_reviewable",
            "reuses_template_id": manifest.get("reuses_template_id") if manifest else None,
            "legacy_references": legacy, "holds": holds}


def chosen(rows, definitions, kind):
    need(isinstance(rows, list), f"Explicit starting {kind} list required")
    by_id = {x["id"]: x for x in definitions}
    seen = set()
    for row in rows:
        need(isinstance(row, dict) and row.get("id") in by_id and row["id"] not in seen
             and text(row.get("basis")), f"Unknown, repeated or unsupported starting {kind}")
        seen.add(row["id"])
    return [by_id[row["id"]] for row in rows]


def prepare(spec, base_commit, root=ROOT):
    root = Path(root)
    need(isinstance(spec, dict) and re.fullmatch(r"[a-f0-9]{40}", base_commit or ""), "Exact source commit required")
    cid = spec.get("campaign_id", "")
    need(isinstance(cid, str) and re.fullmatch(r"[a-z][a-z0-9-]{1,47}", cid)
         and cid not in {"valenthia", "constructor", "prototype"} and not (root / "campaigns" / cid).exists(),
         "Isolated new campaign ID required; never overwrite")
    need(spec.get("mode") in {"staged", "fixture"} and text(spec.get("approval_basis")),
         "Explicit staged/fixture approval basis required")
    baseline = spec.get("baseline_path") or f"world/baselines/{spec.get('setting_baseline', '')}.json"
    need(re.fullmatch(r"world/baselines/[a-z][a-z0-9-]*\.json", baseline), "Curated baseline path required")
    seed = load(root, baseline)
    catalogue = load(root, CATALOGUE)["templates"]
    need(spec.get("setting_baseline") == seed["id"], "Unsupported setting baseline")
    p = spec.get("preparation")
    need(isinstance(p, dict) and text(p.get("era")) and text(p.get("era_basis")), "Explicit starting era and basis required")
    geo = geography(root)
    allowed = p.get("allowed_geography_ids")
    need(isinstance(allowed, list) and bool(allowed) and all(x in geo["nodes"] for x in allowed)
         and len(allowed) == len(set(allowed)), "Explicit unique stable geography IDs required")
    site = p.get("starting_location_id")
    need(site in allowed, "Starting location must be explicitly selected in allowed geography")
    need(geo["nodes"][site]["kind"] in {"city", "site", "district", "place"}, "Starting site must be a specific place")
    need(spec.get("scene", {}).get("location") in {site, geo["nodes"][site]["name"]},
         "Starting scene/location ID mismatch")
    need(text(spec.get("scene_basis")) and text(spec.get("character_basis")), "Explicit protagonist and scene basis required")
    player = spec.get("player", {})
    need(isinstance(player, dict) and text(player.get("id")) and
         player.get("actor", {}).get("controller") == "player" and text(player["actor"].get("name")),
         "Explicit player actor required")
    for key in KINDS:
        values = p.get(key)
        need(isinstance(values, list), f"Explicit {key} list required (empty allowed)")
        for item in values:
            need(isinstance(item, dict) and text(item.get("basis")), f"Missing source/approval basis in {key}")
    actors = chosen(spec.get("starting_npcs"), seed["actors"], "NPC")
    factions = chosen(spec.get("starting_factions"), seed["factions"], "faction")
    chosen(spec.get("starting_discoveries"), seed["geography"], "discovery")
    selected = chosen(spec.get("starting_adventures"), catalogue, "adventure")
    need({x.get("id") for x in p["actor_conditions"]} == {x["id"] for x in actors}
         and len(p["actor_conditions"]) == len(actors), "Explicit selected NPC starting conditions required")
    need({x.get("id") for x in p["faction_conditions"]} == {x["id"] for x in factions}
         and len(p["faction_conditions"]) == len(factions), "Explicit selected faction starting conditions required")
    modules = spec.get("modules")
    need(isinstance(modules, list) and len(modules) == len(set(modules)) and
         all(isinstance(m, str) and re.fullmatch(r"[a-z][a-z-]*", m) for m in modules),
         "Exact selected module IDs required")
    pins = {**geo["source_pins"]}
    for path in [baseline, CATALOGUE, *CORE, *(f"rulesets/homebrew/{m}/module.json" for m in modules)]:
        pins[str(path)] = exact(root, path)
    packages = [package_snapshot(root, row["id"], catalogue) for row in selected]
    # Shared definition ID is the canonical asset identity; selecting a
    # containing campaign and its reused chapter never clones the chapter.
    canonical_ids = {row["id"] for row in selected}
    for pkg in packages:
        reused = pkg["reuses_template_id"]
        if reused:
            need(reused in {x["id"] for x in catalogue}, "Unknown reused template")
            canonical_ids.add(reused)
        for path, sha in pkg["pins"].items():
            need(path not in pins or pins[path] == sha, "Conflicting dependency version")
            pins[path] = sha
    holds = [{"template_id": x["template_id"], "reasons": x["holds"]} for x in packages if x["holds"]]
    return {"schema_version": 1, "kind": "campaign_preparation", "campaign_id": cid,
            "status": "staged_review_only", "base_commit": base_commit, "seed_sha256": json_hash(spec),
            "seed": spec, "source_pins": dict(sorted(pins.items())),
            "starting_actor_definitions": actors, "starting_faction_definitions": factions,
            "packages": packages, "canonical_definition_ids": sorted(canonical_ids), "adoption_holds": holds,
            "production_activation_allowed": False, "initializer_input_allowed": False, "actual_gameplay_advanced": False,
            "limits": "Draft planning inventory only, not an adoption receipt or initializer input. No enrolled scheme, offered quest, meeting or outcome. Use engine/prepare-campaign.mjs with reviewed version-2 packages before isolated initialization; production consumers remain separately gated."}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    value = json.loads(Path(args.input).read_text(encoding="utf-8"))
    if args.verify:
        need(value.get("kind") == "campaign_preparation", "Not a preparation record")
        need(value == prepare(value["seed"], head), "Preparation record/source pins changed; restage and review")
        print(json.dumps({"status": "verified", "campaign_id": value["campaign_id"],
                          "production_activation_allowed": False, "initializer_input_allowed": False}))
    else:
        print(json.dumps(prepare(value, head), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
