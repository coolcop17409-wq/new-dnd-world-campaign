(function createMechanics(rules){
  "use strict";
  const fail=m=>{throw Error(m)},req=(x,m)=>{if(!x)fail(m)};
  const int=x=>Number.isSafeInteger(x),nn=x=>int(x)&&x>=0,positive=x=>int(x)&&x>0;
  const text=x=>typeof x==="string"&&x.trim().length>0;
  const clone=x=>JSON.parse(JSON.stringify(x));
  req(rules&&rules.edition==="2014"&&rules.parameters&&rules.characters,"Explicit compiled 2014 ruleset required");
  const cfg=rules.parameters,rest=cfg.rest;
  function actorRules(actor_id){return Object.hasOwn(rules.characters,actor_id)?rules.characters[actor_id]:null}
  const die=(x,s)=>int(x)&&x>=1&&x<=s;
  const keys=new Set(["blinded","charmed","deafened","exhaustion","frightened","grappled","incapacitated","invisible","paralyzed","petrified","poisoned","prone","restrained","stunned","unconscious"]);
  const types=new Set(["acid","bludgeoning","cold","fire","force","lightning","necrotic","piercing","poison","psychic","radiant","slashing","thunder"]);
  function d20(faces,mode="normal"){
    req(["normal","advantage","disadvantage"].includes(mode),"Roll mode");
    req(Array.isArray(faces)&&faces.length===(mode==="normal"?1:2)&&faces.every(f=>die(f,20)),"Invalid d20 faces");
    return mode==="advantage"?Math.max(...faces):mode==="disadvantage"?Math.min(...faces):faces[0];
  }
  function check({faces,mode="normal",modifier,dc}){
    req(int(modifier)&&int(dc),"Invalid check modifiers/DC");const face=d20(faces,mode);
    return {face,total:face+modifier,success:face+modifier>=dc};
  }
  function attack({faces,mode="normal",modifier,ac,cover=0,crit=20}){
    req(int(modifier)&&positive(ac)&&[0,2,5].includes(cover)&&[19,20].includes(crit),"Invalid attack inputs");
    const face=d20(faces,mode),critical=face>=crit,hit=face!==1&&(critical||face+modifier>=ac+cover);
    return {face,total:face+modifier,ac:ac+cover,hit,critical:hit&&critical};
  }
  function damageRoll({groups,flat=0,critical=false}){
    req(Array.isArray(groups)&&int(flat)&&typeof critical==="boolean","Invalid damage input");
    let total=flat;
    for(const g of groups){req(positive(g.count)&&positive(g.sides)&&g.sides>=2&&typeof g.double_on_crit==="boolean"&&Array.isArray(g.faces)&&g.faces.length===g.count*(critical&&g.double_on_crit?2:1)&&g.faces.every(x=>die(x,g.sides)),"Damage dice count or face mismatch");total+=g.faces.reduce((a,b)=>a+b,0)}
    return Math.max(0,total);
  }
  function adjustDamage({amount,type,immune=false,resistant=false,vulnerable=false,save="none",flat_reduction=0}){
    req(nn(amount)&&types.has(type)&&[immune,resistant,vulnerable].every(x=>typeof x==="boolean")&&["none","half","negates"].includes(save)&&nn(flat_reduction),"Damage adjustment inputs");
    let n=save==="negates"?0:save==="half"?Math.floor(amount/2):amount;
    n=Math.max(0,n-flat_reduction);
    if(immune)return 0;if(resistant)n=Math.floor(n/2);if(vulnerable)n*=2;return n;
  }
  function validateCreature(a){
    req(a&&a.hp&&positive(a.hp.max)&&nn(a.hp.current)&&a.hp.current<=a.hp.max&&nn(a.temp_hp)&&["conscious","dying","stable","dead"].includes(a.life)&&typeof a.death_saves==="boolean","Invalid creature");
    req(a.death&&nn(a.death.successes)&&a.death.successes<=3&&nn(a.death.failures)&&a.death.failures<=3,"Invalid death counters");
    req(a.life==="conscious"?a.hp.current>0:a.hp.current===0,"HP/life contradiction");
    req(Array.isArray(a.conditions)&&a.conditions.every(c=>c&&keys.has(c.kind)&&text(c.source)),"Unknown condition");
    req(a.concentration===null||a.concentration&&text(a.concentration.spell)&&text(a.concentration.source),"Invalid concentration");
    return a;
  }
  function removeCondition(a,kind,source){a.conditions=a.conditions.filter(c=>c.kind!==kind||(source&&source!==c.source))}
  function addUnconscious(a){if(!a.conditions.some(c=>c.kind==="unconscious"&&c.source==="zero_hp"))a.conditions.push({kind:"unconscious",source:"zero_hp"})}
  function stopConcentration(a){const prior=a.concentration;a.concentration=null;return prior}
  function hurt(creature,{amount,critical=false,nonlethal=false,melee=false,concentration_save=null}){
    const a=clone(validateCreature(creature));req(nn(amount)&&typeof critical==="boolean"&&typeof nonlethal==="boolean"&&typeof melee==="boolean","Invalid damage");
    req(a.life!=="dead","Cannot adjudicate dead creature");req(!nonlethal||melee,"2014 knockout requires melee attack");
    if(amount===0){req(concentration_save===null,"Unneeded concentration roll");return {actor:a,damage:0,concentration_dc:null,concentration_ended:null}}
    const temp=Math.min(a.temp_hp,amount);a.temp_hp-=temp;const loss=amount-temp;
    const before=a.hp.current;a.hp.current=Math.max(0,before-loss);let ended=null,dc=null;
    if(a.hp.current===0){
      const leftover=loss-before;
      if(leftover>=a.hp.max){a.life="dead";a.death.failures=3}
      else if(before>0&&nonlethal){a.life="stable";a.death={successes:0,failures:0}}
      else if(!a.death_saves){a.life="dead"}
      else if(before>0){a.life="dying";a.death={successes:0,failures:0}}
      else if(loss>0){a.life="dying";a.death.successes=0;a.death.failures=Math.min(3,a.death.failures+(critical?2:1));if(a.death.failures===3)a.life="dead"}
      addUnconscious(a);ended=stopConcentration(a);req(concentration_save===null,"No concentration save after incapacitation");
    }else if(a.concentration){
      dc=Math.max(10,Math.floor(amount/2));req(concentration_save!==null,"Concentration saving throw required");
      const r=check({...concentration_save,dc});if(!r.success)ended=stopConcentration(a);
    }else req(concentration_save===null,"Unexpected concentration save");
    validateCreature(a);return {actor:a,damage:amount,temp_absorbed:temp,hp_lost:before-a.hp.current,concentration_dc:dc,concentration_ended:ended};
  }
  function heal(creature,amount){
    const a=clone(validateCreature(creature));req(positive(amount)&&a.life!=="dead","Healing cannot revive a dead creature");a.hp.current=Math.min(a.hp.max,a.hp.current+amount);
    if(a.hp.current>0){a.life="conscious";a.death={successes:0,failures:0};removeCondition(a,"unconscious","zero_hp")}
    return validateCreature(a);
  }
  function deathSave(creature,{faces,mode="normal",modifier=0}){
    const a=clone(validateCreature(creature));req(a.life==="dying"&&a.death_saves&&int(modifier),"Death save not due");
    const face=d20(faces,mode);
    if(face===20)return {actor:heal(a,1),face,total:face+modifier};
    if(face===1)a.death.failures=Math.min(3,a.death.failures+2);
    else if(face+modifier>=10)a.death.successes++;
    else a.death.failures++;
    if(a.death.failures>=3)a.life="dead";
    else if(a.death.successes>=3){a.life="stable";a.death={successes:0,failures:0}}
    return {actor:validateCreature(a),face,total:face+modifier};
  }
  function stabilize(creature){const a=clone(validateCreature(creature));req(a.life==="dying","Not dying");a.life="stable";a.death={successes:0,failures:0};return validateCreature(a)}
  function condition(creature,{kind,source,remove=false,expires=null}){
    const a=clone(validateCreature(creature));req(keys.has(kind)&&text(source)&&(expires===null||nn(expires)),"Invalid condition");
    if(remove){req(!(kind==="unconscious"&&source==="zero_hp"&&a.hp.current===0),"Cannot remove zero-HP unconsciousness");removeCondition(a,kind,source)}
    else {req(!a.conditions.some(c=>c.kind===kind&&c.source===source),"Duplicate condition");a.conditions.push({kind,source,expires});if(["incapacitated","paralyzed","petrified","stunned","unconscious"].includes(kind))stopConcentration(a)}
    return validateCreature(a);
  }
  function startConcentration(creature,spell,source){const a=clone(validateCreature(creature));req(text(spell)&&text(source)&&a.life==="conscious"&&!a.conditions.some(c=>["incapacitated","paralyzed","petrified","stunned","unconscious"].includes(c.kind)),"Cannot concentrate");const ended=stopConcentration(a);a.concentration={spell,source};return {actor:a,ended}}
  function expireConditions(creature,at){const a=clone(validateCreature(creature));req(nn(at),"Invalid effect time");a.conditions=a.conditions.filter(c=>c.expires===null||c.expires===undefined||c.expires>at);return validateCreature(a)}
  function initiative(entries,explicitOrder){
    req(Array.isArray(entries)&&entries.length&&Array.isArray(explicitOrder)&&explicitOrder.length===entries.length&&new Set(explicitOrder).size===entries.length,"Initiative requires complete tie order");
    const map=new Map(entries.map(e=>{req(text(e.id)&&int(e.modifier),"Invalid initiative entry");return [e.id,d20(e.faces,e.mode||"normal")+e.modifier]}));
    req(map.size===entries.length&&explicitOrder.every(id=>map.has(id)),"Duplicate/missing initiative combatant");
    for(let i=1;i<explicitOrder.length;i++)req(map.get(explicitOrder[i-1])>=map.get(explicitOrder[i]),"Initiative order contradicts totals");
    return {order:explicitOrder.map(id=>({id,total:map.get(id)})),round:1,index:0};
  }
  function turnBudget(speed){req(nn(speed),"Invalid speed");return {action:1,bonus:1,reaction:1,movement:speed,cast:[],surge_used:false}}
  function spendBudget(b,kind,amount=1){const n=clone(b);req(["action","bonus","reaction","movement"].includes(kind)&&positive(amount)&&nn(n[kind])&&n[kind]>=amount,"Action/movement budget exhausted");n[kind]-=amount;return n}
  function actionSurge(b,authorized){req(authorized===true&&!b.surge_used,"Action Surge must be authorized and available");const n=clone(b);n.action++;n.surge_used=true;return n}
  function castSpell(b,{slot_level,casting_time,spell,cantrip=false}){
    req(text(spell)&&nn(slot_level)&&slot_level<=9&&typeof cantrip==="boolean"&&(cantrip=== (slot_level===0))&&["action","bonus","reaction"].includes(casting_time),"Unsupported casting time/slot");
    const n=clone(b),prior=n.cast||[];
    const isBA=casting_time==="bonus",hadBA=prior.some(x=>x.casting_time==="bonus");
    if(isBA)req(prior.every(x=>x.cantrip&&x.casting_time==="action"),"2014 bonus-action spell restriction");
    if(hadBA)req(cantrip&&casting_time==="action","2014 bonus-action spell restriction");
    const result=spendBudget(n,casting_time);result.cast.push({spell,slot_level,casting_time,cantrip});return result;
  }
  function nextTurn(combat){const c=clone(combat);req(c.order.length>0&&nn(c.index)&&c.index<c.order.length&&positive(c.round),"Invalid initiative cursor");c.index++;if(c.index===c.order.length){c.index=0;c.round++}return c}
  function restUnits({progress,setting,completed_overnight,interrupted=false,wilderness_disruption=false}){
    req(rest.mode==="weighted_overnight","Weighted resting module is not selected");
    req(nn(progress)&&progress<rest.progress_limit&&["wilderness","secure_town"].includes(setting)&&[completed_overnight,interrupted,wilderness_disruption].every(x=>typeof x==="boolean"),"Rest evidence invalid");
    if(interrupted||setting==="wilderness"&&wilderness_disruption)return {progress:0,complete:false,earned:0};
    if(!completed_overnight)return {progress,complete:false,earned:0};
    const earned=setting==="secure_town"?rest.secure_town_units:rest.wilderness_units,total=progress+earned;return {progress:total>=rest.progress_limit?0:total,complete:total>=rest.progress_limit,earned};
  }
  function shortRestEligible({setting,reborn=false,actor_id=null,minutes,motionless=false,qualifying}){
    req(["secure_town","wilderness"].includes(setting)&&typeof reborn==="boolean"&&nn(minutes)&&typeof motionless==="boolean"&&typeof qualifying==="boolean","Short-rest inputs");
    req(!reborn||actor_id!==null||rest.reborn_short_minutes===null,"Explicit actor required for a selected Reborn Short Rest exception");
    const reduced=reborn&&actorRules(actor_id)?.reborn_short_rest===true;
    if(reduced)req(rest.reborn_short_minutes!==null,"Selected ruleset lacks actor rest override");
    const needed=reduced?rest.reborn_short_minutes[setting]:rest.short_minutes[setting];
    return qualifying&&(!reduced||!rest.reborn_motionless||motionless)&&minutes>=needed;
  }
  function standardLongRestEligible({minutes,sleep_minutes,light_activity_minutes,interrupted,qualifying,start_hp,since_last_benefit_minutes=null}){
    req(rest.mode==="standard","Standard Long Rest helper is not selected");
    req(nn(minutes)&&nn(sleep_minutes)&&nn(light_activity_minutes)&&sleep_minutes+light_activity_minutes<=minutes&&typeof interrupted==="boolean"&&typeof qualifying==="boolean"&&nn(start_hp)&&(since_last_benefit_minutes===null||nn(since_last_benefit_minutes)),"Actual ordinary 2014 rest evidence required");
    return qualifying&&!interrupted&&start_hp>0&&minutes>=rest.minimum_long_minutes&&sleep_minutes>=rest.minimum_sleep_minutes&&light_activity_minutes<=rest.max_light_activity_minutes&&(since_last_benefit_minutes===null||since_last_benefit_minutes>=rest.min_interval_minutes);
  }
  function revival({personal_dc,face}){
    const v=cfg.revival;req(v!==null,"Escalating revival module is not selected; use the applicable 2014 spell");
    req(int(personal_dc)&&personal_dc>=v.initial_dc&&(personal_dc-v.initial_dc)%v.success_increment===0&&die(face,20),"Invalid revival receipt");
    const success=v.ties_succeed?face>=personal_dc:face>personal_dc;
    return {success,next_dc:success?personal_dc+v.success_increment:personal_dc,wish_required:!success&&v.failure_requires==="Wish"};
  }
  function martialMaximum({actor_id,class_levels}){
    const m=cfg.martial;req(m&&actorRules(actor_id)?.martial_enrolled===true,"Martial Points not enabled for this actor");
    req(class_levels&&typeof class_levels==="object"&&!Array.isArray(class_levels)&&Object.values(class_levels).every(nn),"Explicit actual class levels required");
    return m.classes.reduce((n,k)=>n+(class_levels[k]||0),0)*m.points_per_class_level;
  }
  function martialPlan({actor_id,exploit_id,pool,points=null,proficient=null}){
    req(cfg.martial&&actorRules(actor_id)?.martial_enrolled===true&&rules.catalogue,"Martial Points not enabled for this actor");
    const e=rules.catalogue.exploits.find(x=>x.id===exploit_id);req(e&&e.status==="adopted","Exploit unavailable for automatic planning; check approved sub-option or unfinished rule");
    const v=e.variable_cost,cost=points===null?e.cost:points;
    req(positive(cost)&&(!v?cost===e.cost:cost>=v.min&&cost<=v.max&&(!v.requires_nonproficient_skill||proficient===false)),"Exploit cost or eligibility mismatch");
    const after=resourceDelta(pool,-cost);return {id:e.id,cost,before:pool.current,after:after.current,bonus:v?cost*v.bonus_per_point:null,effect:e.effect,requires_actual_authorization_and_adjudication:true};
  }
  function ragePolicy(){return clone(cfg.rage)}
  function rechargeEvent(source_event){req(text(source_event),"Actual source recharge trigger required");return source_event==="dawn"?cfg.item_recharge.dawn_event:source_event}
  function healingPotionAllowed(){return rules.world?.parameters.healing_potions!==false}
  function resourceDelta(pool,delta){req(pool&&nn(pool.current)&&nn(pool.max)&&pool.current<=pool.max&&int(delta),"Exact resource pool/delta required");const current=pool.current+delta;req(nn(current)&&current<=pool.max,"Resource debit or recovery outside verified bounds");return {...clone(pool),current}}
  function restorePools(pools,authorizedKeys){req(pools&&Array.isArray(authorizedKeys)&&new Set(authorizedKeys).size===authorizedKeys.length,"Explicit qualifying recovery keys required");const next=clone(pools);for(const k of authorizedKeys){req(Object.hasOwn(next,k),"Unknown recovery pool");next[k]=resourceDelta(next[k],next[k].max-next[k].current)}return next}
  function movementCost({feet,difficult=false,crawl=false,extra_per_foot=0}){req(nn(feet)&&typeof difficult==="boolean"&&typeof crawl==="boolean"&&nn(extra_per_foot),"Explicit movement conditions required");return feet*(1+(difficult?1:0)+(crawl?1:0)+extra_per_foot)}
  function tempHP(actor,offered,accept){const a=clone(validateCreature(actor));req(nn(offered)&&typeof accept==="boolean"&&a.life!=="dead","Invalid temporary HP decision");if(accept)a.temp_hp=offered;return validateCreature(a)}
  function travelOccurrence({risk,phase,leg_days=null,days_with_occurrence,streak,rolling_days=null,day_occurred=false,secured=false,day_face=null,face=null}){
    const t=cfg.travel;req(t!==null,"Campaign travel occurrence module is not selected");const rates=t.rates,sides=t.die_sides;
    req(Object.hasOwn(rates,risk)&&["day","night"].includes(phase)&&(leg_days===null||positive(leg_days))&&nn(days_with_occurrence)&&nn(streak)&&typeof day_occurred==="boolean"&&typeof secured==="boolean","Explicit actual travel context required");
    let cap,count;if(leg_days!==null){cap=leg_days===1&&t.single_day_exception?1:Math.floor(t.leg_cap_numerator*leg_days/t.leg_cap_denominator);count=days_with_occurrence}
    else {req(Array.isArray(rolling_days)&&rolling_days.length<=t.rolling_window_days-1&&rolling_days.every(x=>typeof x==="boolean"),"Exact prior rolling travel window required");cap=t.rolling_window_cap;count=rolling_days.filter(Boolean).length}
    const quiet=streak>=t.max_consecutive_days,capReached=count>=cap,nightIneligible=phase==="night"&&(t.skip_secured_night&&secured||t.one_per_day&&day_occurred);
    if(phase==="night")req(nightIneligible||quiet||capReached||die(day_face,sides)&&day_face>rates[risk][0],"Night check requires actual eligible no-occurrence day");
    const reason=quiet?"quiet_after_two":capReached?"leg_cap":nightIneligible?"night_ineligible":null;
    if(reason){req(face===null,"No roll on an ineligible occurrence check");return {eligible:false,reason,cap,occurred:false}}
    const threshold=rates[risk][phase==="day"?0:1];if(face===null)return {eligible:true,threshold,cap,occurred:null};
    req(die(face,sides),"Use actual occurrence die face only");return {eligible:true,threshold,cap,occurred:face<=threshold};
  }
  function dailySupplies(supplies,{ration_days,feed_days}){req(nn(ration_days)&&nn(feed_days)&&nn(supplies.ration_days)&&nn(supplies.feed_days),"Actual consumed quantities required");req(ration_days<=supplies.ration_days&&feed_days<=supplies.feed_days,"Insufficient known supplies; adjudicate actual shortfall");return {...clone(supplies),ration_days:supplies.ration_days-ration_days,feed_days:supplies.feed_days-feed_days}}
  function resolveAttack({attack_input,damage_input=null,target=null,adjustments=null,hurt_input={}}){
    const result=attack(attack_input);if(!result.hit){req(damage_input===null&&adjustments===null,"Do not pre-roll damage for a missed attack");return {attack:result,damage:null,actor:target?clone(validateCreature(target)):null}}
    req(damage_input&&adjustments,"Actual hit requires supplied damage and typed defenses");
    const rolled=damageRoll({...damage_input,critical:result.critical}),amount=adjustDamage({...adjustments,amount:rolled});
    return {attack:result,rolled,damage:amount,...(target?hurt(target,{...hurt_input,amount,critical:result.critical}):{})};
  }
  return {rules,actorRules,d20,check,attack,damageRoll,adjustDamage,validateCreature,hurt,heal,deathSave,stabilize,condition,startConcentration,expireConditions,initiative,turnBudget,spendBudget,actionSurge,castSpell,nextTurn,restUnits,shortRestEligible,standardLongRestEligible,revival,martialMaximum,martialPlan,ragePolicy,rechargeEvent,healingPotionAllowed,resourceDelta,restorePools,movementCost,tempHP,travelOccurrence,dailySupplies,resolveAttack};
})
