"""Check the portable city pack and offline world preview with synthetic files."""
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import atlas_package as package


class WorldPreviewTest(unittest.TestCase):
    def test_requires_all_three_originals(self):
        names = ("base", "markers", "vector")
        info = {"edition": 1, "world": {"base": names[0], "overlays": {
            "world": {"png": names[1], "svg": names[2]}}}, "files": {}}
        with TemporaryDirectory() as folder, patch.object(package, "ATLAS", Path(folder)):
            for name in names:
                (Path(folder) / name).write_bytes(name.encode())
                info["files"][name] = {"sha256": sha256(name.encode()).hexdigest()}
            data = package.world_preview(info)
            for name in names:
                self.assertIn(b64encode(name.encode()), data)
                with self.subTest(name=name):
                    path = Path(folder) / name
                    path.write_bytes(b"wrong")
                    with self.assertRaisesRegex(ValueError, "SHA-256 mismatch"):
                        package.world_preview(info)
                    path.unlink()
                    with self.assertRaises(FileNotFoundError):
                        package.world_preview(info)
                    path.write_bytes(name.encode())


class CityPackTest(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.entries = {"one.svg": "a", "two.svg": "b"}
        self.times = {"one.svg": [2026, 10, 1, 1, 0, 0]}
        for key in self.entries.values():
            (self.root / key).write_text(key, encoding="utf-8")
        for context in (patch.object(package, "ATLAS", self.root),
                        patch.object(package, "zip_entries", return_value=self.entries),
                        patch.dict(package.DOWNLOADS)):
            context.start()
            self.addCleanup(context.stop)
        self.release = package.city_pack([], self.times)
        package.DOWNLOADS["city-maps.zip"] = sha256(self.release).hexdigest()
        self.pack = self.root / "city-maps.zip"
        self.pack.write_bytes(self.release)

    def test_pinned_zip_does_not_depend_on_encoder(self):
        with patch.object(package.ZipFile, "writestr", side_effect=AssertionError):
            self.assertEqual(package.city_pack([], self.times), self.release)

    def test_stale_input_is_rejected(self):
        (self.root / "b").write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "Stale city asset"):
            package.city_pack([], self.times)

    def test_changed_timestamp_is_rejected(self):
        self.times["two.svg"] = [2026, 10, 2, 1, 0, 0]
        with self.assertRaisesRegex(ValueError, "Timestamp mismatch"):
            package.city_pack([], self.times)

    def test_member_inventory_is_checked(self):
        del self.entries["one.svg"]
        with self.assertRaisesRegex(ValueError, "member order"):
            package.city_pack([], self.times)

    def test_unpinned_input_cannot_be_returned(self):
        self.pack.write_bytes(b"untrusted")
        self.assertEqual(package.city_pack([], self.times), self.release)


if __name__ == "__main__":
    unittest.main()
