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
    files["index.html"] = html
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path, help="Verified standalone Library HTML")
    parser.add_argument("checkout", type=Path, help="Existing ChatGPT Sites source checkout")
    parser.add_argument("--check", action="store_true", help="Compare with existing files without writing")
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
    for name, content in files.items():
        path = dest / name
        if args.check:
            if not path.is_file() or path.read_bytes() != content:
                parser.error(f"Published-source file differs from master: {name}")
        else:
            path.write_bytes(content)
    print(json.dumps({
        "project_id": manifest["project_id"],
        "master_sha256": hashlib.sha256(data).hexdigest(),
        "files_sha256": {name: hashlib.sha256(content).hexdigest() for name, content in files.items()},
    }, indent=2))


if __name__ == "__main__":
    main()
