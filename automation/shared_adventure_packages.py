"""Read-only shared library integrity check. No game or adoption writes."""
from __future__ import annotations

import hashlib
import json
import re
import posixpath
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
LIB = Path("content/adventure-templates")
PIN = re.compile(r"[0-9a-f]{40}\Z")
LEGACY_LINK = re.compile(r"\[[^\]\n]*\]\(([^)\s]*(?:prep/dm-only/|campaign/continuity/)[^)\s]*)\)")
LINK = re.compile(r'''\[[^\]\n]*\]\(\s*(?:<([^>\n]+)>|([^\s)]+))(?:\s+["'][^\n]*?["'])?\s*\)''')
ROLES = {"support", "world", "rules", "geography", "actors", "factions"}
STATUSES = {"draft_dependency_review", "adoption_ready"}


def references(raw):
    found = [m[1] or m[2] for m in LINK.finditer(raw)]
    if re.search(r"\]\s*\(", LINK.sub("", raw)):
        raise ValueError("Unsupported inline Markdown link; make its dependency explicit")
    label = lambda value: " ".join(value.strip().lower().split())
    definitions = {}
    for match in re.finditer(r"^ {0,3}\[([^\]\n]+)\]:\s*(?:<([^>\n]+)>|(\S+))", raw, re.M):
        key, target = label(match[1]), match[2] or match[3]
        if key in definitions and definitions[key] != target:
            raise ValueError("Conflicting Markdown reference definition")
        definitions[key] = target
        found.append(target)
    for match in re.finditer(r"\[([^\]\n]+)\]\s*\[([^\]\n]*)\]", raw):
        if label(match[2] or match[1]) not in definitions:
            raise ValueError("Unresolved Markdown reference link")
    found.extend(re.findall(r"<([a-zA-Z][a-zA-Z0-9+.-]*:[^<>\s]+)>", raw))
    found.extend(re.findall(r'''<(?:a|img|iframe|source|link)\b[^>]*\b(?:href|src)=["']([^"']+)["'][^>]*>''', raw, re.I))
    return list(dict.fromkeys(found))


def has_anchor(raw, target):
    wanted = unquote(urlsplit(target).fragment)
    if not wanted:
        return True
    anchors, seen = set(), {}
    for line in raw.splitlines():
        heading = re.match(r"^ {0,3}#{1,6}\s+(.+?)(?:\s+#+\s*)?$", line)
        if heading:
            base = re.sub(r"[^\w\- ]", "", heading[1].strip().lower()).replace(" ", "-")
            number = seen.get(base, 0)
            seen[base] = number + 1
            anchors.add(base + (f"-{number}" if number else ""))
        anchors.update(re.findall(r'''<(?:a|span)\s+[^>]*(?:id|name)=["']([^"']+)["']''', line, flags=re.I))
    return wanted in anchors


def shared_pin(root, row):
    verify_pin(root, row)
    if not row["path"].startswith(("content/", "world/", "rulesets/")):
        raise ValueError(f"Campaign-owned operational dependency: {row['path']}")


def package_closure(root, identity, packages, catalogue, visiting=None, complete=None):
    """Verify declared ready closure. Instance eligibility still needs preparation."""
    visiting, complete = set() if visiting is None else visiting, {} if complete is None else complete
    if identity in complete:
        return complete[identity]
    if identity in visiting:
        raise ValueError(f"Cyclic package dependency: {identity}")
    if identity not in packages:
        raise ValueError(f"Missing dependency package: {identity}")
    path, package = packages[identity]
    if package.get("schema_version") != 2 or package.get("status") != "adoption_ready":
        raise ValueError(f"Dependency package held: {identity}")
    if not isinstance(package.get("version"), str) or not package["version"].strip():
        raise ValueError(f"Missing package version: {identity}")
    review = package.get("review", {})
    if (review.get("status") != "approved" or not str(review.get("basis", "")).strip()
            or review.get("complete_dependency_review") is not True
            or review.get("initial_definition_review") is not True
            or package.get("unresolved_operational_links") != []
            or package.get("review_required") != []):
        raise ValueError(f"Incomplete explicit readiness review: {identity}")
    visiting.add(identity)
    closure = {package["root"]["path"]: package["root"]["blob"]}
    direct = [package["root"], *package["shared_dependencies"]]
    for dep in direct:
        shared_pin(root, dep)
        closure[dep["path"]] = dep["blob"]
    dependencies = package.get("package_dependencies")
    if not isinstance(dependencies, list):
        raise ValueError(f"Missing package dependency list: {identity}")
    unique(dependencies, "template_id", "package dependency")
    for dep in dependencies:
        shared_pin(root, dep)
        target = packages.get(dep["template_id"])
        if target is None or target[0] != dep["path"]:
            raise ValueError(f"Package dependency identity/path mismatch: {identity}")
        for dep_path, dep_blob in package_closure(root, dep["template_id"], packages, catalogue, visiting, complete).items():
            if dep_path in closure and closure[dep_path] != dep_blob:
                raise ValueError(f"Conflicting dependency versions: {dep_path}")
            closure[dep_path] = dep_blob
    definition = package.get("initial_definition")
    if not isinstance(definition, dict):
        raise ValueError(f"Missing initial definition: {identity}")
    shared_pin(root, definition)
    initial = load(root, definition["path"])
    if initial.get("schema_version") != 1 or initial.get("template_id") != identity:
        raise ValueError(f"Wrong initial definition: {identity}")
    closure[definition["path"]] = definition["blob"]
    reference_reviews = package.get("reference_reviews")
    if not isinstance(reference_reviews, list):
        raise ValueError(f"Missing reference review: {identity}")
    reviewed = {}
    for row in reference_reviews:
        key = (row.get("from"), row.get("target"))
        if (key in reviewed or not all(isinstance(x, str) and x for x in key)
                or row.get("kind") not in {"provenance", "external_reference"}
                or not isinstance(row.get("basis"), str) or not row["basis"].strip()):
            raise ValueError(f"Invalid reference review: {identity}")
        reviewed[key] = row
    used = set()
    for dep in direct:
        if not dep["path"].endswith(".md"):
            continue
        for target in references((root / dep["path"]).read_text(encoding="utf-8")):
            key = (dep["path"], target)
            parsed = urlsplit(target)
            external = bool(parsed.scheme or parsed.netloc)
            if key in reviewed:
                if reviewed[key]["kind"] == "external_reference" and not external:
                    raise ValueError(f"Local dependency labeled external: {key}")
                used.add(key)
                continue
            relative = unquote(parsed.path)
            resolved = dep["path"] if not relative else posixpath.normpath(posixpath.join(posixpath.dirname(dep["path"]), relative))
            if external or resolved not in closure:
                raise ValueError(f"Unresolved operational or unreviewed external link: {key}")
            if resolved.endswith(".md") and not has_anchor((root / resolved).read_text(encoding="utf-8"), target):
                raise ValueError(f"Missing operational section anchor: {key}")
    if used != set(reviewed):
        raise ValueError(f"Reference review differs from exact source text: {identity}")
    visiting.remove(identity)
    complete[identity] = closure
    return closure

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
    packages = {}
    seen = set()
    for path in sorted((root / LIB).rglob("*.dependencies.json")):
        package = json.loads(path.read_text(encoding="utf-8"))
        identity = package["template_id"]
        if identity in seen or identity not in by_id:
            raise ValueError(f"Duplicate or unknown package: {identity}")
        seen.add(identity)
        packages[identity] = (path.relative_to(root).as_posix(), package)
        primary = package["root"]
        if any(primary[k] != by_id[identity][k] for k in ("path", "blob")):
            raise ValueError(f"Package root differs from catalogue: {identity}")
        dependencies = package["shared_dependencies"]
        if primary["path"] in unique(dependencies, "path", "dependency path"):
            raise ValueError(f"Self dependency: {identity}")
        for dep in dependencies:
            verify_pin(root, dep)
        if package.get("schema_version") == 2:
            if package.get("status") not in STATUSES or not isinstance(package.get("version"), str) or not package["version"].strip():
                raise ValueError(f"Unsupported package version/status: {identity}")
            for dep in dependencies:
                if dep.get("role") not in ROLES:
                    raise ValueError(f"Unknown dependency role: {identity}")
                shared_pin(root, dep)
            package_dependencies = package.get("package_dependencies")
            if not isinstance(package_dependencies, list):
                raise ValueError(f"Missing package dependencies: {identity}")
            unique(package_dependencies, "template_id", "package dependency")
            for dep in package_dependencies:
                shared_pin(root, dep)
            if package.get("initial_definition") is not None:
                shared_pin(root, package["initial_definition"])
        elif package.get("schema_version") != 1:
            raise ValueError(f"Unsupported package schema: {identity}")
        if package["status"] == "adoption_ready" and (package["unresolved_operational_links"] or package["review_required"]):
            raise ValueError(f"Unresolved adoption-ready package: {identity}")
        manifests.append({"id": identity, "status": package["status"], "pinned_dependencies": len(dependencies)})
    for identity, (_, package) in packages.items():
        for dep in package.get("package_dependencies", []):
            target = packages.get(dep["template_id"])
            if target is None or target[0] != dep["path"]:
                raise ValueError(f"Package dependency identity/path mismatch: {identity}")
        if package["status"] == "adoption_ready":
            package_closure(root, identity, packages, by_id)
    missing_packages = sorted(set(by_id) - seen)
    if missing_packages:
        raise ValueError("Templates without dependency manifest: " + ", ".join(missing_packages))
    references = []
    for path in sorted((root / LIB).rglob("*.md")):
        for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            for match in LEGACY_LINK.finditer(line):
                references.append({"path": path.relative_to(root).as_posix(), "line": lineno, "target": match.group(1)})
    return {"template_pins_verified": len(catalogue), "city_inventory_pins_verified": len(inventory),
            "packages": manifests, "legacy_link_count": len(references), "legacy_links_for_semantic_review": references,
            "templates_without_package": missing_packages,
            "ready_package_count": sum(x["status"] == "adoption_ready" for x in manifests),
            "limits": "Pins and declared ready dependency closure only; legacy links may be historical provenance. No readiness for a specific campaign, semantic story certification, adoption or gameplay is certified. Initialization requires an exact approved preparation receipt."}

if __name__ == "__main__":
    result = verify()
    print(json.dumps(result, indent=2))
