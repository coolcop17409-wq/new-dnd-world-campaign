# Reusable world baselines

A baseline selects stable definitions for a separately prepared campaign. It does not copy Valenthia's history or establish a new protagonist's knowledge, relationships, resources, quest acceptance or present world conditions. The original world/politics and atlas records remain owning canon and historical sources; this subset does not reduce the established live world. Per-campaign discoveries retain their own evidence.

| Version | Purpose | Coverage |
| --- | --- | --- |
| `new-unnamed-world-v1.json` | Original curated starter, retained unchanged for existing source pins and fixtures | 8 geographic definitions, 6 actors, 5 factions |
| `new-unnamed-world-v2.json` | Expanded, source-pinned selection for new preparation | All 34 mapped cities, 29 major states and 150 minor entities, 19 actor definitions, 65 political/institutional definitions, 16 setting facts |

V2 references [the geographic hierarchy](../geography/hierarchy-v1.json), which also includes the mapped city districts and sites. The hierarchy preserves existing atlas and published CLI identities, but 182 additional mixed atlas locators and unreviewed grouping nodes are excluded from the independent seed. This prevents a name such as V’s awakening tomb from becoming another protagonist’s starting history. The 150 adopted minor entities are included as definitions with their authored region; mobile communities gain no invented fixed borders. Its geography selection rows contain only identity and provenance, not the atlas descriptions' embedded played histories. Actor definitions retain authored identities and standing motives. They are not declarations that an actor is alive, present, imprisoned, serving in an office, allied with the protagonist or succeeding at a plan in a new timeline.

Era-specific conditions require explicit preparation. In particular, do not infer Great Wyrm custody, divine survival, officeholder continuity, current military control, funds, known secrets or completed adventures simply from selecting this baseline. Shared source provenance does not make mixed source documents safe to copy in full.

`automation/build_shared_world.py` contains the reviewed selection of definitions and builds the versioned files from their exact current sources. Rebuilding is an explicit editorial action after reviewing source changes; it is not an automatic refresh of an existing campaign. Once a baseline is adopted, preserve it and its source pins: publish a new version for later editorial changes rather than mutating the used seed in place. The current v2 files are prepared definitions awaiting explicit adoption. Validate with:

```bash
python3 -m automation.validate_shared_world
python3 -m unittest automation.test_shared_world -v
```

Changing this baseline never switches the active runtime, changes the v1 file, alters Valenthia's source selection, or creates a live campaign. Package readiness and approved initialization are separate gates in [the instance contract](../../campaigns/INSTANCE_CONTRACT.md).
