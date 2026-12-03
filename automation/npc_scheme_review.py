"""Read-only due list and receipt checks for the live DM's in-game time advances."""
import argparse
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TABLES = ("data/npcs/schemes.csv", "prep/dm-only/npcs/schemes.csv")
STAMP = re.compile(r"D(\d{1,5})T([01]\d|2[0-3]):([0-5]\d)")
CHECKPOINT = re.compile(r"^D(\d+)-(?:([01]\d|2[0-3])([0-5]\d)-)?")
POLICY_START = "D404T11:00"


def moment(value):
    match = STAMP.fullmatch(str(value))
    if not match:
        raise ValueError(f"Expected in-game time such as D405T09:00, got {value!r}")
    day, hour, minute = map(int, match.groups())
    return day * 1440 + hour * 60 + minute


def checkpoint(value):
    match = CHECKPOINT.match(value)
    if not match:
        return None, None
    day, hour, minute = match.groups()
    return int(day), None if hour is None else int(day) * 1440 + int(hour) * 60 + int(minute)


def load_schemes():
    result = {}
    for table in TABLES:
        with (ROOT / table).open(newline="", encoding="utf-8") as source:
            for row in csv.DictReader(source):
                key = row["scheme_id"]
                if key in result:
                    raise ValueError(f"Duplicate scheme {key}")
                if row["next_check"] not in {"signal", "closed"}:
                    moment(row["next_check"])
                if not row["last_review"] or not row["wake_on"].strip():
                    raise ValueError(f"Missing review history or trigger for {key}")
                result[key] = row
    return result


def due(schemes, through, signals=()):
    cutoff = moment(through)
    candidates = []
    for row in schemes.values():
        date = row["next_check"]
        if date == "closed":
            continue
        timed = date != "signal" and moment(date) <= cutoff
        changed = set(signals).intersection(row["wake_on"].split())
        if timed or changed:
            candidates.append((moment(date) if timed else cutoff, row["scheme_id"]))
    return [key for _, key in sorted(candidates)]


def verify_earlier_interval(path, at):
    if not isinstance(path, str) or not re.fullmatch(r"automation/recovery/chunks/D[0-9]+/PLAY-REC-[A-Z0-9-]+\.json", path):
        raise ValueError("Earlier adjudication requires an original recovery chunk")
    ref = ROOT / path
    if not ref.is_file():
        raise ValueError("Original elapsed recovery is missing")
    source = json.loads(ref.read_text())
    _, start = checkpoint(source["source_checkpoint"])
    _, end = checkpoint(source["destination_checkpoint"])
    if source.get("mode") != "accepted_play" or start is None or end is None or not start <= at <= end:
        raise ValueError("Earlier NPC action is outside the verified original interval")


def check_structure(entry):
    """Apply the forward-only receipt rule at new chunk creation."""
    start_day, start = checkpoint(entry["source_checkpoint"])
    end_day, end = checkpoint(entry["destination_checkpoint"])
    review = entry.get("npc_review")
    if review is None:
        if start_day is not None and end_day is not None and start_day < end_day and end_day > moment(POLICY_START) // 1440:
            raise ValueError("Time crossed a campaign day without an npc_review")
        return
    if not isinstance(review, dict) or not {"through", "checks", "signals"} <= review.keys():
        raise ValueError("Malformed NPC review")
    cutoff = moment(review["through"])
    if end_day is not None and (cutoff // 1440 != end_day or (end is not None and cutoff != end)):
        raise ValueError("NPC review cutoff disagrees with the played destination")
    if not isinstance(review["signals"], list) or not all(isinstance(s, str) and s.strip() for s in review["signals"]):
        raise ValueError("Invalid changed signal list")
    if not isinstance(review["checks"], list):
        raise ValueError("Expected NPC review checks")
    events = {ev["event_id"] for ev in entry["events"] if ev.get("accepted") is True}
    last = -1
    for check in review["checks"]:
        if not isinstance(check, dict) or not {"scheme", "previous", "basis", "at", "outcome", "next_check"} <= check.keys():
            raise ValueError("Malformed NPC scheme disposition")
        if "wake_on" in check and (not isinstance(check["wake_on"], list) or not check["wake_on"] or
                                   not all(isinstance(tag, str) and re.fullmatch(r"[a-z0-9-]+", tag) for tag in check["wake_on"])):
            raise ValueError("Invalid replacement wake signals")
        at = moment(check["at"])
        if at < last or at > cutoff:
            raise ValueError("Review is outside the played interval or out of causal order")
        if (start is not None and at < start) or (start_day is not None and at // 1440 < start_day):
            verify_earlier_interval(check.get("earlier_source"), at)
        last = at
        if not all(isinstance(check.get(k), str) and check[k].strip() for k in ("scheme", "previous", "basis")):
            raise ValueError("NPC review needs a scheme, predecessor and reason")
        state, nxt = check["outcome"], check["next_check"]
        if state not in {"acted", "reused", "blocked", "choice", "ended"}:
            raise ValueError("Unknown NPC outcome")
        if (state == "ended" and nxt != "closed") or (nxt == "closed" and state not in {"ended", "reused"}) or (state == "choice" and at != cutoff):
            raise ValueError("Invalid scheme closure or passed player choice")
        if nxt not in {"closed", "signal"} and moment(nxt) <= at:
            raise ValueError("Next timed review must follow this attempt")
        if state in {"acted", "ended"} and check.get("event_id") not in events:
            raise ValueError("Actual scheme outcome needs an accepted event in this chunk")
        if state == "reused" and not re.fullmatch(r"[^#]+#[^#]+", str(check.get("source", ""))):
            raise ValueError("Reuse requires an owning path and original event ID")


def check_reuse(source):
    path, key = source.split("#")
    ref = (ROOT / path).resolve()
    if Path(path).is_absolute() or not ref.is_relative_to(ROOT) or not ref.is_file():
        raise ValueError(f"Invalid reused event source {source}")
    if ref.suffix == ".csv":
        with ref.open(newline="", encoding="utf-8") as data:
            found = any(any(row.get(field) == key for field in ("event_id", "record_id", "operation_id", "request_id", "effect_id"))
                        for row in csv.DictReader(data))
    elif ref.suffix == ".json":
        doc = json.loads(ref.read_text())
        found = isinstance(doc, dict) and any(e.get("event_id") == key and e.get("accepted") is True for e in doc.get("events", []))
    else:
        found = bool(re.search(r"(?<![\w-])" + re.escape(key) + r"(?![\w-])", ref.read_text()))
    if not found:
        raise ValueError(f"Missing original event {source}")


def apply_checks(schemes, entries):
    """Fold the accepted suffix over scheme owners, including a partially posted batch."""
    by_scheme = {}
    for entry in entries:
        for index, check in enumerate(entry.get("npc_review", {}).get("checks", []), 1):
            key = check["scheme"]
            if key not in schemes:
                raise ValueError(f"Unknown scheme {key}")
            receipt = f"{entry['request_id']}/{index}"
            by_scheme.setdefault(key, []).append((receipt, check))
    for key, rows in by_scheme.items():
        row = schemes[key]
        ids = [receipt for receipt, _ in rows]
        if len(set(ids)) != len(ids):
            raise ValueError(f"Repeated receipt in supplied suffix for {key}")
        tip = row["last_review"]
        offset = ids.index(tip) + 1 if tip in ids else 0
        for receipt, check in rows[offset:]:
            if check["previous"] != row["last_review"] or row["next_check"] == "closed":
                raise ValueError(f"Stale or forked NPC review for {key}")
            if check["outcome"] == "reused":
                check_reuse(check["source"])
            row.update(next_check=check["next_check"], last_review=receipt)
            if "wake_on" in check:
                row["wake_on"] = " ".join(check["wake_on"])


def verify_draft(schemes, entry, signals=()):
    check_structure(entry)
    review = entry.get("npc_review")
    if review is None:
        raise ValueError("Missing npc_review for requested interval")
    if not set(signals).issubset(review["signals"]):
        raise ValueError("A changed signal is missing from the review")
    expected = set(due(schemes, review["through"], review["signals"]))
    checks = review["checks"]
    seen = {check["scheme"] for check in checks}
    apply_checks(schemes, [entry])
    missing = (expected - seen) | set(due(schemes, review["through"]))
    if missing:
        raise ValueError("Outstanding scheme reviews: " + ", ".join(sorted(missing)))


def verify_for_save(entry, pending=()):
    """Validate the prospective clock in the normal immutable writer."""
    check_structure(entry)
    start_day, start = checkpoint(entry["source_checkpoint"])
    end_day, end = checkpoint(entry["destination_checkpoint"])
    has_review = "npc_review" in entry
    # A quiet tactical action with no elapsed clock or changed signal needs no roster read.
    if not has_review and (end is None or end <= moment(POLICY_START) or start is None or end <= start):
        return
    schemes = load_schemes()
    apply_checks(schemes, pending)
    if has_review:
        verify_draft(schemes, entry)
    elif end_day == start_day:
        stamp = f"D{end_day}T{end % 1440 // 60:02}:{end % 60:02}"
        if due(schemes, stamp):
            raise ValueError("A timed NPC review is outstanding before this pause")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--through", help="DM-only review through this proposed in-game time")
    action.add_argument("--check", type=Path, help="Verify the accepted draft against the pending world state")
    parser.add_argument("--signal", action="append", default=[], help="A changed local trigger, repeatable")
    parser.add_argument("--pending", action="append", type=Path, default=[], help="Ordered original recovery from the verified suffix, repeatable")
    args = parser.parse_args()
    schemes = load_schemes()
    apply_checks(schemes, [json.loads(p.read_text()) for p in args.pending])
    if args.check:
        verify_draft(schemes, json.loads(args.check.read_text()), args.signal)
        print("NPC review complete through the accepted pause.")
    else:
        for key in due(schemes, args.through, args.signal):
            row = schemes[key]
            print(json.dumps({f: row[f] for f in ("scheme_id", "actor_id", "next_check", "last_review", "in_game_trigger", "next_attempt")}, ensure_ascii=False))


if __name__ == "__main__":
    main()
