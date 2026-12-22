import {loadCharacterCatalog} from '../../src/character-catalog.mjs';
import {previewCharacter,compileCharacter} from '../../src/character-creator.mjs';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {SRD_DIGEST} from '../../src/srd-2014.mjs';
export const catalog=loadCharacterCatalog();
const archive=readFileSync(new URL('../../content/2014-reference.json.gz',import.meta.url));
assert.equal(createHash('sha256').update(archive).digest('hex'),SRD_DIGEST);
export const rules=JSON.parse(gunzipSync(archive)).tables;
export const plan=JSON.parse(readFileSync(new URL('../../docs/action-coverage/Plan.html',import.meta.url),'utf8').split('id="planData">')[1].split('</script>')[0]);
assert.equal(plan.catalog,catalog.sha256);assert.equal(plan.srd,SRD_DIGEST);
export const rows=key=>plan.data.find(d=>d.title===key).rows;
export const classFor=name=>catalog.classes.find(c=>c.name===name||c.id===name);
export const classRow=(name,level,sub)=>{
 const c=classFor(name),options=catalog.subclasses.filter(x=>x.classId===c.id);
 const choice=options.find(s=>s.name===sub||s.id===sub)??(sub&&sub!=='Before subclass'?null:options.find(x=>x.source==='PHB')||options[0]);
 if(level>=c.subclassLevel)assert.ok(choice,'Invalid subclass '+sub);
 return {classId:c.id,level,...level>=c.subclassLevel?{subclassId:choice.id}:{}};
};
const skills=new Set(catalog.skills.map(x=>x.id));
const book=new Map(catalog.spells.map(x=>[x.id,x]));
export function chooseSpells(req,first=null){
 const priority=['mage-armor','magic-missile','shield','healing-word','cure-wounds','sleep','bless','fire-bolt','sacred-flame','eldritch-blast','ray-of-frost','light','minor-illusion'];
 const rank=x=>x.id===first?-1:priority.includes(x.runtimeId)?priority.indexOf(x.runtimeId):100;
 const schools=req.classId==='rogue'?['E','I']:['A','V'];
 const score=x=>req.schoolRestriction&&!schools.includes(x.school)?1:0;
 const pool=req.spellOptions.map(id=>book.get(id)).sort((a,b)=>Number(b.id===first)-Number(a.id===first)||score(a)-score(b)||a.level-b.level||rank(a)-rank(b));
 const options=[...new Map(pool.map(s=>[s.runtimeId,s])).values()];
 const cantrips=options.filter(s=>s.level===0&&!req.schoolRestriction?.fixedCantrips.includes(s.runtimeId));
 const spells=options.filter(s=>s.level>0);
 return Object.fromEntries(['cantrips','known','prepared','spellbook'].map(key=>[key,(key==='cantrips'?cantrips:spells).slice(0,req[key]).map(s=>s.id)]));
}
export function build(classes,{speciesId='human-phb',backgroundId='soldier-phb',picks={},feat,feats=feat?[feat]:[],focus=null}={}){
 const asi=[];
 for(const {classId,level}of classes)for(const at of classFor(classId).asiLevels.filter(n=>n<=level)){
  const ability=['con','dex','wis','str','int'][asi.length];
  const featId=feats[asi.length];
  asi.push({classId,level:at,...(featId?{kind:'feat',featId}:{kind:'ability',increases:{[ability]:2}})});
 }
 const choice={name:'Reed',speciesId,backgroundId,classes,abilityMethod:'manual',abilities:{str:13,dex:13,con:13,int:13,wis:13,cha:13},equipmentMethod:'package',equipment:[],choices:{},spells:{},asi};
 const species=catalog.species.find(x=>x.id===speciesId);
 if(species?.size?.length)choice.size=species.size[0];
 const priority=['pact-of-the-chain-phb','agonizing-blast-phb','eldritch-sight-phb','armor-of-shadows-phb','beast-speech-phb','alert-phb','defense-phb','archery-phb'];
 const prefer=id=>priority.includes(id)?priority.indexOf(id):-1+100;
 let preview;
 for(let i=0;i<12;i++){
  preview=previewCharacter(choice,catalog);
  if(!preview.issues.length)break;
  const groups=preview.requirements.groups;
  const taken=new Set(groups.filter(g=>g.type==='skill').flatMap(g=>g.selected||[]));
  const used=new Set(preview.character.skills.filter(s=>s.proficient&&!taken.has(s.id)).map(s=>s.id));
  const next={},expert=new Set(),enemies=new Set(),styles=new Set();
  for(const g of groups){
   let ids=g.options.map(x=>x.id).sort((a,b)=>prefer(a)-prefer(b));
   if(g.type==='skill')ids=ids.filter(id=>!used.has(id));
   if(g.type==='expertise')ids=ids.filter(id=>!expert.has(id)&&(!skills.has(id)||used.has(id))&&
     !(classes.some(x=>x.subclassId==='rogue-scout-xge')&&['nature','survival'].includes(id)));
   if(/^class:ranger:favored-enemy-\d/.test(g.id))ids=ids.filter(id=>!enemies.has(id));
   if(g.id.endsWith(':fighting-style'))ids=ids.filter(id=>!styles.has(id));
   const prev=(choice.choices[g.id]||[]).filter(id=>ids.includes(id));
   const pick=picks[g.id]??[...new Set([...(g.requiredIds||[]),...prev,...ids])].slice(0,g.optional||g.exact===false?0:g.count);
   if(pick.length)next[g.id]=pick;
   if(g.type==='skill')pick.forEach(id=>used.add(id));
   if(g.type==='expertise')pick.forEach(id=>expert.add(id));
   if(/^class:ranger:favored-enemy-\d/.test(g.id))pick.forEach(id=>enemies.add(id));
   if(g.id.endsWith(':fighting-style'))pick.forEach(id=>styles.add(id));
  }
  const spells=Object.fromEntries(preview.requirements.classes.map(req=>[req.classId,chooseSpells(req,focus)]));
  if(JSON.stringify([next,spells])===JSON.stringify([choice.choices,choice.spells]))break;
  choice.choices=next;choice.spells=spells;
 }
 if(preview.issues.length)return {...preview,input:choice};
 return {...compileCharacter(choice,catalog),input:choice};
}
export function fixture(classes,options){
 const x=build(classes,options);
 if(x.issues.length)throw Error(x.issues.map(i=>i.path+' '+i.code+' '+i.message).join(' / ').slice(0,400));
 return x;
}
