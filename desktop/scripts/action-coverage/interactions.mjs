import {arena,hero,service,report} from './arena.mjs';
import {fixture,classRow,catalog} from './fixtures.mjs';
import {enemy,team} from './scene.mjs';
import {consumeBudget} from '../../src/combat-integrity.mjs';
import {prepareHide} from '../../src/combat-hide.mjs';
import {executeDMAdjudication} from '../../src/dm-adjudication.mjs';
import {CampaignStore} from '../../src/store.mjs';
import {GameService} from '../../src/game.mjs';
import {loadBundledContent} from '../../src/content.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
const run=report('interactions');
const product=axes=>axes.reduce((rows,values)=>rows.flatMap(row=>values.map(value=>[...row,value])),[[]]);
const matrix=async(name,axes,fn)=>{
 const trials=product(axes),done=new Set();
 for(const values of trials)await run.test([name,...values].join('.'),async()=>{
   const r=await fn(...values);done.add(JSON.stringify(values));return r;
 });
 // Independent projection over every pair in the declared dimensions.
 for(let i=0;i<axes.length;i++)for(let j=i+1;j<axes.length;j++)for(const a of axes[i])for(const b of axes[j]){
  const covered=[...done].some(line=>{const values=JSON.parse(line);return isDeepStrictEqual(values[i],a)&&isDeepStrictEqual(values[j],b)});
  if(!covered)run.cases.push({id:name+'.pair.'+[i,a,j,b].join('.'),pass:false,message:'missing pair'});
 }
};
await matrix('observer',[['sight','blindsight','truesight','tremorsense'],['none','wall'],[5,10,15,40],['rogue','fighter'],['action','bonus']],(sense,screen,feet,cls,budget)=>{
 const ctx=arena(hero(cls,3)),s=ctx.state,t=s.world.actors[0];
 t.senses={passive_perception:10};if(sense!=='sight')t.senses[sense]='10 ft.';
 s.scene.markers[1].x=s.scene.markers[0].x+feet/5;
 const prepare=()=>prepareHide(service,ctx,'hero',budget,{actorId:'hero',targetId:t.id,screen:screen==='none'?'':'Stone wall'});
 const legal=screen==='wall'&&(sense==='sight'||feet>10)&&(budget==='action'||cls==='rogue');
 if(legal)assert.equal(prepare().dc,10);else assert.throws(prepare,{code:'INVALID_ADJUDICATION'});
 assert.equal(ctx.evidence.rolls.length,0);return {legal};
});
await matrix('turn',[['self','other'],['action','bonus','reaction'],['available','spent'],['none','self','other']],(turn,kind,left,pending)=>{
 const ctx=arena(hero('monk',5)),s=ctx.state,t=s.world.actors[0],c=s.combat,b=c.budgets.hero;
 c.index=turn==='self'?0:1;if(left==='spent')b[kind]=0;
 if(pending!=='none')c.pendingReaction={targetId:pending==='self'?'hero':t.id};
 const before=structuredClone(c);
 const act=()=>consumeBudget(s,'hero',kind,{resolvingReaction:true});
 const legal=left==='available'&&(turn==='self'||kind==='reaction')&&(pending==='none'||kind==='reaction'&&pending==='self');
 if(legal){act();assert.equal(b[kind],0);assert.throws(act)}
 else{assert.throws(act);assert.deepEqual(c,before)}
 return {legal};
});
await matrix('concentration',[[false,true],['fire','cold','psychic','force','slashing'],['immune','resist','normal','vulnerable'],[0,1,21,24],[1,20],[0,30]],(focused,type,defense,harm,face,temp)=>{
 const ctx=arena(hero('druid',8)),a=ctx.state.character;
 ctx.face=face;
 if(focused)a.concentration={id:'test',operationId:'cast'};
 if(defense!=='normal')a[{immune:'immunities',resist:'resistances',vulnerable:'vulnerabilities'}[defense]]=[type];
 a.hp.temp=temp;
 const hp=a.hp.current,amount=Math.floor(harm*({immune:0,resist:0.5,normal:1,vulnerable:2}[defense]));
 const left=Math.max(0,hp-Math.max(0,amount-temp));
 const check=focused&&amount>0&&left>0,dc=Math.max(10,Math.floor(amount/2));
 const res=service.damage(ctx,'hit',a,harm,type);
 assert.equal(a.hp.current,left);assert.equal(res.damage,amount);assert.equal(a.hp.temp,Math.max(0,temp-amount));
 assert.equal(ctx.evidence.rolls.length,Number(check));
 if(check)assert.equal(res.concentration.dc,dc);
 assert.equal(!!a.concentration,focused&&left>0&&(!check||face+a.saves.find(x=>x.id==='con').modifier>=dc));
});
await matrix('witness',[[0,1,2],['public','private'],['direct','relay'],['same','distinct']],async(n,who,source,names)=>{
 const h=hero('fighter',4),ctx=arena(h,[enemy('Scout','yard'),enemy('Guard','yard',1)]),s=ctx.state;
 s.party=team(h,n,'yard');s.combat=null;
 const [speaker,listener]=s.world.actors;
 if(names==='same')listener.name=speaker.name;
 const statement=(source==='direct'?'I saw':'I heard about')+' the blue flare.';
 const audienceIds=[listener.id,...(who==='public'?['hero']:[]),...s.party.slice(0,1).map(x=>x.id)];
 await executeDMAdjudication(service,ctx,'record_fiction',{operationId:'flare',basis:'Only the named listeners are within earshot.',sourceRefs:[],eventJson:JSON.stringify({kind:'dialogue',speakerId:speaker.id,statement,audienceIds})});
 assert.equal(listener.knowledge.at(-1).speakerId,speaker.id);
 assert.equal(listener.knowledge.at(-1).certainty,'reported');
 assert.equal(JSON.stringify(s.known).includes(statement),who==='public');
 if(n)assert.equal(s.party[0].knowledge.at(-1).text,statement);
 if(n===2)assert.equal(s.party[1].knowledge.length,0);
});
const caster=fixture([classRow('wizard',3),classRow('warlock',2)]).character;
await matrix('spell',[['magic-missile','mage-armor'],['pactMagic','spellSlots1','spellSlots2'],['available','empty','reaction','spent'],['normal','shielded']],(spellId,pool,block,defense)=>{
 const ctx=arena(caster,[enemy('Ogre','yard')]),s=ctx.state,a=s.character,c=s.combat;
 const resource=a.resources.find(x=>x.id===pool);
 const target=s.world.actors[0];
 if(defense==='shielded')target.effects.push({id:'shield'});
 if(block==='empty')resource.current=0;
 if(block==='reaction')c.pendingReaction={targetId:a.id};
 if(block==='spent')c.budgets.hero.action=0;
 const before=structuredClone(s);
 const level=pool==='spellSlots2'?2:1;
 const run=()=>{
  ctx.request.command={kind:'action',actionId:'cast',spellId,targetId:spellId==='magic-missile'?target.id:a.id,options:{slotLevel:level,slotResourceId:pool,castingClassId:'wizard'}};
  return service.perform(ctx,{operationId:'cast',actionId:'cast',spellId});
 };
 if(block==='available'){
  const result=run();
  if(spellId==='magic-missile')assert.equal(result.rolls.length,defense==='shielded'?0:level+2);
  assert.equal(resource.current,resource.max-1);
  for(const r of a.resources)if(r.id!==pool)assert.equal(r.current,before.character.resources.find(x=>x.id===r.id).current);
 }else{assert.throws(run);assert.deepEqual(s,before);assert.equal(ctx.evidence.rolls.length,0)}
});
const content=loadBundledContent();
await matrix('restore',[[['wizard','warlock'],['warlock','wizard'],['ranger','paladin'],['paladin','ranger']],[1,2,3],['before','receipt','commit']],async(pair,l,point)=>{
 const root=mkdtempSync(join(tmpdir(),'sdnd-retry-'));
 let db=new CampaignStore(join(root,'save'));const destination=new CampaignStore(join(root,'restored'));
 try{
  const game=new GameService({store:db,characterCatalog:catalog,content});
  const {input}=fixture([classRow(pair[0],l),classRow(pair[1],1)]);
  const {id}=game.createCampaign({name:'Two classes',characterChoices:input,delegateDice:true});
  const before=db.load(id),requestId=randomUUID(),expectedRevision=0;
  const request={requestId,input:'Check the gate.',expectedRevision};
  db.beginRequest(id,request);let calls=0;
  const once=()=>db.receipt(id,requestId,'inspect',{actor:'hero',dc:12},()=>{calls++;return {source:'fixture',faces:[5],total:8,success:false}});
  const commit=()=>db.commit(id,{requestId,expectedRevision,state:{...before,revision:1,pendingDecision:'The gate stays locked. What next?'},assistant:'The gate stays locked.',evidence:{synthetic:true,rolls:[once()]}});
  if(point!=='before')once();
  if(point==='commit')commit();
  db.close();db=new CampaignStore(join(root,'save'));
  if(point==='commit')assert.equal(db.load(id).revision,1);else assert.equal(db.load(id).revision,0);
  commit();assert.equal(calls,1);assert.equal(db.history(id,4).length,2);
  const p=join(root,'export.sdndsave');db.exportCampaign(id,p);
  const restored=destination.importCampaign(p),s=destination.load(restored.id);
  assert.notEqual(s.id,id);assert.deepEqual(s.character,before.character);
  assert.equal(s.pendingDecision,db.load(id).pendingDecision);assert.equal(s.revision,1);
  assert.equal(destination.history(s.id,2).at(-1).content,'The gate stays locked.');
 }finally{db.close();destination.close();rmSync(root,{recursive:true,force:true})}
});
for(const field of ['identity','modifier','range','debit'])await run.test('mutation.'+field,()=>{
 const h=hero('fighter',3),ctx=arena(h);
 const shot=()=>service.attackRoll(ctx,'strike',ctx.state.character,ctx.state.world.actors[0],h.attacks.find(x=>x.id==='unarmed'),{player:true});
 const r=shot(),expected=12+h.proficiencyBonus+Math.floor((h.abilities.str-10)/2);
 const verify=()=>{assert.equal(r.actorId,h.id);assert.equal(r.total,expected);assert.equal(r.spec.range,5);assert.equal(ctx.state.combat.budgets.hero.action,1)};
 verify();
 if(field==='identity')r.actorId='other';if(field==='modifier')r.total++;if(field==='range')r.spec.range++;if(field==='debit')ctx.state.combat.budgets.hero.action--;
 assert.throws(verify,{code:'ERR_ASSERTION'});
});
run.finish();
