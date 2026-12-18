# Solo DnD World atlas

**Edition 77** covers 329 world entries, 34 city maps, 402 districts, 600 city locations, 179 states and minor polities, seven geographic overviews and 13 journey introductions. The regional register covers play through Day 454.

## Open the atlas offline

[Download the standalone HTML](https://github.com/coolcop17409-wq/new-dnd-world-campaign/raw/refs/heads/main/atlas/standalone.html) and open the saved file in your browser. The map, artwork, searches and directories work without an account or a connection. GitHub's file viewer shows source or a size warning. Use the raw download. Following an optional source citation opens GitHub and needs a connection.

[Download the city pack](https://github.com/coolcop17409-wq/new-dnd-world-campaign/raw/refs/heads/main/atlas/city-maps.zip) for the 34 original maps with transparent PNGs, layered SVGs and editable JSON. The [illustrated index](cities/index.jpg) shows the entire collection. Place an overlay directly over its base at the original pixel size. The street plans have no surveyed scale.

## Recover the world overlays offline

If the original Library links are inaccessible, use the checked-in [layered SVG](overlays/world.svg) and [transparent PNG](overlays/world.png). From the repository root run `python3 -B automation/atlas_package.py --world-preview world-preview.html` to verify the registered edition and create a portable preview with both downloads. Use a new filename. The preview embeds the existing world artwork, requires no connection and never publishes anything. This does not recover historical Library versions or change their identities.

## Desktop integration

Choose one download mode per install.

| Use | Files relative to this directory |
| --- | --- |
| One portable file | [standalone.html](standalone.html) |
| Incremental updates | The 36 paths in [manifest.json](manifest.json) under `runtime`, including [index.html](index.html) |
| Optional city exports | [city-maps.zip](city-maps.zip) or each city's individual files in the manifest |
| Optional world exports | [World markers](overlays/world.svg), [state outlines](overlays/states.svg) and [coastlines](overlays/coastlines.svg), with matching transparent PNGs in [overlays](overlays) |

Resolve the repository revision once per update. Read `atlas/manifest.json` and fetch any changed paths at that same commit. Preserve relative paths, check the byte lengths and SHA-256 values in `files`, then switch to the verified directory. Retain the previous copy if verification fails. The manifest lists both download modes, so the app only needs the paths it uses.

For the split edition, serve this directory as static files on a loopback address or an equivalent app origin. From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory atlas` and open [the local atlas](http://127.0.0.1:8000/index.html). Example bookmarks include `?section=cities`, `?city=orsaven` and `?section=search&q=Copper+Hart`. Opening the split index directly with a file URL can make Chromium navigate to a base image when downloading it. Use the standalone HTML for direct file access.

Treat the atlas as static content. Keep native privileges, campaign saves and DM records outside the viewer. This edition includes the established campaign's geographic knowledge and historical notes. Its presence does not establish what a different character has discovered.

## Source and verification

The [release record](../content/atlas-index.json) pins the original HTML and version 4 ZIP. The split files reproduce the existing [site builder](../automation/build_atlas_site.py) output. The [world PNG](world.png) is the approved 1774 × 887 original. [Orsaven](orsaven.png) retains its PNG and the other 33 cities use their original WebP files. The [city JSON files](data/cities), [world descriptions](data/world.json) and [political descriptions](data/polities.json) are release copies of the existing content records. The city pack timestamps preserve its exact archive bytes.

The three world SVGs come from Edition 77's own download buttons. Their PNGs are transparent renders at 1774 × 887. These exports have their own GitHub paths and do not restore any missing historical file identities.

Run from a clean checkout with Python 3.10 or newer.

```sh
python3 -B automation/atlas_package.py --check
python3 -B automation/check_atlas_descriptions.py
```

The package check reconstructs both original downloads in memory, verifies their recorded digests and checks the manifest, image registration, overlays and text against the source records. Use `--build` to restore the downloads and manifest from the split assets. For a new approved edition, update the owning release records and use `--import-release <master.html> <city-pack.zip>` to unpack verified files. Never edit a map by changing the protected world PNG.

For browser checks, install Python Playwright and Chromium and run `python3 automation/atlas_browser.py`. Use `--chromium <path>` for an existing executable. This opens the standalone version offline and the split version on loopback, rejects external requests, checks all city plans and tests downloads, navigation, layer controls, prison locators and cross-atlas search. When the world layers change, export them from the verified standalone HTML with `--export-world`, rebuild the manifest and rerun checks. Keep the separate [editorial review](../content/atlas-editorial/) and [publication procedure](../automation/jobs/definitions/atlas.md#publish-the-interactive-atlas) in force.
