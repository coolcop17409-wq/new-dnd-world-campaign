"""Build the curated, definition-only v2 seed and sourced geographic hierarchy.

Run explicitly after reviewing changed source definitions. This does not change
world canon, any campaign, any discovery state, or the immutable v1 baseline.
"""
from __future__ import annotations
import hashlib
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HIERARCHY = "world/geography/hierarchy-v1.json"
BASELINE = "world/baselines/new-unnamed-world-v2.json"
GEO = "world/politics/geography-seats.md"
HUMAN = "world/politics/human-states.md"
DWARF = "world/politics/dwarves-accord.md"
ELF = "world/politics/elves-underdark.md"
DRAGON = "world/politics/dragonborn-vathrune.md"
VEY = "world/politics/veyr-regional-security.md"
IRON = "world/politics/iron-dominion.md"
INST = "world/politics/institutions-wardens.md"
POLITIES = "content/atlas-editorial/polities.json"
MINOR = "world/politics/minor-polities.md"

# Selected stable government/culture definitions, never the appended play log.
# Name, continent/region, canonical source, source anchor, independent definition.
STATES = [
 ("Ossent", "Orath", HUMAN, "Kingdom of Ossent", "Hereditary crown constrained by nobles, chartered cities and inherited rights; Orsaven is its old capital."),
 ("Crownsunder", "Orath", HUMAN, "Crownsunder", "Breakaway hereditary kingdom whose monarch renews the Articles of Recognition; noble and town support constrain royal authority."),
 ("Zafira", "Arden", HUMAN, "Kingdom of Zafira", "River monarchy dependent on provincial landowners, cultivation, irrigation and navigation."),
 ("Talassar", None, HUMAN, "Kingdom of Talassar", "Maritime monarchy with holdings on Arden and Namarra; its fleet depends on powerful port cities."),
 ("Drusk", "Orath", HUMAN, "Drusk Confederacy", "Highland confederacy whose local rulers choose common leadership through an assembly."),
 ("Veyr", "Orath", VEY, "The Veyran Commonwealth", "Military Commonwealth whose commanders direct government, incorporation and acquisition of divine assets; institutional and civilian interests compete."),
 ("Charter Coast", None, HUMAN, "The Charter Coast", "Independent merchant republic of ports on Arden and Namarra; it is not a Talassari dependency."),
 ("Oathmark", "Arden", HUMAN, "Oathmark", "Frontier federation formed from communities claimed and taxed by Zafira but inadequately defended."),
 ("Lastlight", "Namarra", HUMAN, "Lastlight", "State founded by survivors after Lathander's death; remembrance and useful civic contribution support belonging."),
 ("Allhaven", "Orath", HUMAN, "Allhaven", "Mixed-origin charter state at a trade junction; civic membership and communal rights coexist with practical limits on protection."),
 ("Kheldorn", "Arden", DWARF, "Kheldorn", "Independent shield-dwarf kingdom of fortified clan holds, with a crown and powerful local clans."),
 ("Aundar", "Arden", DWARF, "Aundar", "Independent gold-dwarf kingdom of hereditary crown and prestigious clans in the Ambercrags."),
 ("Talveren", "Arden", DWARF, "Seven Holds of Talveren", "Founded independent polity with a founding clan council, elected high ruler and important connecting routes."),
 ("Ilvaran", "Orath", ELF, "Ilvaran", "High-elven hereditary crown supported and constrained by ancient houses, magical institutions and temples."),
 ("Elderweald", "Namarra", ELF, "The Elderweald", "Wood-elven royal authority coordinates defense and diplomacy while communities retain distinct land, path and seasonal rights."),
 ("Vhalzareth", "Underdark of Namarra", ELF, "Vhalzareth", "Lolthite drow state governed through competing matriarchal houses and priesthood; slavery, patronage and restricted foreign protections structure power."),
 ("Honeymeads", "Namarra", DWARF, "The Honeymeads", "Rural halfling commonwealth of villages, orchards, pasture and communal beekeeping rights."),
 ("Crooked Bridges", "Namarra", DWARF, "The Crooked Bridges", "Halfling league of river market towns whose bridge networks sustain trade and influence."),
 ("Unbarred March", "Namarra", DWARF, "The Unbarred March", "Frontier republic whose charter protects open roads and common land against hereditary enclosure."),
 ("Bellwether Coast", "Namarra", DWARF, "The Bellwether Coast", "Halfling harbor state whose pilots, shared boat ownership and return customs support maritime life."),
 ("Glass Warrens", "Namarra", DWARF, "The Glass Warrens", "Rock-gnome federation of hillside towns, tunnels, workshops, glass-roofed courts and observatories."),
 ("Wandering Wood", "Namarra", DWARF, "The Wandering Wood", "Autonomous forest-gnome communities with concealed routes, managed clearings and negotiated guest access."),
 ("Ashcrown", "Arden", DRAGON, "## Ashcrown", "Independent custodial city-state at a liberated draconic stronghold, governed by houses with competing custody, finance and representation interests."),
 ("Frostbound", "Arden", DRAGON, "## Frostbound", "Independent custodial city-state in northwestern Arden; custodial houses depend on mountain knowledge, valley stores and transport."),
 ("Stormhold", "Orath", DRAGON, "## Stormhold", "Independent offshore custodial city-state whose houses dispute negotiating discretion, agreement records and shared-resource obligations."),
 ("Thornveil", "Namarra", DRAGON, "## Thornveil", "Independent southwestern coastal custodial city-state; audience, confinement and outside-verification institutions compete."),
 ("Blackweir", "Broken Isles", DRAGON, "## Blackweir", "Independent island custodial city-state dependent on maintained works, transport, agricultural supporters and experienced inspectors."),
 ("Vathrune", "Namarra", DRAGON, "# Vathrune", "Independent pilgrimage state containing Tiamat's tomb and common ceremonial grounds; the compact does not govern its domestic affairs."),
 ("Iron Dominion", "Arden", IRON, "# Iron Dominion", "Multiethnic empire under Gruumsh, governed through a mortal emperor, competing clans, priesthood and coerced institutions."),
]
ALIASES = {"Veyr":["Veyran Commonwealth"],"Drusk":["Drusk Confederacy"],"Talveren":["Seven Holds of Talveren"],"Elderweald":["The Elderweald"],"Charter Coast":["The Charter Coast"],"Honeymeads":["The Honeymeads"],"Crooked Bridges":["The Crooked Bridges"],"Unbarred March":["The Unbarred March"],"Bellwether Coast":["The Bellwether Coast"],"Glass Warrens":["The Glass Warrens"],"Wandering Wood":["The Wandering Wood"]}
CITY_STATES={"Allhaven","Vhalzareth","Ashcrown","Frostbound","Stormhold","Thornveil","Blackweir","Vathrune"}
ACCORD={"Honeymeads","Crooked Bridges","Unbarred March","Bellwether Coast","Glass Warrens","Wandering Wood"}

# Reusable identities and motives. These rows do not assert present survival,
# imprisonment, resources, whereabouts, relationships or completed schemes.
ACTORS = [
 ("ilyra-vask","First Marshal Ilyra Vask","veyr",VEY,"First Marshal Ilyra Vask","Austere military ruler who values productive conquest and mortal sovereignty; seeks a major divine prize vindicating expansion, while her punishment of unwelcome reports undermines accuracy."),
 ("deren-korr","Marshal Deren Korr","veyr",VEY,"Marshal Deren Korr","Field commander with officer support; prioritizes secure gains, reinforcements and supplies, and challenges arrests that remove experienced officers."),
 ("sera-veyt","Director Sera Veyt","veyr",VEY,"Director Sera Veyt","Service Directorate chief who prioritizes ideological reliability and scrutiny of military and local institutions; can uncover wrongdoing while damaging useful operations."),
 ("dominion-emperor","Mortal emperor","iron-dominion",IRON,"The emperor's name remains unresolved","Delegated ruler whose prestige, appointments and supply institutions sustain conquest; seeks to remain indispensable under Gruumsh. Personal name remains unadopted."),
 ("gruumsh","Gruumsh","iron-dominion",IRON,"Gruumsh","Sovereign whose conquest and claims to divine spoils govern imperial priorities; delegated officials compete without acquiring independent sovereignty."),
 ("moradin","Moradin","kheldorn",DWARF,"Moradin","Dwarven deity with an established protective commitment to Kheldorn; that commitment does not confer sovereignty over all dwarven states."),
 ("corellon","Corellon",None,ELF,"Corellon","Deity of the shared elven inheritance. Reasons for concealment and covert activities are unresolved; the surface courts do not possess a known location by default."),
 ("lolth","Lolth","vhalzareth",ELF,"Lolth","Governs through priesthood and houses; investigates Godslayings and divine fragments, bargains selectively, and limits rivalries that threaten common defense while fearing independent coalitions."),
 ("zilvra-vhal-tsarran","Zilvra Vhal T'sarran","house-vhal-tsarran",ELF,"Zilvra Vhal T'sarran","First Matron of a preeminent priestly house; seeks temple approval over senior common appointments, constrained by other houses' resources and Lolth's authority."),
 ("ilvara-duskryn","Ilvara Duskryn","house-duskryn",ELF,"Ilvara Duskryn","Food-estate matron seeking guaranteed water; the initial setting includes concern over declining yields, whose exact causes and consequences are not established."),
 ("shyntlara-zauviir","Shyntlara Zauviir","house-zauviir",ELF,"Shyntlara Zauviir","Trade-house matron seeking an alternative route that avoids rivals' tolls and escorts; no successful bypass or linked conspiracy is presumed."),
 ("drisinil-velkynar","Drisinil Velkynar","house-velkynar",ELF,"Drisinil Velkynar","Arcane-house matron seeking durable funded maintenance offices and influence beyond her lower-ranked house's present specialty."),
 ("varkhaz","Varkhaz, the Crownfire",None,DRAGON,"Varkhaz, the Crownfire","Red Great Wyrm seeking restored sovereignty and punishment of heirs to its possessions; deliberate tests may look like rage. Initial custody must be selected for the campaign era."),
 ("azrakan","Azrakan, the Thunder King",None,DRAGON,"Azrakan, the Thunder King","Blue Great Wyrm seeking freedom, territory, resources and allies; keeping a limited bargain does not imply acceptance of captivity."),
 ("sythrava","Sythrava, the Whispering Queen",None,DRAGON,"Sythrava, the Whispering Queen","Green Great Wyrm seeking indispensability that induces loosened confinement; accurate disclosures can serve manipulation rather than friendship."),
 ("mordrath","Mordrath, the Hollow Maw",None,DRAGON,"Mordrath, the Hollow Maw","Black Great Wyrm seeking destruction of the institutions sustaining captivity, including infrastructure and relationships rather than only guards."),
 ("iskora","Iskora, the Winter Fang",None,DRAGON,"Iskora, the Winter Fang","White Great Wyrm seeking a particular former territory and something still there; memory, patience and terrain knowledge are underestimated. The exact object is unresolved."),
 ("yondalla","Yondalla",None,DWARF,"Yondalla","Deity associated with the Accord's halfling traditions; location, reasons for absence and any connection to Garl's absence remain unresolved."),
 ("garl-glittergold","Garl Glittergold",None,DWARF,"Garl Glittergold","Deity associated with the Accord's gnomish traditions; location and reasons for absence remain unresolved and cannot be invented by initialization."),
]
EXTRA_FACTIONS = [
 ("open-table-accord","Open Table Accord",DWARF,"# The Open Table Accord","Rotating intergovernmental accord of six sovereign members; coordinates defense, trade and disputes without a permanent superior state."),
 ("vathrune-compact","Vathrune Compact",DRAGON,"Vathrune Compact","Delegated compact joining Vathrune, five custodial city-states and represented communities; defense, diplomacy and inspections require support and actual travel."),
 ("commonwealth-service-directorate","Commonwealth Service Directorate",VEY,"Commonwealth Service Directorate","Political institution overseeing appointments, associations and loyalty; regional branches have imperfect information and their own patrons."),
 ("serean-houses","The Serean Houses",INST,"### The Serean Houses","Reciprocal merchant firms providing shipping, warehousing, credit and introductions; no trade monopoly or independent arrest power, and no common position on every war or moral question."),
 ("correspondence","The Correspondence",INST,"### The Correspondence","Independent magical teachers, schools and libraries exchanging introductions, manuscripts, demonstrations and warnings; no central academy or universal authority."),
 ("open-hearths","The Open Hearths",INST,"### The Open Hearths","Locally funded hospices sharing training and recommendations; basic care does not guarantee unlimited accommodation, magic or immunity from arrest."),
 ("keepers-last-road","Keepers of the Last Road",INST,"### Keepers of the Last Road","Funerary fellowship preserving names, possessions and wishes, tending graves and notifying survivors through real local and communication networks."),
 ("house-vhal-tsarran","House Vhal T'sarran",ELF,"Vhal T'sarran","Preeminent priestly house seeking religious oversight of common appointments."),
 ("house-duskryn","House Duskryn",ELF,"Ilvara Duskryn","Food-estate house seeking reliable water and protecting its standing amid yield concerns."),
 ("house-zauviir","House Zauviir",ELF,"Shyntlara Zauviir","Trade house seeking transport options beyond rivals' tolls and escorts."),
 ("house-velkynar","House Velkynar",ELF,"Drisinil Velkynar","Lower-ranked arcane house seeking maintenance offices and durable funding."),
 ("stone-tusk","Stone Tusk",IRON,"Stone Tusk","Founding imperial clan with upland valleys, fortified villages and stores; senior estates and poorer veterans compete over allocation and standing."),
 ("red-boar","Red Boar",IRON,"Red Boar","Founding imperial clan with herds, landings and caravan interests; mobile households resist imposed settlement and recruitment."),
 ("ashen-hand","Ashen Hand",IRON,"Ashen Hand","Founding imperial clan with workshops and equipment traditions; independent masters resist appropriation, while captive contributors may be denied recognition."),
 ("durnak-hold","Durnak Hold",ELF,"Durnak Hold","Duergar polity of foundries, mines and guarded caravans; trades and competes with Vhalzareth, practices slavery, and contains commercial and command interests."),
 ("hushvaults","Hushvaults",ELF,"Hushvaults","Concealed deep-gnome communities balancing independent trade, sanctuary for escapees and fear of exposure."),
 ("sable-bloom","Sable Bloom",ELF,"Sable Bloom","Myconid communities dependent on nutrient flows and intermediated trade, debating withdrawal or confrontation over pollution."),
 ("bellwater","Bellwater",ELF,"Bellwater","Kuo-toa lake settlements whose crossings support trade; religious leaders, boat owners and poorer fishers dispute dues and relations."),
 ("latch","Latch",ELF,"| Latch |","Mixed communities around an old supply fortress rejecting ownership claims over residents while balancing recognition, discretion and aid to captives."),
]
# Each custodial house has an authored standing interest, not a dated plan.
HOUSE_ROWS = [
 ("Rhazek","Ashcrown","Leading lineage preserving leadership and ceremonial prestige."),
 ("Drazhun","Ashcrown","Keepers, engineers and guards seeking staffing, repairs and authority to halt unsafe displays."),
 ("Sarveth","Ashcrown","Valley estates and supply financiers seeking oversight of spending and extraordinary levies."),
 ("Kethran","Ashcrown","Smaller lineages seeking representation and disclosure of risks to outlying communities."),
 ("Varesh","Stormhold","Leading negotiators seeking discretion while agreements can expose other houses."),
 ("Tazhir","Stormhold","Agreement custodians resisting secret obligations imposed on others."),
 ("Orvek","Stormhold","Supply estates and guard contributors resisting unauthorized pledges of their resources."),
 ("Sareth","Thornveil","Audience and correspondence authorities preserving privileged interpretation."),
 ("Velkhar","Thornveil","Confinement specialists investigating manipulation and growing dependence."),
 ("Namaris","Thornveil","Scholars and envoys pursuing independent checks of claims outside the city-state."),
 ("Vordak","Blackweir","Leading house overseeing physical works and collective contributions."),
 ("Mezhar","Blackweir","Quarries, workshops and transport interests profiting from construction and resisting scrutiny."),
 ("Tareth","Blackweir","Supporting agricultural communities seeking limits on demands and compensation."),
 ("Ulvek","Blackweir","Experienced inspectors seeking staffing and repairs without pressure to promise profitable output."),
 ("Skarven","Frostbound","Leading house preserving legitimacy traced to organizers of the original hunt."),
 ("Ivrak","Frostbound","Keepers prioritizing reserves, maintenance and controlled mountain access."),
 ("Theskar","Frostbound","Valley stores and transport seeking payment and safer supply journeys."),
]

def blob(data):
    if isinstance(data, str): data=data.encode()
    return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()

def dumps(value): return json.dumps(value,ensure_ascii=False,indent=2)+"\n"
def slug(s): return re.sub(r"[^a-z0-9]+","-",s.lower()).strip("-")
def compat_slug(s): return slug(unicodedata.normalize("NFKD",s.casefold()).encode("ascii","ignore").decode())

def build(root=ROOT):
    def source(path,anchor):
        data=(root/path).read_bytes()
        if anchor not in data.decode(): raise ValueError(f"Missing curated source anchor {path}: {anchor}")
        return {"path":path,"blob":blob(data),"anchor":anchor}
    atlas_path="content/atlas-index.json"
    atlas=json.loads((root/atlas_path).read_text())
    atlas_by_name={r["name"]:i for i,r in atlas["entries"].items()}
    nodes={}; holds=[]
    def add(identity,name,kind,parents,src,aliases=(),**extra):
        if identity in nodes: raise ValueError("Duplicate geography ID "+identity)
        nodes[identity]={"id":identity,"name":name,"kind":kind,"parent_ids":list(parents),"aliases":list(aliases),"source":src,**extra}
        return identity
    continent={n:add("world.continent."+n.lower(),n,"continent",[],source(GEO,"| "+n+" |")) for n in ["Arden","Orath","Namarra"]}
    regions=dict(continent)
    regions["Broken Isles"]=add(atlas_by_name["Broken Isles"],"Broken Isles","region",[],source(GEO,"The Broken Isles"),identity_source=source(atlas_path,atlas_by_name["Broken Isles"]))
    regions["Underdark of Namarra"]=add("world.region.namarra-underdark","Underdark of Namarra","region",[continent["Namarra"]],source(GEO,"Underground beneath southeastern Namarra"),aliases=["Namarra Underdark"],relationship="geographic subregion; no surface sovereignty")
    accord=add(atlas_by_name["Open Table Accord"],"Open Table Accord","region",[continent["Namarra"]],source(GEO,"Open Table Accord"),identity_source=source(atlas_path,atlas_by_name["Open Table Accord"]))
    state_ids={}
    for name,region,path,anchor,definition in STATES:
        identity=atlas_by_name[name] if name in CITY_STATES else "world.state."+slug(name)
        parents=[accord] if name in ACCORD else [regions[region]] if region else []
        state_ids[name]=add(identity,name,"city_state" if name in CITY_STATES else "state",parents,source(path,anchor),ALIASES.get(name,[]),parent_sources={p:source(GEO,name) for p in parents},**({"identity_source":source(atlas_path,identity)} if name in CITY_STATES else {}))
    for state in ["Talassar","Charter Coast"]:
        for land in ["Arden","Namarra"]:
            add("world.region."+slug(state)+"-"+land.lower(),state+" / "+land,"region",[state_ids[state],continent[land]],source(GEO,"Each holds territory on Arden and Namarra"),relationship="territorial branch; state membership is not a route between continents")
    for name in ["Durnak Hold","Hushvaults","Sable Bloom","Bellwater","Latch"]:
        add(atlas_by_name[name],name,"settlement",[regions["Underdark of Namarra"]],source(ELF,name),identity_source=source(atlas_path,atlas_by_name[name]))
    city_ids={}; city_sources={}
    maps=sorted((root/"content/city-maps").glob("*.json"))
    for path in maps:
        rel=path.relative_to(root).as_posix(); doc=json.loads(path.read_text()); cid=doc["city_id"]; name=doc["city_name"]
        name_in_atlas="Dunwall Crossing" if name=="Dunwall" else name
        identity=atlas_by_name[name_in_atlas]
        region=doc.get("region") or "Orath"
        state=doc.get("state") or "Ossent"
        state={"Veyran Commonwealth":"Veyr","Drusk Confederacy":"Drusk","Dunwall · Veyran occupation":"Dunwall"}.get(state,state)
        if identity not in nodes:
            if state=="Dunwall":
                parents=[continent["Orath"]]
            elif state in ["Talassar","Charter Coast"]:
                parents=["world.region."+slug(state)+"-"+region.lower()]
            else: parents=[state_ids[state]]
            add(identity,name,"city",parents,source(rel,'"city_id": "'+cid+'"'),[name_in_atlas] if name_in_atlas!=name else [],identity_source=source(atlas_path,identity),parent_sources={p:source(GEO,"Orsaven, capital of Ossent") if cid=="orsaven" else source(rel,'"state":') for p in parents})
        nodes[identity]["city_map"]=source(rel,'"city_id": "'+cid+'"')
        city_ids[cid]=identity;city_sources[cid]=rel
        districts={}; local_names={}
        for row in doc["districts"]:
            local="city."+cid+".district."+row["id"]
            world_name=row.get("existing_name")
            did=atlas_by_name.get(world_name,local)
            aliases=[local] if did!=local else []
            add(did,name+" / "+row["name"],"district",[identity],source(rel,'"id": "'+row["id"]+'"'),aliases,display_name=row["name"],source_local_id=row["id"],coordinate_scope="illustrative city plate; no travel distance",**({"identity_source":source(atlas_path,did)} if did!=local else {}))
            districts[row["id"]]=did;local_names[row["name"]]=did
        for row in doc["locations"]:
            local="city."+cid+".site."+row["id"]
            world_name=row.get("world_name")
            sid=atlas_by_name.get(world_name,local)
            if row["name"] in local_names and row.get("category")=="District":
                did=local_names[row["name"]]
                nodes[did]["aliases"].extend([x for x in [local,sid] if x!=did and x not in nodes[did]["aliases"]])
                continue
            # A building inside a district can share its name; qualify that site.
            label=row["name"]+(" ("+row.get("category","site")+")" if row["name"] in local_names else "")
            district=row.get("zone") or row.get("district")
            parents=[districts[district]] if district in districts else []
            if not parents:
                holds.append({"id":sid,"reason":"Listed as an associated/regional entry without a city district; city containment and access are not inferred.","source":source(rel,'"id": "'+row["id"]+'"')})
            add(sid,name+" / "+label,"site",parents,source(rel,'"id": "'+row["id"]+'"'),[local] if sid!=local else [],display_name=row["name"],source_local_id=row["id"],coordinate_scope="illustrative city plate or regional locator; no travel distance",**({"identity_source":source(atlas_path,sid)} if sid!=local else {}))
    # Preserve the previously published CLI scope identities. They are aliases
    # to canonically sourced nodes, not a second hierarchy or authority.
    polities=json.loads((root/POLITIES).read_text())
    def alias(identity,label):
        if label != identity and label not in nodes[identity]["aliases"]: nodes[identity]["aliases"].append(label)
    for land,identity in continent.items(): alias(identity,"geo.region."+compat_slug(land))
    alias(regions["Broken Isles"],"geo.region.broken-isles")
    for name in polities["major"]:
        canonical={"Veyran Commonwealth":"Veyr","The Charter Coast":"Charter Coast","The Elderweald":"Elderweald"}.get(name,name.removeprefix("The "))
        if canonical not in state_ids: raise ValueError("Unmapped existing major polity "+name)
        alias(state_ids[canonical],"geo.polity."+compat_slug(name).removeprefix("the-"))
    alias(city_ids["dunwall"],"geo.jurisdiction.dunwall")
    for name in polities["regions"]:
        if name in regions: continue
        identity="world.region."+compat_slug(name)
        regions[name]=add(identity,name,"region",[],source(POLITIES,'"'+name+'":'),["geo.region."+compat_slug(name)])
    # Generic Underdark is not a surface continent or a traversable route.
    nodes[regions["Underdark of Namarra"]]["parent_ids"].append(regions["Underdark"])
    nodes[regions["Underdark of Namarra"]]["parent_sources"]={regions["Underdark"]:source(GEO,"Underground beneath southeastern Namarra")}
    authored={}; heading=None
    for line in (root/MINOR).read_text().splitlines():
        if line.startswith("## "): heading=line[3:]
        match=re.match(r"- \*\*(.*?)\*\* — \*(Independent|Contested|Autonomous|Mobile)",line)
        if match: authored[match[1]]=(heading,match[2])
    if set(authored)!=set(polities["minor"]): raise ValueError("Minor polity inventories differ; review names before rebuilding")
    for name in polities["minor"]:
        heading,category=authored[name]
        identity="geo.polity."+compat_slug(name).removeprefix("the-")
        parent=[regions[heading]] if heading in regions else []
        add(identity,name,"polity",parent,source(MINOR,"**"+name+"**"),classification="minor",political_category=category,source_region=heading,identity_source=source(POLITIES,'"'+name+'":'),relationship="authored operating region; mobile entries do not establish fixed borders" if category=="Mobile" else "authored regional placement; no host/nearest-state containment inferred")
        if not parent: holds.append({"id":identity,"reason":"Minor polity has no supported containing region.","source":source(MINOR,"**"+name+"**")})
    # The locator index mixes neutral places with campaign-specific labels.
    # Retain exact lookup identities for existing-campaign navigation, but do
    # not automatically add these unreviewed entries to a new campaign seed.
    present={label for node in nodes.values() for label in [node["id"],*node["aliases"]]}
    known_names={" ".join(n["name"].split()).casefold() for n in nodes.values()}
    atlas_name_counts={}
    for row in atlas["entries"].values():
        key=" ".join(row["name"].split()).casefold();atlas_name_counts[key]=atlas_name_counts.get(key,0)+1
    for identity,row in atlas["entries"].items():
        if identity in present: continue
        region=row["region"]
        if region not in regions:
            rid="world.region."+compat_slug(region)
            regions[region]=add(rid,region,"locator_scope" if region=="Location open" else "region",[],source(atlas_path,identity),["geo.region."+compat_slug(region)],baseline_selection="held",relationship="verbatim locator grouping; containing geography unreviewed")
            holds.append({"id":rid,"reason":"Atlas region label retained for lookup; no higher containment inferred.","source":source(atlas_path,identity)})
        # Location open is not a containing place; retain the absence honestly.
        parents=[] if region=="Location open" else [regions[region]]
        name=row["name"];key=" ".join(name.split()).casefold()
        if atlas_name_counts[key]>1 or key in known_names: name += " ["+identity+"]"
        known_names.add(" ".join(name.split()).casefold())
        add(identity,name,"place",parents,source(atlas_path,identity),display_name=row["name"],baseline_selection="held",relationship="source locator only; independent reuse needs semantic review",source_region=region)
        if not parents: holds.append({"id":identity,"reason":"Atlas explicitly leaves location open; no geographic containment inferred.","source":source(atlas_path,identity)})
    hierarchy={"schema_version":1,"id":"new-unnamed-world-geography-v1","scope":"source-pinned retrieval hierarchy; membership is not accessibility or knowledge","nodes":list(nodes.values()),"holds":holds,"city_ids":city_ids,"limits":["No exact coordinates or travel times inferred.","City-state nodes include their supporting territory; a matching state does not mean a site is inside the urban walls.","Territorial branches prevent multi-continent states from making the other continent's cities local.","Underdark membership does not imply surface sovereignty or a traversable connection.","Associated entries without a supported district remain unparented and held; geographic proximity is not evidence of access.","Additional atlas-only locators preserve existing IDs for current-world navigation but are held out of independent baseline selection pending semantic classification.","All 150 adopted minor entities retain their exact prior scope IDs and authored regional placements; mobile networks are not fixed territories and nearest hosts are not assumed parents.","City-qualified local names avoid invented globally unique place names; existing atlas and city-map IDs are preserved as identities or exact aliases."]}
    hierarchy_text=dumps(hierarchy)
    original=json.loads((root/"world/baselines/new-unnamed-world-v1.json").read_text())
    facts=original["facts"]
    for row in facts: row["source"]=source(row["source"]["path"],row["source"]["anchor"])
    facts.extend([
        {"id":"accord-sovereignty","text":"The Open Table Accord's six states retain sovereignty and rotate hosting; shared defense, trade and dispute resolution do not create one superior state.","source":source(DWARF,"The Open Table Accord preserves the sovereignty")},
        {"id":"dragonborn-custody","text":"The five custodial city-states are independent members of a dispersed compact. Great Wyrms are autonomous intelligent powers, not controllable weapons; selecting a historical era requires an explicit custody baseline.","source":source(DRAGON,"The five captive Great Wyrms")},
        {"id":"elf-common-origin","text":"Ilvaran, Elderweald and Vhalzareth arrived from a shared elven world with distinct inherited histories; cooperation, hostility and local neighboring societies shape their politics.","source":source(ELF,"Three of many kingdoms")},
        {"id":"news-network-limits","text":"No worldwide postal service exists. News follows particular rider, merchant, temple, maritime and limited magical channels, with delays, omissions and uncertain testimony.","source":source(INST,"### Courier partnerships")},
        {"id":"wilderness-rights","text":"Land outside state control may be inhabited and claimed. Local guides, negotiated rights and particular histories matter; no universal wilderness enemy or ownerlessness is presumed.","source":source(INST,"## Wilderness inhabitants and supernatural places")},
    ])
    factions=[{"id":slug(n),"name":n,"definition":definition,"source":source(path,anchor),"geography_ids":[state_ids[n]],"visibility":"dm"} for n,_,path,anchor,definition in STATES]
    factions.extend({"id":i,"name":n,"definition":d,"source":source(p,a),"visibility":"dm"} for i,n,p,a,d in EXTRA_FACTIONS)
    factions.extend({"id":"house-"+slug(n),"name":"House "+n,"definition":d,"source":source(DRAGON,"| "+n+" |"),"geography_ids":[state_ids[s]],"visibility":"dm"} for n,s,d in HOUSE_ROWS)
    actors=[{"id":i,"name":n,"faction":f,"definition":d,"source":source(p,a),"visibility":"dm","adoption":"Initial identity and motive only; campaign era, mutable conditions, knowledge and resources require explicit preparation."} for i,n,f,p,a,d in ACTORS]
    def region_label(node):
        found=set(); pending=[node["id"]]; seen=set()
        while pending:
            identity=pending.pop()
            if identity in seen: continue
            seen.add(identity); parent=nodes[identity]
            if parent["kind"]=="continent" or parent["name"]=="Broken Isles": found.add(parent["name"])
            pending.extend(parent["parent_ids"])
        if found: return " / ".join(sorted(found))
        if node["name"] in {"Talassar","Charter Coast"}: return "Arden / Namarra"
        return "Location relationship held"
    baseline={"schema_version":1,"id":"new-unnamed-world-v2","scope":"curated_reusable_seed","supersedes_for_new_selection":"new-unnamed-world-v1","facts":facts,"geography_catalog":{"path":HIERARCHY,"blob":blob(hierarchy_text)},"geography":[{"id":n["id"],"name":n["name"],"kind":n["kind"],"region":region_label(n),"source":n["source"],"scope":"shared definition; no discovery, presence or accessibility"} for n in nodes.values() if n.get("baseline_selection")!="held"],"actors":actors,"factions":factions,"limits":"Curated stable identities, standing motives and geography only. No Valenthia history, current relationships, actual schemes, resources, custody outcome, player knowledge or accepted quests are copied. Era-specific survival, offices, imprisonment, faction control and tensions require separate explicit starting conditions. Source pins establish provenance, not readiness or omniscient information. The v1 baseline and every existing campaign remain unchanged."}
    return {HIERARCHY:hierarchy_text,BASELINE:dumps(baseline)}

if __name__=="__main__":
    for path,content in build().items():
        target=ROOT/path;target.parent.mkdir(parents=True,exist_ok=True);target.write_text(content,encoding="utf-8")
    print("Built definition-only v2 seed and hierarchy; no campaign changes.")
