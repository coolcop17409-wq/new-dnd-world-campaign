"""Check exact coverage and evidence for independent atlas prose reviews.

This checks the review record and its text fingerprint. It does not grade writing.
"""
from hashlib import sha256
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "content"
EDITORIAL = ROOT / "atlas-editorial"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def texts():
    for path in sorted((ROOT / "city-maps").glob("*.json")):
        city = read(path)
        rows = {"summary": city["summary"]}
        for group, key in (("districts", "district"), ("locations", "location")):
            for place in city[group]:
                record = f"{key}:{place['id']}"
                if record in rows:
                    raise ValueError(f"Duplicate {path.stem} / {record}")
                rows[record] = place["description"]
        yield path.stem, rows
    for slug, groups in (("polities", {"major": "major", "minor": "minor", "regions": "region"}),
                         ("world", {"places": "world", "journeys": "journey"})):
        source = read(EDITORIAL / f"{slug}.json")
        yield slug, {f"{prefix}:{key}": body for group, prefix in groups.items()
                     for key, body in source[group].items()}


def verify():
    verified = []
    for slug, prose in texts():
        review = read(EDITORIAL / "reviews" / f"{slug}.json")
        if prose.keys() != review.keys():
            raise ValueError(f"{slug}: missing or orphaned reviews: {prose.keys() ^ review.keys()}")
        for key, body in prose.items():
            row = review[key]
            evidence = row.get("evidence", {})
            if (row.get("schema_version") != 2 or row.get("status") != "pass"
                    or not row.get("reviewer") or not row.get("author")
                    or row["reviewer"] == row["author"]
                    or row.get("failed_tests") != [] or not row.get("source")
                    or not row.get("baseline_sha256")
                    or not body.strip() or row.get("sha256") != sha256(body.encode()).hexdigest()
                    or not evidence.get("identity") or evidence["identity"] not in body
                    or not evidence.get("useful_detail") or evidence["useful_detail"] not in body
                    or not evidence.get("review_note")):
                raise ValueError(f"{slug} / {key}: coverage, exact prose or independent evidence needs review")
            verified.append((slug, key))
    return verified


if __name__ == "__main__":
    descriptions = verify()
    print(f"{len(descriptions)} descriptions match complete independent editorial review records. "
          "Coverage and fingerprints verified; no automatic prose score assigned.")
