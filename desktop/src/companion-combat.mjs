import {beastAction,beastTurn,rage,rageDamage,markRage,rageGuide} from './rage.mjs';
import {conditionName,consumeBudget,incapacitated,requireBudget,turnExpiry} from './combat-integrity.mjs';
import {attack as resolveAttack} from './mechanics-v5.mjs';
import {exhaustion} from './travel-exposure.mjs';

const need=(ok,message)=>{if(!ok)throw Object.assign(new Error(message),{code:'UNSUPPORTED_ACTION'});};
const sheet='42a7da19168c0721ea0965912a269bff5b10663165520f718b2675b7cf442a85';
const inventory='6f32f62b4c98f922cfecf435f8b87aee9a876d2d95d09f1dcf800de47f5a4892';
const gift='68009df40ba97bcfa2a76b25732069ef39c78867f60b2da8a7a5fd7ddcaeeb81';
const pinned=(row,sha)=>row?.sourceReferences?.some(r=>r.sha256===sha);
const shiftId='longtooth-shift';
const activeShift=a=>a.effects.find(e=>e.id===shiftId);
const recklessId='reckless-attack-exposure';
const exposure=a=>a.effects.some(e=>e.id===recklessId&&e.reckless===true);
const shiftPool=a=>a.resources.find(r=>r.id==='shift'&&r.origin?.kind==='species'&&r.origin.speciesId===a.speciesId&&r.max===3);
const rendId='source-fenar-double-claw-rend-greataxe';
const fangId='source-fenar-longtooth-fangs';

// Imported attacks marked reference-only need a bound owner and the exact
// equipment behind their numbers. A matching display name is insufficient.
function bound(s,a){
  const original=s.liveState?.actors?.[a.id];
  return s.sourceImport?.mode==='independent-local'&&s.rules.edition==='2014'&&
    a.id==='fenar'&&a.sourceController==='dm'&&original?.controller==='dm'&&original.name===a.name&&
    a.speciesId==='shifter-longtooth-mpmm'&&a.classLevels?.barbarian===a.level&&a.level>=7&&
    a.abilities.str===20&&a.proficiencyBonus===2+Math.floor((a.level-1)/4)&&pinned(a,sheet);
}
function owned(a,id,sha){
  const item=a.inventory.find(i=>i.id===id);
  return item?.quantity===1&&item.available!==false&&!item.custodyUncertain&&!item.containerId&&
    (item.custody==='carried'||item.custody==='source-recorded'&&/^Fenar(?: \(|$)/.test(item.holder))&&pinned(item,sha)?item:null;
}
function loadout(a){
  const axe=owned(a,'source-item-fenar-greataxe-visually-double-claw-rend',inventory);
  const insignia=owned(a,'source-item-fenar-insignia-of-claws',gift);
  const verified=(id,bonus,sides,modifier,type)=>a.attacks.find(x=>x.id===id&&pinned(x,sheet)&&
    x.attackBonus===bonus+a.proficiencyBonus-3&&x.damage?.count===1&&x.damage.sides===sides&&x.damage.modifier===modifier&&
    x.damage.type===type&&x.range===5&&x.reach===5&&x.ranged===false&&!x.onHit&&!x.critical&&!x.crit);
  const natural=(form,sides,type)=>insignia?.equipped&&verified('source-fenar-beast-'+form,9,sides,6,type);
  return {axe,claws:natural('claws',6,'slashing'),bite:natural('bite',8,'piercing'),tail:natural('tail',8,'piercing'),rend:axe&&verified(rendId,8,12,5,'slashing'),
    fangs:insignia?.equipped&&verified(fangId,9,6,6,'piercing')};
}
export function companionTactics(s,fast=false){
  if(!s.party.length)return '';
  const a=s.party.find(x=>bound(s,x));
  const options=['If an ally is bound by a spider’s Web use npc_turn burst-web (DC 12 Strength check, targetId null). A recruit can instead cut-web:<equipped slashing attack ID>. Web escape spends the action and leaves the same actor up for movement or a bonus action. Inspect the result, then finish with an attack if available or npc_turn wait. Never preselect dependent steps.'];
  if(a&&a.hp.current>0&&!a.defeated){
    const {rend,fangs}=loadout(a);
    options.push('Use these verified npc_turn actions for '+a.id+' instead of separate rolls, reads, equipment or effects. You choose tactics. No Rage or Beast powers in these shortcuts.');
    if(rend)options.push('rend draws Double-Claw Rend if necessary and makes up to two greataxe attacks at one adjacent opponent. cut-web (targetId null) attacks only her own binding until freed, leaving unused attacks for rend. Prefix reckless- to choose Reckless Attack on the first attack, including reckless-cut-web and reckless-rend. Exposure lasts to her next turn.');
    if(fangs)options.push('shift-fangs spends Shift and one bonus action with a fang attack at an adjacent opponent. Use fangs if shifted. '+(rend?'Append +shift-fangs or +fangs to rend for a follow-up only if the target survives. ':'')+'An attack against an opponent ends her turn. Use shift alone with targetId null to shift without biting, then continue her turn. For movement choose the safe route separately, respecting silk, hazards and opportunity attacks.');
  }
  const guide=' '+options.join(' ');
  return fast?guide.replace('No Rage or Beast powers in these shortcuts.','')+rageGuide(s,bound):guide;
}

const plan=/^(reckless-)?(cut-web|rend(?:\+(?:shift-fangs|fangs))?|shift-fangs|fangs|shift)$/;
export const companionAction=action=>action==='burst-web'||/^cut-web:.+$/.test(action)||plan.test(action);
export function recklessAdvantage(actor,target,attack){
  return exposure(target)||exposure(actor)&&([rendId,fangId].includes(attack.id)||/^source-fenar-beast-(bite|claws|tail)$/.test(attack.id));
}

function binding(s,a,helpers){
  const webs=a.effects.filter(e=>e.id==='spider-web-'+e.sourceActorId&&e.name==='Webbing');
  const restraints=a.conditions.filter(c=>conditionName(c)==='restrained');
  const web=webs[0];
  need(restraints.length===1&&restraints[0]==='restrained'&&webs.length===1&&
    helpers.spider(s,helpers.actorById(s,web.sourceActorId))&&
    (web.hp===undefined||Number.isInteger(web.hp)&&web.hp>0&&web.hp<=5),
    'Verify the binding and resolve any overlapping restraint first.');
  return web;
}

function escape(service,ctx,key,a,web,attack,count,reckless){
  const s=ctx.state,actorId=a.id,budget=s.combat.budgets[actorId];
  const strikes=[];
  let check,hp=web.hp??5;
  consumeBudget(s,actorId,'action');
  if(!attack){
    const modifier=Math.floor((a.abilities.str-10)/2);
    const impaired=exhaustion(a)>=1||a.conditions.some(c=>['poisoned','frightened'].includes(conditionName(c)));
    const mode=impaired?'disadvantage':'normal';
    check=service.draw(ctx,key,'check-burst-web',{actorId,ability:'str',sides:20,count:impaired?2:1,mode,modifier,dc:12});
    if(check.success)hp=0;
  }else{
    // Restrained imposes disadvantage on every attack until this web breaks.
    const mode=reckless?'normal':'disadvantage';
    const {modifier,sides,count:dice,flat:base,critical:crit}=service.attackSpec(attack);
    const flat=base+rageDamage(a);
    for(let i=0;i<count&&hp;i++){
      const id=key+':web:'+(i+1),scoped={...ctx,openDMOperationId:id};
      const roll=service.draw(scoped,id,'web-attack',{actorId,sides:20,count:reckless?1:2,mode,modifier});
      const {hit,critical,total}=resolveAttack({faces:roll.faces,mode,modifier,ac:10,cover:0,crit});
      const damageRoll=hit?service.draw(scoped,id,'web-damage',{actorId,sides,count:critical?dice*2:dice,modifier:flat}):null;
      const damage=Math.max(0,damageRoll?.total??0);
      hp=Math.max(0,hp-damage);
      strikes.push({attack:roll,ac:10,total,hit,critical,damageRoll,damage,webHP:hp});
    }
    budget.attacksRemaining=count-strikes.length;
  }
  if(!hp){
    a.effects=a.effects.filter(e=>e!==web);
    a.conditions=a.conditions.filter(c=>c!=='restrained');
  }else if(hp!==5)web.hp=hp;
  return {freed:!hp,webHP:hp,...(check?{check}:{strikes}),attacksRemaining:budget.attacksRemaining||0,
    bonusRemaining:budget.bonus,stop:true};
}

function activate(s,a,pool){
  const expiresAt=s.clock.day*1440+s.clock.minute+1;
  pool.current--;
  a.hp.temp=Math.max(a.hp.temp||0,2*a.proficiencyBonus);
  a.effects.push({id:shiftId,name:'Longtooth Shifting',expiresAt,shiftUntilRound:s.combat.round+10,
    shiftEncounter:s.combat.encounterId,description:'Shifted for one minute. A fang attack is available once per bonus action.'});
  return {activated:true,remaining:pool.current,tempHP:a.hp.temp,expiresAt};
}

// Track the actual ten rounds even when the campaign minute boundary lands
// mid-effect. Outside this fight, regular elapsed-time expiry takes over.
export function keepShift(s,e,now){
  return e.id===shiftId&&e.shiftEncounter&&s.combat?.encounterId===e.shiftEncounter&&
    s.combat.round<e.shiftUntilRound&&e.expiresAt===now;
}
export function expireShift(s,a){
  if(!a.effects?.some(e=>e.shiftUntilRound))return;
  a.effects=a.effects.filter(e=>!(e.id===shiftId&&e.shiftEncounter===s.combat.encounterId&&
    e.shiftUntilRound<=s.combat.round));
}

export function companionTurn(service,ctx,args,h){
  if(ctx.fastCombat&&beastAction(args.action))return beastTurn(service,ctx,args,{...h,bound,loadout});
  const {state:s}=ctx,{actorId,targetId,operationId:key,action,basis}=args;
  const c=s.combat,a=s.party.find(a=>a.id===actorId);
  need(a&&a.id!==s.character.id&&c.allyIds?.includes(actorId)&&!a.defeated&&!incapacitated(a)&&
    h.knownActor(s,actorId)&&!a.effects.some(e=>!(ctx.fastCombat&&e===rage(a))&&/\b(rage|bless|bane|haste|slow|beast form)\b/i.test(e.name||e.id))&&
    !a.castingBlockedByArmor,'Use the full tools for this actor or special modifier.');
  const b=c.budgets[actorId],match=plan.exec(action);
  const reckless=!!match?.[1],cut=action.includes('cut-web'),burst=action==='burst-web';
  const special=!!match,move=match?.[2]||'';
  const rend=move.startsWith('rend'),bite=move.endsWith('fangs'),shift=move.includes('shift');
  const web=cut||burst?binding(s,a,h):null;
  const target=targetId&&h.actorById(s,targetId);
  if(special)need(bound(s,a)&&a.sourceStatuses?.['Raging?']==='No'&&a.sourceStatuses?.['Beast form']==='None'&&
    !a.effects.some(e=>/reckless/i.test(e.name||e.id)&&!e.reckless),
    'Check the active sheet, rage and form before using this attack.');
  const gear=special?loadout(a):{};
  const continuing=rend&&b.action===0&&b.attacksRemaining===1&&b.webRend===true;
  if(web||rend&&!continuing)requireBudget(s,actorId,'action');
  if(bite||shift)requireBudget(s,actorId,'bonus');
  if(burst)need(Number.isInteger(a.abilities?.str)&&a.abilities.str>=1&&a.abilities.str<=30,
    'Verify the actual Strength score first.');
  if(reckless)need(!continuing&&!exposure(a)&&b.action===1&&b.bonus===1&&action!=='reckless-shift',
    'Choose Reckless Attack only on the first attack of this turn.');
  let axe,count=0,draw=false;
  if((cut||rend)&&special){
    need(gear.rend&&a.inventory.every(i=>!i.equipped||i===gear.axe||
      ['source-item-fenar-breastplate','source-item-fenar-insignia-of-claws'].includes(i.id)),
      'Check the two-handed greataxe and available hands.');
    axe=gear.rend;count=continuing?1:2;draw=!gear.axe.equipped;
    need(!draw||!b.interactionUsed&&!continuing,'No free draw remains this turn.');
  }else if(cut){
    const id=action.slice('cut-web:'.length);
    const weapon=h.weaponPlan(service,s,a,(a.attackCount>1?'extra-attack:':'weapon:')+id,h);
    axe=weapon.attack;count=weapon.count;
    need(!weapon.ammo&&!axe.ranged&&axe.damage.type==='slashing'&&Number.isInteger(axe.attackBonus??axe.modifier??axe.bonus),
      'Use an equipped slashing melee weapon to cut this web.');
  }
  const pool=shift&&shiftPool(a);
  if(shift)need(pool&&Number.isInteger(pool.current)&&pool.current>0&&pool.current<=pool.max&&
    !activeShift(a)&&a.sourceStatuses?.['Shifted?']==='No','Check remaining Shift uses and current form.');
  if(bite)need(gear.fangs&&(shift||activeShift(a)?.expiresAt!=null),'Verify the Insignia and an active Shift.');
  if(rend||bite){
    need(target&&h.opposedActors(s,actorId,targetId)&&c.hostileIds?.includes(targetId)&&
      c.order.some(o=>o.id===targetId)&&h.knownActor(s,targetId)&&!target.dead&&!target.defeated&&
      target.hp?.current>0&&target.hp.current<=target.hp.max&&!service.shieldAvailable(s,target)&&
      !target.effects?.some(e=>/mirror image|blur|sanctuary/i.test(e.name||e.id)),
      'Choose a disclosed opponent with verified defenses and no unresolved reaction.');
    h.distance(service,s,a,target,5);
    h.checkDefense(target,[...(rend?['slashing']:[]),...(bite?['piercing']:[])]);
  }else need(targetId==null,'Use a null target for your own Web or Shift.');
  if(reckless)a.effects.push({id:recklessId,name:'Reckless Attack',reckless:true,
    ...turnExpiry(s,{actorId,until:'start-of-next-turn'}),description:'Attacks against this actor have advantage until their next turn.'});
  if(draw){gear.axe.equipped=true;b.interactionUsed=true;}
  const result={actorId,action,targetId,basis,reckless:exposure(a),drewWeapon:draw};
  if(web){
    if(axe&&special)b.webRend=true;
    if(axe&&!special)b.webWeapon=axe.id;
    Object.assign(result,escape(service,ctx,key,a,web,axe,count,exposure(a)));
  }else{
    const strikes=[];
    const strike=(attack,i)=>{
      const id=key+':strike:'+i,scoped={...ctx,openDMOperationId:id};
      if(rage(a)){markRage(a);attack={...attack,damage:{...attack.damage,modifier:attack.damage.modifier+rageDamage(a)}};}
      const roll=service.attackRoll(scoped,id,a,target,attack);
      strikes.push({attackId:attack.id,...service.applyAttack(scoped,id,roll)});
    };
    if(rend){
      if(!continuing)consumeBudget(s,actorId,'action');
      b.attacksRemaining=0;
      for(let i=1;i<=count&&target.hp.current>0&&!target.defeated;i++)strike(axe,i);
    }
    if((bite||shift)&&(!target||target.hp.current>0&&!target.defeated)){
      consumeBudget(s,actorId,'bonus');
      if(shift)result.shift=activate(s,a,pool);
      if(bite)strike(gear.fangs,'fangs');
    }
    if(target){result.strikes=strikes;result.defeated=!!target.defeated||target.hp.current===0;}
    else result.stop=true;
  }
  ctx.evidence.outcomes.push(structuredClone(result));
  if(!result.stop){service.nextTurn(s,ctx);service.maybeEndCombat(s,ctx);}
  return {...result,nextActorId:s.combat?.order[s.combat.index]?.id??null};
}
