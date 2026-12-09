(function createCombined(R,A,M,D,W){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(x,k)=>Object.hasOwn(x,k),txt=x=>typeof x==="string"&&x.trim().length>0,nn=x=>Number.isSafeInteger(x)&&x>=0,clone=R.clone,eq=R.equal;
  function rollReader(event){
    const rolls=new Map(),used=new Set();
    if(event.rng_evidence?.status==="rolled")for(const batch of event.rng_evidence.receipts)for(const r of batch.rolls){const k=batch.batch_id+"/"+r.id;req(!rolls.has(k),"Duplicate roll identity");rolls.set(k,{sides:r.sides,faces:r.faces,origin:"dm"})}
    for(const p of event.player_rolls||[]){req(txt(p.id),"Player roll ID required");const k="player/"+p.id;req(!rolls.has(k),"Duplicate player roll");rolls.set(k,{sides:p.sides,faces:p.faces,origin:"player"})}
    function take(ref,sides){req(typeof ref==="string"&&rolls.has(ref)&&!used.has(ref),"Missing or reused roll reference");const r=rolls.get(ref);req(r.sides===sides,"Roll die mismatch");used.add(ref);return clone(r.faces)}
    function finish(adjudications){for(const r of adjudications||[]){req(txt(r.evidence)&&txt(r.rule_source)&&Array.isArray(r.roll_refs),"Unscoped DM-adjudicated roll");for(const ref of r.roll_refs){req(rolls.has(ref)&&!used.has(ref),"Unknown or already consumed adjudicated roll");used.add(ref)}}req(used.size===rolls.size,"Unaccounted raw roll evidence")}
    return {take,finish};
  }
  function actor(head,id){req(own(head.state.actors,id),"Unknown mechanical actor "+id);return head.state.actors[id]}
  function playerAuth(a,o){if(a.controller==="player")req(o.authorization&&["player","standing_delegation","rules_consequence"].includes(o.authorization.kind)&&txt(o.authorization.evidence),"Player authorization required")}
  function combatActor(a){req(a.combat&&eq(a.combat.hp,a.hp),"Full combat state must be explicitly initialized; cannot infer conditions/zero HP");return a.combat}
  function updateCombat(a,b){a.combat=clone(b);a.hp=clone(b.hp)}
  function applyMechanics(head,event,ops,acceptedIds){
    const h=clone(head),rr=rollReader(event),accepted=new Set(acceptedIds),results=[],seen=new Set(),attackResults=new Map(),attackBudgets=new Map();
    const add=(o,result)=>{req(txt(o.id)&&!seen.has(o.id),"Duplicate mechanical operation");seen.add(o.id);req(eq(o.expected,result),"Mechanical result differs from declared result: "+o.id);results.push({id:o.id,result})};
    for(const o of ops){
      req(txt(o.evidence)&&txt(o.rule_source)&&accepted.has(o.source_event),"Mechanical source/accepted evidence required");
      if(o.type==="initialize_combat_actor"){
        const a=actor(h,o.actor);req(!a.combat&&eq(o.value.hp,a.hp),"Combat initialization HP mismatch");M.validateCreature(o.value);req(txt(o.initialization_basis),"Exact conditions/temp HP/death-state basis required");updateCombat(a,o.value);add(o,a.combat);
      }else if(o.type==="initiative"){
        req(!h.state.combat,"Combat already initialized");
        const input=o.entries.map(x=>{const a=actor(h,x.id);req(a.initiative===undefined||a.initiative===x.modifier,"Initiative modifier mismatch");return {...x,faces:rr.take(x.roll_ref,20)}});
        h.state.combat=M.initiative(input,o.order);h.state.combat.budgets={};add(o,h.state.combat);
      }else if(o.type==="start_turn"){
        const a=actor(h,o.actor),c=h.state.combat;req(c&&c.order[c.index].id===o.actor&&nn(o.speed),"Wrong initiative actor");req(a.speed===null||a.speed===undefined||a.speed===o.speed||txt(o.speed_basis),"Speed change needs source");
        const prior=c.budgets[o.actor];req(!prior||prior.round!==c.round,"Turn already started");c.budgets[o.actor]={...M.turnBudget(o.speed),round:c.round};add(o,c.budgets[o.actor]);
      }else if(o.type==="spend_budget"||o.type==="cast_spell"||o.type==="action_surge"){
        const a=actor(h,o.actor),c=h.state.combat,b=c?.budgets?.[o.actor];req(b&&eq(b,o.before),"Action budget before mismatch");playerAuth(a,o);
        req(o.type==="spend_budget"&&o.kind==="reaction"||o.type==="cast_spell"&&o.casting_time==="reaction"||c.order[c.index].id===o.actor,"Action outside own turn");
        let next;if(o.type==="spend_budget")next=M.spendBudget(b,o.kind,o.amount??1);
        else if(o.type==="cast_spell"){
          req(txt(o.spell_source)&&txt(o.components_basis)&&txt(o.preparation_basis),"Spell source/components/preparation needed");
          next=M.castSpell(b,o);
          if(o.slot_level){const k="Spell Slots ("+({1:"1st",2:"2nd",3:"3rd"}[o.slot_level]||o.slot_level+"th")+")",pool=a.resources[k];req(pool&&pool.current===o.slot_before&&pool.current>0,"Spell slot unavailable");pool.current--}
        }else {
          const pool=a.resources["Action Surge"];req(pool&&pool.current===1&&o.resource_before===1,"Action Surge not ready");next=M.actionSurge(b,true);pool.current=0;
        }
        c.budgets[o.actor]=next;if(o.attack_allowance!==undefined){req(o.type!=="action_surge"&&Number.isSafeInteger(o.attack_allowance)&&o.attack_allowance>0&&txt(o.attack_allowance_basis),"Attack allowance requires source-grounded allocation");req(o.type==="cast_spell"||o.kind==="action"||o.kind==="bonus"||o.kind==="reaction","Movement does not grant attacks");attackBudgets.set(o.id,{actor:o.actor,left:o.attack_allowance});}add(o,next);
      }else if(o.type==="attack_check"){
        const a=actor(h,o.actor),target=actor(h,o.target);playerAuth(a,o);req(txt(o.attack_basis)&&txt(o.range_cover_basis),"Source-verified attack and range required");
        req(target.ac===o.ac||txt(o.ac_override_basis),"Attack AC mismatch");
        const allocated=attackBudgets.get(o.budget_op);req(h.state.combat&&allocated&&allocated.actor===o.actor&&allocated.left>0,"No preceding unused actor-specific attack allocation");allocated.left--;
        const result=M.attack({...o,faces:rr.take(o.roll_ref,20)});attackResults.set(o.id,{...result,actor:o.actor,target:o.target,applied:false});add(o,result);
      }else if(o.type==="ability_check"||o.type==="saving_throw"){
        const result=M.check({...o,faces:rr.take(o.roll_ref,20)});add(o,result);
      }else if(o.type==="damage"){
        const a=actor(h,o.actor),before=combatActor(a);req(eq(before,o.before),"Damage before mismatch");
        let critical=false;if(o.attack_op){const attack=attackResults.get(o.attack_op);req(attack&&attack.hit&&attack.target===o.actor&&!attack.applied,"Damage not linked to a successful unused attack");critical=attack.critical;attack.applied=true}else req(txt(o.effect_basis),"Nonattack damage needs effect basis");
        let sum=0;
        for(const part of o.parts){req(txt(part.adjustment_basis),"Damage defenses/adjustments must be source grounded");const groups=part.groups.map(g=>({...g,faces:rr.take(g.roll_ref,g.sides)}));const raw=M.damageRoll({groups,flat:part.flat,critical});req(raw===part.raw,"Raw damage mismatch");sum+=M.adjustDamage({...part,amount:raw})}
        const save=o.concentration_save?{...o.concentration_save,faces:rr.take(o.concentration_save.roll_ref,20)}:null;
        const result=M.hurt(before,{amount:sum,critical,nonlethal:o.nonlethal===true,melee:o.melee===true,concentration_save:save});updateCombat(a,result.actor);add(o,result);
      }else if(o.type==="heal"||o.type==="death_save"||o.type==="stabilize"||o.type==="condition"||o.type==="concentration"){
        const a=actor(h,o.actor),before=combatActor(a);req(eq(before,o.before),"Effect before mismatch");let result;
        if(o.type==="heal"){const amount=M.damageRoll({groups:o.groups.map(g=>({...g,faces:rr.take(g.roll_ref,g.sides)})),flat:o.flat,critical:false});req(amount===o.amount&&txt(o.healing_basis),"Unverified healing");result=M.heal(before,amount)}
        else if(o.type==="death_save")result=M.deathSave(before,{faces:rr.take(o.roll_ref,20),mode:o.mode,modifier:o.modifier});
        else if(o.type==="stabilize"){req(txt(o.stabilization_basis),"Unverified stabilization");result=M.stabilize(before)}
        else if(o.type==="condition")result=M.condition(before,o);
        else result=M.startConcentration(before,o.spell,o.source);
        updateCombat(a,result.actor||result);add(o,result);
      }else if(o.type==="turn_advance"){
        const c=h.state.combat;req(c&&eq(c,o.before)&&txt(o.completed_turn_evidence)&&o.pending_player_interrupt===false,"Cannot advance past unresolved action/reaction");const a=actor(h,c.order[c.index].id);if(a.controller==="player")playerAuth(a,o);h.state.combat=M.nextTurn(c);add(o,h.state.combat);
      }else if(o.type==="pre_short_rest"){
        const a=actor(h,o.actor);req(eq(a,o.before),"Actor pre-rest state mismatch");const opts={...o.options,actor_id:o.actor};if(opts.second_wind_roll_ref){const faces=rr.take(opts.second_wind_roll_ref,10);req(faces.length===1,"Second Wind requires exactly one d10");opts.second_wind_face=faces[0]}
        const result=D.preShortRest(a,opts);h.state.actors[o.actor]=result.actor;add(o,result);
      }else if(o.type==="rest_recovery"){
        const a=actor(h,o.actor);req(eq(a,o.before)&&txt(o.qualifying_basis),"Rest before/qualification mismatch");const result=D.recover(a,o.kind,{...o.options,actor_id:o.actor});req(!a.combat,"Active combat recovery requires separate adjudication");h.state.actors[o.actor]=result;add(o,result);
      }else throw Error("Unsupported mechanical operation: "+o.type);
    }
    rr.finish(event.dm_adjudications||[]);
    return {head:h,results};
  }
  function applyTurn(head,domain,event){
    req(head.mode==="synthetic"||head.mode==="shadow","Live activation absent");
    req(domain.checkpoint===head.checkpoint,"Domain projection checkpoint mismatch");
    req(Array.isArray(event.accepted_ids)&&event.accepted_ids.length>0&&new Set(event.accepted_ids).size===event.accepted_ids.length,"Exact accepted event IDs required (synthetic fixtures labelled)");
    req(Array.isArray(event.domain_ops)&&Array.isArray(event.mechanical_ops),"Combined transaction sections required");
    const mechanicalActors=new Set(event.mechanical_ops.flatMap(o=>[o.actor,...(o.entries||[]).map(x=>x.id)].filter(Boolean)));
    for(const o of event.operations)if(["hp","resource"].includes(o.type)&&mechanicalActors.has(o.actor))throw Error("Ambiguous duplicate mechanical and generic actor mutation");
    req(W,"Global world-clock adapter required");
    req(!event.domain_ops.some(o=>o.type==="scheme_review"),"Use one global npc_review, not duplicate scheme operations");
    const world=W.resolve(domain,head.state.clock,event.clock,event);
    // The world-clock adapter owns elapsed scheme checks; base reducer handles non-clock typed operations only.
    const raw=R.applyTurn(head,{...event,clock:head.state.clock,world_review:undefined});
    const resolved=applyMechanics(raw,event,event.mechanical_ops,event.accepted_ids);
    resolved.head.state.clock=clone(event.clock);
    const nextDomain=D.apply(world.domain,event.domain_ops,event.accepted_ids);
    nextDomain.checkpoint=resolved.head.checkpoint;
    // Prevent duplicate or divergent rations/feed accounting: one exact mirror must agree.
    for(const [name,supply] of [["Rations (1 day)","ration_days"],["Feed (1 day)","feed_days"]]){
      const row=nextDomain.state.inventory[D.pair("v",name)];
      if(row&&own(resolved.head.state.supplies,supply))req(row.quantity===resolved.head.state.supplies[supply],"Packed supply mirror mismatch");
    }
    R.validateHead(resolved.head);
    return {head:resolved.head,domain:nextDomain,results:resolved.results};
  }
  function plan(head,domain,event,existing,branch){
    req(/^runtime-v2\/[a-z0-9][a-z0-9-]*$/.test(branch),"Combined shadow writer cannot target main");
    if(existing!==null){req(eq(existing,event)&&head.last_event_id===event.event_id&&domain.checkpoint===head.checkpoint,"Conflicting prior combined event");return {status:"idempotent",tree_elements:[],head,domain}}
    const n=applyTurn(head,domain,event),root=head.mode==="synthetic"?"campaigns/_runtime-smoke":"campaigns/"+head.campaign_id;
    return {status:"prepared",...n,tree_elements:[{path:root+"/events/"+event.event_id+".json",mode:"100644",type:"blob",content:R.json(event)},{path:root+"/live/head.json",mode:"100644",type:"blob",content:R.json(n.head)},{path:root+"/state/domains.preview.json",mode:"100644",type:"blob",content:R.json(n.domain)}]};
  }
  return {rollReader,applyMechanics,applyTurn,plan};
})
