import {castCompanionSpell,localSpell} from './companion-spells.mjs';
import {rage,beastAction,rageDamage,markRage} from './rage.mjs';
import {companionAction,companionTurn} from './companion-combat.mjs';
import {conditionName,consumeBudget,incapacitated,requireBudget} from './combat-integrity.mjs';
import {checkSpellBudget} from './spell-integrity.mjs';
import {savingThrow} from './travel-exposure.mjs';
import {monster2014} from './srd-2014.mjs';

const need=(ok,message)=>{
  if(!ok)throw Object.assign(new Error(message),{code:'UNSUPPORTED_ACTION'});
};
const has=(actor,kind)=>actor.conditions?.some(row=>conditionName(row)===kind);
const webPool=actor=>actor.resources?.find(r=>r.id==='web'&&r.max===1);
const current=s=>s.combat?.order[s.combat.index]?.id;
const boltIds=['fire-bolt','eldritch-blast'];
const special=['bite','web','toll-the-dead',...boltIds];
const weaponAction=/^(weapon|extra-attack|sneak):(.+)$/;
export const routineAction=(actor,action)=>special.includes(action)||weaponAction.test(action)||
  (actor?.recruitId&&action==='attack');

// Verify the actual catalogue pin, even after a save is reopened. A creature's
// public name or a text-only reference to a monster is not a stat block.
export function spider(s,a){
  if(s.rules?.edition!=='2014'||!a?.sourceReferences?.some(r=>r.key==='monsters/giant-spider'))return false;
  const original=s.liveState?.actors?.[a.id];
  if(a.regionalRef!=='Giant Spider|MM'&&!(s.sourceImport?.mode==='independent-local'&&
    !a.localFiction&&a.sourceController==='dm'&&original?.controller==='dm'&&original.name===a.name&&
    /^Giant Spider(?: [1-9]\d*)?$/.test(a.name)&&/^MM \(2014\) p\. ?328(?:, source pinned in SCENE_CACHE\.md)?$/.test(original.statblock_source)))return false;
  const pin=monster2014('Giant Spider|MM',1)?.reference;
  return !!pin&&a.sourceReferences.some(r=>r.key===pin.key&&r.sha256===pin.sha256);
}

const cantrip=(a,id)=>a.spells?.find(x=>x.id===id&&x.level===0&&x.prepared!==false&&x.known!==false);
const scaling=level=>1+Number(level>=5)+Number(level>=11)+Number(level>=17);
const held=(a,id)=>a.inventory?.find(i=>i.id===id&&i.equipped&&i.quantity>0&&i.available!==false);
const weapons=a=>(a.attacks||[]).filter(x=>x.actionType==='action'&&x.automation!=='reference'&&
  x.supported!==false&&!x.onHit&&!x.unarmed&&held(a,x.itemId||x.id));

function sneakEligible(a,attack){
  const w=held(a,attack?.itemId);
  return !!(a.recruitId&&Number.isInteger(a.classLevels?.rogue)&&a.classLevels.rogue>0&&a.classLevels.rogue<=20&&
    a.features?.some(f=>f.id==='sneak-attack-phb')&&(w?.properties?.includes('F')||w&&attack.ranged));
}
export function routineGuide(s){
  const rows=[];
  for(const a of [...s.party,...s.world.actors]){
    if((!s.party.includes(a)&&!s.known.actors.some(k=>k.id===a.id))||a.defeated||a.dead||a.hp?.current===0||!s.scene.markers.some(m=>m.id===a.id&&m.visible!==false))continue;
    if(spider(s,a))rows.push([a.id,'bite',...(webPool(a)?.current===1?['web']:[])]);
    if(!s.party.includes(a))continue;
    const options=weapons(a).flatMap(x=>['weapon:'+x.id,...(sneakEligible(a,x)?['sneak:'+x.id]:[]),...(a.attackCount>1&&!x.loading?['extra-attack:'+x.id]:[])]);
    if(cantrip(a,'toll-the-dead')&&a.spellSaveDC)options.push('toll-the-dead');
    if(a.recruitId)for(const id of boltIds)if(cantrip(a,id))options.push(id);
    if(options.length)rows.push([a.id,...options]);
  }
  return rows.length?'\nVerified npc_turn action strings by actor '+JSON.stringify(rows)+'.':'';
}

export const routineGuideText=' Use npc_turn for routine NPC tactics. You choose actor, enemy target, intent and whether to act. The app handles the rolls, riders, ammunition, cost and turn end. Choose action "bite" (5 ft, poison included) or "web" (30/60 ft, recharge 5-6, restraint included) for a bound 2014 giant spider, "toll-the-dead" for an eligible ally (60 ft, Wisdom save, wounded die size and scaling included), "fire-bolt" or "eldritch-blast" for a listed recruit (all beams at one foe, using Empowered Evocation or Agonizing Blast when known), "sneak:<attackId>" for a listed rogue recruit choosing Sneak Attack (advantage or adjacent active ally, no disadvantage, includes all dice and one resistance calculation for verified mundane melee weapons), "weapon:<attackId>" for one equipped attack or "extra-attack:<attackId>" for all regular attacks on that target. Pass the real targetId. Resolve any needed movement separately first. No separate roll_dice, apply_effects, wait or reread of these standard profiles. Do not choose player actions. Use the full adjudication route before rolling for exceptions like reactions beyond Shield, spell modifiers, Rage, optional riders and special movement. Stop on a reaction or changed tactical situation. Narrate only confirmed outcomes. Keep combat prose brief. The app displays the public dice record, so do not transcribe the arithmetic. Mention the hit, damage, important resource changes and the next decision.';

function distance(service,s,actor,target,reach){
  const p=service.position(s,actor.id),q=service.position(s,target.id);
  need(p.visible!==false&&q.visible!==false&&target.visible!==false,'Verify the participants and visibility first.');
  const height=Math.abs((p.z??0)-(q.z??0));
  need(height<=reach,'The target is beyond reach at this elevation.');
  return Math.max(height,service.range(s,actor.id,target.id,reach));
}
function savingBonus(a,key){
  need(Number.isInteger(a.saves?.find(r=>r.id===key)?.modifier),'The target’s saving throw is unknown.');
}
// Only the on-hit clause of the pinned contact trait is automatic. An aura
// at turn start, ignition on entering a space or corrosion is a separate event.
const contactNames=new Set(['Azer|MM','Balor|MM','Black Pudding|MM','Fire Elemental|MM','Remorhaz|MM','Salamander|MM']);
export function contactOnHit(ctx,actor,target,attack,spec,feet){
  if(!contactNames.has(target.regionalRef)||spec.ranged||feet>5||ctx.reviewAttempt?.replay&&!(ctx.tacticalVersion>=11))return;
  const s=ctx.state;
  const z=id=>s.scene.markers.find(m=>m.id===id)?.z||0;
  if(Math.abs(z(actor.id)-z(target.id))>5)return;
  const anchor=monster2014(target.regionalRef,String(target.cr),{conditional:true});
  const trait=anchor?.row.special_abilities?.find(f=>/hits it with a melee attack while within 5/.test(f.desc));
  const dice=trait?.desc.match(/hits it with a melee attack while within 5 (?:feet|ft\.) of it takes \d+ \((\d+)d(\d+)\) (acid|fire) damage\./);
  need(dice&&target.sourceReferences?.some(x=>x.key===anchor.reference.key&&x.sha256===anchor.reference.sha256)&&
    target.features?.some(x=>x.name===trait.name&&x.description===trait.desc),'Verify the contact damage source before attacking.');
  need(trait.name!=='Corrosive Form'||attack.unarmed,'Resolve possible weapon corrosion with the complete attack.');
  need(ctx.creatureStrikes&&!s.sourceImport&&actor===s.character||!(s.combat?.budgets[actor.id]?.reaction>0&&actor.spells?.some(x=>x.id==='absorb-elements'&&x.prepared!==false)),
    'Preserve a possible Absorb Elements decision before resolving contact damage.');
  checkDefense(actor,[dice[3]]);
  return {trait:trait.name,count:Number(dice[1]),sides:Number(dice[2]),type:dice[3]};
}
function checkDefense(target,types){
  need(![...(target.resistances||[]),...(target.vulnerabilities||[]),...(target.immunities||[])]
    .some(row=>types.some(t=>row!==t&&String(row).includes(t))),
    'Resolve conditional defenses from the actual sheet first.');
}

function boltPlan(service,s,actor,target,action){
  const spell=cantrip(actor,action),profiles=spell?.castingProfiles;
  const profile=profiles?.length===1?profiles[0]:null;
  need(s.party.includes(actor)&&actor.recruitId&&profile&&profile.prepared!==false&&
    Number.isInteger(profile.spellAttackModifier)&&Number.isInteger(actor.level)&&actor.level>=1&&actor.level<=20,
    'The companion needs one verified casting profile for that cantrip.');
  const fire=action==='fire-bolt';
  const rules={...spell,components:'VS',requiresSight:true,feet:120};
  service.checkComponents(s,actor,rules);
  service.checkSpellTarget(s,actor,target,rules);
  checkSpellBudget(s,actor.id,'action',0);
  const enhanced=actor.features?.some(f=>f.name===(fire?'Empowered Evocation':'Agonizing Blast'))&&
    profile.classId===(fire?'wizard':'warlock');
  const modifier=enhanced?Math.floor((actor.abilities[fire?'int':'cha']-10)/2):0;
  return {count:fire?1:scaling(actor.level),attack:{id:action,ranged:true,range:120,
    attackBonus:profile.spellAttackModifier,damage:{count:fire?scaling(actor.level):1,sides:10,modifier,type:fire?'fire':'force'}}};
}

function resolveToll(service,ctx,id,actor,target){
  const s=ctx.state,spell=cantrip(actor,'toll-the-dead');
  need(s.party.includes(actor)&&spell&&Number.isInteger(actor.spellSaveDC)&&actor.spellSaveDC>0&&
    Number.isInteger(actor.level)&&actor.level>=1&&actor.level<=20&&
    !spell.castingProfiles?.length&&!actor.effects?.some(e=>/rage/i.test(e.name||e.id)),
    'Verify the actual prepared cantrip, casting ability and saving throw DC.');
  need(!target.magicResistance&&!target.features?.some(f=>f.name==='Magic Resistance'),
    'Resolve the target’s special magic defenses separately.');
  const rules={...spell,components:'VS',requiresSight:true,feet:60};
  service.checkComponents(s,actor,rules);
  service.checkSpellTarget(s,actor,target,rules);
  checkSpellBudget(s,actor.id,'action',0);
  const feet=distance(service,s,actor,target,60);
  savingBonus(target,'wis');checkDefense(target,['necrotic']);
  const count=scaling(actor.level);
  const sides=target.hp.current<target.hp.max?12:8;
  const save=savingThrow(service,ctx,id,target,'toll-save','wis',actor.spellSaveDC);
  consumeBudget(s,actor.id,'action');
  if(save.success)return {feet,save,damage:0,hp:target.hp.current};
  const damageRoll=service.draw(ctx,id,'toll-damage',{actorId:actor.id,count,sides});
  return {feet,save,damageRoll,...service.damage(ctx,id,target,damageRoll.total,'necrotic')};
}

// The 2014 starting equipment catalogue stores arrows and bolts in packs.
// Preserve the item ID across a level-up. Open the pack only on the first
// committed shot, then track weight, price and quantity in individual pieces.
const ammunitionPacks=new Map([
  ['longbow-phb',['arrows-20-phb','Arrow']],
  ['shortbow-phb',['arrows-20-phb','Arrow']],
  ['light-crossbow-phb',['crossbow-bolts-20-phb','Crossbow bolt']],
  ['heavy-crossbow-phb',['crossbow-bolts-20-phb','Crossbow bolt']],
  ['hand-crossbow-phb',['crossbow-bolts-20-phb','Crossbow bolt']]
]);
export function ammunitionFor(actor,weapon,count,accessible){
  const pack=ammunitionPacks.get(weapon.id);
  const id=weapon.ammunitionId??pack?.[0]??(weapon.id==='dart-phb'?weapon.id:null);
  if(!id)return null;
  const item=actor.inventory.find(i=>i.id===id);
  const packed=pack&&id===pack[0]&&item?.catalogueId===id&&!item.individualPieces;
  need(accessible(item)&&Number.isInteger(item.quantity)&&item.quantity*(packed?20:1)>=count,
    'Insufficient ammunition for this attack.');
  return {
    spend(){
      if(packed&&!item.individualPieces){
        item.name=pack[1];item.quantity*=20;item.individualPieces=true;
        if(Number.isFinite(item.weight))item.weight/=20;
        if(Number.isFinite(item.costCp))item.costCp/=20;
      }
      item.quantity--;
      if(!item.quantity&&weapon.id===item.id)item.equipped=false;
    },
    get quantity(){return item.quantity;}
  };
}

function weaponPlan(service,s,actor,action,helpers){
  const match=weaponAction.exec(action),choices=weapons(actor);
  const weapon=match?choices.find(x=>x.id===match[2]):choices.length===1?choices[0]:null;
  need(s.party.includes(actor)&&weapon,'Choose a single verified equipped weapon by attack ID.');
  const count=match?.[1]==='extra-attack'?actor.attackCount:1;
  need(Number.isInteger(count)&&count>=1&&count<=4&&(!weapon.loading||count===1)&&
    (match?.[1]!=='extra-attack'||count>1),'Verify Extra Attack and loading limits.');
  const inv=actor.inventory;
  need(helpers.itemAccessible(s,held(actor,weapon.itemId||weapon.id))&&
    !(weapon.twoHanded&&inv.some(i=>i.equipped&&helpers.isShield(i)))&&
    (!weapon.requiresMonkWeapons||!inv.some(i=>i.equipped&&(helpers.isShield(i)||i.kind==='armor'||i.category==='armor'||
      actor.attacks.some(x=>x.itemId===i.id&&!x.monkWeapon))))&&
    !weapon.thrown&&!weapon.sourceRequirements?.length&&(weapon.id!=='dart-phb'||count===1),
    'Verify weapon custody, free hands, and special attack requirements.');
  const ammo=ammunitionFor(actor,weapon,count,item=>helpers.itemAccessible(s,item));
  need(!weapon.ranged||ammo,'Verify ammunition or thrown weapon custody before resolving this ranged attack.');
  const spec=service.attackSpec(weapon);
  const type=({P:'piercing',S:'slashing',B:'bludgeoning'})[spec.type]||spec.type;
  let modifier=spec.flat;
  if(weapon.duelingStyle){
    const bonus=!weapon.ranged&&!weapon.twoHanded&&inv.filter(i=>i.equipped&&actor.attacks.some(x=>(x.itemId||x.id)===i.id)).length===1?2:0;
    modifier+=bonus-(weapon.duelingBonusApplied||0);
  }
  return {count,ammo,attack:{...weapon,damage:{count:spec.count,sides:spec.sides,modifier,type}}};
}

function spiderPlan(s,actor,target,action){
  need(spider(s,actor),'This actor has no verified 2014 giant spider sheet.');
  if(action==='web'){
    need(webPool(actor)?.current===1,'Web has not recharged.');
    need(!has(target,'restrained'),'Resolve overlapping restraints separately.');
    return {count:1,attack:{id:'web',ranged:true,range:30,longRange:60,attackBonus:5,unarmed:true,
      damage:{count:0,sides:0,modifier:0,type:'web'}}};
  }
  if(!target.immunities?.includes('poison'))savingBonus(target,'con');
  checkDefense(target,['piercing','poison']);
  return {count:1,attack:{id:'bite',ranged:false,range:5,attackBonus:5,
    damage:{count:1,sides:8,modifier:3,type:'piercing'}}};
}

export function webHit(target,attack){
  const outcome={hit:true,attack:attack.roll,total:attack.total,ac:attack.ac,damage:0,hp:target.hp.current};
  if(target.conditionImmunities?.includes('restrained'))return {...outcome,immune:true};
  target.conditions.push('restrained');
  const web={id:'spider-web-'+attack.actorId,name:'Webbing',sourceActorId:attack.actorId,
    description:'Restrained. Action to burst with a DC 12 Strength check. Web AC 10, 5 HP, vulnerable to fire and immune to bludgeoning, poison and psychic damage.'};
  target.effects.push(web);
  return {...outcome,restrained:true,web,stop:true};
}
export function venomAtZero(s,target){
  if(target.dead||target.deathSaves?.failures>=3)return;
  target.stable=true;
  target.deathSaves={successes:0,failures:0};
  const expiresAt=s.clock.day*1440+s.clock.minute+60;
  if(!target.conditionImmunities?.includes('poisoned')){
    for(const kind of ['poisoned','paralyzed']){
      if(!target.conditionImmunities?.includes(kind))
        target.conditions.push({kind,sourceEffectId:'giant-spider-venom',expiresAt});
    }
    target.effects.push({id:'giant-spider-venom',name:'Giant spider venom',expiresAt,
      description:'Poisoned for one hour even after healing. Paralysis lasts only while poisoned by this venom.'});
  }
  return {stable:true,expiresAt};
}

// The recharge check belongs to the start of this creature's turn. A rejected
// follow-up command and a retry cannot buy another roll.
export function rechargeWeb(service,ctx,a){
  const s=ctx.state,pool=webPool(a);
  if(pool?.current!==0||!spider(s,a))return;
  const id='web-recharge-'+s.combat.round+'-'+a.id;
  const roll=service.draw(ctx,id,id,{actorId:a.id,sides:6,dc:5,visibility:'dm'});
  if(roll.success)pool.current=1;
  ctx.evidence.outcomes.push({action:'web-recharge',actorId:a.id,ready:!!pool.current,roll,privateToDM:true});
}

export function routineTurn(service,ctx,args,helpers){
  const {state:s}=ctx,{actorId,targetId,operationId:id,action,basis}=args;
  if(ctx.fastCombat&&localSpell(action))return castCompanionSpell(service,ctx,args,{...helpers,distance,checkDefense});
  if(ctx.alliedTurns&&companionAction(action)||ctx.fastCombat&&beastAction(action))return companionTurn(service,ctx,args,
    {...helpers,spider,distance,checkDefense,weaponPlan});
  const actor=helpers.actorById(s,actorId),target=helpers.actorById(s,targetId);
  const c=s.combat;
  need(c&&current(s)===actorId&&actor&&actorId!==s.character.id&&!actor.defeated&&!incapacitated(actor),
    'Only the current active NPC can take an NPC turn.');
  const budget=c.budgets[actorId];
  const continuation=ctx.alliedTurns&&budget?.action===0&&budget?.attacksRemaining===1&&
    budget.webWeapon&&action==='weapon:'+budget.webWeapon;
  if(!continuation)requireBudget(s,actorId,'action');
  need(target&&target.hp?.current>0&&target.hp.current<=target.hp.max&&!target.dead&&!target.defeated&&
    c.order.some(row=>row.id===targetId)&&helpers.opposedActors(s,actorId,targetId)&&helpers.knownActor(s,actorId)&&
    helpers.knownActor(s,targetId)&&Array.isArray(c.hostileIds),'Choose a disclosed active opponent in initiative.');
  need(![actor,target].some(a=>a.effects?.some(e=>
    !(ctx.fastCombat&&e===rage(a))&&!(ctx.alliedTurns&&a===target&&e.id==='reckless-attack-exposure'&&e.reckless===true)&&
    /\b(rage|reckless|sanctuary|mirror image|blur)\b/i.test(e.name||e.id))),
    'Resolve these special effects with the full combat tools before rolling.');
  need(!(action!=='web'&&targetId===s.character.id&&c.budgets[targetId]?.reaction>0&&
    (target.classLevels?.rogue>=5||target.features?.some(f=>/uncanny dodge|deflect missiles|defensive duelist/i.test(f.name)))),
    'Preserve the player’s optional defensive reaction with the full combat tools.');
  if(ctx.fastCombat&&rage(actor))need(weaponAction.test(action)||action==='attack','Resolve only weapon attacks during Rage.');
  const header={actorId,targetId,action,basis};
  let result;
  if(action==='toll-the-dead'){
    result=resolveToll(service,ctx,id,actor,target);
  }else{
    const isSpider=action==='web'||action==='bite';
    const {attack,ammo,count}=isSpider?spiderPlan(s,actor,target,action):
      boltIds.includes(action)?boltPlan(service,s,actor,target,action):weaponPlan(service,s,actor,action,helpers);
    if(ctx.fastCombat&&rage(actor)){
      need(!attack.ranged&&(attack.ability==='str'||attack.id==='greataxe-phb'),'Verify a Strength melee weapon for this Rage attack.');
      attack.damage.modifier+=rageDamage(actor);markRage(actor);
    }
    const spec=service.attackSpec(attack);
    const sneak=action.startsWith('sneak:');
    if(sneak)need(ctx.tacticalVersion>=11&&s.party.includes(actor)&&sneakEligible(actor,attack)&&!budget.sneakAttackUsed&&
      !budget.attacksRemaining&&!service.shieldAvailable(s,target),'Verify recruit Sneak Attack eligibility first.');
    const adjacentAlly=sneak&&c.order.some(({id})=>{
      if(id===actorId||id===targetId||!helpers.opposedActors(s,id,targetId))return false;
      const ally=helpers.actorById(s,id);
      if(!ally||incapacitated(ally)||ally.defeated||!helpers.knownActor(s,id))return false;
      const p=service.position(s,id),q=service.position(s,targetId);
      return Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y))*(s.scene.coordinateScale||s.scene.feetPerCell||5)<=5&&Math.abs((p.z||0)-(q.z||0))<=5;
    });
    if(!isSpider&&!service.ordinaryWeapon(ctx,actor,attack,spec.type))checkDefense(target,[spec.type]);
    const feet=distance(service,s,actor,target,spec.longRange);
    const strikes=[];
    for(let i=0;i<count&&!target.defeated&&target.hp.current>0;i++){
      const key=id+':strike:'+(i+1);
      const scoped={...ctx,openDMOperationId:key};
      const rolled=service.attackRoll(scoped,key,actor,target,attack,{tacticalDistance:feet,...(sneak?{sneakDice:Math.ceil(actor.classLevels.rogue/2),adjacentAlly}:{})});
      if(sneak&&rolled.hit)budget.sneakAttackUsed=true;
      if(!i){if(continuation)budget.attacksRemaining=0;else consumeBudget(s,actorId,'action');}
      ammo?.spend();
      if(action==='web'){
        webPool(actor).current=0;
        rolled.spec.spiderWeb=true;
      }
      if(action==='bite')rolled.spec.onHit={kind:'poison',dc:11,count:2,sides:8,spiderVenom:true};
      if(rolled.hit&&service.shieldAvailable(s,target,false,ctx)){
        c.pendingReaction={kind:'shield',actorId,targetId,attack:rolled,total:rolled.total,operationId:id,basis};
        return {...header,feet,attack:rolled.roll,total:rolled.total,pendingReaction:true,decision:'Cast Shield or decline the reaction?'};
      }
      const strike=service.applyAttack(scoped,key,rolled);
      strikes.push({attackId:attack.id,...strike});
      if(strike.stop)break;
    }
    result=count===1?{feet,...strikes[0]}:{feet,strikes};
    if(ammo)result.ammunitionRemaining=ammo.quantity;
  }
  const outcome={...header,...result,defeated:!!target.defeated||target.hp.current===0};
  ctx.evidence.outcomes.push(structuredClone(outcome));
  service.nextTurn(s,ctx);
  service.maybeEndCombat(s,ctx);
  return {...outcome,nextActorId:current(s)??null};
}
