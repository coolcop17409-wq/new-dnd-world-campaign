"""Smoke-test a local atlas with external networking blocked. Requires Playwright."""
from argparse import ArgumentParser
from functools import partial
from hashlib import sha256
from base64 import b64decode
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1] / "atlas"
EXPORTS = {"export": "world", "export-states": "states", "shore-export": "coastlines"}


class LocalFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def world_layers(page, export):
    for control, name in EXPORTS.items():
        with page.expect_download() as event:
            page.locator("#" + control).evaluate("button => button.click()")
        data = event.value.path().read_bytes()
        svg = ROOT / "overlays" / (name + ".svg")
        if export:
            # Render the atlas's own transparent SVG at its registered viewBox.
            svg.write_bytes(data)
            url = page.evaluate("""async xml => {
                const image = new Image();
                image.src = URL.createObjectURL(new Blob([xml], {type: 'image/svg+xml'}));
                await image.decode();
                const c = document.createElement('canvas');
                c.width = image.naturalWidth; c.height = image.naturalHeight;
                c.getContext('2d').drawImage(image, 0, 0);
                URL.revokeObjectURL(image.src);
                return c.toDataURL().split(',')[1];
            }""", data.decode())
            svg.with_suffix(".png").write_bytes(b64decode(url))
        else:
            assert svg.read_bytes() == data, f"Outdated world export: {svg}"


def exercise(browser, url, local_origin, export):
    standalone = url.startswith("file:")
    page = browser.new_page(offline=standalone, viewport={"width": 1480, "height": 990})
    problems = []

    def restrict(route):
        target = route.request.url
        if target.startswith(("data:", "blob:", "file:", local_origin + "/")):
            route.continue_()
        else:
            problems.append(target[:160])
            route.abort()

    page.route("**/*", restrict)
    page.on("pageerror", lambda error: problems.append(str(error)))
    page.on("requestfailed", lambda request: problems.append(request.url[:160]))
    page.on("response", lambda response: problems.append(response.url[:160]) if response.status >= 400 else None)
    page.set_default_timeout(10000)
    page.goto(url)
    assert page.evaluate("PLACES.length") == 329 and page.locator("#ink *").count()
    world_layers(page, export)
    nav = page.locator("#atlas-nav a")
    nav.nth(1).click()
    cities = json.loads((ROOT / "data/city-index.json").read_bytes())
    assert page.locator("#city-directory .city-card").count() == len(cities)
    for i, city in enumerate(cities):
        slug = city["id"]
        data = json.loads((ROOT / "data/cities" / (slug + ".json")).read_bytes())
        page.locator("#city-picker" if i else "#world-city-picker").select_option(slug)
        page.wait_for_selector("#city-atlas[open]")
        assert page.locator("#city-picker").input_value() == slug
        dims = page.evaluate("""async () => {
            const img = new Image();
            img.src = document.querySelector('#city-ground').getAttribute('href');
            await img.decode();
            return [img.naturalWidth, img.naturalHeight];
        }""")
        assert dims == [data["base_image"][key] for key in ("width", "height")], slug
        assert page.locator("#city-pin-layer *").count() and page.locator("#city-district-layer *").count()
        if data.get("wyrm_prison"):
            page.locator("#locate-wyrm").click()
            assert data["wyrm_prison"]["captive"] in page.locator("#city-detail").text_content()
        if slug == "orsaven":
            menus = page.locator(".city-menu summary")
            menus.first.click()
            for layer in ("city-pins", "city-zones", "city-district-labels", "city-art", "city-pin-labels"):
                item = page.locator("#" + layer)
                before = item.is_checked()
                item.click()
                assert item.is_checked() != before
                item.click()
            menus.first.click()
            page.locator("#city-plus").click()
            page.locator("#city-fit").click()
            menus.last.click()
            with page.expect_download() as download:
                page.locator("#city-base-download").click()
            assert sha256(download.value.path().read_bytes()).hexdigest() == city["sha256"]
            menus.last.click()
    page.locator("#city-close").click()
    for i, section in ((2, "polities"), (3, "journeys"), (0, "world")):
        nav.nth(i).click()
        assert page.locator("#page-" + section).is_visible()
    page.fill("#atlas-search", "Copper Hart")
    page.press("#atlas-search", "Enter")
    page.locator('#atlas-results a[href*="city="]').first.click()
    page.wait_for_selector("#city-atlas[open]")
    assert page.locator("#city-picker").input_value() == "orsaven"
    assert "Copper Hart" in page.locator("#city-detail").text_content()
    assert not problems, problems
    page.close()
    print(f"Verified {url.split('/')[-1]}, {len(cities)} cities, sections, layers, downloads and search.")


def check_preview(browser):
    from atlas_package import world_preview

    info = json.loads((ROOT / "manifest.json").read_bytes())
    with TemporaryDirectory() as folder:
        path = Path(folder).resolve() / "preview.html"
        path.write_bytes(world_preview(info))
        context = browser.new_context(offline=True)
        try:
            page = context.new_page()
            page.goto(path.as_uri())
            assert page.locator("img").evaluate_all(
                "xs => xs.map(x => [x.naturalWidth,x.naturalHeight])") == [[1774, 887]] * 2
            overlay = page.locator("#overlay")
            assert overlay.bounding_box() == page.locator("img").first.bounding_box()
            page.locator("#marks").uncheck()
            assert not overlay.is_visible()
            page.locator("#marks").check()
            page.locator("#zoom").check()
            assert overlay.bounding_box()["width"] == 1774
            for ext in ("svg", "png"):
                with page.expect_download() as download:
                    page.locator(f'a[download$=".{ext}"]').click()
                expected = ROOT / info["world"]["overlays"]["world"][ext]
                assert download.value.path().read_bytes() == expected.read_bytes()
        finally:
            context.close()
    print("Verified offline preview, registration, controls and both original downloads.")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", help="Optional Chromium executable path")
    parser.add_argument("--export-world", action="store_true", help="Refresh the three SVG/PNG pairs")
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(LocalFiles, directory=str(ROOT))) as httpd:
        origin = f"http://127.0.0.1:{httpd.server_port}"
        Thread(target=httpd.serve_forever, daemon=True).start()
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=args.chromium)
            exercise(browser, (ROOT / "standalone.html").as_uri(), origin, args.export_world)
            exercise(browser, origin + "/index.html", origin, False)
            if not args.export_world:
                check_preview(browser)
            browser.close()
        httpd.shutdown()


if __name__ == "__main__":
    main()
