import {conditionName,consumeBudget,incapacitated,requireBudget,turnExpiry} from './combat-integrity.mjs';

const need=(yes,reason)=>{if(!yes)throw Object.assign(Error(reason),{code:'UNSUPPORTED_ACTION'});};
const physical=new Set(['slashing','piercing','bludgeoning']);
export const rage=a=>a?.effects?.find(e=>e.id==='barbarian-rage'&&e.localRage===1);
const active=a=>a&&a.hp?.current>0&&!a.dead&&!a.conditions?.some(c=>conditionName(c)==='unconscious');
export function clearRage(a){
  if(rage(a))a.effects=a.effects.filter(e=>e!==rage(a));
}
export function rageResists(a,type){
  return !!(rage(a)&&active(a)&&physical.has(type));
}
export function rageDamage(a){
  return rage(a)?.bonus??0;
}
export function endRageTurn(s,actorId){
  const a=s.party.find(x=>x.id===actorId),r=rage(a);
  if(!r)return;
  if(!active(a)||(!r.extended&&!r.engaged))clearRage(a);
  else r.engaged=false;
}
export function markRage(a){
  const r=rage(a);
  if(r)r.engaged=true;
}

// Duration is measured from this turn, not a global minute boundary. Outside
// combat the clock takes over. No permanent edits to a resistance or attack list.
export function duration(s,minutes){
  return {expiresAt:s.clock.day*1440+s.clock.minute+minutes,
    untilRound:s.combat.round+minutes*10,encounter:s.combat.encounterId,localDuration:true};
}
export function keepTimedEffect(s,e,now){
  return e.localDuration&&s.combat&&e.encounter===s.combat.encounterId&&
    e.untilRound>=s.combat.round&&now===e.expiresAt;
}
export function expireTimedEffects(s,a){
  if(a.effects?.some(e=>e.localDuration))a.effects=a.effects.filter(e=>!(e.localDuration&&
    !e.concentrationOwner&&e.encounter===s.combat.encounterId&&s.combat.round>=e.untilRound));
  if(!active(a))clearRage(a);
  else if(rage(a)?.guard)rage(a).guard=false;
}

const choices=/^(reckless-)?(rage|beast)-(claws|bite|tail)(\+guard)?$/;
export const beastAction=action=>choices.test(action)||action==='end-rage'||action==='rage';
export function rageGuide(s,bound){
  const a=s.party.find(x=>bound(s,x));
  const other=s.party.find(x=>x.recruitId&&x.classLevels?.barbarian);
  const r=rage(a);
  return (a?' Fenar’s verified Beast attacks use npc_turn rage-claws, rage-bite or rage-tail (one bonus action enters a ten-minute Rage and the action attacks one foe). A null target activates only and leaves her turn open. With Rage already active use beast-claws, beast-bite or beast-tail in the chosen form. Prefix reckless- to choose Reckless Attack. Claws gives three attacks, Bite two with below-half healing once, Tail two at 10 ft. Append +guard to a tail attack to reserve a d8 reaction against a preventable hit within 10 ft. Shift uses a separate bonus action. No simultaneous Rage and Shift activation. Current form '+(r?.form||'none')+', uses '+a.resources.find(x=>x.id==='rage')?.current+'.':'')+
    (other?' Recruited barbarian '+other.id+' can use rage with null target to activate basic Rage before a weapon attack.':'');
}

function activate(s,a,form,extended){
  const pool=a.resources?.find(x=>x.id==='rage'&&x.origin?.classId==='barbarian');
  const level=a.classLevels?.barbarian;
  need(!rage(a)&&!a.effects.some(e=>/\b(rage|frenzy)\b/i.test(e.name||e.id))&&
    !a.concentration&&Number.isInteger(level)&&level>=1&&level<=20&&
    pool&&Number.isInteger(pool.current)&&pool.current>0&&pool.current<=pool.max&&
    /^long(?: rest)?$/i.test(pool.recovery)&&(!extended||pool.max===4)&&
    !a.inventory.some(i=>i.equipped&&(i.heavyArmor||i.armorType==='heavy'||/^(?:ring mail|chain mail|splint|plate)$/i.test(i.name))),
    'Check the Rage pool, armor, concentration and current form before entering Rage.');
  const bonus=level<9?2:level<16?3:4;
  consumeBudget(s,a.id,'bonus');
  pool.current--;
  a.effects.push({id:'barbarian-rage',name:'Rage',localRage:1,form,extended,bonus,engaged:false,
    ...duration(s,extended?10:1),description:'Strength melee damage +'+bonus+
      '. Advantage on Strength checks and saves. Resist bludgeoning, piercing and slashing. No spellcasting or concentration.'});
  return pool.current;
}

export function beastTurn(service,ctx,args,h){
  const {state:s}=ctx,{operationId:id,actorId,action,basis,targetId}=args;
  const c=s.combat,a=s.party.find(x=>x.id===actorId),b=c.budgets[actorId];
  need(a&&a.id!==s.character.id&&a.hp?.current>0&&!a.defeated&&!incapacitated(a)&&
    c.allyIds?.includes(a.id)&&b,'Choose the active companion.');
  const result={actorId,action,basis,targetId};
  if(action==='end-rage'){
    need(rage(a)&&targetId==null,'Use end-rage only on this actor’s active local Rage.');
    consumeBudget(s,a.id,'bonus');clearRage(a);result.ended=true;
  }else if(action==='rage'){
    need(!s.sourceImport&&a.recruitId&&a.features?.some(x=>x.name==='Rage')&&
      !a.features.some(x=>x.name==='Persistent Rage')&&!a.conditions.some(x=>['charmed','frightened'].includes(conditionName(x))),
      'Use the full tools for this Rage variant.');
    need(targetId==null,'Basic Rage has no target.');
    result.remaining=activate(s,a,null,false);
  }else{
    const [,reckless,kind,form,guard]=choices.exec(action),start=kind==='rage';
    need(h.bound(s,a)&&s.rules.id==='valenthia-2014-homebrew'&&
      a.sourceCharacterExceptions?.rules?.some(x=>x.id==='fenar-rage'&&x.anchor==='D246-FENAR-RAGE-RECOVERY-REMOVED-001')&&
      a.sourceStatuses?.['Raging?']==='No'&&a.sourceStatuses?.['Beast form']==='None'&&
      (start?!rage(a):rage(a)?.form===form)&&(!guard||form==='tail')&&
      !a.effects.some(e=>/\b(bless|bane|haste|slow|frenzy)\b/i.test(e.name||e.id)),
      'Verify the active campaign, chosen Beast form, duration and other modifiers.');
    const gear=h.loadout(a),weapon=gear[form];
    need(weapon&&a.inventory.every(i=>!i.equipped||i===gear.axe||
      ['source-item-fenar-breastplate','source-item-fenar-insignia-of-claws'].includes(i.id)),
      'Verify the natural weapon, free hands, breastplate and equipped Insignia.');
    const stow=form==='claws'&&!!gear.axe?.equipped;
    need(!stow||!b.interactionUsed,'No free interaction remains to stow the greataxe.');
    const target=targetId&&h.actorById(s,targetId);
    const reach=form==='tail'?10:5;
    if(targetId!=null){
      requireBudget(s,a.id,'action');
      need(target&&c.hostileIds?.includes(targetId)&&c.order.some(o=>o.id===targetId)&&h.knownActor(s,targetId)&&
        h.opposedActors(s,a.id,targetId)&&target.hp?.current>0&&target.hp.current<=target.hp.max&&!target.dead&&!target.defeated&&
        !target.effects?.some(e=>/sanctuary|blur|mirror image/i.test(e.name||e.id)),
        'Choose a visible, active opponent with known defenses.');
      h.distance(service,s,a,target,reach);
      h.checkDefense(target,[weapon.damage.type]);
      need(!reckless||(!a.effects.some(e=>e.reckless)&&!b.attacksRemaining&&
        (b.bonus===1||b.startedRage)),'Reckless Attack is chosen on the first attack.');
    }else need(start&&!reckless,'An attack requires a target.');
    if(start){
      result.remaining=activate(s,a,form,true);
      b.startedRage=true;
    }
    const r=rage(a);
    if(guard)r.guard=true;
    result.form=form;result.guard=!!r.guard;
    if(target){
      if(stow){gear.axe.equipped=false;b.interactionUsed=true;result.stowed=true;}
      if(reckless)a.effects.push({id:'reckless-attack-exposure',name:'Reckless Attack',reckless:true,
        ...turnExpiry(s,{actorId,until:'start-of-next-turn'}),description:'Attacks against this actor have advantage until their next turn.'});
      const attack={...weapon,range:reach,reach,damage:{...weapon.damage,modifier:weapon.damage.modifier+r.bonus}};
      consumeBudget(s,a.id,'action');markRage(a);
      result.strikes=[];result.reckless=!!reckless;
      for(let n=1;n<=(form==='claws'?3:2)&&!target.defeated&&target.hp.current>0;n++){
        const key=id+':beast:'+n,scoped={...ctx,openDMOperationId:key};
        const roll=service.attackRoll(scoped,key,a,target,attack);
        const strike=service.applyAttack(scoped,key,roll);
        result.strikes.push({attackId:attack.id,...strike});
        if(form==='bite'&&strike.damage>0&&!b.biteHealed&&a.hp.current*2<a.hp.max){
          b.biteHealed=true;result.healing=Math.min(a.proficiencyBonus,a.hp.max-a.hp.current);
          a.hp.current+=result.healing;
        }
      }
      result.defeated=target.hp.current===0||!!target.defeated;
    }
  }
  if(!result.strikes)result.stop=true;
  ctx.evidence.outcomes.push(structuredClone(result));
  if(!result.stop){service.nextTurn(s,ctx);service.maybeEndCombat(s,ctx);}
  return {...result,nextActorId:s.combat?.order[s.combat.index]?.id??null};
}

// The DM must opt in to this reaction when choosing Tail. Never decide
// whether to spend the player's reaction, or reroll an attack that already hit.
export function tailGuard(service,ctx,id,actor,target,hit,feet){
  const s=ctx.state,r=rage(target);
  if(!hit.hit||hit.face===20||r?.form!=='tail'||!r.guard||feet>10||hit.total-hit.ac>=8||
    !(s.combat?.budgets[target.id]?.reaction>0)||incapacitated(target)||actor.visible===false||
    actor.conditions.some(x=>conditionName(x)==='invisible')||target.conditions.some(x=>conditionName(x)==='blinded')||
    !s.scene.markers.some(m=>m.id===actor.id&&m.visible!==false))return;
  consumeBudget(s,target.id,'reaction');
  const roll=service.draw(ctx,id,'tail-guard',{actorId:target.id,sides:8});
  hit.ac+=roll.total;
  if(hit.total<hit.ac){hit.hit=false;hit.critical=false;}
  hit.tailGuard=roll;
  ctx.evidence.outcomes.push({action:'tail-guard',actorId:target.id,targetId:actor.id,roll,ac:hit.ac,prevented:!hit.hit});
}
