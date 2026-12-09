"""Verify that every published atlas description matches its independent editorial review."""
from hashlib import sha256
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "content"
EDITORIAL = ROOT / "atlas-editorial"
WEIGHTS = (15, 15, 15, 15, 15, 10, 10, 5)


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


def marks_valid(marks):
    return isinstance(marks, list) and len(marks) == len(WEIGHTS) and all(
        type(mark) is int and 0 <= mark <= 5 for mark in marks
    )


def verify():
    grades = []
    for slug, prose in texts():
        review = read(EDITORIAL / "reviews" / f"{slug}.json")
        if prose.keys() != review.keys():
            raise ValueError(f"{slug}: missing or orphaned reviews: {prose.keys() ^ review.keys()}")
        for key, body in prose.items():
            row = review[key]
            grades_final = row["final"]
            if not marks_valid(row["baseline"]) or not marks_valid(grades_final):
                raise ValueError(f"{slug} / {key}: invalid marks")
            score = sum(a * b for a, b in zip(grades_final, WEIGHTS)) // 5
            if (score < 85 or min(grades_final) < 3 or grades_final[-1] != 5
                    or row["failed_tests"] != [] or not row.get("source")
                    or not body.strip() or row["sha256"] != sha256(body.encode()).hexdigest()):
                raise ValueError(f"{slug} / {key}: text, score, canon or editorial tests need review")
            grades.append(score)
    return grades


if __name__ == "__main__":
    scores = verify()
    print(f"{len(scores)} current descriptions match their reviews. Range {min(scores)}–{max(scores)}/100.")
