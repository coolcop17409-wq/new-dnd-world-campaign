"""Verify complete ADS-1 review coverage and the exact published prose.

This validates recorded evidence and arithmetic; editorial judgment and source
verification must be performed by a human/model reviewer before writing a pass.
"""
from hashlib import sha256
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "content"
EDITORIAL = ROOT / "atlas-editorial"
WEIGHTS = (15, 15, 10, 10, 10, 10, 10, 5, 10, 5)
CRITERIA = tuple(f"A{i:02d}" for i in range(1, 11))


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def texts():
    for path in sorted((ROOT / "city-maps").glob("*.json")):
        city = read(path)
        rows = {"summary": city["summary"]}
        for group, prefix in (("districts", "district"), ("locations", "location")):
            for place in city[group]:
                key = f"{prefix}:{place['id']}"
                if key in rows:
                    raise ValueError(f"Duplicate {path.stem} / {key}")
                rows[key] = place["description"]
        yield path.stem, rows
    for slug, groups in (("polities", {"major": "major", "minor": "minor", "regions": "region"}),
                         ("world", {"places": "world", "journeys": "journey"})):
        source = read(EDITORIAL / f"{slug}.json")
        yield slug, {f"{prefix}:{key}": body for group, prefix in groups.items()
                     for key, body in source[group].items()}


def verify_row(slug, key, body, row):
    where = f"{slug} / {key}"
    evidence = row.get("evidence", {})
    if (row.get("schema_version") != 3 or row.get("rubric") != "ADS-1"
            or row.get("status") != "pass"
            or not row.get("reviewer") or not row.get("author")
            or row["reviewer"] == row["author"]
            or row.get("failed_tests") != [] or not row.get("source")
            or not row.get("baseline_sha256")
            or not isinstance(body, str) or not body.strip()
            or row.get("sha256") != sha256(body.encode("utf-8")).hexdigest()
            or not evidence.get("identity") or evidence["identity"] not in body
            or not evidence.get("useful_detail") or evidence["useful_detail"] not in body
            or not evidence.get("review_note")
            or not row.get("source_verification")
            or not row.get("collection_review")):
        raise ValueError(f"{where}: exact prose, independent evidence or gates need review")
    scores = row.get("ratings", {})
    if set(scores) != set(CRITERIA):
        raise ValueError(f"{where}: all ten ADS-1 criteria must be explicitly assessed")
    values = [scores[c] for c in CRITERIA]
    if any(isinstance(v, bool) or not isinstance(v, (int, float))
           or not math.isfinite(v) or not 0 <= v <= 5 for v in values):
        raise ValueError(f"{where}: unavailable/invalid scores cannot become a final total")
    total = round(sum(w * v / 5 for w, v in zip(WEIGHTS, values)), 2)
    if not isinstance(row.get("total"), (int, float)) or abs(row["total"] - total) > 0.001:
        raise ValueError(f"{where}: weighted score does not match recorded total")
    if total < 85 or min(values[:-1]) < 3 or values[-1] != 5:
        raise ValueError(f"{where}: ADS-1 publication threshold or integrity gate failed")
    return total


def verify():
    verified = []
    summaries = []
    for slug, prose in texts():
        review = read(EDITORIAL / "reviews" / f"{slug}.json")
        if prose.keys() != review.keys():
            raise ValueError(f"{slug}: missing/orphaned reviews: {prose.keys() ^ review.keys()}")
        for key, body in prose.items():
            total = verify_row(slug, key, body, review[key])
            verified.append((slug, key))
            summaries.append(total)
    if len(verified) != 1564:
        raise ValueError(f"Expected the unchanged 1,564-description corpus, found {len(verified)}")
    return verified, summaries


if __name__ == "__main__":
    descriptions, scores = verify()
    print(f"{len(descriptions)} descriptions match complete independent ADS-1 reviews. "
          f"Recorded scores {min(scores):g}–{max(scores):g}; all declared publication gates pass. "
          "Coverage, fingerprints and arithmetic verified; no automatic prose grading.")

