import {requireBudget,consumeBudget,incapacitated,recoverFromZero} from './combat-integrity.mjs';
import {checkSpellBudget} from './spell-integrity.mjs';
import {areaSpells,areaCast} from './combat-magic.mjs';
import {duration,rage} from './rage.mjs';
import {isValenthia} from './valenthia.mjs';

const need=(ok,msg)=>{if(!ok)throw Object.assign(Error(msg),{code:'UNSUPPORTED_ACTION'});};
const clericPin='bdd62e92bfb82ad18e3a1caf6876aa7588949bd1beb898d8c8444ef3e16268e7';
const spells={
  ...areaSpells,
  'healing-word':{level:1,components:'V',feet:60,bonus:true,heal:4},
  'cure-wounds':{level:1,components:'VS',feet:5,heal:8},
  'magic-missile':{level:1,components:'VS',feet:120},
  'spiritual-weapon':{level:2,components:'VS',feet:60,bonus:true},
};
const floating=a=>a.effects.find(e=>e.id==='spiritual-weapon'&&e.localDuration);
export const localSpell=action=>Object.hasOwn(spells,action.replace(/:[1-9]$/,''))||action==='spiritual-strike';
function profile(s,a,id){
  const info=spells[id],spell=a.spells?.find(x=>x.id===id&&x.level===info.level&&x.known!==false&&x.prepared!==false);
  if(!spell)return;
  const p=spell.castingProfiles?.length===1?spell.castingProfiles[0]:null;
  const cleric=s.sourceImport?.mode==='independent-local'&&a.id==='cirren'&&a.sourceController==='dm'&&
    a.classLevels?.cleric>=7&&a.abilities.wis===20&&spell.classId==='cleric'&&spell.castingAbility==='wis'&&
    spell.sourceReferences?.some(x=>x.sha256===clericPin);
  if(!cleric&&!(a.recruitId&&p&&p.prepared!==false&&a.classLevels?.[p.classId]>0))return;
  const ability=cleric?'wis':p.ability;
  const modifier=Math.floor((a.abilities[ability]-10)/2);
  if(!Number.isInteger(modifier))return;
  const pool=a.resources.find(x=>x.id==='spellSlots'+info.level);
  return {pool,spell,modifier,dc:cleric?a.spellSaveDC:p.spellSaveDC??a.spellSaveDC,attackBonus:cleric?a.spellAttackModifier:p.spellAttackModifier};
}
export function spellGuide(s,advanced=false){
  const rows=[];
  for(const a of s.party){
    if(!a.hp?.current||!Array.isArray(a.effects))continue;
    const options=Object.keys(spells).filter(id=>(advanced||!areaSpells[id])&&
      (profile(s,a,id)?.pool?.current>0||!spells[id].level&&profile(s,a,id)));
    if(floating(a))options.push('spiritual-strike');
    if(options.length)rows.push([a.id,...options]);
  }
  if(!rows.length)return '';
  return (advanced?' For verified upcasts append :N for the slot level. Fireball centers on target, open terrain and enemies only. Hold Person checks one humanoid. Bless selects one ally. Spirit Guardians targets self and exempts visible allies, only with verified alignment and focus. Never replace concentration automatically.':'')+' Prepared local spell actions '+JSON.stringify(rows)+'. Use base slots. healing-word heals a wounded ally within 60 feet, cure-wounds at touch, magic-missile all darts at one foe. spiritual-weapon casts and attacks within 60 feet. spiritual-strike reuses it on later turns (20 ft move, 5 ft reach). A bonus action leaves that actor up for an action cantrip or wait. Check shared budgets.'+(isValenthia(s)&&rows.some(([id])=>id==='cirren')?' Cirren reserves two first-level slots for healing allies. Favor Spiritual Weapon against one or two enemies in range. For groups first consider Spirit Guardians with the full tools when its aura can actually cover them.':'');
}
export function castCompanionSpell(service,ctx,args,h){
  const {state:s}=ctx,{actorId,targetId,action,operationId:id,basis}=args,c=s.combat;
  const a=s.party.find(x=>x.id===actorId),target=h.actorById(s,targetId);
  const repeat=action==='spiritual-strike',key=repeat?'spiritual-weapon':action.replace(/:[1-9]$/,''),info=spells[key];
  need(ctx.tactics||!areaSpells[key]&&(repeat||key===action),'Use the complete spell tools.');
  const level=action.includes(':')?Number(action.split(':')[1]):info.level;
  need(level>=info.level&&level<=9&&(info.level>0||!level),'Use an eligible spell slot.');
  need(s.rules.edition==='2014'&&a&&a.id!==s.character.id&&c.allyIds?.includes(a.id)&&!a.defeated&&!incapacitated(a)&&
    !rage(a)&&!a.effects.some(e=>/\b(rage|silence|haste|slow)\b/i.test(e.name||e.id)),'Verify the active spellcaster first.');
  const verified=profile(s,a,key);
  need(verified&&target&&target.hp&&target.hp.current>=0&&target.hp.current<=target.hp.max&&
    !target.dead&&!(target.deathSaves?.failures>=3)&&h.knownActor(s,targetId)&&target.visible!==false&&
    c.order.some(o=>o.id===targetId),'Verify this prepared spell, visible target and current HP.');
  const {spell,modifier,attackBonus}=verified;
  const pool=level===info.level?verified.pool:a.resources.find(x=>x.id==='spellSlots'+level);
  const kind=info.bonus?'bonus':'action',budget=requireBudget(s,a.id,kind);
  if(info.ally){
    need((target===s.character||s.party.includes(target))&&target.hp.current>0,'Choose a conscious ally.');
  }else if(info.heal){
    need((target.id===s.character.id||s.party.includes(target))&&target.hp.current<target.hp.max&&
      !/undead|construct/i.test(String(target.creatureType??target.type??''))&&
      !target.effects?.some(e=>/chill touch|cannot heal|cannot regain/i.test(e.name||e.description)),
      'Choose an injured, living ally eligible for healing.');
  }else{
    need(h.opposedActors(s,actorId,targetId)&&c.hostileIds?.includes(targetId)&&target.hp.current>0&&!target.defeated&&
      !target.effects?.some(e=>/mirror image|sanctuary|blur/i.test(e.name||e.id)),
      'Choose an active opponent with known defenses.');
    if(!areaSpells[key])h.checkDefense(target,['force']);
  }
  const weapon=floating(a);
  if(!repeat){
    if(isValenthia(s)&&a.id==='cirren'&&level===1&&!info.heal)
      need(pool?.current>2,'Keep two first-level slots available for healing allies.');
    if(level)need(pool&&Number.isInteger(pool.current)&&pool.current>0&&pool.current<=pool.max,'No verified base slot remains.');
    const rules={...spell,...info,requiresSight:true};
    service.checkComponents(s,a,rules);
    service.checkSpellTarget(s,a,target,rules);
    checkSpellBudget(s,a.id,kind,level);
    h.distance(service,s,a,target,info.feet);
  }
  if(areaSpells[key])return areaCast(service,ctx,args,h,{a,t:target,info,pool,key,level,dc:verified.dc,attackBonus,modifier});
  let position,travel=0,reach=0;
  if(key==='spiritual-weapon'){
    need(Number.isInteger(attackBonus)&&(repeat?weapon:!a.effects.some(e=>e.id===key)),
      'Verify the active weapon and spell attack modifier before casting or repeating.');
    const p=service.position(s,targetId);
    position={x:p.x,y:p.y,z:p.z??0};
    if(repeat){
      const from=weapon.position,scale=s.scene.coordinateScale||s.scene.feetPerCell;
      need(from&&s.scene.approximate===false&&scale>0&&service.clearLine(s,from,p,ctx)&&
        service.clearLine(s,service.position(s,a.id),p,ctx)&&p.visible!==false,'Verify a clear path for the weapon.');
      const gap=Math.max(Math.abs(p.x-from.x)*scale,Math.abs(p.y-from.y)*scale,Math.abs(position.z-from.z));
      need(gap<=25,'The weapon cannot reach this target after 20 feet of movement.');
      travel=Math.min(gap,20);reach=gap-travel;
      if(gap>20)for(const k of ['x','y','z'])position[k]=from[k]+(position[k]-from[k])*20/gap;
    }
  }
  if(key==='magic-missile')need(!target.concentration,'Resolve each concentration save separately.');
  consumeBudget(s,a.id,kind);
  const result={action,actorId,targetId,basis};
  if(!repeat){
    result.slotsRemaining=--pool.current;
    if(info.bonus)budget.bonusSpell=true;else budget.actionSpellLevel=level;
  }
  if(info.heal){
    const roll=service.draw(ctx,id,'healing',{actorId,sides:info.heal,count:level,modifier});
    const before=target.hp.current;
    target.hp.current=Math.min(target.hp.max,before+Math.max(0,roll.total));
    if(!before)recoverFromZero(target);
    Object.assign(result,{roll,healing:target.hp.current-before,hp:target.hp.current});
  }else if(key==='magic-missile'){
    result.rolls=[];
    if(!target.effects?.some(e=>e.id==='shield'))for(let n=1;n<=2+level;n++)
      result.rolls.push(service.draw(ctx,id,'magic-missile-'+n,{actorId,sides:4,modifier:1}));
    Object.assign(result,service.damage(ctx,id,target,result.rolls.reduce((v,r)=>v+r.total,0),'force'));
  }else{
    const item=weapon||{id:key,name:'Spiritual Weapon',...duration(s,1),description:'Bonus action to move up to 20 feet and attack within 5 feet.'};
    if(!weapon)a.effects.push(item);
    if(ctx.tactics&&!weapon)item.slotLevel=level;
    item.position=position;
    const roll=service.attackRoll(ctx,id,a,target,{id:key,ranged:false,range:5,attackBonus,
      damage:{count:Math.floor((item.slotLevel||2)/2),sides:8,modifier,type:'force'}},{tacticalDistance:reach});
    Object.assign(result,{position,travel,...service.applyAttack(ctx,id,roll)});
  }
  if(!info.heal)result.defeated=target.hp.current===0||!!target.defeated;
  if(info.bonus)result.continueTurn=true;
  ctx.evidence.outcomes.push(structuredClone(result));
  if(!info.bonus)service.nextTurn(s,ctx);
  service.maybeEndCombat(s,ctx);
  return {...result,nextActorId:s.combat?.order[s.combat.index]?.id??null};
}
