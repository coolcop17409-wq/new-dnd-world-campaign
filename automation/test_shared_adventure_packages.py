"""Regression checks for read-only shared package validation."""
import tempfile
import unittest
from pathlib import Path

from automation.shared_adventure_packages import ROOT, blob, verify, verify_pin, unique

class SharedAdventurePackagesTest(unittest.TestCase):
    def test_current_library_integrity(self):
        result = verify(ROOT)
        self.assertGreater(result["template_pins_verified"], 0)
        self.assertGreater(result["city_inventory_pins_verified"], 0)
        self.assertIn("No readiness", result["limits"])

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

if __name__ == "__main__":
    unittest.main()
