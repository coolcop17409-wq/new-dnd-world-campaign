"""Read-only shared library integrity check. No game or adoption writes."""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LIB = Path("content/adventure-templates")
PIN = re.compile(r"[0-9a-f]{40}\Z")
LEGACY_LINK = re.compile(r"\[[^\]\n]*\]\(([^)\s]*(?:prep/dm-only/|campaign/continuity/)[^)\s]*)\)")

def load(root, path):
    return json.loads((root / path).read_text(encoding="utf-8"))

def blob(path):
    data = path.read_bytes()
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()

def verify_pin(root, row):
    path = row["path"]
    rel = Path(path)
    if rel.is_absolute() or ".." in rel.parts or not path:
        raise ValueError(f"Unsafe path: {path}")
    candidate = (root / rel).resolve()
    if not candidate.is_relative_to(root.resolve()) or not candidate.is_file():
        raise ValueError(f"Missing or unsafe file: {path}")
    expected = row["blob"]
    if not PIN.fullmatch(expected) or blob(candidate) != expected:
        raise ValueError(f"Blob mismatch: {path}")

def unique(rows, key, label):
    seen = set()
    for row in rows:
        value = row[key]
        if not isinstance(value, str) or not value.strip() or value in seen:
            raise ValueError(f"Duplicate or empty {label}: {value}")
        seen.add(value)
    return seen

def verify(root=ROOT):
    catalogue = load(root, LIB / "index.json")["templates"]
    unique(catalogue, "id", "template ID")
    by_id = {row["id"]: row["source"] for row in catalogue}
    for source in by_id.values():
        verify_pin(root, source)
    city = load(root, LIB / "city-v1/inventory.json")
    inventory = city["files"]
    city_paths = unique(inventory, "path", "city shared path")
    unique(inventory, "source", "city historical source")
    if len(inventory) != city["principal_count"] + city["support_count"]:
        raise ValueError("City inventory count mismatch")
    for row in inventory:
        verify_pin(root, row)
    for row in city["delivery_route_crosswalk"]:
        if row["path"] not in city_paths:
            raise ValueError(f"Unmapped city route: {row['id']}")
    manifests = []
    seen = set()
    for path in sorted((root / LIB).rglob("*.dependencies.json")):
        package = json.loads(path.read_text(encoding="utf-8"))
        identity = package["template_id"]
        if identity in seen or identity not in by_id:
            raise ValueError(f"Duplicate or unknown package: {identity}")
        seen.add(identity)
        primary = package["root"]
        if any(primary[k] != by_id[identity][k] for k in ("path", "blob")):
            raise ValueError(f"Package root differs from catalogue: {identity}")
        dependencies = package["shared_dependencies"]
        if primary["path"] in unique(dependencies, "path", "dependency path"):
            raise ValueError(f"Self dependency: {identity}")
        for dep in dependencies:
            verify_pin(root, dep)
        if package["status"] == "adoption_ready" and (package["unresolved_operational_links"] or package["review_required"]):
            raise ValueError(f"Unresolved adoption-ready package: {identity}")
        manifests.append({"id": identity, "status": package["status"], "pinned_dependencies": len(dependencies)})
    references = []
    for path in sorted((root / LIB).rglob("*.md")):
        for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            for match in LEGACY_LINK.finditer(line):
                references.append({"path": path.relative_to(root).as_posix(), "line": lineno, "target": match.group(1)})
    return {"template_pins_verified": len(catalogue), "city_inventory_pins_verified": len(inventory),
            "packages": manifests, "legacy_link_count": len(references), "legacy_links_for_semantic_review": references,
            "limits": "Pin integrity only; legacy links may be historical provenance. No readiness, recursive dependency closure, adoption or gameplay is certified."}

if __name__ == "__main__":
    result = verify()
    print(json.dumps(result, indent=2))
