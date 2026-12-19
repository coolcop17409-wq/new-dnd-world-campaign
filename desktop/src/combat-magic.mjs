import {conditionName,consumeBudget,incapacitated,turnExpiry} from './combat-integrity.mjs';
import {duration} from './rage.mjs';
import {savingThrow} from './travel-exposure.mjs';
const need=(v,message)=>{if(!v)throw Object.assign(Error(message),{code:'UNSUPPORTED_ACTION'});};
const roster=s=>[s.character,...s.party,...s.world.actors];
const find=(s,id)=>roster(s).find(x=>x.id===id);
const alive=a=>a?.hp?.current>0&&!a.dead&&!a.defeated;
const link=(s,e)=>find(s,e.concentrationOwner)?.concentration?.operationId===e.operationId;
const distance=(s,p,q)=>Math.max(Math.abs(p.x-q.x)*(s.scene.coordinateScale||s.scene.feetPerCell),
 Math.abs(p.y-q.y)*(s.scene.coordinateScale||s.scene.feetPerCell),Math.abs((p.z||0)-(q.z||0)));
const count=a=>1+Number(a.level>=5)+Number(a.level>=11)+Number(a.level>=17);
const mod=(a,k)=>a.saves?.find(r=>r.id===k)?.modifier;
export const areaSpells={
 'sacred-flame':{level:0,components:'VS',feet:60,save:'dex',type:'radiant'},
 'ray-of-frost':{level:0,components:'VS',feet:60,type:'cold'},
 'fireball':{level:3,components:'VSM',feet:150,save:'dex',type:'fire'},
 'shield-of-faith':{level:1,components:'VSM',feet:60,ally:true,focus:10,bonus:true},
 'bless':{level:1,components:'VSM',feet:30,ally:true,focus:1},
 'hold-person':{level:2,components:'VSM',feet:60,focus:1,save:'wis'},
 'spirit-guardians':{level:3,components:'VSM',feet:0,focus:10,ally:true,save:'wis'}
};
function checkVictim(t,k){
 need(alive(t)&&Number.isInteger(mod(t,k))&&!t.magicResistance&&!t.features?.some(x=>/magic resistance|legendary resistance|evasion/i.test(x.name)),
  'Resolve unknown saving throws or special defenses with the full rules.');
}
function save(service,ctx,id,t,ability,dc,purpose){
 return savingThrow(service,ctx,id,t,purpose+'-save',ability,dc,ability==='dex'&&t.conditions.some(x=>conditionName(x)==='restrained'));
}
function damageSpell(service,ctx,id,t,ability,dc,type,roll,half){
 const scoped={...ctx,openDMOperationId:id};
 const check=save(service,scoped,id,t,ability,dc,type);
 return {targetId:t.id,save:check,...service.damage(scoped,id,t,check.success?(half?Math.floor(roll.total/2):0):roll.total,type)};
}

// A targeting shortcut may never silently choose friendly fire, a protected
// creature, a replacement concentration spell or a player's reaction.
export function areaCast(service,ctx,args,h,data){
 const s=ctx.state,c=s.combat,{a,t,info,pool,key,level,dc,attackBonus,modifier}=data;
 const {operationId:id,action,basis}=args;
 const result={actorId:a.id,action,basis,targetId:t.id};
 const hostile=x=>h.opposedActors(s,a.id,x.id)&&c.hostileIds.includes(x.id);
 const allies=x=>c.allyIds.includes(x.id)||x===s.character;
 const members=c.order.map(o=>find(s,o.id)).filter(alive);
 need(s.scene.approximate===false&&(!info.focus||!a.concentration)&&
   (!info.save||Number.isInteger(dc)&&dc>=1&&dc<=40),'Check the map, save DC or existing concentration.');
 let targets=[t],kind=info.type;
 if(key==='fireball'){
   const center=service.position(s,t.id);
   need(!s.scene.solidAreas?.length&&!s.scene.blockedCells?.length,'Resolve blast spread around obstacles first.');
   targets=members.filter(x=>distance(s,center,service.position(s,x.id))<=20);
   need(targets.length&&targets.every(x=>hostile(x)&&h.knownActor(s,x.id)&&x.visible!==false&&
    !s.scene.cover?.[x.id]&&!x.effects?.some(e=>/absorb elements|evasion/i.test(e.name??e.id))),
    'Check allies, hidden creatures, cover and reactions in the area before casting.');
 }
 if(key==='spirit-guardians'){
   need(t===a&&members.every(x=>h.knownActor(s,x.id)&&x.visible!==false&&service.position(s,x.id).visible!==false),
    'Confirm the caster and every ally to exclude from the aura.');
   const alignment=String(a.alignment||'').toLowerCase();
   need(/\b(good|neutral|evil)\b/.test(alignment),'Confirm the caster alignment for Spirit Guardians.');
   kind=/evil/.test(alignment)?'necrotic':'radiant';
   targets=members.filter(hostile);
   for(const x of members.filter(allies))service.checkSpellTarget(s,a,x,{id:key,requiresSight:true});
 }
 if(key==='hold-person')need(/^humanoid\b/i.test(t.creatureType||t.type||'')&&!t.conditionImmunities?.includes('paralyzed')&&
   level===2,'Check a single humanoid, immunity and a base slot.');
 if(key==='ray-of-frost')need(Number.isInteger(attackBonus),'Verify the spell attack bonus.');
 if(info.save)for(const x of targets)checkVictim(x,info.save);
 if(kind)for(const x of targets)h.checkDefense(x,[kind]);
 if(info.focus)need(!t.effects.some(e=>e.id===key),'Resolve competing effects first.');
 consumeBudget(s,a.id,info.bonus?'bonus':'action');
 const b=c.budgets[a.id];
 if(info.bonus)b.bonusSpell=true;else b.actionSpellLevel=level;
 if(level)result.slotsRemaining=--pool.current;
 if(info.focus){
   const e={id:key,name:key,localMagic:1,operationId:id,concentrationOwner:a.id,level,dc:dc??null,...duration(s,info.focus)};
   if(key==='hold-person')result.save=save(service,ctx,id,t,'wis',dc,'hold-person');
   if(!result.save?.success){
     if(key==='spirit-guardians')Object.assign(e,{damageType:kind,excluded:members.filter(allies).map(x=>x.id)});
     if(key==='hold-person'){
       service.endConcentration(s,t);
       t.conditions.push({id:'paralyzed',name:'paralyzed',kind:'paralyzed',sourceEffectId:key,concentrationOwner:a.id,expiresAt:e.expiresAt});
     }
     t.effects.push(e);a.concentration={id:key,operationId:id};result.concentration=key;
     if(e.excluded)result.excluded=e.excluded;
   }
 }else if(key==='ray-of-frost'){
   const roll=service.attackRoll(ctx,id,a,t,{id:key,ranged:true,range:60,attackBonus,damage:{type:'cold',count:count(a),sides:8,modifier:0}});
   Object.assign(result,service.applyAttack(ctx,id,roll));
   if(roll.hit&&alive(t)){
     t.effects=t.effects.filter(e=>e.id!==key);
     t.effects.push({id:key,name:'Ray of Frost',localMagic:1,speedPenalty:10,...turnExpiry(s,{actorId:a.id,until:'start-of-next-turn'})});
   }
 }else{
   const fire=key==='fireball';
   const evocation=fire&&a.level>=10&&a.classLevels?.wizard>=10&&a.features?.some(x=>/empowered evocation/i.test(x.name));
   const roll=service.draw(ctx,id,key+'-damage',{actorId:a.id,sides:fire?6:8,count:fire?5+level:count(a),modifier:evocation?modifier:0});
   result.damageRoll=roll;result.targets=targets.map((x,i)=>damageSpell(service,ctx,id+':area:'+i,x,'dex',dc,kind,roll,fire));
 }
 result.defeated=!alive(t);
 ctx.evidence.outcomes.push(structuredClone(result));
 if(!info.bonus)service.nextTurn(s,ctx);else result.continueTurn=true;
 service.maybeEndCombat(s,ctx);
 return {...result,nextActorId:s.combat?.order[s.combat.index]?.id??null};
}

export function guarding(s,a,p){
 const rows=[];
 for(const owner of s.party){
   const e=owner.effects?.find(x=>x.localMagic&&x.id==='spirit-guardians');
   if(!e||e.excluded.includes(a.id)||!link(s,e)||!alive(owner))continue;
   const origin=s.scene.markers.find(x=>x.id===owner.id);
   if(origin&&p&&distance(s,p,origin)<=15)rows.push(e);
 }
 return rows;
}
export function auraDamage(service,ctx,a,p){
 const s=ctx.state,c=s.combat;
 for(const e of guarding(s,a,p)){
   if(!alive(a))break;
   const turn=[c.encounterId,c.round,c.index].join(':');
   e.triggered??={};
   if(e.triggered[a.id]===turn)continue;
   const id='aura:'+e.operationId+':'+turn+':'+a.id;
   checkVictim(a,'wis');
   const roll=service.draw({...ctx,openDMOperationId:id},id,'spirit-guardians',{actorId:e.concentrationOwner,sides:8,count:e.level});
   const event=damageSpell(service,ctx,id,a,'wis',e.dc,e.damageType,roll,true);
   e.triggered[a.id]=turn;
   ctx.evidence.outcomes.push({action:'spirit-guardians',actorId:e.concentrationOwner,damageRoll:roll,...event});
 }
}
export function turnMagic(service,ctx,a,phase){
 const s=ctx.state;
 if(phase==='start'){
   for(const t of roster(s))for(const e of t.effects||[]){
     if(e.localMagic&&e.concentrationOwner===a.id&&e.encounter===s.combat.encounterId&&e.untilRound<=s.combat.round&&link(s,e))service.endConcentration(s,a);
   }
   auraDamage(service,ctx,a,s.scene.markers.find(m=>m.id===a.id));
   return;
 }
 for(const e of a.effects||[]){
   if(e.localMagic&&e.id==='hold-person'&&link(s,e)){
     const id='repeat:'+e.operationId+':'+s.combat.round;
     const roll=save(service,{...ctx,openDMOperationId:id},id,a,'wis',e.dc,'hold-person');
     ctx.evidence.outcomes.push({action:'hold-person-save',targetId:a.id,save:roll});
     if(roll.success||!alive(a))service.endConcentration(s,find(s,e.concentrationOwner));
   }
 }
}

// The DM reserves Shield for a named recruit on this group of attacks only.
// Never spend player resources. If the defense cannot prevent this hit, hold it.
export function shieldReaction(service,ctx,t,hit){
 const s=ctx.state,b=s.combat?.budgets[t.id];
 if(!hit.hit||hit.face===20||hit.total>=hit.ac+5||!t.recruitId||t===s.character||!s.party.includes(t)||
    !b?.reaction||t.effects.some(e=>e.id==='shield')||incapacitated(t))return;
 const spell=t.spells.find(x=>x.id==='shield'&&x.level===1&&x.known!==false&&x.prepared!==false&&
    x.castingProfiles?.some(p=>p.prepared!==false&&!p.referenceOnly&&t.classLevels?.[p.classId]));
 const slot=t.resources.find(r=>r.id==='spellSlots1'&&r.current>0&&r.current<=r.max);
 if(!spell||!slot)return;
 try{service.checkComponents(s,t,{...spell,components:'VS'});}
 catch(e){if(!['INVALID_ACTION','UNSUPPORTED_ACTION','INVALID_ADJUDICATION'].includes(e.code))throw e;return;}
 consumeBudget(s,t.id,'reaction');slot.current--;
 t.effects.push({id:'shield',name:'Shield',...turnExpiry(s,{actorId:t.id,until:'start-of-next-turn'})});
 hit.ac+=5;hit.hit=false;hit.critical=false;
 ctx.evidence.outcomes.push({action:'shield',actorId:t.id,ac:hit.ac,slotsRemaining:slot.current});
}
