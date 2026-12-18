"""Regression checks for read-only shared package validation."""
import tempfile
import unittest
import json
from pathlib import Path

from automation.shared_adventure_packages import ROOT, blob, verify, verify_pin, unique, package_closure, references

class SharedAdventurePackagesTest(unittest.TestCase):
    def test_current_library_integrity(self):
        result = verify(ROOT)
        self.assertGreater(result["template_pins_verified"], 0)
        self.assertGreater(result["city_inventory_pins_verified"], 0)
        self.assertIn("No readiness", result["limits"])

    def test_city_dm_notes(self):
        library = ROOT / "content/adventure-templates/city-v1"
        inventory = json.loads((library / "inventory.json").read_text(encoding="utf-8"))
        # Each routed major needs a pair. Other chapters and optional scenes may add more.
        required = {}
        for route in inventory["delivery_route_crosswalk"]:
            if route["scope"] == "major":
                path = route["path"]
                required[path] = required.get(path, 0) + 1
        self.assertTrue(required)
        early = "**If the party gets ahead.** "
        away = "**If the party walks away.** "
        for item in inventory["files"]:
            with self.subTest(path=item["path"]):
                def notes(path):
                    lines = (ROOT / path).read_text(encoding="utf-8").splitlines()
                    return [line for line in lines if line.startswith((early, away))]

                shared = notes(item["path"])
                self.assertEqual(shared, notes(item["source"]))
                self.assertGreaterEqual(len(shared), 2 * required.pop(item["path"], 0))
                for i, line in enumerate(shared):
                    label = (early, away)[i % 2]
                    self.assertTrue(line.startswith(label) and line[len(label):].strip())
                self.assertEqual(len(shared) % 2, 0)
        self.assertFalse(required)

    def test_city_books_reachable_from_app_catalogue(self):
        from automation.build_adventure_dependency_inventory import draft

        base = ROOT / "content/adventure-templates"
        catalogue = json.loads((base / "index.json").read_text(encoding="utf-8"))
        inventory = json.loads((base / "city-v1/inventory.json").read_text(encoding="utf-8"))
        books = {item["path"] for item in inventory["files"]}
        reachable = set()
        for row in catalogue["templates"]:
            if row.get("scope") != "city":
                continue
            with self.subTest(city=row["id"]):
                default = base / "packages" / (row["id"] + ".dependencies.json")
                path = ROOT / row["package"] if "package" in row else default
                package = json.loads(path.read_text(encoding="utf-8"))
                self.assertEqual(package["template_id"], row["id"])
                if package["status"] == "draft_dependency_review":
                    self.assertEqual(package, draft(ROOT, row))
                for item in [package["root"], *package["shared_dependencies"]]:
                    self.assertNotIn("/companion-v1/", item["path"])
                    reachable.add(item["path"])
        self.assertFalse(books - reachable, sorted(books - reachable))

    def test_pin_mismatch_and_traversal(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            file = root / "a.md"
            file.write_text("example\n")
            row = {"path": "a.md", "blob": blob(file)}
            verify_pin(root, row)
            file.write_text("edited\n")
            with self.assertRaises(ValueError):
                verify_pin(root, row)
            with self.assertRaises(ValueError):
                verify_pin(root, {"path": "../a.md", "blob": row["blob"]})

    def test_duplicate_id(self):
        with self.assertRaises(ValueError):
            unique([{"id": "same"}, {"id": "same"}], "id", "template ID")

    def ready_fixture(self, root):
        def put(path, value):
            target = root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(value if isinstance(value, str) else json.dumps(value), encoding="utf-8")
            return {"path": path, "blob": blob(target)}
        principal = put("content/fixture/root.md", "# Start\n[Support](support.md#details)\n")
        support = put("content/fixture/support.md", "# Details\nIndependent synthetic support.\n")
        initial = put("content/fixture/initial.json", {"schema_version": 1, "template_id": "fixture"})
        package = {"schema_version": 2, "template_id": "fixture", "version": "1.0.0", "status": "adoption_ready",
                   "root": principal, "shared_dependencies": [{**support, "role": "support"}],
                   "package_dependencies": [], "initial_definition": initial, "reference_reviews": [],
                   "unresolved_operational_links": [], "review_required": [],
                   "review": {"status": "approved", "basis": "Synthetic review", "complete_dependency_review": True,
                              "initial_definition_review": True}}
        path = "content/fixture/root.dependencies.json"
        return put, package, {"fixture": (path, package)}, {"fixture": principal}

    def test_ready_closure_requires_review_and_declared_dependency(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            _, package, packages, catalogue = self.ready_fixture(root)
            result = package_closure(root, "fixture", packages, catalogue)
            self.assertIn("content/fixture/support.md", result)
            package["shared_dependencies"] = []
            with self.assertRaisesRegex(ValueError, "Unresolved operational"):
                package_closure(root, "fixture", packages, catalogue)
            package["review"]["complete_dependency_review"] = False
            with self.assertRaisesRegex(ValueError, "Incomplete explicit"):
                package_closure(root, "fixture", packages, catalogue)

    def test_reference_forms_and_missing_anchor_do_not_evade_review(self):
        raw = '[Run][live]\n[live]: ../../../campaign/continuity/campaign-state.md\n<a href="secret.md">X</a>\n'
        self.assertEqual(set(references(raw)), {"../../../campaign/continuity/campaign-state.md", "secret.md"})
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            put, package, packages, catalogue = self.ready_fixture(root)
            package["root"] = put("content/fixture/root.md", "# Start\n[Support](support.md#missing)\n")
            with self.assertRaisesRegex(ValueError, "section anchor"):
                package_closure(root, "fixture", packages, catalogue)

    def test_campaign_owner_cannot_be_operational_dependency(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            put, package, packages, catalogue = self.ready_fixture(root)
            pin = put("campaign/continuity/session-log.md", "Actual history is not an initial definition")
            package["shared_dependencies"].append({**pin, "role": "support"})
            with self.assertRaisesRegex(ValueError, "Campaign-owned"):
                package_closure(root, "fixture", packages, catalogue)

    def test_catalogue_entry_without_manifest_is_held(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            put, package, _, _ = self.ready_fixture(root)
            put("content/adventure-templates/index.json", {"templates": [{"id": "fixture", "source": package["root"]}]})
            put("content/adventure-templates/city-v1/inventory.json", {"files": [], "principal_count": 0, "support_count": 0, "delivery_route_crosswalk": []})
            with self.assertRaisesRegex(ValueError, "without dependency manifest"):
                verify(root)

if __name__ == "__main__":
    unittest.main()
