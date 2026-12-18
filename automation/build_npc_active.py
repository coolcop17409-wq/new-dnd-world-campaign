"""Validate the recurring NPC records and build the scene-scoped DM lookup."""
import argparse
import csv
import hashlib
import json
import re
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = Path("data/npcs")
PRIVATE = Path("prep/dm-only/npcs")
CACHE = Path("runtime/SCENE_CACHE.md")
OUTPUT = Path("runtime/NPC_ACTIVE.md")
FOCUS = re.compile(r"<!-- npc-focus\s*\n(.*?)\n-->", re.S)


def require(condition, message):
    if not condition:
        raise ValueError(message)


@lru_cache(maxsize=None)
def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def rows(folder, filename):
    path = folder / filename
    with (ROOT / path).open(encoding="utf-8", newline="") as source:
        records = list(csv.DictReader(source))
    for row in records:
        require(None not in row and None not in row.values(), f"Malformed row in {path}")
    return records


def unique(seen, key, label):
    require(key and key not in seen, f"Empty or duplicate {label}: {key!r}")
    seen.add(key)


def evidence(path, private):
    ref = Path(path)
    require(ref.parts and not ref.is_absolute() and ".." not in ref.parts, f"Invalid source: {path}")
    require((ROOT / ref).is_file(), f"Missing source: {path}")
    require(private or not ref.is_relative_to(PRIVATE.parent), f"Private route in shared data: {path}")
    return ref


# Explicitly supported private editorial profile schemas. Public disclosure remains
# the original single-file, exact-focus contract. Grouped locators never enter it.
GROUPED = {
    "prep/dm-only/npcs/dunrath-cast.md": ("dunrath-", "heading"),
    "prep/dm-only/city-adventures/support/caer-veylan.md": ("caer-veylan-", "bullet"),
    "prep/dm-only/city-adventures/kithring/city-life.md": ("kithring-", "table-name"),
    "prep/dm-only/city-adventures/embercrown/city-life.md": ("embercrown-", "table-id"),
}


def profile_focus(row, folder, content=None):
    """Resolve exactly one substantive profile, not arbitrary mentions of a name."""
    actor, path = row["npc_id"], row["profile"]
    expected = ((PUBLIC / "profiles" if folder == PUBLIC else PRIVATE) / (actor + ".md")).as_posix()
    grouped = GROUPED.get(path) if folder == PRIVATE else None
    require(path == expected or (grouped and actor.startswith(grouped[0])),
            f"Invalid profile path: {actor}")
    if content is None:
        content = read(evidence(path, folder == PRIVATE))

    def one(matches):
        matches = [m.strip() for m in matches if m.strip()]
        require(len(matches) == 1, f"Missing or ambiguous profile focus: {actor}")
        return matches[0]

    if grouped:
        prefix, kind = grouped
        key = re.escape(actor)
        if kind == "heading":
            matches = re.findall(r"^## " + key + r" — [^\n]+\n\n([^\n]+)", content, re.M)
        elif kind == "bullet":
            matches = re.findall(r"^- \*\*" + key + r" · [^\n]+?\*\* (.+)$", content, re.M)
        else:
            # Table rows have explicit local labels and two characterization cells.
            # Kithring has short KITH-* identifiers; exact registered names disambiguate.
            name = re.escape(row["name"])
            label = (r"KITH-[A-Z0-9-]+ / " + name + r" — [^|\n]+"
                     if kind == "table-name" else re.escape(actor[len(prefix):]) + r" / " + name)
            matches = [a.strip() + " " + b.strip() for a, b in re.findall(
                r"^\| " + label + r" \| ([^|\n]+) \| ([^|\n]+) \|$", content, re.M)
                if a.strip() and b.strip()]
        return one(matches)

    focus = re.findall(r"^\*\*Focus\.\*\* (.+)$", content, re.M)
    if focus or folder == PUBLIC:
        return one(focus)
    # Alternatives belong only to named, private profiles. A valid filename by
    # itself is not evidence that a focus exists or that the profile is usable.
    title = re.escape(row["name"])
    has_title = bool(re.search(r"^# " + title + r"(?:\s+—[^\n]+)?$", content, re.M))
    if has_title:
        focus = re.findall(r"^\*\*Focus and ambition\.\*\* (.+)$", content, re.M)
        if focus:
            return one(focus)
    key = re.escape(actor)
    stable = bool(re.search(r"^(?:\*\*Stable ID:\*\* " + key + r" \||Stable ID: " +
                            r"\x60" + key + r"\x60 ·|\*\*Private recurring identity " +
                            key + r" ·)", content, re.M))
    require(stable, f"Missing profile focus or exact stable ID: {actor}")
    focus = re.findall(r"^\*\*Voice, objective and knowledge:\*\* (.+)$", content, re.M)
    if not focus:
        focus = re.findall(r"^- \*\*Want and motive:\*\* (.+)$", content, re.M)
    if focus:
        return one(focus)
    # Thalanor and Caereth use a source-pinned actor paragraph following the
    # state declaration (or the Stable ID introduction). Do not accept a
    # metadata-only stub or a different actor's paragraph.
    paragraphs = [x.strip() for x in re.split(r"\n\s*\n", content) if x.strip()]
    if actor.startswith("thalanor-"):
        indexes = [i for i, x in enumerate(paragraphs) if x.startswith("**State:**")]
    elif actor.startswith("caereth-"):
        indexes = [i for i, x in enumerate(paragraphs) if x.startswith("Stable ID:")]
    else:
        indexes = []
    require(len(indexes) == 1 and indexes[0] + 1 < len(paragraphs),
            f"Missing profile focus: {actor}")
    body = paragraphs[indexes[0] + 1]
    require(len(body) >= 50 and not body.startswith(("#", "**Owning details", "**Sources")),
            f"Missing substantive actor profile: {actor}")
    if body.startswith("**"):
        require(body.startswith("**" + actor.upper() + " —"),
                f"Wrong actor in profile: {actor}")
    return body.splitlines()[0]


def validate_contacts(actors, contacts):
    seen = set()
    for row in contacts:
        actor = row["npc_id"]
        unique(seen, actor, "contact record")
        require(actor in actors and (actors[actor]["profile"] or actors[actor].get("tier") == "C"),
                f"Contact requires a registered profiled or Tier C actor: {actor}")
        require(row["v_contact"] in {"met", "indirect_only", "unmet", "uncertain"}, f"Invalid contact state: {actor}")
        require(row["evidence"].strip(), f"Missing contact evidence: {actor}")
        evidence(row["source"], True)
    expected = {actor for actor, row in actors.items() if row["profile"]}
    require(expected <= seen, f"Missing contact records: {sorted(expected - seen)}")


def validate():
    actors = {}
    shared = set()
    for folder in (PUBLIC, PRIVATE):
        for row in rows(folder, "registry.csv"):
            actor = row["npc_id"]
            require(actor not in actors and re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", actor), f"Invalid NPC ID: {actor}")
            require(row["tier"] in {"S", "A", "B", "C"}, f"Invalid tier: {actor}")
            evidence(row["evidence_path"], folder == PRIVATE)
            require(bool(row["lookup"]), f"Missing evidence locator: {actor}")
            if row["tier"] != "C" or row["profile"]:
                profile_focus(row, folder)
            actors[actor] = row
            if folder == PUBLIC:
                shared.add(actor)
    validate_contacts(actors, rows(PRIVATE, "contact.csv"))
    seen = {"relationships.csv": set(), "schemes.csv": set(), "events.csv": set()}
    for folder in (PUBLIC, PRIVATE):
        allowed = set(actors) if folder == PRIVATE else shared
        for filename in seen:
            for row in rows(folder, filename):
                path = evidence(row["source"], folder == PRIVATE)
                if filename == "relationships.csv":
                    pair = (row["from_id"], row["to_id"])
                    require(pair[0] != pair[1] and set(pair) <= allowed | {"v"}, f"Invalid relationship: {pair}")
                    key = pair
                elif filename == "schemes.csv":
                    key = row["scheme_id"]
                    require(row["actor_id"] in allowed and all(row.values()), f"Incomplete scheme: {key}")
                else:
                    key = row["event_id"]
                    require(set(row["actor_ids"].split("|")) <= allowed, f"Unknown event actor: {key}")
                    require(row["campaign_day"].isdigit() and int(row["campaign_day"]) >= 0, f"Invalid day: {key}")
                    if path.parts[:3] == ("automation", "recovery", "chunks"):
                        chunk = json.loads(read(path))
                        require(any(e.get("event_id") == key and e.get("accepted") is True for e in chunk["events"]), f"Missing accepted event: {key}")
                    else:
                        require(key in read(path), f"Event absent from owner: {key}")
                unique(seen[filename], key, filename)
    return {a: actors[a] for a in shared}


def render(cache, actors):
    lines = ["# Active NPCs · live DM lookup", "",
             "Generated from the scene focus and disclosed profiles. Verify the accepted pause and newer recovery before use.", ""]
    matches = FOCUS.findall(cache)
    require(len(matches) <= 1, "Ambiguous NPC focus in scene cache")
    if not matches:
        return "\n".join(lines + ["No scene focus pinned. Select relevant actors from the registry at the verified pause.\n"])
    focus = json.loads(matches[0])
    checkpoint = focus["checkpoint"]
    source = evidence(focus["source"], False)
    require(source.parts[:3] == ("automation", "recovery", "chunks") or source.as_posix() == "campaign/continuity/campaign-state.md", "Focus requires an accepted source")
    if source.suffix == ".json":
        chunk = json.loads(read(source))
        require(chunk.get("mode") == "accepted_play" and chunk["destination_checkpoint"] == checkpoint, "Focus/recovery checkpoint mismatch")
    else:
        require(checkpoint in read(source), "Focus/owner checkpoint mismatch")
    require(checkpoint in FOCUS.sub("", cache), "Scene cache does not corroborate NPC focus")
    lines += [f"**Scene pin** · `{checkpoint}`", f"Evidence · `{source.as_posix()}`", ""]
    selected = set()
    for group, title in (("present", "Present"), ("reachable", "Reachable after actual contact")):
        lines += [f"## {title}", ""]
        for actor in focus[group]:
            unique(selected, actor, "focused NPC")
            require(actor in actors and actors[actor]["profile"], f"Focus requires a disclosed profile: {actor}")
            row = actors[actor]
            path = row["profile"]
            content = read(path)
            summary = profile_focus(row, PUBLIC, content)
            pin = hashlib.sha256(content.encode("utf-8")).hexdigest()[:12]
            lines.append(f'- [{row["name"]}](../{path}) · {summary} Profile `{pin}`.')
        if not focus[group]:
            lines.append("No actor pinned in this group.")
        lines.append("")
    lines += ["Apply the seven-question gate before a significant interaction. A route, expected letter or promised consultation establishes no arrival.", ""]
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Validate and compare the committed projection")
    args = parser.parse_args()
    packet = render(read(CACHE), validate())
    if args.check:
        require((ROOT / OUTPUT).is_file() and (ROOT / OUTPUT).read_text(encoding="utf-8") == packet, "Stale runtime/NPC_ACTIVE.md")
    else:
        (ROOT / OUTPUT).write_text(packet, encoding="utf-8")


if __name__ == "__main__":
    main()
