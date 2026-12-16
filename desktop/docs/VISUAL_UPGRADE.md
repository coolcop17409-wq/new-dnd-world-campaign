# Visual references in desktop chat

The DM can attach existing images to a reply without moving a character, adding an object or changing the game clock. The renderer requests each picture through its campaign. For online reference art the game retrieves the original in memory, checks its format and SHA-256 fingerprint and serves it with no-store. The shared preview buffer is limited to 16 MiB and expires after 60 seconds. A selected image carries a caption, source and licensing information through restart and portable export. This change does not generate art, expand the portrait gallery or connect Google Drive.

## Source order

1. Use the established player or companion likeness. The application blocks an unrelated web portrait. An unavailable approved portrait can be reported immediately.
2. Reuse relevant verified artwork in this campaign. Search matches the prior public subject as well as asset metadata.
3. Consult the approved shared catalogue. Its present strength is mapped places. Maps cannot stand in for people or objects.
4. Search the two public collections and request web image results through the selected ChatGPT account concurrently. Use a generic description of what is actually visible. An empty collection result for a scene can trigger one more general search.
5. If nothing fits, identify the missing image and continue play.

External searches use generic visual descriptions. Both public servers receive the search phrase and normal request metadata. The app suppresses literal known private identities, unintroduced item names, protected character names, URLs and email-like strings. The DM still has to avoid putting private details in a search phrase. The registry accepts only built-in collection identifiers. No account token goes to either image service.

## Existing web images in 0.7.0-alpha.4

[Web search with image results](https://developers.openai.com/api/docs/guides/tools-web-search) is a separate streamed request containing a visual description. No transcript, save, game tools, rolls or map are attached to that request. Availability depends on [account and model support](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations). The app requests up to six results per search, up to three web searches per turn. Search and image checks can consume account usage. An unsupported response, blocked download or failed review leaves other sources available.

Each separate request requires a search. The brief asks for visual fit and fantasy art without a licensing preference. Only structured image results or source links are eligible. When the provider rejects the image-specific fields, the app retries with regular web search. A denied or rate-limited request does not trigger that retry. A source may link directly to a picture or identify one in its page header. The application does not render the external page or use arbitrary links in the assistant’s prose. Image servers receive ordinary HTTPS requests without account credentials. The app limits downloads to public IPv4 hosts, applies size and format checks and refuses redirects. Only a candidate positively matched by thumbnail review can be retained from the web route. The campaign keeps the source and fingerprint. An unavailable or changed source leaves the text intact and lets the player retry. Check rights separately before redistributing images or exporting a campaign to someone else. Third-party pages can change.

The [Pitkin Glass Works photograph](https://commons.wikimedia.org/wiki/File:PitkinRuinsManchesterCT.png) is an unmodified public-domain architectural reference for the abandoned glasshouse yard. It does not establish any fictional details. Loading an old matching notice uses the packaged image without writing to the save. A voice or an account of a creature should wait for a visible introduction.

Choose **Settings and backups → DM diagnostics → Check recent image searches**. This reads up to three turns with searches from the last twelve turns. The number attached through web search includes saved web references. Eligible web candidates get priority during thumbnail review. The two public collections can still supply images when there is no suitable web result. Licensing information identifies sources and reuse limits. It is not a web selection filter.

In the diagnostic export, check `turns[].visuals.searches[]`. A public search has collection attempts and a web status. Compare `web.indexed`, `web.loaded`, `web.approved` and the turn’s `visuals.attached`. Indexed candidates include structured source pages as well as direct image records. A candidate can fail download or review. Compare unique images attached from all sources with `visuals.webAttached`. A local reuse or a protected subject can bypass external searches. Older exports do not contain this breakdown. No query text or result URLs are included.

## Provider review

| Collection | Availability and rationale | Distribution and limits |
| --- | --- | --- |
| [Wikimedia Commons](https://www.mediawiki.org/wiki/API:Imageinfo) | Existing public MediaWiki search for landscapes, buildings, historical illustration, objects, animals and other references. No API key configured. The app verifies original file size, dimensions and published SHA-1, then stores its own SHA-256. | [File-specific terms](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia) apply. Preserve the author, source and license. Check share-alike, attribution and other conditions before redistribution. The app rejects explicitly restricted and recognized synthetic labels. A label cannot establish that a work is free from all restrictions. |
| [Cleveland Museum of Art Open Access](https://openaccess-api.clevelandart.org/) | Second public source, particularly useful for paintings, historical scenes, armor, vessels, manuscripts, textiles, architecture and mythological subjects. No API key configured. Uses the official web JPEG only. | [Open Access policy](https://www.clevelandart.org/open-access) distinguishes metadata from images. The app requires an explicit CC0 image flag. It checks accession, URL, bounded size, exact dimensions and update time and pins the exact bytes with SHA-256 on first retrieval. The museum's web file can differ slightly in size from its catalogue entry. The first fetch allows at most 3% or 64 KiB difference, whichever is smaller. The API record supplies no independent source checksum. |
| [Art Institute of Chicago](https://api.artic.edu/docs/) | Reviewed as a later option. Public API with anonymous request limits. The institution requests contact information and conservative IIIF download pacing. | Public domain filters and serial downloading would require a collection-specific implementation. No publisher contact was assumed. |
| [Openverse](https://docs.openverse.org/terms_of_service) | Broad discovery, including illustration, with usage limits and potential fees. Not enabled. | The service aggregates third-party records and requires independent license verification and product attribution. The app does not follow arbitrary third-party hosts. |

The two public collections work without a separate API key. A user may encounter provider limits, provider downtime or no matching artwork. Dedicated commercial fantasy collections are not included. Neither source guarantees a suitable fantasy illustration or an exact creature likeness. No public or commercial distribution clearance has been assumed.

## What the model sees

[Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations) supports image input when the selected model accepts it. The optional checker uses [inline Responses image content](https://developers.openai.com/api/docs/guides/images-vision). It never invokes image generation.

- The app reviews at most three eligible reference rasters per check, each at most 3 MiB and 16 million pixels. Electron decodes them after format and provenance checks. It measures approximate light and framing, drops nearly blank results, and creates JPEG previews up to 320 pixels on the long side and 120,000 bytes. It excludes local portraits and shared maps. Identical content hashes are deduplicated.
- For models advertised as text-only the app retains local light and framing checks. Otherwise it tries a bounded request with the selected account and model, a short visual brief and sanitized thumbnails. This uses plan capacity. The request has no game tools, no transcript, and no narrative or authority role. It has an 8.5-second timeout. Three reviewed searches per reply is the ceiling. A model-specific image rejection is remembered for the account and model during the process.
- The checker assesses subject, genre, mood, activity, lighting, clothing, culture, architecture and contradictions with the supplied description. Only a valid ordered list of candidate numbers is accepted. The DM sees candidate identities, match status and numeric usage when returned. It never receives free-form checker text. The app blocks a reviewed mismatch and rechecks displayed bytes against reviewed bytes. Unreviewed results remain uncertain. The DM must skip uncertain or contradictory references.
- If thumbnail support, visual inference or the public Internet is unavailable, play can continue using bundled art, local portraits or an honest unavailable notice. Light and framing are not a semantic identification. Unknown model capabilities and unsuccessful reviews are never reported as verified image understanding.

## Narrative review and replay

The existing staged actor, item and scene checks now also recognize changes in scene identity, map and name. A second check on the candidate reply identifies common English introductions and location changes that have no inventory or discovery record. It avoids quoted dialogue, hypothetical examples, indirect reports, and familiar names where recognized. It is a heuristic, not complete language understanding. The DM retains responsibility for arbitrary subjects.

A narration-only subject has a temporary identity bound to the exact phrase and current place. It cannot grant an item, reveal an actor, substitute a canonical portrait or trigger a rule. Omitted phrases are removed from the final presentation. Search and checker results are retained in the read-only tool receipt, so Retry can reconstruct the same visual selection without repeating the search. One fitting picture can illustrate several subjects. The DM gets up to two presentation corrections per completed reply before a precise notice records undelivered artwork. This fallback makes no claim that a source was checked. Integrity failures in the actual campaign save still stop play.

## Verification

Run `node --test tests/web-images.test.mjs tests/visual-*.test.mjs tests/reference-images.test.mjs tests/account-provider.test.mjs` after preparing the desktop. The tests cover mocked public collections, forged metadata, altered rasters, an isolated image request, unsupported models, draft-only subjects, continuity after interruption, no-change replies, immutable media and portable transfer. A separate headless Electron check on Linux reduced a synthetic 960 × 640 JPEG to 320 × 213 pixels and 1,894 bytes, verified light and framing, and excluded a local portrait.

Run `node scripts/benchmark-visual.mjs /absolute/path/to/old/desktop` for a controlled comparison. Thirteen disposable caches per version used a 15 ms synthetic response delay, a small JPEG and one matching source. Each version made 26 metadata calls and 13 raster calls. The previous version queried one server twice per cache. The new version queried both concurrently once. The measured medians in milliseconds were as follows.

| Step | 0.6.7-alpha.2 | Updated |
| --- | ---: | ---: |
| Cold search | 16.320 | 17.865 |
| Cold raster load | 15.899 | 17.205 |
| Repeated search | 17.031 | 0.032 |
| Cached raster | 0.242 | 0.360 |

These are controlled I/O timings. A separate live search for castle through the environment's HTTPS proxy on December 14, 2026 returned four Commons and four Cleveland candidates in 3.664 seconds. The [Commons panorama](https://commons.wikimedia.org/wiki/File:Eilean_Donan_Castle_Panorama.jpg) downloaded and verified in 4.441 seconds and [Cleveland accession 1958.425](https://www.clevelandart.org/art/1958.425) in 4.064 seconds concurrently. Both reloaded from cache with identical bytes. These are single measurements. Initial direct requests without the proxy timed out here.

Account acceptance, image relevance and inference latency still require a connected trial. With a disposable signed-in campaign, request existing illustrations for a cloth merchant, a lacquer box and a ruined cloister. Check actual image credit, match, placement, restart and export. Confirm that the private visual-search receipt reports reviewed thumbnails before counting a model-vision success. Repeat with no network and an unchanged scene. The client should preserve the save and avoid an unsupported success claim.
