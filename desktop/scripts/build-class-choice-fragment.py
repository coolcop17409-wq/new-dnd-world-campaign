"""Build factual class decision metadata; raw source text stays outside the repo.

Run before build-character-catalog.py, using the same separately supplied inputs.
The main catalogue compiler merges optionalFeatures by id and classChoices as-is.
"""
import argparse, json, re
from pathlib import Path

P = argparse.ArgumentParser()
P.add_argument('inputs')
a = P.parse_args()
root = Path(__file__).resolve().parents[1]
inputs = Path(a.inputs)
allowed = set('PHB DMG MM EEPC SCAG VGM XGE MTF GGR ERLW TCE FTD MPMM EGW MOT VRGR AAG SCC DSotDQ BGG BMT SatO ToA GoS AI BGDIA WBtW CoS OotA LLK IDRotF TTP OGA LR AWM PSA PSD PSI PSK PSX PSZ WDH SKT PotA RoT LMoP HotDQ CRCotN CoA GotSF AitFR-AVT'.split())
def slug(s): return re.sub(r'[^a-z0-9]+', '-', s.lower().replace("'", '')).strip('-')
def load(name): return json.loads((inputs / name).read_text())
def option(name, source, page, **extra):
    return dict(id=slug(name+'-'+source), name=name, source=source, page=page,
                edition='2014', referenceOnly=True,
                description=f'{name}: selected source option; resolve its effects using {source}, page {page}.', **extra)

features, groups = [], []
optional = load('data-optionalfeatures.json')['optionalfeature']
replicate = next(x for x in optional if x['name']=='Replicate Magic Item' and x['source']=='TCE')
items = {}
for table in replicate['entries']:
    if not isinstance(table, dict) or table.get('type')!='table': continue
    level = int(re.search(r'\((\d+)', table['caption'])[1])
    for row in table['rows']:
        match = re.search(r'\{@item ([^}]+)\}', row[0])
        if not match: continue
        parts = match[1].split('|')
        name, source = parts[0], parts[1] if len(parts)>1 else 'DMG'
        items[(slug(name), source)] = dict(name=name.title(), source=source, level=level, attunement=row[1]=='Yes')
# The infusion also permits common magic items other than potions and scrolls.
# Only identities and their eligibility facts are retained, never item prose.
for row in load('items.json')['item']:
    if row.get('source') not in allowed or row.get('edition') in ['one','2024']: continue
    if row.get('rarity')!='common' or str(row.get('type','')).split('|')[0] in ['P','SC']: continue
    if row.get('type') is None and row.get('_copy'): continue # Unresolved inherited rarity/type is not guessed.
    items.setdefault((slug(row['name']),row['source']), dict(name=row['name'],source=row['source'],level=2,attunement=bool(row.get('reqAttune'))))
for item in items.values():
    name = 'Replicate Magic Item: '+item['name']
    row = option(name, 'TCE', 22, featureTypes=['AI'], prerequisites=[{'level':{'level':item['level'],'class':{'name':'Artificer'}}}],
                 replicatedItem={'id':slug(item['name']+'-'+item['source']), 'name':item['name'], 'source':item['source'], 'attunement':item['attunement']},
                 applicationOnly=True)
    row['id'] += '-'+slug(item['source'])
    features.append(row)

def group(class_id, subclass, name, level, labels, source='PHB', page=0):
    gid = f'subclass:{subclass}:{slug(name)}'
    ids=[]
    for label in labels:
        row=option(label,source,page,featureTypes=['CLASS-CHOICE'],classId=class_id,subclassId=subclass)
        row['id']=f'{subclass}-{slug(name)}-{slug(label)}'
        ids.append(row['id']);features.append(row)
    groups.append(dict(id=gid,classId=class_id,subclassId=subclass,name=name,progression={str(level):1},optionIds=ids))

# Source identities and decision counts are facts. These cards do not implement
# tactical effects or choose the player's use of a feature during play.
for name,level,labels in [
    ("Hunter's Prey",3,['Colossus Slayer','Giant Killer','Horde Breaker']),
    ('Defensive Tactics',7,['Escape the Horde','Multiattack Defense','Steel Will']),
    ('Multiattack',11,['Volley','Whirlwind Attack']),
    ("Superior Hunter's Defense",15,['Evasion','Stand Against the Tide','Uncanny Dodge'])]:
    group('ranger','ranger-hunter-phb',name,level,labels,page=93)
for name,level in [('Totem Spirit',3),('Aspect of the Beast',6),('Totemic Attunement',14)]:
    group('barbarian','barbarian-path-of-the-totem-warrior-phb',name,level,['Bear','Eagle','Elk','Tiger','Wolf'],page=50)
    for row in features[-5:]:
        if row['name'] in ['Elk','Tiger']: row.update(source='SCAG',page=121,description=f'{row["name"]}: selected totem option; resolve its effects using SCAG, page 121.')
group('barbarian','barbarian-path-of-the-storm-herald-xge','Storm Environment',3,['Desert','Sea','Tundra'],'XGE',10)
group('sorcerer','sorcerer-draconic-bloodline-phb','Draconic Ancestor',1,['Black — acid','Blue — lightning','Brass — fire','Bronze — lightning','Copper — acid','Gold — fire','Green — poison','Red — fire','Silver — cold','White — cold'],page=102)
group('sorcerer','sorcerer-divine-soul-xge','Divine Affinity',1,['Good','Evil','Law','Chaos','Neutrality'],'XGE',50)
group('warlock','warlock-the-genie-tce','Genie Kind',1,['Dao','Djinni','Efreeti','Marid'],'TCE',73)
group('druid','druid-circle-of-the-land-phb','Land',2,['Arctic','Coast','Desert','Forest','Grassland','Mountain','Swamp','Underdark'],page=68)

for name in ['Aberrations','Beasts','Celestials','Constructs','Dragons','Elementals','Fey','Fiends','Giants','Monstrosities','Oozes','Plants','Undead','Humanoids (two kinds)']:
    features.append(option(name,'PHB',91,featureTypes=['RANGER:ENEMY']))
for name in ['Arctic','Coast','Desert','Forest','Grassland','Mountain','Swamp','Underdark']:
    row=option(name,'PHB',91,featureTypes=['RANGER:TERRAIN']);row['id']='favored-terrain-'+slug(name);features.append(row)
for name in ['Aarakocra','Aasimar','Bugbears','Bullywugs','Changelings','Deep gnomes','Dragonborn','Drow','Duergar','Dwarves','Elves','Firbolgs','Genasi','Githyanki','Githzerai','Gnolls','Gnomes','Goblins','Goliaths','Grimlocks','Grung','Half-elves','Half-orcs','Halflings','Hobgoblins','Humans','Kenku','Kobolds','Kuo-toa','Lizardfolk','Locathah','Loxodons','Merfolk','Minotaurs','Orcs','Sahuagin','Sea elves','Shifters','Tabaxi','Thri-kreen','Tieflings','Tortles','Tritons','Troglodytes','Vedalken','Verdan','Warforged','Yuan-ti purebloods']:
    # Creature kinds, not a permission to select a restricted player species.
    row=option(name,'PHB',91,featureTypes=['RANGER:HUMANOID']);row['id']='favored-humanoid-'+slug(name);features.append(row)
raw_beasts=[row for path in sorted(inputs.glob('bestiary-*.json')) for row in json.loads(path.read_text()).get('monster',[]) if row.get('source') in allowed and row.get('edition') not in ['one','2024']]
beast_index={(row['name'],row['source']):row for row in raw_beasts}
def resolve_beast(row,visited=()):
    key=(row['name'],row['source']);base={}
    if key in visited:raise ValueError('Circular monster copy')
    if row.get('_copy'):
        cp=row['_copy'];target=beast_index.get((cp['name'],cp.get('source','MM')))
        if not target:return None
        base=resolve_beast(target,visited+(key,))
        if base is None:return None
    return {**base,**{k:v for k,v in row.items() if k in ['name','source','page','size','type','cr']}}
for raw in raw_beasts:
        beast=resolve_beast(raw)
        if not beast:continue
        creature_type=beast.get('type');creature_type=creature_type.get('type') if isinstance(creature_type,dict) else creature_type
        cr=beast.get('cr');cr=cr.get('cr') if isinstance(cr,dict) else cr
        if creature_type!='beast' or str(cr) not in ['0','1/8','1/4'] or not beast.get('size') or not set(beast['size']).issubset({'T','S','M'}):continue
        row=option(beast['name'],beast.get('source','MM'),beast.get('page',0),featureTypes=['COMPANION:BEAST'],companionDefinition={'kind':'beast','challengeRating':cr,'size':beast['size'],'type':'beast','referenceOnly':True})
        row['id']='companion-'+row['id'];features.append(row)
for name in ['Beast of the Land','Beast of the Sea','Beast of the Sky']:
    row=option(name,'TCE',61,featureTypes=['COMPANION:PRIMAL'],companionDefinition={'kind':'primal','form':slug(name).replace('beast-of-the-',''),'referenceOnly':True})
    row['id']='companion-'+row['id'];features.append(row)

fragment={'schemaVersion':1,'edition':'2014','optionalFeatures':features,'classChoices':groups,
          'replaceOptionalFeatureIds':['replicate-magic-item-tce'],
          'notes':['Infusion choices record known formulae only; they do not create or equip magic items.',
                   'Source-specific class decisions are preserved as reference cards; their combat effects need explicit adjudication.']}
out=root/'scripts'/'character-class-choices.fragment.json'
out.write_text(json.dumps(fragment,indent=2,ensure_ascii=False)+'\n')
print(f'Wrote {len(features)} factual options and {len(groups)} class decision groups to {out.name}')
