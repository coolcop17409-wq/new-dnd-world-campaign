"""Build and check the offline atlas and its exact, single-file downloads."""
import argparse
import base64
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import struct
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

from build_atlas_site import BASE_SHA256, ROOT, city_records, site_files
from check_atlas_descriptions import verify

ATLAS = ROOT / "atlas"
RELEASE = json.loads((ROOT / "content/atlas-index.json").read_bytes())["master"]
PACK = RELEASE["city_asset_pack"]
DOWNLOADS = {"standalone.html": RELEASE["sha256"], "city-maps.zip": PACK["sha256"]}
INDEX_FILES = {
    "City-index.json": "data/city-index.json",
    "Illustrated-city-index.jpg": "cities/index.jpg",
    "Readme.txt": "data/pack-readme.txt",
}
WORLD_LAYERS = ("world", "states", "coastlines")


def require(test, why):
    if not test:
        raise ValueError(why)


def formatted(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()


def check_digest(name, data, expected):
    require(sha256(data).hexdigest() == expected, f"SHA-256 mismatch for {name}")


def base_path(slug):
    return "orsaven.png" if slug == "orsaven" else f"cities/{slug}.webp"


def zip_entries(cities):
    entries = INDEX_FILES.copy()
    for city in cities:
        slug, name = city["id"], city["name"]
        require(slug in RELEASE["city_maps"] and re.fullmatch("[a-z0-9-]+", slug), slug)
        require(name and "/" not in name and "\\" not in name and name not in (".", ".."), name)
        base = base_path(slug)
        entries[f"{name}/Base{Path(base).suffix}"] = base
        entries[f"{name}/Overlay.svg"] = f"overlays/{slug}.svg"
        entries[f"{name}/Overlay.png"] = f"overlays/{slug}.png"
        entries[f"{name}/Overlay.json"] = f"data/cities/{slug}.json"
    require(len(entries) == len(INDEX_FILES) + 4 * len(RELEASE["city_maps"]), "Incomplete city pack")
    return entries


def source_bytes(path):
    # Git for Windows can check out the upstream content records with CRLF.
    return (ROOT / path).read_bytes().replace(b"\r\n", b"\n")


def import_release(master, pack):
    """Read only the approved edition. Do not extract arbitrary archive paths."""
    check_digest("master", master, RELEASE["sha256"])
    check_digest("city pack", pack, PACK["sha256"])
    files = site_files(master)
    files.update({"standalone.html": master, "city-maps.zip": pack})
    files.update({f"data/cities/{k}.json": v for k, v in city_records(master).items()})
    dates = {}
    previous = None
    with ZipFile(BytesIO(pack)) as z:
        entries = zip_entries(json.loads(z.read("City-index.json")))
        require(z.namelist() == list(entries), "Unexpected city pack entries or order")
        for name, path in entries.items():
            data = z.read(name)
            if path in files:
                require(data == files[path], f"Pack differs from master for {path}")
            files[path] = data
            stamp = z.getinfo(name).date_time
            if stamp != previous:
                dates[name] = stamp
                previous = stamp
    files["data/pack-times.json"] = formatted(dates)
    for name in ("world.json", "polities.json"):
        files["data/" + name] = source_bytes("content/atlas-editorial/" + name)
    for name, data in files.items():
        path = ATLAS / name
        path.parent.mkdir(parents=True, exist_ok=True)
        if not path.is_file() or path.read_bytes() != data:
            path.write_bytes(data)


def reassemble(cities):
    html = (ATLAS / "index.html").read_bytes()
    for name in ("world.png", "orsaven.png"):
        href = b'href="' + name.encode() + b'"'
        require(html.count(href) == 1, name)
        image = base64.b64encode((ATLAS / name).read_bytes())
        html = html.replace(href, b'href="data:image/png;base64,' + image + b'"')
    match = re.search(rb'<script id="city-art-files" type="application/json">(.*?)</script>', html, re.S)
    require(match, "Missing city image directory")
    images = {}
    for slug, path in json.loads(match[1]).items():
        require(slug in RELEASE["city_maps"] and path == base_path(slug), path)
        images[slug] = "data:image/webp;base64," + base64.b64encode((ATLAS / path).read_bytes()).decode()
    master = html[:match.start(1)] + json.dumps(images, separators=(",", ":")).encode() + html[match.end(1):]
    # ZIP member order, timestamps and compression are part of the release hash.
    times = json.loads((ATLAS / "data/pack-times.json").read_bytes())
    stream = BytesIO()
    stamp = None
    with ZipFile(stream, "w") as z:
        for name, path in zip_entries(cities).items():
            stamp = times.get(name, stamp)
            entry = ZipInfo(name, tuple(stamp))
            entry.create_system = 3
            z.writestr(entry, (ATLAS / path).read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=6)
    downloads = {"standalone.html": master, "city-maps.zip": stream.getvalue()}
    for name, data in downloads.items():
        check_digest(name, data, DOWNLOADS[name])
    return downloads


def layer(slug, width, height):
    paths = {ext: f"overlays/{slug}.{ext}" for ext in ("svg", "png")}
    svg = ET.fromstring((ATLAS / paths["svg"]).read_bytes())
    require(svg.tag == "{http://www.w3.org/2000/svg}svg" and
            [svg.get(k) for k in ("width", "height")] == [str(width), str(height)], paths["svg"])
    png = (ATLAS / paths["png"]).read_bytes()
    require(png[:8] == b"\x89PNG\r\n\x1a\n" and struct.unpack(">II", png[16:24]) == (width, height)
            and png[25] in (4, 6), paths["png"])
    return paths


def manifest(cities, downloads):
    master = downloads["standalone.html"]
    runtime = site_files(master)
    for name, data in runtime.items():
        require(data == (ATLAS / name).read_bytes(), f"Runtime differs from master for {name}")
    check_digest("world.png", runtime["world.png"], BASE_SHA256)
    require(struct.unpack(">II", runtime["world.png"][16:24]) == (1774, 887), "World dimensions")
    records = city_records(master)
    expected = RELEASE["city_maps"]
    require(set(records) == set(expected) == {row["id"] for row in cities}, "City coverage")
    by_id = {}
    for city in cities:
        slug = city["id"]
        meta = expected[slug]
        path = f"data/cities/{slug}.json"
        require(records[slug] == (ATLAS / path).read_bytes() == source_bytes(meta["data_path"]), path)
        row = json.loads(records[slug])
        image = row["base_image"]
        base = base_path(slug)
        check_digest(base, runtime[base], meta["base_image_sha256"])
        require(city["sha256"] == image["sha256"] == meta["base_image_sha256"], base)
        require(row["city_name"] == city["name"], slug)
        counts = {"districts": len(row["districts"]), "locations": len(row["locations"]),
                  "pins": sum(bool(x.get("xy")) for x in row["locations"])}
        require(all(city[k] == meta[k] == n for k, n in counts.items()), slug)
        by_id[slug] = {"name": city["name"], "base": base, "data": path,
                       "overlay": layer(slug, image["width"], image["height"])}
    for name in ("world.json", "polities.json"):
        require((ATLAS / "data" / name).read_bytes() ==
                source_bytes("content/atlas-editorial/" + name), name)
    html = runtime["index.html"].decode()
    places, _ = json.JSONDecoder().raw_decode(html.split("const PLACES=", 1)[1])
    world = json.loads((ATLAS / "data/world.json").read_bytes())
    require(len(places) == len(world["places"]) and
            {p["name"]: p["note"] for p in places} == world["places"], "World descriptions")
    require(all(note in html for note in world["journeys"].values()), "Journey descriptions")
    politics = re.search(r'<script id="atlas-public-geography" type="application/json">(.*?)</script>', html, re.S)
    require(politics and json.loads(politics[1]) == json.loads((ATLAS / "data/polities.json").read_bytes()),
            "Political descriptions")
    checked, _ = verify()
    require(len(checked) == RELEASE["descriptions"]["reviewed"], "Review coverage")
    layers = {name: layer(name, 1774, 887) for name in WORLD_LAYERS}
    register = ET.parse(ATLAS / layers["world"]["svg"]).find("{http://www.w3.org/2000/svg}metadata")
    require(register is not None and json.loads(register.text) == places, "Stale world overlay register")
    payloads = set(runtime) | set(zip_entries(cities).values()) | {"data/pack-times.json",
                "data/world.json", "data/polities.json"} | {p for pair in layers.values() for p in pair.values()}
    files = {}
    for path in sorted(payloads | downloads.keys()):
        data = downloads[path] if path in downloads else (ATLAS / path).read_bytes()
        files[path] = {"bytes": len(data), "sha256": sha256(data).hexdigest()}
    return {"schema_version": 1, "edition": RELEASE["edition"], "city_pack_version": PACK["library_version"],
            "regional_coverage_day": RELEASE["coverage_day"], "descriptions": len(checked),
            "entrypoint": "index.html", "runtime": sorted(runtime), "standalone": "standalone.html",
            "city_pack": "city-maps.zip", "world": {"base": "world.png", "overlays": layers},
            "cities": by_id, "files": files}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--import-release", nargs=2, type=Path, metavar=("HTML", "ZIP"))
    modes.add_argument("--build", action="store_true", help="Restore the two downloads and manifest")
    modes.add_argument("--check", action="store_true", help="Verify without writing (default)")
    args = parser.parse_args()
    if args.import_release:
        import_release(*(p.read_bytes() for p in args.import_release))
    cities = json.loads((ATLAS / "data/city-index.json").read_bytes())
    downloads = reassemble(cities)
    info = manifest(cities, downloads)
    for name, data in {**downloads, "manifest.json": formatted(info)}.items():
        path = ATLAS / name
        if args.build or args.import_release:
            if not path.exists() or path.read_bytes() != data:
                path.write_bytes(data)
        require(path.read_bytes() == data, f"Stale {name}")
    print(f"Edition {info['edition']} verified. {len(info['cities'])} cities, "
          f"{info['descriptions']} descriptions, {len(info['files'])} files.")


if __name__ == "__main__":
    main()
