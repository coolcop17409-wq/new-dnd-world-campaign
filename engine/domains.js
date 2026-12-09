(function createDomains(R,A,M){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(o,k)=>Object.hasOwn(o,k),txt=x=>typeof x==="string"&&x.trim().length>0;
  const int=x=>Number.isSafeInteger(x),nn=x=>int(x)&&x>=0;
  const pair=(...a)=>JSON.stringify(a);
  const copy=R.clone,eq=R.equal;
  const ids={Valenthia:"v",Cirren:"cirren",Fenar:"fenar"};
  function indexed(rows,key){const out=Object.create(null);for(const row of rows){const k=key(row);req(txt(k)&&!own(out,k),"Duplicate domain identity "+k);out[k]=row}return out}
  function compile(sources,pins,checkpoint,source_commit){
    const d=JSON.parse(sources["dashboard/dashboard.json"]);req(d.tracker_status==="PASS"&&d.estate_status==="PASS","Unverified dashboard projection");
    const inventory=[];
    for(const [name,rows] of Object.entries(d.inventory)){
      req(own(ids,name),"Unknown inventory owner");for(const row of rows){
        const qty=Number(row.qty);req(txt(row.item)&&row.qty!==""&&Number.isFinite(qty)&&qty>=0,"Invalid inventory quantity");
        const untracked=typeof row.quantity_display==="string"&&row.quantity_display.startsWith("Unlimited");
        const supply=name==="Valenthia"&&["Rations (1 day)","Feed (1 day)"].includes(row.item);
        inventory.push({id:pair(ids[name],row.item),owner:ids[name],item:row.item,quantity:qty,raw:row,policy:untracked?"untracked_marker":supply?"supply_mirror":"source_adjudication_required",physical_ownership:"not_inferred"});
      }
    }
    const rel=[];
    for(const path of ["data/npcs/relationships.csv","prep/dm-only/npcs/relationships.csv"])for(const r of A.csv(sources[path]))rel.push({...r,id:pair(path,r.from_id,r.to_id),visibility:path.startsWith("prep/")?"dm":"mixed",owner_path:path});
    const schemes=A.parseSchemes(Object.fromEntries(["data/npcs/schemes.csv","prep/dm-only/npcs/schemes.csv"].map(p=>[p,sources[p]])));
    const stock=A.csv(sources["trackers/csv/magic-shops/stock.csv"]).map(r=>{
      const qty=Number(r["Units on hand"]);req(r["Units on hand"]!==""&&nn(qty),"Invalid stock quantity");
      return {id:pair(r.Settlement,r.Dealer,r.Lot),settlement:r.Settlement,dealer:r.Dealer,lot:r.Lot,quantity:qty,price_gp:r["GP per unit"],status:r.Status,reference:r["Item reference"],source_path:"trackers/csv/magic-shops/stock.csv",raw:r};
    });
    const arcs=A.csv(sources["prep/dm-only/quest-delivery/arcs.csv"]),hooks=A.csv(sources["prep/dm-only/quest-delivery/hooks.csv"]);
    for(const h of hooks)req(arcs.some(a=>a.id===h.arc),"Orphan quest hook "+h.id);
    return {schema_version:1,mode:"shadow_domain_projection",source_commit,checkpoint,source_pins:copy(pins),state:{
      inventory:indexed(inventory,r=>r.id),relationships:indexed(rel,r=>r.id),schemes:copy(schemes),market:indexed(stock,r=>r.id),estates:copy(d.estates),estate_coverage:copy(d.estate_accounting_coverage),quest_catalog:indexed(arcs,r=>r.id),quest_hooks:indexed(hooks,r=>r.id),quest_status_text:sources["campaign/continuity/quests.md"].split("\n").filter(l=>l.startsWith("|")&&!/^\|[- :|]+\|$/.test(l)),quest_runtime_text:sources["runtime/QUEST_DELIVERY.md"],knowledge:{},communications:{},quest_changes:{},adjudicated_facts:{},journal_legs:[]
    },notes:["No imported quantity is presumed physical, transferable or owned from sheet location alone.","Historical purchase/memorandum rows, unlimited dart marker, shared custody, old item text and stale quoted terms are preserved, not interpreted as new assets.","Quest catalogue does not imply accepted quests. Exact played owner text remains authoritative. Unknown historical individual knowledge is not silently populated.","Estate balances/coverage and stock rows are projections. Existing Python and market validators own financial replay; no second posting or due-date income."]};
  }
  const auth=(o,player=true)=>{req(o.authorization&&txt(o.authorization.evidence)&&["player","standing_delegation","dm_independent","rules_consequence"].includes(o.authorization.kind),"Missing authorization");if(player)req(["player","standing_delegation","rules_consequence"].includes(o.authorization.kind),"Player choice not authorized")};
  function before(map,key,expected){req(own(map,key)&&eq(map[key],expected),"Stale or missing domain before: "+key)}
  function evidence(op,accepted){req(txt(op.evidence)&&txt(op.source_event)&&accepted.has(op.source_event),"Operation lacks linked accepted event")}
  function apply(domain,operations,acceptedIds){
    req(domain.mode==="shadow_domain_projection"&&Array.isArray(operations)&&Array.isArray(acceptedIds)&&new Set(acceptedIds).size===acceptedIds.length,"Domain event invalid");
    const next=copy(domain),s=next.state,accepted=new Set(acceptedIds),legs=new Set(s.journal_legs.map(x=>x.id));
    for(const o of operations){
      evidence(o,accepted);
      if(o.type==="inventory_delta"){
        req(txt(o.key)&&own(s.inventory,o.key),"Unknown inventory row");const row=s.inventory[o.key];
        auth(o,row.owner==="v");req(row.policy!=="untracked_marker","Unlimited item marker cannot be debited");
        req(row.quantity===o.before&&Number.isSafeInteger(o.delta)&&o.delta!==0&&nn(o.after)&&o.before+o.delta===o.after,"Inventory quantity mismatch");
        req(txt(o.classification)&&txt(o.custody_basis),"Inventory identity/custody not adjudicated");
        row.quantity=o.after;row.last_event=o.source_event;row.physical_ownership=o.classification;row.custody_basis=o.custody_basis;
      }else if(o.type==="inventory_transfer"){
        req(o.from!==o.to&&own(s.inventory,o.from)&&own(s.inventory,o.to),"Unknown or identical transfer rows");
        const a=s.inventory[o.from],b=s.inventory[o.to];auth(o,a.owner==="v"||b.owner==="v");
        req(a.policy==="source_adjudication_required"&&b.policy==="source_adjudication_required"&&a.item===b.item&&nn(o.quantity)&&o.quantity>0,"Transfer item/policy mismatch");
        req(a.quantity===o.from_before&&b.quantity===o.to_before&&a.quantity>=o.quantity&&txt(o.custody_basis)&&txt(o.title_after),"Transfer proof/balance");
        a.quantity-=o.quantity;b.quantity+=o.quantity;a.last_event=b.last_event=o.source_event;b.physical_ownership=o.title_after;b.custody_basis=o.custody_basis;
      }else if(o.type==="relationship"){
        req(txt(o.key)&&o.after&&txt(o.after.from_id)&&txt(o.after.to_id)&&o.after.from_id!==o.after.to_id&&["mixed","dm"].includes(o.after.visibility)&&txt(o.after.basis),"Invalid directed relationship");
        auth(o,o.after.from_id==="v");req(o.key===pair(o.after.owner_path,o.after.from_id,o.after.to_id),"Relationship identity mismatch");
        req(["data/npcs/relationships.csv","prep/dm-only/npcs/relationships.csv"].includes(o.after.owner_path),"Wrong relationship owner");
        req(o.after.visibility===(o.after.owner_path.startsWith("prep/")?"dm":"mixed"),"Relationship visibility mismatch");
        if(o.before===null)req(!own(s.relationships,o.key),"Relationship already exists");else before(s.relationships,o.key,o.before);
        s.relationships[o.key]={...copy(o.after),id:o.key,last_event:o.source_event};
      }else if(o.type==="knowledge"){
        req(txt(o.fact_id)&&txt(o.holder)&&txt(o.statement)&&["dm","player_known","actor_private"].includes(o.visibility)&&["observation","delivered","inference","explicit_correction"].includes(o.basis),"Knowledge record invalid");
        const key=pair(o.holder,o.fact_id),prior=own(s.knowledge,key)?s.knowledge[key]:null;req(eq(prior,o.before),"Stale knowledge");
        if(o.basis==="delivered"){req(txt(o.sender)&&own(s.knowledge,pair(o.sender,o.fact_id))&&s.knowledge[pair(o.sender,o.fact_id)].statement===o.statement&&txt(o.delivery_evidence),"Sender lacks fact or actual delivery missing")}
        if(o.visibility==="player_known")req(o.holder==="v"&&txt(o.disclosure_evidence),"Unproven player disclosure");
        s.knowledge[key]={holder:o.holder,fact_id:o.fact_id,statement:o.statement,visibility:o.visibility,basis:o.basis,source_event:o.source_event,evidence:o.evidence};
      }else if(o.type==="communication"){
        req(txt(o.message_id)&&txt(o.sender)&&txt(o.recipient)&&o.sender!==o.recipient&&["dispatched","in_transit","delivered","failed","cancelled"].includes(o.after),"Communication invalid");
        req(!["__proto__","constructor","prototype"].includes(o.message_id),"Unsafe message ID");const prev=own(s.communications,o.message_id)?s.communications[o.message_id]:null;req(eq(prev,o.before),"Communication before mismatch");auth(o,o.sender==="v");
        if(!prev)req(o.after==="dispatched"&&txt(o.route),"First record must be an actual dispatch");
        else {req(prev.sender===o.sender&&prev.recipient===o.recipient&&!["delivered","failed","cancelled"].includes(prev.status),"Message identity/terminal state");req(o.after!=="dispatched","Duplicate dispatch")}
        if(o.after==="delivered")req(txt(o.delivery_evidence),"No presumed arrival from elapsed time");
        s.communications[o.message_id]={sender:o.sender,recipient:o.recipient,status:o.after,route:prev?.route||o.route,source_event:o.source_event,evidence:o.evidence};
      }else if(o.type==="quest_status"){
        req(own(s.quest_catalog,o.arc)&&["introduced","accepted","progress","declined","deferred","resumed","closed"].includes(o.after),"Invalid quest disposition");
        const prior=s.quest_changes[o.arc]||null;req(eq(prior,o.before),"Quest status before mismatch");
        if(["accepted","declined","deferred","resumed"].includes(o.after)){auth(o);req(o.authorization.kind!=="rules_consequence","Quest choice must be player-authored")}
        if(prior?.status==="closed")req(false,"Closed arc needs separate correction or sequel");
        if(prior?.status==="declined")req(o.after==="resumed","Refused arc cannot reopen automatically");
        if(o.after==="deferred")req(txt(o.return_trigger),"Deferral requires actual return trigger");
        s.quest_changes[o.arc]={status:o.after,source_event:o.source_event,evidence:o.evidence,return_trigger:o.return_trigger||null};
      }else if(o.type==="scheme_review"){
        req(own(s.schemes,o.scheme_id),"Unknown independent scheme");const row=s.schemes[o.scheme_id];req(row.last_review===o.previous&&["acted","held","ended","choice","reused","blocked"].includes(o.outcome)&&txt(o.receipt_id),"Scheme predecessor mismatch");
        req(o.next_check==="signal"||o.next_check==="closed"||A.moment(o.next_check)>A.moment(o.at),"Scheme next check must follow elapsed attempt");
        req(o.outcome!=="ended"||o.next_check==="closed","Ended scheme must close");req(txt(o.wake_on),"Scheme wake signal required");
        row.last_review=o.receipt_id;row.last_verified_milestone=o.evidence;row.next_check=o.next_check;row.wake_on=o.wake_on;row.last_event=o.source_event;
      }else if(o.type==="journal_leg"){
        req(["character","estate","blackthorn","market","npc"].includes(o.domain)&&txt(o.id)&&!legs.has(o.id)&&o.row&&typeof o.row==="object"&&txt(o.owner_path),"Invalid/duplicate journal leg");
        const allowed={character:"data/characters/events.csv",estate:"data/estate/events.csv",blackthorn:"data/estate/blackthorn-operations-events.csv",market:"trackers/csv/magic-shops/events.csv",npc:"data/npcs/events.csv"};
        req(allowed[o.domain]===o.owner_path,"Wrong journal owner");req(txt(o.validation_basis),"Legacy domain validator required");
        auth(o,!!o.player_spend);legs.add(o.id);s.journal_legs.push({...copy(o),status:"candidate_not_posted"});
      }else if(o.type==="adjudicated_fact"){
        req(txt(o.key)&&txt(o.owner_path)&&txt(o.rule_source)&&["dm","mixed","player_known"].includes(o.visibility),"Unscoped DM adjudication");
        req(!["__proto__","constructor","prototype"].includes(o.key),"Unsafe fact key");const prior=own(s.adjudicated_facts,o.key)?s.adjudicated_facts[o.key]:null;req(eq(prior,o.before),"Adjudicated fact mismatch");
        req(o.after!==undefined&&o.after!==null,"Missing actual result");if(o.player_choice)auth(o);
        s.adjudicated_facts[o.key]={value:copy(o.after),owner_path:o.owner_path,rule_source:o.rule_source,visibility:o.visibility,source_event:o.source_event,evidence:o.evidence};
      }else throw Error("Unsupported domain operation: "+o.type);
    }
    return next;
  }
  function preShortRest(actor,opts){
    const a=copy(actor),r=a.resources,policy=M.actorRules(opts.actor_id)?.pre_short_rest;req(a.controller==="player"&&policy&&(policy.psi_recovery||policy.second_wind)&&opts.planned===true&&opts.safe_bonus_actions===true,"Pre-rest priority requires actor-specific standing delegation and actual planned safe Short Rest");
    const result={actor:a,changes:[]};const psi=r["Psionic Energy Dice"],pr=r["Psi Recovery"],sw=r["Second Wind"];
    req((!policy.psi_recovery||psi&&pr)&&(!policy.second_wind||sw&&a.hp),"Current authorized actor counters required");
    if(policy.psi_recovery&&pr.current===1&&psi.current<psi.max){pr.current=0;psi.current++;result.changes.push("Psi Recovery 1→0; Psi die +1")}
    if(policy.second_wind&&sw.current===1&&a.hp.current<a.hp.max){req(int(opts.second_wind_face)&&opts.second_wind_face>=1&&opts.second_wind_face<=10&&nn(opts.fighter_level),"Actual Second Wind face and Fighter level required");sw.current=0;const gain=Math.min(a.hp.max-a.hp.current,opts.second_wind_face+opts.fighter_level);a.hp.current+=gain;result.changes.push("Second Wind 1→0; HP +"+gain)}
    else req(opts.second_wind_face===undefined||opts.second_wind_face===null,"Unneeded Second Wind roll");
    return result;
  }
  function recover(actor,kind,{qualified,hit_dice_restore=0,actor_id=null}={}){
    req(["short","long"].includes(kind)&&qualified===true,"Qualifying actual rest required");const a=copy(actor),r=a.resources;
    const short=new Set(["Second Wind","Action Surge","Psi Recovery","Superiority Dice","Channel Divinity"]);
    const long=new Set([...short,"Psionic Energy Dice","Knowledge from Past Life","Psychic Whispers free use","Rage","Shift","Harness Divine Power"]);
    for(const [name,p] of Object.entries(r)){
      if(!p.max||name==="Prepared Spells"||name.includes("RETIRED"))continue;
      if(name==="Martial Points"){const policy=M.rules.parameters.martial;req(policy&&M.actorRules(actor_id)?.martial_enrolled===true,"Martial Points not enabled for this actor");if(policy.recovery.includes(kind))p.current=p.max;continue}
      if(short.has(name)||kind==="long"&&(long.has(name)||/^Spell Slots \(/.test(name)))p.current=p.max;
    }
    if(kind==="short"){req(hit_dice_restore===0,"Short Rest does not restore Hit Dice")}
    else {req(a.hp&&a.hp.current>0,"Zero HP/death needs adjudication");a.hp.current=a.hp.max;const hd=r["Hit Dice"];if(hd){req(nn(hit_dice_restore)&&hit_dice_restore<=Math.max(1,Math.floor(hd.max/2))&&hd.current+hit_dice_restore<=hd.max,"Hit Dice recovery exceeds actual limit");hd.current+=hit_dice_restore}else req(hit_dice_restore===0,"Unknown Hit Dice pool")}
    return a;
  }
  return {compile,apply,preShortRest,recover,pair};
})
