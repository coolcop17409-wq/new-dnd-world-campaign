"""Compile factual 2014 character-option metadata from separately supplied research JSON.

Raw book entries/fluff never enter the output. Inputs are outside this repository;
output is selection identity, source pointers, numerical facts, and original labels.
Run: python desktop/scripts/build-character-catalog.py /path/to/research-inputs
"""
from pathlib import Path
import argparse,copy,hashlib,json,re
P=argparse.ArgumentParser();P.add_argument('inputs');a=P.parse_args();ROOT=Path(__file__).resolve().parents[1];IN=Path(a.inputs)
def read(name):return json.loads((IN/name).read_text())
def slug(s):return re.sub(r'[^a-z0-9]+','-',str(s).lower().replace("'",'')).strip('-')
def plain(s):
 if not isinstance(s,str):return str(s)
 s=re.sub(r'\{@\w+ ([^{}]+)\}',lambda m:m.group(1).split('|')[-1] if len(m.group(1).split('|'))>2 else m.group(1).split('|')[0],s)
 return re.sub(r'<[^>]*>','',s).strip()
ABILITIES=['str','dex','con','int','wis','cha']
SKILL_AB={'acrobatics':'dex','animal-handling':'wis','arcana':'int','athletics':'str','deception':'cha','history':'int','insight':'wis','intimidation':'cha','investigation':'int','medicine':'wis','nature':'int','perception':'wis','performance':'cha','persuasion':'cha','religion':'int','sleight-of-hand':'dex','stealth':'dex','survival':'wis'}
LANGUAGES=['Common','Dwarvish','Elvish','Giant','Gnomish','Goblin','Halfling','Orc','Abyssal','Celestial','Draconic','Deep Speech','Infernal','Primordial','Sylvan','Undercommon']
ARTISANS=["alchemist's supplies","brewer's supplies","calligrapher's supplies","carpenter's tools","cartographer's tools","cobbler's tools","cook's utensils","glassblower's tools","jeweler's tools","leatherworker's tools","mason's tools","painter's supplies","potter's tools","smith's tools","tinker's tools","weaver's tools","woodcarver's tools"]
INSTRUMENTS=['bagpipes','drum','dulcimer','flute','lute','lyre','horn','pan flute','shawm','viol'];GAMES=['dice set','dragonchess set','playing card set','three-dragon ante set'];TOOLS=ARTISANS+INSTRUMENTS+GAMES+["disguise kit","forgery kit","herbalism kit","navigator's tools","poisoner's kit","thieves' tools","land vehicles","water vehicles"]
# First-party 2014 rulebooks, adventures and published digital supplements. Later
# 2024 rules and third-party/UA datasets are deliberately not inferred as classic.
ALLOW=set('PHB DMG MM EEPC SCAG VGM XGE MTF GGR ERLW TCE FTD MPMM EGW MOT VRGR AAG SCC DSotDQ BGG BMT SatO ToA GoS AI BGDIA WBtW CoS OotA LLK IDRotF TTP OGA LR AWM PSA PSD PSI PSK PSX PSZ WDH SKT PotA RoT LMoP HotDQ CRCotN CoA GotSF AitFR-AVT'.split())
parser=(IN/'js-parser.js').read_text();constants=dict(re.findall(r'Parser\.(SRC_\w+)\s*=\s*"([^"]+)";',parser));titles={};dates={}
for key,value in re.findall(r'Parser\.SOURCE_JSON_TO_FULL\[Parser\.(SRC_\w+)\]\s*=\s*("(?:[^"\\]|\\.)*");',parser):
 try:titles[constants.get(key,key.removeprefix('SRC_'))]=json.loads(value)
 except ValueError:pass
for key,value in re.findall(r'Parser\.SOURCE_JSON_TO_DATE\[Parser\.(SRC_\w+)\]\s*=\s*"([^"]+)";',parser):dates[constants.get(key,key.removeprefix('SRC_'))]=value
titles.update({'PSA':'Plane Shift: Amonkhet','PSD':'Plane Shift: Dominaria','PSI':'Plane Shift: Innistrad','PSK':'Plane Shift: Kaladesh','PSX':'Plane Shift: Ixalan','PSZ':'Plane Shift: Zendikar'})
used=set();excludedSources=set();warnings=[]
def allowed(o):
 source=o.get('source','')
 ok=source in ALLOW and o.get('edition') not in ['one','2024']
 if not ok and source:excludedSources.add(source)
 return ok

def ref(o,name=None,idprefix=None):
 source=o.get('source','PHB');used.add(source);name=plain(name or o.get('name','Unknown option'))
 out={'id':slug((idprefix+'-' if idprefix else '')+name+'-'+source),'name':name,'source':source,'edition':'2014','description':f'{name}; {titles.get(source,source)} 2014-era option. Full feature adjudication uses the selected source.'}
 if isinstance(o.get('page'),int):out['page']=o['page']
 return out

def facts(x):
 """Keep bounded structured facts, never entry trees or default/display prose."""
 if isinstance(x,list):return [facts(v) for v in x]
 if isinstance(x,dict):return {k:facts(v) for k,v in x.items() if k not in ['entries','entry','fluff','additionalEntries','displayName','default','other','otherSummary','_copy','_mod','nameSuffix','namePrefix']}
 if isinstance(x,str):return plain(x) if len(x)<240 else '[Source reference required]'
 return x

def grants(rows,kind):
 fixed=[];choices=[]
 for row in rows or []:
  for key,value in row.items():
   if value is True:fixed.append(slug(key) if kind=='skills' else plain(key).split('|')[0])
   elif key=='choose':
    for opt in value if isinstance(value,list) else [value]:
     if opt.get('fromFilter') and kind=='weapons':choices.append({'count':int(opt.get('count',1)),'fromFilter':opt['fromFilter']});continue
     opts=opt.get('from',list(SKILL_AB) if kind=='skills' else TOOLS)
     choices.append({'count':int(opt.get('count',1)),'from':[slug(x) if kind=='skills' else plain(x).split('|')[0] for x in opts]})
   elif key.startswith('any') and isinstance(value,int):
    opts=list(SKILL_AB) if kind=='skills' else ARTISANS if 'Artisan' in key else INSTRUMENTS if 'Musical' in key else GAMES if 'Gaming' in key else TOOLS
    choices.append({'count':value,'from':opts})
 return sorted(set(fixed)),choices

def language_grants(rows):
 fixed=[];count=0
 for row in rows or []:
  for k,v in row.items():
   if v is True:fixed.append(k.title())
   elif k.startswith('any') and isinstance(v,int):count+=v
   elif k=='choose':count+=v.get('count',1)
 return sorted(set(fixed)),count

def feature(o,level=1,name=None):
 out=ref(o,name);out.update(level=level,referenceOnly=True);out['description']=f'{out["name"]}: source feature at level {level}; numerical grants recorded separately.';return out

def feature_names(entries,source,page=None,level=1):
 out=[]
 for e in entries or []:
  if isinstance(e,dict) and e.get('name') and e['name'] not in ['Age','Alignment','Size','Height and Weight']:
   f=feature({'name':e['name'],'source':source,**({'page':page} if page else {})},level)
   out.append(f)
 return out

def basic_grants(o):
 skills,sc=grants(o.get('skillProficiencies'), 'skills');tools,tc=grants(o.get('toolProficiencies'),'tools');languages,lc=language_grants(o.get('languageProficiencies'))
 result={'skills':skills,'skillChoices':sc,'toolProficiencies':tools,'toolChoices':tc,'languages':languages,'languageChoices':lc}
 for rawkey,outkey in [('armorProficiencies','armorProficiencies'),('weaponProficiencies','weaponProficiencies')]:
  if o.get(rawkey):
   fixed,choices=grants(o[rawkey],'weapons' if rawkey=='weaponProficiencies' else 'tools');result[outkey]=fixed
   if choices:result['armorChoices' if rawkey=='armorProficiencies' else 'weaponChoices']=choices
 return result

def resolve_copies(records):
 index={}
 for o in records:index.setdefault((o.get('name'),o.get('source')),[]).append(o)
 cache={}
 def resolve(o,stack=()):
  key=(o.get('name'),o.get('source'),o.get('raceName'),o.get('raceSource'))
  if key in cache:return copy.deepcopy(cache[key])
  cp=o.get('_copy');base={}
  if cp:
   target=(cp.get('name'),cp.get('source'))
   if target in stack:raise ValueError('Circular source copy')
   if target in index:
    candidates=index[target];candidate=next((x for x in candidates if x.get('raceName')==cp.get('raceName',o.get('raceName')) and x.get('raceSource')==cp.get('raceSource',o.get('raceSource'))),candidates[0]);base=resolve(candidate,stack+(key,))
   else:warnings.append('Unresolved copy '+str(target))
   for field,mods in cp.get('_mod',{}).items():
    if field!='entries':continue
    arr=base.get('entries',[])
    for m in mods if isinstance(mods,list) else [mods]:
     mode=m.get('mode');items=m.get('items',[]);items=items if isinstance(items,list) else [items]
     if mode=='appendArr':arr+=items
     elif mode=='prependArr':arr=items+arr
     elif mode=='removeArr':arr=[v for v in arr if not(isinstance(v,dict) and v.get('name') in m.get('names',[]))]
     elif mode in ['replaceArr','replaceOrAppendArr']:
      match=m.get('replace');found=False;new=[]
      for v in arr:
       if isinstance(v,dict) and v.get('name')==match:new+=items;found=True
       else:new.append(v)
      if mode=='replaceOrAppendArr' and not found:new+=items
      arr=new
    base['entries']=arr
  for k,v in o.items():
   if k!='_copy':base[k]=copy.deepcopy(v)
  cache[key]=base;return copy.deepcopy(base)
 return [resolve(o) for o in records]

rawRaces=read('races.json');races=resolve_copies(rawRaces['race']);subs=resolve_copies(rawRaces['subrace']);species=[];excluded=[];leaves=[]
for race in races:
 if not allowed(race):continue
 children=[s for s in subs if s.get('raceName')==race['name'] and s.get('raceSource')==race['source'] and allowed(s)]
 if not children:leaves.append((race,race['name'],race['name']))
 for sub in children:
  merged=copy.deepcopy(race)
  replacedTraits={e['data']['overwrite'] for e in sub.get('entries',[]) if isinstance(e,dict) and isinstance(e.get('data',{}).get('overwrite'),str)}
  for key,value in sub.items():
   if value is None:merged[key]=None
   elif key=='entries':merged[key]=[e for e in copy.deepcopy(race.get(key) or []) if not(isinstance(e,dict) and e.get('name') in replacedTraits)]+copy.deepcopy(value or [])
   elif key=='languageProficiencies' and 'Languages' in replacedTraits:merged[key]=copy.deepcopy(value or [])
   elif key in ['ability','skillProficiencies','toolProficiencies','languageProficiencies','weaponProficiencies'] and not sub.get('overwrite',{}).get(key):merged[key]=copy.deepcopy(race.get(key) or [])+copy.deepcopy(value or [])
   else:merged[key]=copy.deepcopy(value)
  # Base ability and subrace ability are cumulative, not mutually exclusive alternatives.
  if len(merged.get('ability',[]))>1 and all('choose' not in x for x in merged['ability']):
   combined={}
   for grants_ in merged['ability']:
    for k,v in grants_.items():combined[k]=combined.get(k,0)+v
   merged['ability']=[combined]
  leaves.append((merged,f'{race["name"]} — {sub["name"]}' if sub.get('name') else race['name'],race['name']))
def expand_leaf(raw,name,base):
 versions=raw.get('_versions',[])
 if not versions:return [(raw,name,base)]
 expanded=[]
 if base=='Aetherborn':expanded.append((raw,name,base))
 def substitute(x,values):
  if isinstance(x,dict):return {k:substitute(v,values) for k,v in x.items()}
  if isinstance(x,list):return [substitute(v,values) for v in x]
  if isinstance(x,str):
   for k,v in values.items():x=x.replace('{{'+k+'}}',str(v))
  return x
 for version in versions:
  records=[]
  if '_abstract' in version:
   for implementation in version.get('_implementations',[]):
    v=copy.deepcopy(version['_abstract']);v.update({k:copy.deepcopy(x) for k,x in implementation.items() if k!='_variables'});records.append(substitute(v,implementation.get('_variables',{})))
  else:records=[copy.deepcopy(version)]
  for v in records:
   original=copy.deepcopy(raw);original.pop('_versions',None);original['name']='__source_base__'
   v['_copy']={'name':'__source_base__','source':raw['source'],'_mod':v.pop('_mod',{})};v.setdefault('source',raw['source']);v.setdefault('raceName',raw.get('raceName'));v.setdefault('raceSource',raw.get('raceSource'))
   merged=resolve_copies([original,v])[-1];variantName=merged['name'];display=variantName if variantName.startswith(base.split('(')[0].strip()) else f'{base} — {variantName}'
   expanded.append((merged,display,base))
 return expanded
leaves=[v for raw,name,base in leaves for v in expand_leaf(raw,name,base)]
for raw,name,base in leaves:
 if not name or not raw.get('source'):continue
 variants=[(name,raw)]
 for name,o in variants:
  speed=o.get('speed',30);speeds={};walk=speed if isinstance(speed,(int,float)) else speed.get('walk',30)
  if isinstance(walk,dict):walk=walk.get('number',30)
  if isinstance(speed,dict):
   for k,v in speed.items():
    if k in ['climb','swim','burrow']:speeds[k]=walk if v is True else v.get('number',walk) if isinstance(v,dict) else v
  text=json.dumps(o.get('entries',[])).lower()
  lineage=base in ['Dhampir','Hexblood','Reborn']
  flight=bool(isinstance(speed,dict) and speed.get('fly')) or bool(re.search(r'flying speed|fly speed|\{@spell fly\b',text))
  if lineage:flight=False
  if o.get('_revelation'):flight=o['_revelation']=='Radiant Soul'
  changeling='changeling' in name.lower()
  npcOnly='NPC Race' in (o.get('traitTags') or [])
  entry=ref(o,name);entry.update(baseName=base,size=o.get('size',['M']),speed=int(walk),speeds=speeds,abilityBonusesMode='alternatives',abilityBonuses=facts(o.get('ability') or [{'choose':{'weighted':{'from':ABILITIES,'weights':[2,1]}}},{'choose':{'from':ABILITIES,'count':3,'amount':1}}]),**basic_grants(o),darkvision=o.get('darkvision',0),resistances=[r for r in (o.get('resist') or []) if isinstance(r,str)],traits=feature_names(o.get('entries'),o['source'],o.get('page')),flightGranted=flight,changeling=changeling,eligible=not flight and not changeling)
  if o.get('lineage')=='VRGR' and not o.get('languageProficiencies'):entry['languages']=['Common'];entry['languageChoices']=1
  if 'Other' in entry['languages']:
   language={'Gith':'Gith','Kalashtar':'Quori','Kor':'Kor Silent Speech','Human':'Keldon','Human (Ixalan)':'Itzocan'}.get(base,base.split(' (')[0])
   entry['languages']=sorted(set([v for v in entry['languages'] if v!='Other']+[language]))
   if base=='Human (Ixalan)':entry['languages']=['Common'];entry['languageChoices']=1;entry['languageOptions']=[{'languages':['Common'],'languageChoices':1}]+[{'languages':['Common',v],'languageChoices':1,'optionalSettingRule':True} for v in ['Itzocan','Coalition Pidgin','Vampire']]
  if base=='Verdan':entry['size']=['S'];entry['sizeByLevel']={'1':'S','5':'M'}
  if o.get('feats'):entry['grantedFeatCount']=max((x.get('any',0) for x in o['feats']),default=0)
  if o.get('additionalSpells'):entry['additionalSpells']=facts(o['additionalSpells'])
  if o.get('weaponProficiencies'):entry['weaponProficiencies']=grants(o['weaponProficiencies'],'tools')[0]
  if lineage:entry['retainedFlightForbidden']=True;entry['ancestralLegacyChoices']=['two-skills','non-flying-movement-only']
  if o.get('_revelation'):entry['revelation']=o['_revelation'];entry['traits']=[t for t in entry['traits'] if t['name']!='Celestial Revelation']+[feature({'name':o['_revelation'],'source':o['source'],'page':o.get('page')},3)]
  if base=='Tortle':entry['naturalArmor']={'baseAC':17,'dexterity':False}
  if base=='Lizardfolk':entry['naturalArmor']={'baseAC':13,'dexterity':True}
  if base=='Loxodon':entry['naturalArmor']={'baseAC':12,'ability':'con'}
  if base=='Warforged':entry['acBonus']=1
  if 'Dwarf — Hill'==name:entry['hpPerLevel']=1
  if base=='Custom Lineage':entry['grantedFeatCount']=1
  if 'Mark of Finding' in name and o['source']=='ERLW':entry['abilityBonuses']=[{'wis':2,'con':1}];entry.pop('grantedFeatCount',None)
  if base=='Githyanki' and o['source']=='MPMM':entry['skillChoices']=[];entry['toolChoices']=[];entry['restTraining']={'skills':1,'weaponTools':1}
  if npcOnly:entry['eligible']=False;entry['npcOnly']=True
  if entry['eligible']:species.append(entry)
  else:entry['exclusionReason']='NPC-only template; not a published player-species option.' if npcOnly else 'Species option grants a flying speed.' if flight else 'Changelings excluded by owner ruling.';excluded.append(entry)

classes=[];subclasses=[];optional=[]
classIDs=['artificer','barbarian','bard','cleric','druid','fighter','monk','paladin','ranger','rogue','sorcerer','warlock','wizard'];sublevel={'artificer':3,'barbarian':3,'bard':3,'cleric':1,'druid':2,'fighter':3,'monk':3,'paladin':3,'ranger':3,'rogue':3,'sorcerer':1,'warlock':1,'wizard':2}
for classId in classIDs:
 data=read(f'data-class-class-{classId}.json');want='TCE' if classId=='artificer' else 'PHB';c=next(x for x in data['class'] if x['source']==want and x.get('edition')!='one');entry=ref(c);entry['id']=classId
 sp=c.get('startingProficiencies',{});_,skillChoices=grants(sp.get('skills'),'skills');tools,toolChoices=grants(sp.get('toolProficiencies'),'tools')
 progression={'1/2':'half','full':'full','pact':'pact','artificer':'artificer'}.get(c.get('casterProgression'),'none');mode='book' if classId=='wizard' else 'prepared' if c.get('preparedSpells') else 'known' if c.get('spellsKnownProgression') else 'none'
 casting={'progression':progression,'mode':mode,'cantrips':c.get('cantripProgression',[0]*20)}
 if c.get('spellcastingAbility'):casting['ability']=c['spellcastingAbility']
 if c.get('spellsKnownProgression'):casting['known']=c['spellsKnownProgression']
 if c.get('preparedSpells'):casting['preparedFormula']=c['preparedSpells']
 feats=[]
 for f in c.get('classFeatures',[]):
  r=f.get('classFeature') if isinstance(f,dict) else f
  if not isinstance(r,str):continue
  parts=r.split('|');level=int(parts[3]);featureSource=parts[4] if len(parts)>4 and parts[4] else c['source'];rawFeature=next((v for v in data.get('classFeature',[]) if v['name']==parts[0] and v.get('source')==featureSource and v.get('level')==level),{});feat=feature({'name':parts[0],'source':featureSource,'page':rawFeature.get('page',c.get('page'))},level)
  if rawFeature.get('isClassFeatureVariant') or isinstance(f,dict) and f.get('isClassFeatureVariant'):feat['isClassFeatureVariant']=True;feat['optional']=True
  feats.append(feat)
 entry.update(hitDie=c['hd']['faces'],saves=c.get('proficiency',[]),skillChoices=skillChoices[0] if skillChoices else {'count':0,'from':[]},armorProficiencies=[plain(v) for v in sp.get('armor',[]) if isinstance(v,str)],weaponProficiencies=[plain(v) for v in sp.get('weapons',[]) if isinstance(v,str)],toolProficiencies=tools,toolChoices=toolChoices,subclassLevel=sublevel[classId],spellcasting=casting,features=feats,asiLevels=([4,6,8,12,14,16,19] if classId=='fighter' else [4,8,10,12,16,19] if classId=='rogue' else [4,8,12,16,19]),multiclassPrerequisites=facts(c.get('multiclassing',{}).get('requirements',{})),startingEquipmentRules=facts(c.get('startingEquipment',{}).get('defaultData',[])),optionProgression=facts(c.get('optionalfeatureProgression',[])))
 gold=c.get('startingEquipment',{}).get('goldAlternative','');match=re.search(r'(\d+)d(\d+)(?:[^\d]+(10))?',gold)
 if match:entry['startingWealth']={'dice':int(match[1]),'sides':int(match[2]),'multiplierGp':10 if match[3] else 1}
 entry['progressionTables']=[{'labels':[plain(v) for v in t.get('colLabels',[])],'rows':facts(t.get('rows',[]))} for t in c.get('classTableGroups',[]) if t.get('rows')]
 classes.append(entry)
 for s in data['subclass']:
  if not allowed(s) or s.get('classSource') not in ['PHB','TCE','ERLW']:continue
  e=ref(s,idprefix=classId);e['classId']=classId;e['features']=[];e['optionProgression']=facts(s.get('optionalfeatureProgression',[]))
  for f in s.get('subclassFeatures',[]):
   parts=f.split('|');level=int(parts[5]);featureSource=parts[6] if len(parts)>6 and parts[6] else s['source'];rawFeature=next((v for v in data.get('subclassFeature',[]) if v['name']==parts[0] and v.get('source')==featureSource and v.get('level')==level and v.get('subclassShortName')==s.get('shortName')),{});feat=feature({'name':parts[0],'source':featureSource,'page':rawFeature.get('page',s.get('page'))},level)
   if rawFeature.get('isClassFeatureVariant'):feat['isClassFeatureVariant']=True;feat['optional']=True
   e['features'].append(feat)
  # Optional replacement features are not always listed in subclassFeatures.
  for variant in data.get('subclassFeature',[]):
   if variant.get('isClassFeatureVariant') and variant.get('subclassShortName')==s.get('shortName') and variant.get('subclassSource')==s['source'] and allowed(variant):
    f=feature(variant,variant['level']);f.update(optional=True,isClassFeatureVariant=True)
    if not any(x['id']==f['id'] and x['level']==f['level'] for x in e['features']):e['features'].append(f)
  if s.get('additionalSpells'):e['additionalSpells']=facts(s['additionalSpells'])
  if s.get('spellcastingAbility'):e['spellcasting']={'ability':s['spellcastingAbility'],'progression':'third' if s.get('casterProgression')=='1/3' else s.get('casterProgression','none'),'mode':'known','cantrips':s.get('cantripProgression',[0]*20),'known':s.get('spellsKnownProgression',[0]*20)}
  if 'Draconic' in s['name']:e['hpPerLevel']=1;e['naturalArmor']={'baseAC':13,'dexterity':True}
  subclasses.append(e)

backgrounds=[];rawBackgrounds=[]
for b in resolve_copies(read('backgrounds.json')['background']):
 if b.get('name')=='House Agent' and b.get('source')=='ERLW':
  for house,index in [('Cannith',0),('Deneith',1),('Ghallanda',2),('Jorasco',3),('Kundarak',4),('Lyrandar',5),('Medani',6),('Orien',1),('Phiarlan',7),('Sivis',8),('Tharashk',9),('Thuranni',10),('Vadalis',11)]:
   variant=copy.deepcopy(b);variant['name']='House Agent — '+house;variant['toolProficiencies']=[b['toolProficiencies'][index]];rawBackgrounds.append(variant)
 else:rawBackgrounds.append(b)
for b in rawBackgrounds:
 if not allowed(b):continue
 e=ref(b);e.update(basic_grants(b));e['features']=feature_names(b.get('entries'),b['source'],b.get('page'));e['startingGold']=0;e['startingEquipmentRules']=facts(b.get('startingEquipment',[]));e['featRules']=facts(b.get('feats',[]));e['featRulesMode']='alternatives'
 def values(x):
  if isinstance(x,dict):
   return x.get('containsValue',0)+sum(values(v) for k,v in x.items() if k!='containsValue')
  if isinstance(x,list):return sum(values(v) for v in x)
  return 0
 e['startingGold']=values(b.get('startingEquipment',[]))/100
 if b.get('additionalSpells'):e['additionalSpells']=facts(b['additionalSpells'])
 if b['name']=='Custom Background':e['customProficiencyCount']=2;e['toolAndLanguageChoices']={'count':2,'tools':TOOLS,'languages':LANGUAGES};e['languageChoices']=0
 if b['name']=='Clan Crafter':e['languageChoices']=0;e['duplicateLanguageChoice']=True
 backgrounds.append(e)
feats=[]
for f in read('feats.json')['feat']:
 if not allowed(f):continue
 e=ref(f);e.update(basic_grants(f));e.update(prerequisites=facts(f.get('prerequisite',[])),abilityBonusesMode='alternatives',abilityBonuses=facts(f.get('ability',[])),features=feature_names(f.get('entries'),f['source'],f.get('page')),repeatable=bool(f.get('repeatable',False)))
 if any('other' in p or 'otherSummary' in p for p in f.get('prerequisite',[])):e['unresolvedPrerequisites']=True
 if f.get('additionalSpells'):e['additionalSpells']=facts(f['additionalSpells'])
 feats.append(e)
for f in read('data-optionalfeatures.json')['optionalfeature']:
 if not allowed(f):continue
 e=ref(f);e.update(featureTypes=f.get('featureType',[]),prerequisites=facts(f.get('prerequisite',[])),referenceOnly=True)
 if f.get('additionalSpells'):e['additionalSpells']=facts(f['additionalSpells'])
 if any('other' in p or 'otherSummary' in p for p in f.get('prerequisite',[])):e['unresolvedPrerequisites']=True
 optional.append(e)

equipment=[]
rawItems=read('items.json')
itemRows=read('items-base.json')['baseitem']+[i for i in rawItems['item'] if i.get('rarity')=='none']+[i for i in rawItems['itemGroup'] if i.get('rarity')=='none']
for i in resolve_copies(itemRows):
 if not allowed(i):continue
 e=ref(i);ty=str(i.get('type','')).split('|')[0];category='weapon' if ty in ['M','R'] else 'armor' if ty in ['LA','MA','HA','S'] else 'equipment'
 e.update(category=category,costCp=i.get('value'),weight=i.get('weight',0),properties=[str(p).split('|')[0] for p in i.get('property',[])])
 if category=='weapon':
  e.update(damageDice=i.get('dmg1','1'),damageType=i.get('dmgType','B'),weaponCategory=i.get('weaponCategory','simple'))
  if i.get('dmg2'):e['versatileDice']=i['dmg2']
  if i.get('range'):
   pieces=str(i['range']).split('/');e['rangeNormal']=int(pieces[0]);e['rangeLong']=int(pieces[-1])
 if category=='armor':e.update(armorCategory={'LA':'light','MA':'medium','HA':'heavy','S':'shield'}[ty],baseAC=i.get('ac',10),dexCap=2 if ty=='MA' else 0 if ty in ['HA','S'] else 99,strengthRequirement=i.get('strength',0),stealthDisadvantage=bool(i.get('stealth')))
 if i.get('packContents'):e['packContents']=facts(i['packContents'])
 if i.get('items'):e['groupItems']=facts(i['items']);e['selectableGroup']=True
 if i.get('focus'):e['focusClasses']=[slug(x) for x in i['focus']]
 if i.get('scfType'):e['focusType']=i['scfType']
 if i.get('age') or i.get('firearm') or any(x in e['properties'] for x in ['AF','BF','RLD']):e['campaignRestricted']=True;e['restriction']='Optional firearm/technology rules require explicit campaign selection.'
 equipment.append(e)
for owner in species+feats:
 for choice in owner.get('weaponChoices',[]):
  filter_=choice.pop('fromFilter',None)
  if filter_:
   types=filter_.split('|')[0];simpleAllowed='simple' in types or 'mundane weapon' in types
   choice['from']=sorted(set(e['name'].lower() for e in equipment if e['category']=='weapon' and not e.get('campaignRestricted') and (simpleAllowed or e['weaponCategory']=='martial')))

lookup=read('data-generated-gendata-spell-source-lookup.json');spells=[]
for source,file in read('spells-index.json').items():
 if source not in ALLOW:continue
 for s in read(file)['spell']:
  if not allowed(s):continue
  e=ref(s);runtimeId=slug(s['name']);lv=s['level'];access=lookup.get(s['source'].lower(),{}).get(s['name'].lower(),{});cs=set()
  for category in ['class','classVariant']:
   for src,values in access.get(category,{}).items():
    if src in ALLOW:
     for cn in values:
      if slug(cn) in classIDs:cs.add(slug(cn))
  duration=s.get('duration',[{}])[0];d=duration.get('duration',{});durationText=f'{d.get("amount","")} {d.get("type",duration.get("type","special"))}'.strip();distance=s.get('range',{}).get('distance',{});rangeText=f'{distance.get("amount","")} {distance.get("type","special")}'.strip();t=s.get('time',[{}])[0];time=f'{t.get("number",1)} {t.get("unit","action")}'
  comps=s.get('components',{});e.update(runtimeId=runtimeId,level=lv,school=s.get('school',''),classes=sorted(cs),castingTime=time,range=rangeText,duration=durationText,concentration=bool(duration.get('concentration')),ritual=bool(s.get('meta',{}).get('ritual')),components=[k.upper() for k in comps if k in ['v','s','m'] and comps[k]],sourceReferenceOnly=True,mechanics={k:facts(s[k]) for k in ['damageInflict','conditionInflict','savingThrow','spellAttack','scalingLevelDice','areaTags','miscTags'] if k in s})
  if isinstance(comps.get('m'),dict):e['materialCostCp']=comps['m'].get('cost',0);e['materialConsumed']=bool(comps['m'].get('consume'))
  banned=json.loads((ROOT/'content/rules.json').read_text())['bannedSpells'];e['eligible']=runtimeId not in banned
  if not e['eligible']:e['exclusionReason']='Unavailable under the selected world spell rules.'
  spells.append(e)

# Source-qualified duplicate aliases may exist in the research corpus; do not
# invent multiple selections for identical publication identities.
def unique(rows):
 out={}
 for row in rows:
  if row['id'] in out and row!=out[row['id']]:warnings.append('Duplicate identity normalized: '+row['id'])
  out[row['id']]=row
 return sorted(out.values(),key=lambda x:(x['name'].lower(),x['source']))
sets={name:unique(rows) for name,rows in [('classes',classes),('subclasses',subclasses),('species',species),('backgrounds',backgrounds),('feats',feats),('spells',spells),('equipment',equipment),('optionalFeatures',optional)]}
fragment=json.loads((ROOT/'scripts/character-class-choices.fragment.json').read_text())
replaced=set(fragment.get('replaceOptionalFeatureIds',[]))|{o['id'] for o in fragment['optionalFeatures']};sets['optionalFeatures']=unique([o for o in sets['optionalFeatures'] if o['id'] not in replaced]+fragment['optionalFeatures'])
for o in fragment['optionalFeatures']:used.add(o['source'])
rawHashes={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in IN.glob('*') if f.suffix in ['.json','.js']}
catalogue={'schemaVersion':1,'id':'solo-dnd-world-character-options-2014','version':'0.2.0','edition':'2014','policy':{'excludeFlightSpecies':True,'excludeChangelings':True,'bannedSpellIds':json.loads((ROOT/'content/rules.json').read_text())['bannedSpells'],'excluded':unique(excluded),'ruling':'New-campaign character creation: all selected 2014-era species except options granting a flying speed and changelings. Earlier species restrictions do not apply to this creator; Valenthia records unchanged.'},'sources':[{'id':s,'name':titles.get(s,s),'edition':'2014','published':dates.get(s),'license':'Factual selection metadata and original interface summaries only; no sourcebook prose or redistribution license granted.'} for s in sorted(used)],'abilities':ABILITIES,'skills':[{'id':k,'name':k.replace('-',' ').title(),'ability':v} for k,v in SKILL_AB.items()],'languages':LANGUAGES,'tools':TOOLS,**sets,'coverage':{'scope':'Published 2014-era first-party rulebooks, settings, adventures and selected Wizards digital supplements. Source versions retained; 2024/UA/third-party rules excluded.','sources':sorted(used),'excludedSources':sorted(excludedSources),'counts':{k:len(v) for k,v in sets.items()},'limits':['Full sourcebook prose and artwork are not included.','Selection completeness is distinct from runtime automation; reference-only feature effects remain explicitly identified.','Source-specific prerequisite prose without a structural rule is held for review, not silently accepted.','No current Valenthia history or special permissions are imported.'],'warnings':sorted(set(warnings))},'provenance':{'repositoryRevisionObserved':'01b77a4f43acd1de2822250d1046f1a4d83334ec','researchInput':'Owner-selected 5etools mirror factual metadata; raw inputs stay outside this repository.','inputSHA256':rawHashes,'transform':'Names, source/page identity, numerical grants, prerequisite predicates, and structured option relations only; entry/fluff/default display text discarded.','officialPrimaryReferences':['https://www.dndbeyond.com/sources/dnd/basic-rules-2014','https://www.dndbeyond.com/species','https://media.wizards.com/2015/downloads/dnd/EE_PlayersCompanion.pdf','https://www.dndbeyond.com/srd']}}
catalogue['classChoices']=fragment['classChoices'];catalogue['coverage']['counts']['classChoices']=len(fragment['classChoices'])
catalogue['provenance']['classChoiceFragmentSHA256']=hashlib.sha256((ROOT/'scripts/character-class-choices.fragment.json').read_bytes()).hexdigest()
output=ROOT/'content/character-options.json';payload=(json.dumps(catalogue,ensure_ascii=False,separators=(',',':'))+'\n').encode();output.write_bytes(payload)
manifest={'schemaVersion':1,'id':catalogue['id'],'version':catalogue['version'],'edition':'2014','file':output.name,'sha256':hashlib.sha256(payload).hexdigest(),'bytes':len(payload)}
(ROOT/'content/character-options.manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps({'bytes':len(payload),'counts':catalogue['coverage']['counts'],'excludedSpecies':len(excluded),'warnings':catalogue['coverage']['warnings']},indent=2))
