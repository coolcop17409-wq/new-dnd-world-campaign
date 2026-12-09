"""Prepare or verify the campaign atlas files in the existing private Site checkout."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
BASE_SHA256 = "5e69f78a7a403d94ad54784609ad45cc126956c5d8fe4e0dee833f8dead03767"
IMAGE_FILES = {b"ground": "world.png", b"city-ground": "orsaven.png"}


def city_records(html):
    blocks = {}
    for key in ("city-atlas-data", "city-plates"):
        match = re.search(rb'<script id="' + key.encode() + rb'" type="application/json">(.*?)</script>', html, re.S)
        if not match:
            continue
        records = json.loads(match[1])
        for city in (records if isinstance(records, list) else [records]):
            slug = city["city_id"]
            if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug) or slug in blocks:
                raise ValueError(f"Invalid or duplicate city record: {slug!r}")
            blocks[slug] = (json.dumps(city, indent=2, ensure_ascii=False) + "\n").encode()
    return blocks


def unpack_city_art(html, files):
    """Keep the standalone master portable and load only the selected plate online."""
    catalog = re.search(rb'<script id="city-plates" type="application/json">(.*?)</script>', html, re.S)
    artwork = re.search(rb'<script id="city-art-files" type="application/json">(.*?)</script>', html, re.S)
    if not catalog and not artwork:
        return html
    if not catalog or not artwork:
        raise ValueError("City catalog and artwork must be present together")
    images = json.loads(artwork[1])
    paths = {}
    for city in json.loads(catalog[1]):
        slug = city["city_id"]
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug) or slug in paths:
            raise ValueError(f"Invalid or duplicate city ID: {slug!r}")
        uri = images.get(slug, "")
        prefix = "data:image/webp;base64,"
        if not uri.startswith(prefix):
            raise ValueError(f"City artwork must be an embedded WebP: {slug}")
        data = base64.b64decode(uri[len(prefix):], validate=True)
        if (data[:4] != b"RIFF" or data[8:12] != b"WEBP"
                or hashlib.sha256(data).hexdigest() != city["base_image"]["sha256"]):
            raise ValueError(f"City artwork does not match the overlay: {slug}")
        paths[slug] = f"cities/{slug}.webp"
        files[paths[slug]] = data
    if images.keys() != paths.keys():
        raise ValueError("Extra city artwork without overlay")
    manifest = json.dumps(paths, separators=(",", ":")).encode()
    return html[:artwork.start(1)] + manifest + html[artwork.end(1):]


def site_files(master):
    files = {}

    def extract_image(match):
        tag = match.group()
        image_id = re.search(rb'\bid="([^"]+)"', tag)
        if not image_id or image_id[1] not in IMAGE_FILES:
            return tag
        name = IMAGE_FILES[image_id[1]]
        href = re.search(rb'\bhref="(data:image/png;base64,([A-Za-z0-9+/=]+))"', tag)
        if not href or name in files:
            raise ValueError(f"Missing embedded PNG or duplicate image: {name}")
        files[name] = base64.b64decode(href[2], validate=True)
        return tag[:href.start(1)] + name.encode() + tag[href.end(1):]

    html = re.sub(rb'<image\b[^>]*>', extract_image, master)
    if files.keys() != set(IMAGE_FILES.values()):
        raise ValueError("Expected both world and Orsaven artwork")
    if hashlib.sha256(files["world.png"]).hexdigest() != BASE_SHA256:
        raise ValueError("Official world artwork differs from the approved original")
    files["index.html"] = unpack_city_art(html, files)
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path, help="Verified standalone Library HTML")
    parser.add_argument("checkout", type=Path, help="Existing ChatGPT Sites source checkout")
    parser.add_argument("--check", action="store_true", help="Compare with existing files without writing")
    parser.add_argument("--records-dir", type=Path, help="Also export or compare the city JSON projections in this directory")
    args = parser.parse_args()
    release = json.loads((ROOT / "content/atlas-index.json").read_text())["master"]
    manifest = json.loads((args.checkout / ".openai/hosting.json").read_text())
    if (manifest.get("project_id") != release["site"]["project_id"]
            or manifest.get("static", {}).get("directory") != "dist"):
        parser.error("Checkout does not match the official atlas Site and static directory")
    data = args.master.read_bytes()
    files = site_files(data)
    dest = args.checkout / "dist"
    if not args.check:
        dest.mkdir(exist_ok=True)
    outputs = {dest / name: content for name, content in files.items()}
    if args.records_dir:
        records = city_records(files["index.html"])
        outputs.update({args.records_dir / f"{slug}.json": data for slug, data in records.items()})
    for path, content in outputs.items():
        if args.check:
            if not path.is_file() or path.read_bytes() != content:
                parser.error(f"Published-source file differs from master: {path}")
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
    print(json.dumps({
        "project_id": manifest["project_id"],
        "master_sha256": hashlib.sha256(data).hexdigest(),
        "files_sha256": {name: hashlib.sha256(content).hexdigest() for name, content in files.items()},
    }, indent=2))


if __name__ == "__main__":
    main()
