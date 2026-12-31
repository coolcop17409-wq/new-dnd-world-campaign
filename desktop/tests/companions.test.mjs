import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {cast} from '../src/companion-cast.mjs';
import {personalStory} from '../src/companion-stories.mjs';
import {companionChoices} from '../src/companion-loadouts.mjs';
import {candidates,companionBuild,companionGuide,advancedCompanions,checkRoster} from '../src/companions.mjs';
import {compileCharacter} from '../src/character-creator.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {executeDMAdjudication} from '../src/dm-adjudication.mjs';
import {advance} from '../src/level-up.mjs';
const catalog=loadCharacterCatalog();
const hero=(level,role)=>compileCharacter(companionChoices(role,level,'Eve'),catalog).character;
function setup(t,region,role='rogue'){
 const dir=mkdtempSync(join(tmpdir(),'sdnd-cast-')),store=new CampaignStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const game=new GameService({store,content:loadBundledContent(),characterCatalog:catalog,conversationMode:'open'});
 const v=game.createCampaign({name:'Company',characterName:'Eve',characterChoices:companionChoices(role,1,'Eve'),firstAdventureId:region});
 const state=store.load(v.id);
 const request=store.beginRequest(v.id,{requestId:randomUUID(),expectedRevision:0,input:'Isolated test',command:{kind:'chat',conversationVersion:1}});
 const ctx={state,base:structuredClone(state),id:v.id,content:game.contentFor(state),modern:true,roster:true,openDM:true,request,
    evidence:{operations:[],outcomes:[],rolls:[],sources:[]}};
 const run=ev=>executeDMAdjudication(game,ctx,'record_fiction',{operationId:randomUUID(),eventJson:JSON.stringify(ev),basis:'Independent synthetic test.',sourceRefs:[]});
 return {ctx,run,game,store,dir};
}
const meet=p=>({kind:'meet_companion',recruitId:p.id});
const invite=(p,how='join')=>({kind:'dialogue',speakerId:'companion-'+p.id,statement:'Agreed.',audienceIds:['hero'],companion:how});
const levelUp=(s,level)=>{
 const role=s.character.classes[0].id;
 advance(s,{previous:hero(level-1,role),compiled:hero(level,role),summary:{level},choices:companionChoices(role,level,'Eve')},randomUUID(),{},catalog);
};
test('exactly nine regional companions, each with an independent voice and goal',()=>{
 assert.equal(cast.length,9);assert.equal(new Set(cast.map(p=>p.role)).size,9);
 for(const k of ['id','past','wants','line','friction','quiet','turn'])assert.equal(new Set(cast.map(p=>p[k])).size,9);
});
for(const p of cast)test(p.name+' has a valid 2014 build at every player level from 2 through 20',()=>{
 let actor={...companionBuild(p,1,catalog),recruitId:p.id};
 const s={party:[actor],world:{actors:[]},rules:{edition:'2014'}};
 const hp=actor.hp.current;
 actor.hp.current-=2;
 actor.inventory.push({id:'gift',name:'Keepsake',quantity:1});actor.currency.gp=7;
 for(let level=1;level<=19;level++){
   if(level>1)Object.assign(actor,advancedCompanions(s,level+1,catalog)[0].next);
   const compiled=companionBuild(p,level,catalog);
   assert.equal(actor.level,level);assert.equal(actor.classLevels[p.role],level);
   assert.equal(actor.hp.max,compiled.hp.max);assert.equal(actor.hp.max-actor.hp.current,2);
   assert.equal(actor.currency.gp,7);assert.equal(actor.inventory.at(-1).id,'gift');
   assert.deepEqual(actor.subclass,compiled.subclass);
   const at=catalog.classes.find(c=>c.id===p.role).subclassLevel;
   if(level>=at)assert.match(JSON.stringify(actor.subclass),new RegExp(p.path,'i'));
 }
 assert.ok(actor.hp.max>hp);
});
for(const region of ['orath','arden','namarra'])test(region+' gates meetings and limits travel to two consenting recruits across saves',async t=>{
 const {ctx,run,game,store,dir}=setup(t,region,region==='orath'?'ranger':'rogue');
 const home=cast.filter(p=>p.region===region);
 assert.deepEqual(candidates(ctx.state,ctx.content),[]);
 await assert.rejects(run(meet(home[0])),/eligible/);
 levelUp(ctx.state,2);
 assert.deepEqual(candidates(ctx.state,ctx.content),home);
 assert.ok(!JSON.stringify(game.view(ctx.id)).includes(home[0].name));
 await assert.rejects(run(meet(cast.find(p=>p.region!==region))),/eligible/);
 assert.ok(companionGuide(ctx,'I look for a companion.').includes(home[0].name));
 const newTurn=()=>{ctx.evidence.operations=[];ctx.request={...ctx.request,requestId:randomUUID()};};
 for(const p of home){
   newTurn();await run(meet(p));await assert.rejects(run(meet(p)),/eligible/);
 }
 assert.equal(ctx.state.party.length,0);
 game.authorizeDMOperation=async()=>{throw Error('No invitation')};
 await assert.rejects(run(invite(home[0])),/No invitation/);
 assert.equal(ctx.state.party.length,0);
 game.authorizeDMOperation=async()=>{};
 await run(invite(home[0]));await run(invite(home[1]));
 await assert.rejects(run(invite(home[2])),/two companions/);
 assert.equal(ctx.state.party.length,2);
 await run(invite(home[0],'leave'));
 await run(invite(home[2]));
 levelUp(ctx.state,3);
 assert.ok(ctx.state.party.every(a=>a.level===2));
 assert.equal(ctx.state.world.actors.find(a=>a.recruitId===home[0].id).level,2);
 await run(invite(home[1],'leave'));await run(invite(home[0]));
 assert.equal(ctx.state.party.length,2);
 const copy=structuredClone(ctx.state);copy.id=randomUUID();copy.lineageId=copy.id;
 store.create(copy);const view=game.view(copy.id);
 assert.equal(view.party.length,2);
 assert.ok(!JSON.stringify(view).includes(home[0].past));
 const file=join(dir,'independent.sdndsave');store.exportCampaign(copy.id,file);
 const restored=store.importCampaign(file,{validateState:s=>game.validateImport(s)});
 assert.deepEqual(store.load(restored.id).party,copy.party);
 assert.throws(()=>checkRoster({...copy,party:[{...copy.party[0],level:5}]},assert.ok));
});

for(const p of cast)test(p.role+' heroes cannot be introduced to '+p.name,async t=>{
 const {ctx,run}=setup(t,p.region,p.role);
 levelUp(ctx.state,2);
 const before=structuredClone(ctx.state);
 const others=cast.filter(x=>x.region===p.region&&x.id!==p.id);
 assert.deepEqual(candidates(ctx.state,ctx.content),others);
 const guide=companionGuide(ctx,'I ask for '+p.name+', the '+p.role);
 assert.ok(!guide.includes(p.name)&&!guide.includes(p.id));
 assert.ok(others.some(a=>guide.includes(a.name)));
 await assert.rejects(run(meet(p)),/class overlap/);
 assert.deepEqual(ctx.state,before);
 assert.deepEqual(ctx.evidence.operations,[]);
});
test('multiclass and legacy sheets exclude every matching first meeting without removing known actors',async t=>{
 const {ctx,run}=setup(t,'orath');
 levelUp(ctx.state,2);
 const s=ctx.state,hero=s.character;
 const [kit,sela,pip]=cast.filter(p=>p.region==='orath');
 hero.classLevels={wizard:1,rogue:1,bard:0};hero.classes=[{classId:'wizard',level:1},{id:'rogue',level:1}];
 hero.class='Wizard / Rogue';
 for(const field of ['classLevels','classes',null]){
   assert.deepEqual(candidates(s,ctx.content),[pip]);
   if(field)delete hero[field];
 }
 await assert.rejects(run(meet(kit)),/class overlap/);
 await assert.rejects(run(meet(sela)),/class overlap/);
 await run(meet(pip));
 hero.class='Wizard / Rogue / Bard';
 assert.deepEqual(candidates(s,ctx.content),[]);
 assert.ok(companionGuide(ctx,'Anyone else?').includes(pip.name));
 assert.ok(!companionGuide(ctx,'Anyone else?').includes('firstLook'));
});

for(const p of cast)test(p.name+' can bring a personal quest through the actual offer and authorization flow',async t=>{
 const {ctx,run,game,store}=setup(t,p.region,p.region==='orath'?'ranger':'rogue');
 levelUp(ctx.state,2);
 await run(meet(p));
 game.authorizeDMOperation=async()=>{};
 await run(invite(p));
 const story=personalStory(p.id),id='personal-'+p.id;
 const prompt=()=>companionGuide(ctx,p.name+', what now?');
 assert.ok(prompt().includes(story.ask));
 await run({kind:'quest',id,title:story.title,offererId:'companion-'+p.id,status:'offered',
   description:story.ask,terms:'Discuss one trip together. Each pays their own way.'});
 assert.ok(!prompt().includes(story.pressure));
 const accept={kind:'quest',id,status:'accepted',expectedStatus:'offered'};
 game.authorizeDMOperation=async()=>{throw Error('no approval')};
 await assert.rejects(run(accept),/no approval/);
 assert.equal(ctx.state.known.quests.find(q=>q.id===id).status,'offered');
 game.authorizeDMOperation=async()=>{};
 await run(accept);
 assert.ok(prompt().includes(story.choice));
 const copy=structuredClone(ctx.state);
 copy.id=copy.lineageId=randomUUID();
 store.create(copy);
 const shown=JSON.stringify(game.view(copy.id));
 for(const hidden of [p.turn,story.pressure,story.choice,story.bypass,story.aftermath])
   assert.ok(!shown.includes(hidden));
 await run({kind:'quest',id,status:'completed',expectedStatus:'accepted'});
 assert.ok(prompt().includes(story.aftermath)&&!prompt().includes(story.ask));
});
