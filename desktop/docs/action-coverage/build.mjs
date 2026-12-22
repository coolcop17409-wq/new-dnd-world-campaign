// Planning inventory only. No user profile, save store, DM provider or network.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {loadCharacterCatalog} from '../../src/character-catalog.mjs';
import {SRD_DIGEST} from '../../src/srd-2014.mjs';

const url=p=>new URL(p,import.meta.url);
const read=p=>readFileSync(url(p),'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n');
const cat=loadCharacterCatalog(), version=JSON.parse(read('../../package.json')).version;
const compressed=readFileSync(url('../../content/2014-reference.json.gz'));
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(compressed),SRD_DIGEST);
const tables=JSON.parse(gunzipSync(compressed)).tables;
const creatures=tables.monsters.rows;
const plan=read('README.md');
const planRows=plan.split('\n').filter(l=>l.startsWith('| ')).map(l=>l.slice(2,-2).split(' | '));
const cards=planRows.filter(r=>/^[CSE]\d\d$/.test(r[0]));
const pillars={C:'Combat',S:'Social',E:'Exploration'};
const classes=cat.classes, subs=x=>cat.subclasses.filter(s=>s.classId===x.id);
const at=(x,l)=>x.features.filter(f=>f.level===l).map(f=>f.name).join(' · ');
const byLevel=(x,l)=>x.features.filter(f=>f.level<=l).map(f=>f.name).join(' · ');
const cap=8;
const data=[];
function add(title,description,columns,rows,filters=[]){
 assert.ok(rows.length,title);
 assert.equal(new Set(rows.map(r=>r[0])).size,rows.length,title+' duplicate ID');
 assert.ok(rows.every(r=>r.length===columns.length&&r.every(v=>['number','string'].includes(typeof v))),title+' invalid row');
 data.push({title,description,columns,rows,filters});
}
assert.match(version,/^0\.7\.0-alpha\.(36|37)$/,'Reconcile the app version and release scope before refreshing this baseline');
assert.equal(cat.sha256,'1fbbdc1fa63e2b418a6afd0c782d33cbbb6302a4ba5bd707e252c01ab58440ba');
assert.equal(SRD_DIGEST,'658bea9549d66cfafe91142f7a6b8fa68a4f6448998beffc70ddeb04fb5e7f3b');
assert.deepEqual([classes.length,cat.subclasses.length,cards.length],[13,124,36]);
for(const p of Object.keys(pillars)) assert.equal(cards.filter(x=>x[0][0]===p).length,12);
const grid=[],shapes=[],features=[],splits=[],core=[],trios=[],match=[];
const ref=x=>x.source+(x.page?' p. '+x.page:'');
const checkpoints=planRows.filter(x=>/^[1-8]$/.test(x[0])&&x.length===2);
assert.equal(checkpoints.length,8);
for(const [ci,c] of classes.entries()){
 const anchors=planRows.find(r=>r.length===6&&r[0]===c.name);
 assert.equal(+anchors[1],subs(c).length);assert.equal(+anchors[2],c.subclassLevel);
 for(let lvl=1;lvl<=cap;lvl++){
  const id=c.id+'.L'+lvl;
  const opts=lvl<c.subclassLevel?[null]:subs(c);
  grid.push([id,c.name,lvl,opts.length,at(c,lvl)||'Recheck retained features and scaling',c.asiLevels.includes(lvl)?'Improvement or feat':'—',checkpoints[lvl-1][1],byLevel(c,lvl)]);
  for(const card of cards)core.push([id+'.'+card[0],c.name,lvl,pillars[card[0][0]],card[0],...card.slice(1)]);
  for(const [si,s] of opts.entries()){
   const key=(s?.id??c.id)+'.L'+lvl;
   const path=s?.name??'Before subclass';
   const signature=s?at(s,lvl):'';
   shapes.push([key,c.name,lvl,path,s?ref(s):ref(c),at(c,lvl)||'Retest',signature||'Retest',s?byLevel(s,lvl):'Reject early selection']);
   for(const [i,p] of Object.keys(pillars).entries()){
    const card=cards.filter(a=>a[0][0]===p)[(si+ci*3+lvl*5+i)%12];
    trios.push([key+'.'+p,c.name,lvl,path,pillars[p],card[0],anchors[i+3],signature||'Recheck all earned features',card[1]]);
   }
  }
 }
 for(const parent of [c,...subs(c)])for(const feat of parent.features.filter(f=>f.level<=cap)){
  features.push([[parent.id,feat.level,feat.id].join('.'),c.name,feat.level,parent===c?'Base':parent.name,feat.name,ref(feat),feat.referenceOnly?'Source review':'Verify grant','Split into actions, passives, upgrades, selectors or exclusions']);
 }
 for(const b of classes)if(b.id!==c.id)for(let a=1;a<cap;a++)for(let n=1;a+n<=cap;n++){
  splits.push([c.id+'.'+a+'.'+b.id+'.'+n,c.name,b.name,a+n,a,n,a>=c.subclassLevel?'Choose':'Locked',n>=b.subclassLevel?'Choose':'Locked',c.spellcasting.progression+' + '+b.spellcasting.progression]);
 }
}
assert.deepEqual([grid.length,shapes.length,core.length,trios.length,splits.length,features.length],[104,856,3744,2568,4368,466]);
assert.equal(features.filter(r=>r[3]==='Base').length,158);
assert.deepEqual(checkpoints.map((_,i)=>shapes.filter(r=>r[2]===i+1).length),[47,65,124,124,124,124,124,124]);
add('Level grid','Every base class at every level. Check scaling, slots, recovery and prior actions at levels without a new feature. Optional alternatives are candidates, never automatic grants.',['ID','Class','Level','Shapes','New source entries','ASI','Checkpoint','Base entries through level'],grid,[1,2]);
add('Subclass paths','One shared row before subclass choice. Verify the eligible features, split umbrella grants and compare direct builds with earned advancement.',['ID','Class','Level','Subclass','Source','Base entries now','Subclass entries now','Subclass entries through level'],shapes,[1,2,3]);
add('Core cases','Run each pair on a fresh fork. Choose one legal baseline path at each checkpoint. Essential powers need a separate owner test.',['ID','Class','Level','Pillar','Card','Start or request','Branch','Assertion'],core,[1,2,3,4]);
add('Three pillars','One anchor per sheet and pillar. Adapt the card to exercise an earned feature or its absence. Add every applicable signature action beyond this minimum.',['ID','Class','Level','Subclass','Pillar','Card','Class probe','Subclass checkpoint','Scene seed'],trios,[1,2,4,3]);
add('Feature register','These source rows require decomposition. Mark incidental grants, feature replacements and shared aliases explicitly. Use chapter 2 for required branches.',['ID','Class','Unlock','Owner','Entry','Source','Metadata','Next step'],features,[1,2,3]);
const spells=cat.spells.map(s=>{
 const access=s.eligible===false||cat.policy.bannedSpellIds.includes(s.runtimeId)?'Blocked by policy':s.level>4?'Audit exceptional access':!s.classes?.length?'Check special grant':'Check eligibility';
 return [s.id,s.name,s.level,access,s.classes?.join(', ')||'Check source',s.castingTime||'Review',s.range||'Review',s.components?.join(' ')||'Review',s.concentration?'Yes':'No',s.ritual?'Yes':'No',ref(s)];
});
assert.deepEqual([spells.length,spells.filter(r=>r[2]<=4).length,spells.filter(r=>r[3]==='Blocked by policy').length],[525,341,4]);
add('Spell register','Rank is spell level, not character level. Lists alone never grant access. Test each legal combination of source, level, casting mode, slot, targets and costs.',['ID','Spell','Rank','Access review','Listed classes','Casting time','Range','Components','Concentration','Ritual','Source'],spells,[2,3,8,9]);
const options=[];
for(const [key,label] of Object.entries({optionalFeatures:'Optional feature',classChoices:'Choice group',feats:'Feat',species:'Species',backgrounds:'Background',equipment:'Equipment',skills:'Skill',tools:'Tool',languages:'Language'})){
 for(const x of cat[key]){
  const item=typeof x==='string'?{name:x,id:x}:x;
  options.push([key+'.'+item.id,label,item.name,item.classId||item.ability||'Verify',item.subclassId||item.featureTypes?.join(', ')||'—',item.source?ref(item):'Catalogue',item.progression?JSON.stringify(item.progression):item.prerequisites?.length?'Check prerequisites':'Check access',item.additionalSpells?.length?'Review spells':'—']);
 }
}
for(const x of cat.policy.excluded)options.push(['excluded.'+x.id,'Excluded species',x.name,'Reject','—',ref(x),x.exclusionReason||'Review ban','—']);
add('Option register','Audit actual acquisition, use, conflict and removal. Inspect every grant, even if it originates outside the class list. The selection filter stays separate from the actor’s imported rights.',['ID','Group','Name','Class or ability','Variant or tags','Source','Check','Magic'],options,[1]);
add('Multiclass','Starting class appears first. Levels show allocations before subclass, choice or sequence expansion. Probe prerequisites with qualifying and near-miss stats.',['ID','First','Second','Total level','First levels','Second levels','First subclass','Second subclass','Base progressions'],splits,[1,2,3]);
const kinds={actions:'Action',reactions:'Reaction',special_abilities:'Trait',legendary_actions:'Legendary'};
const stat=[],moves=[],deep=[];
const cr=m=>({0.125:'1/8',0.25:'1/4',0.5:'1/2'}[m.challenge_rating]||String(m.challenge_rating));
const roster=planRows.slice(planRows.findIndex(r=>r[0]==='Creature'&&r[3]==='Combat probe')+2).slice(0,53);
assert.equal(roster.length,53);
const names=new Map(roster.map(r=>[r[0],r]));
for(const m of creatures){
 const row=names.get(m.name);
 const mode=row?'Deep':'Inventory';
 if(row){
  assert.equal(row[1].toLowerCase(),m.type.toLowerCase());
  assert.equal(row[2],cr(m));
  deep.push([m.index,...row,m.challenge_rating>8?'Stress only':'Check balance']);
  for(const c of classes)match.push([c.id+'.'+m.index,c.name,m.name,m.type,cr(m),m.challenge_rating>8?'Escape or stress':'Calibrate for party',row[3],row[4]]);
 }
 const counts=[];
 for(const [k,label] of Object.entries(kinds)){
  const entries=m[k]||[];
  counts.push(entries.length);
  for(const [i,x] of entries.entries()){
   const checks=label==='Reaction'?'Trigger, timing, owner, spent reaction and a second trigger':label==='Trait'?'Trigger and suppress. Check timing, visibility and cleanup. Expand any spells.':label==='Legendary'?'Legal window, cost, remaining pool, reset and incapacitation':x.name==='Multiattack'?'Legal sequence, each subattack, interrupted sequence and target loss':'Target, range, cost, defenses, outcome, repeat and recovery';
   moves.push([[m.index,k,i+1,x.name].join('/'),m.name,m.type,cr(m),mode,label,x.name,checks]);
  }
 }
 stat.push([m.index,m.name,m.type,cr(m),mode,m.size,...counts,Object.keys(m.speed).join(', '),Object.keys(m.senses).join(', ')]);
}
assert.deepEqual([stat.length,moves.length,deep.length,match.length,moves.filter(x=>x[4]==='Deep').length],[334,1503,53,689,232]);
assert.deepEqual(Object.values(kinds).map(k=>moves.filter(r=>r[5]===k).length),[841,12,551,99]);
assert.equal(new Set(stat.map(r=>r[2])).size,15);
assert.deepEqual(new Set(deep.map(r=>r[2].toLowerCase())),new Set(stat.map(r=>r[2].toLowerCase())));
add('Deep roster','Verify all listed moves for these creatures. Use different starting states for reaction windows, special senses, social alternatives and escapes.',['ID','Creature','Family','CR','Combat probe','Alternative or aftermath','Use'],deep,[2,3,6]);
add('Class matchups','Plan a suitable level, arena, objective and exit for each pairing. Each is a mechanics challenge with an alternative route, never an automatic solo duel.',['ID','Class','Creature','Family','CR','Use','Combat probe','Alternative or aftermath'],match,[1,3,5]);
add('Bestiary','Check the complete block and conditional defenses. The last columns identify movement and sense categories to verify.',['ID','Creature','Family','CR','Depth','Size','Actions','Reactions','Traits','Legendary','Movement','Senses'],stat,[2,4,5]);
add('Creature moves','One source entry per move or passive. Expand grouped attacks, creature spells, transformations, recharge and variants. Test both successful activation and a negative control.',['ID','Creature','Family','CR','Depth','Kind','Move or trait','Check'],moves,[4,5,2,1]);
const srd=tables.features.rows.filter(x=>x.level<=cap).map(x=>[x.index,x.class.index,x.level,x.name,x.subclass?.name||'Base or review']);
add('Rules cross-check','Reconcile the independent bundled SRD index with the class register. Names may differ, and the SRD does not cover every source. Never add these counts as separate actions without review.',['ID','Class','Level','Feature','Scope'],srd,[1,2]);
const checklist=[
 ['held-hide','Rogue 5 / Fighter 3','Combat','Saved Stealth','One verified die plus one attack and no optional rider','New Stealth, wrong observer, double debit, turn end'],
 ['no-purchase','Any','Social','Price requested','Price and terms only','Payment, ownership, agreement'],
 ['scout','Any','Exploration','Scout beyond contact','Only the scout knows until a report arrives','Party telepathy or invented map knowledge']
];
add('Case template','Export these sample outlines as a starting point. Fill the blank evidence fields before execution. Keep original attempts and actual results in a separate versioned file.',['ID','Build','Pillar','Trigger','Required','Forbidden'],checklist,[2]);
// Fixed blocks let every level contribute equally. No automatic encounter creation.
const schedule=[],uses=new Map(),available=deep.filter(r=>r[6]!=='Stress only');
const rating=r=>creatures.find(c=>c.index===r[0]).challenge_rating;
const categories=['Player action','Compound action','Handoff','Social','Exploration'];
const ceilings=[0.25,0.5,1,2,3,4,5,7];
for(let l=1;l<=cap;l++)for(const [ci,c]of classes.entries()){
 const choices=subs(c);
 for(const [k,task]of categories.entries()){
  const chosen=l<c.subclassLevel?null:choices[((l-c.subclassLevel)*5+k+ci)%choices.length];
  const group=k<3?'Combat':task;
  const idx=ci+13*(l-1);
  const party=l===1?0:(ci+l+k)%3;
  const start=(idx+k)%2?'Cold':'Warm';
  const age=(ci+Math.floor(l/2)+k)%2?'Long':'Fresh';
  let actor='—',probe;
  if(k<3){
   const target=available.filter(r=>rating(r)<=ceilings[l-1]).sort((a,b)=>
    (uses.get(a[0])||0)-(uses.get(b[0])||0)||rating(b)-rating(a))[0];
   actor=target[1];uses.set(target[0],(uses.get(target[0])||0)+1);
   probe=['One authorized attack or class action. Verify payment and result.',
     'A legal setup followed by a conditional action. Stop for an optional choice.',
     'Explicitly end the turn. Resolve independent actors to the next player decision.'][k];
  }else{
   const scene=cards.filter(r=>r[0][0]===task[0])[(idx+k)%12];
   probe=scene[0]+' · '+scene[1];
  }
  schedule.push(['sample.'+c.id+'.L'+l+'.'+(k+1),c.name,l,chosen?.name||'Before subclass',group,task,actor,party,start,age,probe]);
 }
}
assert.equal(schedule.length,520);
assert.equal(uses.size,51);
assert.deepEqual(categories.map(k=>schedule.filter(r=>r[5]===k).length),[104,104,104,104,104]);
for(const sub of cat.subclasses)assert.ok(schedule.some(r=>r[1]===classes.find(c=>c.id===sub.classId).name&&r[3]===sub.name),'Missing '+sub.id);
add('Signed-in schedule','Primary sample only. Use a signature mechanic for each subclass. Verify setup and companion eligibility before timing. Run the two boundary creatures separately.',['ID','Class','Level','Subclass','Pillar','Category','Creature','Recruits','Start','Save','Probe'],schedule,[1,2,4,5,6]);
// This is the frozen Alpha.36 planning baseline. The test runner records
// the actual candidate version separately in its index and scorecard.
const model={version:'0.7.0-alpha.36',catalog:cat.sha256,srd:SRD_DIGEST,data};
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const inline=s=>escape(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\x60(.+?)\x60/g,'<code>$1</code>');
const chunks=plan.split(/^## /m).slice(1);
assert.equal(chunks.length,11);
function render(chunk,i){
 const [title,...lines]=chunk.trim().split('\n');
 let html='<section id="p'+(i+1)+'"><h2>'+escape(title)+'</h2>';
 for(let n=0;n<lines.length;n++){
  const l=lines[n];
  if(!l)continue;
  if(l.startsWith('### ')){html+='<h3>'+inline(l.slice(4))+'</h3>';continue}
  if(l.startsWith('| ')){
   const parts=[],cells=line=>line.slice(2,-2).split(' | ');
   while(n<lines.length&&lines[n].startsWith('| '))parts.push(cells(lines[n++]));
   n--;
   const [head,rule,...rows]=parts;
   assert.ok(rule.every(x=>x==='---')&&parts.every(r=>r.length===head.length),title+' table structure');
   html+='<div class="scroll"><table><thead><tr>'+head.map(c=>'<th>'+inline(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+inline(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
   continue;
  }
  if(/^(?:- |\d+\. )/.test(l)){
   const ordered=/^\d/.test(l),tag=ordered?'ol':'ul',re=ordered?/^\d+\. /:/^- /;
   html+='<'+tag+'>';
   while(n<lines.length&&re.test(lines[n]))html+='<li>'+inline(lines[n++].replace(re,''))+'</li>';
   n--;html+='</'+tag+'>';continue;
  }
  html+='<p>'+inline(l)+'</p>';
 }
 return html+'</section>';
}
const nav=chunks.map((c,i)=>'<a href="#p'+(i+1)+'">'+escape(c.split('\n')[0].replace(' · ','  '))+'</a>').join('');
const result=read('template.html').replace('<!--NAV-->',()=>nav).replace('<!--PLAN-->',()=>chunks.map(render).join('\n')).replace('/*DATA*/',()=>JSON.stringify(model).replaceAll('<','\\u003c'));
if(process.argv.includes('--check')){
 assert.ok(read('Plan.html')===result,'Plan.html is out of date. Review the change and regenerate.');
}else writeFileSync(url('Plan.html'),result);
console.log(data.map(d=>d.title+' '+d.rows.length).join(' | '));
