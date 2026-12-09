(function createActions(R,M,profile){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(o,k)=>o&&Object.hasOwn(o,k),txt=x=>typeof x==="string"&&x.trim().length>0,nn=x=>Number.isSafeInteger(x)&&x>=0,pos=x=>nn(x)&&x>0,clone=R.clone,eq=R.equal;
  const moment=x=>{req(x&&nn(x.day)&&nn(x.minute)&&x.minute<1440,"Exact fictional clock required");return x.day*1440+x.minute};
  function plan(packet,actions,rng,clock){
    req(packet&&packet.state&&Array.isArray(actions)&&actions.length>0&&actions.length<=32,"Explicit bounded action list required");
    const state=clone(packet.state),effects=[],roll_uses=[],results=[],seen=new Set(),rolls=new Map(),used=new Set();
    for(const b of rng?.receipts||[])for(const r of b.rolls||[]){const ref=b.batch_id+"/"+r.id;req(!rolls.has(ref),"Duplicate supplied roll");rolls.set(ref,r)}
    let elapsed=null;
    function actor(id){req(own(state.actors,id),"Unknown actor "+id);return state.actors[id]}
    function emit(a,path,after,owner=a.owner_path){
      req(txt(owner)&&own(packet.source_pins,owner),"Action owner must be pinned");
      let parent=state;for(const k of path.slice(0,-1)){req(own(parent,k)&&parent[k]&&typeof parent[k]==="object","Unknown action state path");parent=parent[k]}
      const k=path.at(-1),exists=own(parent,k),before=exists?clone(parent[k]):null;
      if(exists&&eq(before,after))return;
      effects.push({event_id:a.event_id,owner_path:owner,path,op:exists?"set":"add",before,after:clone(after),basis:a.basis,rule_source:a.rule_source,authorization:clone(a.authorization),player_choice:a.player_choice});
      parent[k]=clone(after);
    }
    function take(a,ref,sides,calculation){
      const r=rolls.get(ref);req(r&&r.sides===sides&&!used.has(ref),"Missing, reused or wrong die reference");used.add(ref);
      roll_uses.push({ref,event_id:a.event_id,calculation,rule_source:a.rule_source});return clone(r.faces)
    }
    function authority(a,id){if(actor(id).controller==="player")req(["player","standing_delegation","explicit_correction"].includes(a.authorization.kind),"Actual player authority required for this action")}
    function time(a){req(elapsed===null&&pos(a.elapsed_minutes)&&moment(clock)-moment(state.clock)===a.elapsed_minutes,"Elapsed action must match the single accepted interval");elapsed=a.elapsed_minutes}
    function recover(a,id,kind){
      const ac=actor(id);req(ac.hp&&ac.hp.current>0&&!ac.combat&&state.combat===null,"Rest recovery requires noncombat living actor");
      const short=new Set(["Second Wind","Action Surge","Psi Recovery","Superiority Dice","Channel Divinity"]),long=new Set([...short,"Psionic Energy Dice","Knowledge from Past Life","Psychic Whispers free use","Rage","Shift","Harness Divine Power"]);
      const expected=[];
      for(const [k,p] of Object.entries(ac.resources)){
        if(!p.max||k==="Prepared Spells"||k.includes("RETIRED")||k==="Hit Dice")continue;
        if(k==="Martial Points"){const mp=M.rules.parameters.martial;req(mp&&M.actorRules(id)?.martial_enrolled===true,"Unenrolled MP");if(mp.recovery.includes(kind))expected.push(k)}
        else if(short.has(k)||kind==="long"&&(long.has(k)||/^Spell Slots \(/.test(k)))expected.push(k);
      }
      req(Array.isArray(a.recover_keys)&&eq([...a.recover_keys].sort(),expected.sort()),"List every supported qualifying recovery pool exactly");
      const recovered=M.restorePools(ac.resources,expected);for(const k of expected)emit(a,["actors",id,"resources",k,"current"],recovered[k].current);
      if(kind==="long"){
        emit(a,["actors",id,"hp","current"],ac.hp.max);
        const hd=ac.resources["Hit Dice"];req(nn(a.hit_dice_restore)&&(!hd?a.hit_dice_restore===0:a.hit_dice_restore===Math.min(hd.max-hd.current,Math.max(1,Math.floor(hd.max/2)))),"Exact 2014 Hit Dice recovery required");
        if(hd)emit(a,["actors",id,"resources","Hit Dice","current"],hd.current+a.hit_dice_restore);
      }else req(a.hit_dice_restore===undefined||a.hit_dice_restore===0,"Short Rest cannot restore Hit Dice");
      return expected;
    }
    for(const a of actions){
      req(a&&txt(a.id)&&!seen.has(a.id)&&txt(a.event_id)&&txt(a.owner_path)&&txt(a.basis)&&txt(a.rule_source)&&a.authorization&&txt(a.authorization.evidence)&&typeof a.player_choice==="boolean","Action requires identity, event, owner, source and actual authority");seen.add(a.id);
      if(a.kind==="currency_transfer"){
        req(a.from!==a.to&&pos(a.amount_cp)&&txt(a.agreement_basis),"Exact agreed transfer required");authority(a,a.from);const x=actor(a.from),y=actor(a.to);req(nn(x.purse_cp)&&nn(y.purse_cp)&&x.purse_cp>=a.amount_cp&&Number.isSafeInteger(y.purse_cp+a.amount_cp),"Known funded balances required");
        emit(a,["actors",a.from,"purse_cp"],x.purse_cp-a.amount_cp);emit(a,["actors",a.to,"purse_cp"],y.purse_cp+a.amount_cp,a.recipient_owner_path||a.owner_path);results.push({id:a.id,amount_cp:a.amount_cp});
      }else if(a.kind==="ability_use"){
        authority(a,a.actor);const ac=actor(a.actor);req(own(ac.resources,a.pool)&&pos(a.cost)&&!a.pool.includes("RETIRED")&&!["Prepared Spells","Hit Dice"].includes(a.pool),"Known spendable resource required");
        if(a.pool==="Martial Points"){const mp=M.martialPlan({actor_id:a.actor,exploit_id:a.exploit_id,pool:ac.resources[a.pool],points:a.cost,proficient:a.proficient??null});emit(a,["actors",a.actor,"resources",a.pool,"current"],mp.after);results.push({id:a.id,...mp})}
        else{req(txt(a.eligibility_basis),"Actual ability eligibility required");const next=M.resourceDelta(ac.resources[a.pool],-a.cost);emit(a,["actors",a.actor,"resources",a.pool,"current"],next.current);results.push({id:a.id,cost:a.cost,remaining:next.current})}
      }else if(a.kind==="single_attack"){
        req(a.actor!==a.target&&txt(a.tactical_basis)&&txt(a.defenses_basis)&&a.whole_action_or_single_bonus_reaction===true,"Supported single attack needs actual tactical and defense basis; no Extra Attack inference");authority(a,a.actor);
        const attacker=actor(a.actor),target=actor(a.target),c=state.combat,b=c?.budgets?.[a.actor];
        req(c&&b&&["action","bonus","reaction"].includes(a.budget)&&target.combat&&eq(target.hp,target.combat.hp)&&nn(target.ac)&&target.ac>0,"Exact initialized combat/AC/budget required");
        if(a.budget!=="reaction")req(c.order[c.index].id===a.actor,"Not the actor's turn");
        req(attacker.hp&&attacker.hp.current>0,"Attacker unavailable");if(attacker.combat)req(attacker.combat.life==="conscious"&&!attacker.combat.conditions.some(x=>["incapacitated","paralyzed","petrified","stunned","unconscious"].includes(x.kind)),"Attacker incapacitated");
        const atk={faces:take(a,a.attack_ref,20,"Attack check"),mode:a.mode||"normal",modifier:a.modifier,ac:target.ac,cover:a.cover??0,crit:a.crit??20},check=M.attack(atk);
        let damage=null,save=null;
        if(check.hit){req(a.damage&&Array.isArray(a.damage.groups)&&a.adjustments,"Actual hit needs damage evidence");damage={...a.damage,groups:a.damage.groups.map(g=>({count:g.count,sides:g.sides,double_on_crit:g.double_on_crit,faces:take(a,g.ref,g.sides,"Damage dice")}))};if(a.concentration_save)save={...a.concentration_save,faces:take(a,a.concentration_save.ref,20,"Concentration save")}}
        else req(a.damage==null&&a.concentration_save==null,"Do not use damage/save rolls on a miss");
        const r=M.resolveAttack({attack_input:atk,damage_input:damage,target:target.combat,adjustments:check.hit?a.adjustments:null,hurt_input:{nonlethal:a.nonlethal===true,melee:a.melee===true,concentration_save:save}});
        const nextBudget=M.spendBudget(b,a.budget);
        emit(a,["combat","budgets",a.actor,a.budget],nextBudget[a.budget]);
        if(check.hit){req(r.actor&&r.actor.hp,"Missing resolved creature");emit(a,["actors",a.target,"hp","current"],r.actor.hp.current,a.target_owner_path||a.owner_path);emit(a,["actors",a.target,"combat"],r.actor,a.target_owner_path||a.owner_path)}
        results.push({id:a.id,attack:r.attack,damage:r.damage});
      }else if(a.kind==="rest"){
        time(a);req(state.combat===null&&Array.isArray(a.participants)&&a.participants.length>0&&new Set(a.participants.map(x=>x.actor)).size===a.participants.length&&txt(a.qualification_basis),"Actual rest participants and qualification required");
        for(const x of a.participants){
          const id=x.actor,ac=actor(id),r=state.rest[id],cfg=M.rules.parameters.rest;
          req(r&&ac.hp&&ac.hp.current>0&&!ac.combat&&own(packet.source_pins,x.owner_path),"Known eligible resting actor and owner required");
          authority(a,id);const e={...a,...x,id:a.id,event_id:a.event_id,kind:a.kind,basis:a.basis,rule_source:a.rule_source,authorization:a.authorization,player_choice:a.player_choice};
          let complete=false,progress=r.progress;
          if(x.rest_kind==="short"){req(M.shortRestEligible({...x.eligibility,actor_id:id,minutes:a.elapsed_minutes}),"Short Rest not qualified");recover(e,id,"short")}
          else if(x.rest_kind==="overnight"){
            req(cfg.mode==="weighted_overnight","Weighted overnight module required");const rr=M.restUnits({...x.eligibility,progress});progress=rr.progress;complete=rr.complete;emit(e,["rest",id,"progress"],progress);
            if(complete)recover(e,id,"long");else if(x.qualifies_short===true){req(M.shortRestEligible({...x.eligibility,actor_id:id,minutes:a.elapsed_minutes,qualifying:true}),"Overnight Short Rest not qualified");recover(e,id,"short")}
          }else if(x.rest_kind==="long"){req(M.standardLongRestEligible({...x.eligibility,minutes:a.elapsed_minutes,start_hp:ac.hp.current}),"Standard Long Rest not qualified");complete=true;recover(e,id,"long")}
          else throw Error("Unknown rest type");
          if(complete){emit(e,["rest",id,"last_full_day"],clock.day);emit(e,["rest",id,"progress"],0)}
          results.push({id:a.id,actor:id,progress,complete});
        }
      }else if(a.kind==="travel_interval"){
        time(a);req(txt(a.route_basis)&&txt(a.actual_supply_basis)&&state.combat===null,"Actual accepted travel and supplies required");authority(a,profile.player_id);
        const after=M.dailySupplies(state.supplies,a.consumed);
        for(const k of ["ration_days","feed_days"])emit(a,["supplies",k],after[k]);
        if(a.occurrence){const o=a.occurrence,day_face=o.day_ref?take(a,o.day_ref,100,"Day travel occurrence")[0]:null,face=o.ref?take(a,o.ref,100,"Travel occurrence")[0]:null;req(!o.day_ref||rolls.get(o.day_ref).faces.length===1,"Single d100 required");req(!o.ref||rolls.get(o.ref).faces.length===1,"Single d100 required");const checked=M.travelOccurrence({...o,day_face,face});req(checked.occurred!==null&&checked.occurred===o.occurred,"Actual occurrence result mismatch");results.push({id:a.id,occurrence:checked})}else results.push({id:a.id,elapsed_minutes:a.elapsed_minutes});
      }else if(a.kind==="quest_milestone"){
        req(txt(a.record_id)&&txt(a.arc)&&["introduced","accepted","progress","declined","deferred","resumed","closed","adjudicated"].includes(a.status)&&["dm","mixed","player_known"].includes(a.visibility)&&txt(a.prior_basis),"Exact quest disposition required");
        if(["accepted","declined","deferred","resumed"].includes(a.status))authority(a,profile.player_id);
        if(a.visibility==="player_known")req(txt(a.disclosure),"Actual player disclosure required");
        const prior=state.domain_facts[a.record_id],before=prior?clone(prior.value):clone(a.before??null);
        req(!prior||prior.kind==="quest"&&prior.value.arc===a.arc,"Quest identity conflict");const fact={kind:"quest",owner_path:a.owner_path,record_id:a.record_id,event_id:a.event_id,visibility:a.visibility,basis:a.basis,before,value:{arc:a.arc,status:a.status}};
        if(a.visibility==="player_known")fact.disclosure=a.disclosure;
        emit(a,["domain_facts",a.record_id],fact);results.push({id:a.id,arc:a.arc,status:a.status});
      }else throw Error("Unsupported action kind");
    }
    return {effects,roll_uses,results};
  }
  function opsFromEffects(effects,pins){return effects.map(e=>{const {before,after,...other}=e,o={...other,before,after,source_pin:pins[e.owner_path]};if(typeof before==="number"&&typeof after==="number")o.delta=after-before;return o})}
  function compose(C,packet,spec){
    const a=plan(packet,spec.actions,spec.rng_evidence,spec.clock);
    const entry=C.compose(packet,{...spec,effects:[...a.effects,...(spec.effects||[])],roll_uses:[...a.roll_uses,...(spec.roll_uses||[])]});
    entry.runtime_v2.action_plan=clone(spec.actions);return entry;
  }
  function verify(head,entry,tree){
    const v=entry.runtime_v2;if(v.action_plan===undefined)return true;
    const pins=Object.fromEntries(entry.events.flatMap(e=>e.owner_paths).map(p=>[p,tree[p]||null]));
    const p=plan({state:head.state,source_pins:pins},v.action_plan,entry.rng_evidence,v.clock),expected=opsFromEffects(p.effects,pins);
    req(eq(expected,v.operations.slice(0,expected.length)),"Executable action effects differ from exact replay");
    req(eq(p.roll_uses,v.roll_uses.slice(0,p.roll_uses.length)),"Executable action roll accounting differs");
    const overlap=(a,b)=>a.every((x,i)=>b[i]===x)||b.every((x,i)=>a[i]===x);
    req(!v.operations.slice(expected.length).some(o=>expected.some(x=>overlap(x.path,o.path))),"Manual operation overlaps executable action effect");
    return true;
  }
  return {plan,compose,verify};
})
