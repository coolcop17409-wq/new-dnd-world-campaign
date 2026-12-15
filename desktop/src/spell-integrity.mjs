import {lookup2014} from './srd-2014.mjs';
import {conditionName,incapacitated} from './combat-integrity.mjs';
import {isDeepStrictEqual} from 'node:util';

const need=(ok,message,code='INVALID_ACTION')=>{ if(!ok)throw Object.assign(new Error(message),{code}); };
const slotId=id=>/^spellSlots[1-9]$/.test(id)||id==='pactMagic';
const spellRows=new Map();
// Only fill gaps in an actor's established grant, using an exact catalogue ID.
// A missing/custom spell never borrows a similar spell's mechanics.
function catalogueSpell(id){
  if(!spellRows.has(id)){
    let row=null;
    try {
      const result=lookup2014({query:id,key:'spells/'+id});
      if(result.complete)row=JSON.parse(result.text);
    } catch(error) {if(error.code!=='INVALID_CONTEXT_REQUEST')throw error;}
    spellRows.set(id,row);
  }
  return spellRows.get(id);
}
const resolved=(grant,fallback)=>grant==null||/^see source$/i.test(String(grant))?fallback:grant;
export function spellRules(grant){
  const row=catalogueSpell(grant.id);
  const printed=String(resolved(grant.components,row?.components)||'').toUpperCase();
  const components=printed.split('(')[0].replace(/\bVERBAL\b/g,'V').replace(/\bSOMATIC\b/g,'S')
    .replace(/\bMATERIAL\b/g,'M').match(/\b[VSM]{1,3}\b/g)?.join(',')||'';
  const range=resolved(grant.range,row?.range);
  const feet=typeof range==='number'?range:/^touch$/i.test(range)?5:Number(/^(\d+)\s*(?:feet|ft\.?)/i.exec(range)?.[1]);
  return {...grant,components,range,feet,level:grant.level??row?.level,castingTime:resolved(grant.castingTime,row?.casting_time),
    requiresSight:grant.requiresSight??(['magic-missile','healing-word','misty-step'].includes(grant.id) ||
      /(?:target|creature|point|space) (?:that )?you can see/i.test(row?.desc?.join(' ')||grant.description)),
    reference:row};
}
export function checkCaster(actor,spell){
  need(!incapacitated(actor)&&!actor.defeated&&spell.known!==false,'The actor cannot currently cast this spell.');
  need(actor.castingBlockedByArmor!==true,'Casting is prevented by equipped armor without proficiency.');
  if(spell.components.includes('V')){
    need(actor.canSpeak!==false && ![...(actor.conditions||[]),...(actor.effects||[])].some(row=>
      ['silenced','silence'].includes(String(conditionName(row)).toLowerCase())), 'This spell requires a verbal component. The caster must be able to speak.');
  }
}
export function checkSpellBudget(state,actorId,kind,level){
  const combat=state.combat;
  if(!combat)return;
  need(kind!=='none','A combat spell needs its actual action, bonus action or reaction.');
  if(combat.order[combat.index]?.id!==actorId)return;
  const budget=combat.budgets[actorId];
  need(!budget.bonusSpell||level===0&&kind==='action','A bonus-action spell permits only an action cantrip on the same turn.');
  if(kind==='bonus')need(!(budget.actionSpellLevel>0)&&!budget.reactionSpell,'A leveled action or reaction spell prevents a bonus-action spell on this turn.');
}
export function checkSight(actor,target,marker){
  const has=(actor,condition)=>(actor.conditions||[]).some(c=>String(conditionName(c)).toLowerCase()===condition);
  need(!has(actor,'blinded') && (!target || target.visible!==false && marker?.visible!==false && !has(target,'invisible')),
    'The caster must be able to see this target or destination.');
}

export function checkSpellSource(resolution,refs){
  const cited=refs.filter(ref=>/^actor:.+:spell:[^:]+$/.test(ref));
  const costs=resolution.effects.filter(effect=>effect.kind==='resource'&&slotId(effect.resourceId)&&effect.delta<0);
  if(cited.length)need(cited.includes(resolution.sourceId),'Identify the acting caster’s exact owned spell source before applying effects.');
  if(costs.length)need(resolution.sourceId && !resolution.sourceId.includes(':resource:'),
    'Spell slot costs require the actual owned spell or feature source, with genuine dice for rolled effects.');
}
export function checkSpellCost(actor,spell,resolution){
  need(Number.isInteger(spell.level)&&spell.level>=0&&spell.level<=9,'An owned spell needs its verified level.');
  const resources=resolution.effects.filter(e=>e.kind==='resource');
  const slots=resources.filter(e=>slotId(e.resourceId));
  const resourceId=spell.resourceId||spell.featureResource;
  const usesSlot=resolution.castMode!=='ritual' && !resourceId && spell.level>0 && !spell.atWill;
  need(slots.length===(usesSlot?1:0),'Apply exactly the actual casting resource cost once.');
  if(!usesSlot&&!resourceId)return spell.castAtLevel??spell.level;
  const spends=usesSlot?slots:resources.filter(e=>e.actorId===actor.id&&e.resourceId===resourceId);
  const spend=spends[0],pool=actor.resources.find(item=>item.id===spend?.resourceId);
  need(spends.length===1 && pool && spend.actorId===actor.id && pool.current===spend.before &&
    spend.delta===-(usesSlot?1:spell.resourceCost||spell.featureUses||1) && pool.current>=-spend.delta,
    usesSlot?'The exact available casting resource and cost must match before casting.':'This spell grant needs its actual innate/feature resource cost.','STALE_RESOURCE');
  if(!usesSlot)return spell.castAtLevel??spell.level;
  const level=pool.id==='pactMagic'?pool.slotLevel??pool.level:Number(pool.id.slice(-1));
  need(Number.isInteger(level)&&level>=spell.level&&level<=9,'The selected slot cannot cast this spell.');
  return level;
}

function diceFormula(value){
  if(typeof value==='string')return value;
  if(value?.dice)return value.dice;
  if(Number.isInteger(value?.count)&&Number.isInteger(value.sides))return value.count+'d'+value.sides+' + '+(value.modifier||0);
}
function formulaFor(spell,actor,level,effect){
  const row=spell.reference;
  if(effect.mode==='healing')return spell.heal_at_slot_level?.[level]??row?.heal_at_slot_level?.[level]??diceFormula(spell.healingDice);
  if(effect.mode!=='damage')return;
  const damage=Array.isArray(spell.damage)?spell.damage:row?.damage;
  if(!damage?.length)return diceFormula(spell.damageDice||spell.damage);
  const type=damage.find(d=>d.damage_type?.index===effect.damageType);
  need(type||!damage.every(d=>d.damage_type?.index),'This damage type is not granted by the spell.');
  const tier=Object.keys(type?.damage_at_character_level||{}).map(Number).filter(n=>n<=actor.level).sort((a,b)=>b-a)[0];
  return type?.damage_at_slot_level?.[level]??type?.damage_at_character_level?.[tier];
}

// Only current, executed roll receipts qualify. A prior attack, another
// character's die or a die from an earlier resolution cannot fund this spell.
function checkDice(ctx,cause,spell,effect,used,receipts){
  const ids=effect.rollIds;
  need(ids?.length,'This spell needs its actual damage or healing dice. Use resolve_action for a supported cast or cite roll_dice receipts.','DICE_EVIDENCE_REQUIRED');
  const rolls=ids.map(id=>ctx.evidence.rolls.find(row=>row.id===id));
  const manual=cause.id===ctx.state.character.id&&!ctx.state.authority.delegateDice;
  const label=spell.id.replaceAll('-',' ');
  for(const roll of rolls){
    const receipt=receipts.get('dice:'+roll?.id);
    const purpose=String(roll?.originalPurpose||'').toLowerCase().replace(/[^a-z0-9]+/g,' ');
    need(roll?.id.startsWith('dm-roll-') && !used.has(roll.id) && receipt && isDeepStrictEqual(receipt,roll) &&
      roll.actorId===cause.id && roll.dc===null && roll.mode==='normal' &&
      roll.source===(manual?'player_reported':'node_crypto_randomInt') &&
      (purpose.includes(label)||roll.sourceRefs?.includes('actor:'+cause.id+':spell:'+spell.id)),
      'Cite unused, genuine rolls by the actual caster for this spell.','DICE_EVIDENCE_REQUIRED');
  }
  return {count:rolls.reduce((n,r)=>n+r.count,0),sides:rolls.map(r=>r.sides),modifier:rolls.reduce((n,r)=>n+r.modifier,0)};
}

export function checkSpellEffects(service,ctx,cause,spell,level,effects){
  const missile=spell.id==='magic-missile',hp=effects.filter(effect=>effect.kind==='hp');
  const receipts=new Map(hp.some(e=>e.rollIds?.length)?service.store.receipts(ctx.id,ctx.request.requestId).map(r=>[r.operationId,r.result]):[]);
  const used=new Set(ctx.evidence.operations.flatMap(op=>op.result?.effects?.flatMap(e=>e.rollIds||[])||[]));
  if(missile)need(hp.length && effects.every(e=>e.kind==='hp'||e.kind==='resource'),'Magic Missile needs actual dart damage and its casting cost.');
  let darts=0;
  for(const effect of hp){
    const formula=formulaFor(spell,cause,level,effect);
    if(missile){
      need(effect.mode==='damage'&&effect.damageType==='force','Magic Missile deals force damage only.');
      const dice=checkDice(ctx,cause,spell,effect,used,receipts);
      need(dice.sides.every(sides=>sides===4)&&dice.modifier+(effect.add??0)===dice.count&&
        (effect.multiplier??1)===1,'Magic Missile requires 1d4 + 1 for each dart.');
      for(const id of effect.rollIds)used.add(id);
      darts+=dice.count;
    }else if(/^\d+$/.test(formula)){
      need(effect.amount===Number(formula)&&!effect.rollIds?.length,'Apply this spell’s actual fixed amount.');
    }else if(typeof formula==='string'&&/\d+d\d+/i.test(formula)){
      const dice=checkDice(ctx,cause,spell,effect,used,receipts);
      const multiplier=effect.multiplier??1;
      need(multiplier===1 || (effect.mode==='damage' && (multiplier===0 || multiplier===0.5 && spell.reference?.dc?.dc_success==='half')),
        'Use the actual rolled amount or the spell’s documented save adjustment.');
      const spec=/^(\d+)d(\d+)(?:\s*\+\s*(\d+|MOD))?$/i.exec(formula);
      if(!spec)continue;
      const ability=cause.abilities?.[spell.ability||spell.castingAbility||cause.spellcastingAbility];
      const bonus=spec[3]==='MOD'?(Number.isInteger(ability)?Math.floor((ability-10)/2):null):Number(spec[3]||0);
      need(dice.sides.every(value=>value===Number(spec[2])) && dice.count===Number(spec[1]) &&
        (bonus===null||dice.modifier+(effect.add??0)===bonus),'Spell dice must match the selected casting level and modifier.');
    }
  }
  if(missile)need(darts===level+2,'Include exactly the Magic Missile darts granted by this slot.');
}
