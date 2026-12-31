import {expireTurn,legacyCombatReplay,deathSaveDue} from './combat-integrity.mjs';
import {isValenthia} from './valenthia.mjs';
import {actorIsPresent} from './local-interaction.mjs';
import {monster2014} from './srd-2014.mjs';
import {creatureInstance} from './regional-creatures.mjs';
import {createHash} from 'node:crypto';

const copy=value=>structuredClone(value);
const text=(value,max=6000)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const need=(condition,message,code='INVALID_ACTION')=>{if(!condition)throw Object.assign(new Error(message),{code});};
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const field=(type,description,extra={})=>({type,description,...extra});
const cell=object({x:field('integer','Actual grid column.'),y:field('integer','Actual grid row.')});
const actorById=(state,id)=>[state.character,...state.party,...state.world.actors].find(actor=>actor.id===id);
const location=state=>state.scene.locationId||state.scene.id;
const conditionName=value=>typeof value==='string'?value:value.kind||value.id||value.name;

export const LOCAL_COMBAT_TOOL={type:'function',name:'start_local_encounter',strict:true,
  description:'Begin an actual local combat using existing present actors and established statistics. This works outside prepared encounters. Supply grounded current tactical positions on a plain logical grid, not an invented image or remote map. The application rolls genuine initiative and creates action budgets; never supply initiative, dice faces, hit results or player actions. Player-initiated hostility requires their actual instruction; NPC hostility follows its own established motive. This starts combat only, never resolves a first attack. Unknown actors/stats must be established from actual sources before calling.',
  parameters:object({operationId:field('string','Stable semantic operation identity.'),encounterId:field('string','New local encounter identity; never reuse an old encounter.'),name:field('string','Public encounter name without secrets.'),triggerKind:field('string','player or npc',{enum:['player','npc']}),triggerActorId:field('string','Actual actor whose hostile act makes initiative necessary.'),participants:field('array','Exactly the current participating actors, including the player. Party members cannot be assigned hostile; friendly independent NPCs may be allies.',{minItems:2,maxItems:28,items:object({actorId:field('string','Existing, present, disclosed actor identity.'),side:field('string','ally or hostile',{enum:['ally','hostile']}),x:field('integer','Grounded current tactical column.'),y:field('integer','Grounded current tactical row.')})}),gridWidth:field('integer','Logical grid width, 2–100 cells.'),gridHeight:field('integer','Logical grid height, 2–100 cells.'),feetPerCell:field('integer','Grounded scale, 5–30 feet per cell.'),blockedCells:field('array','Actual impassable cells, or empty.',{maxItems:300,items:cell}),difficultCells:field('array','Actual difficult terrain cells, or empty.',{maxItems:300,items:cell}),cover:field('array','Actual target cover bonuses: 0, 2 or 5. Full cover belongs in blocked cells.',{maxItems:28,items:object({actorId:field('string','Participating actor.'),bonus:field('integer','0, 2 or 5',{enum:[0,2,5]})})}),basis:field('string','Actual trigger, source-grounded hostility, visible layout and current positions. Preparation alone is not a trigger.'),sourceRefs:field('array','Exact already-read source paths/IDs supporting material facts. Existing local fiction may use empty.',{maxItems:12,items:{type:'string'}})})};

export const END_LOCAL_COMBAT_TOOL={type:'function',name:'end_local_encounter',strict:true,description:'End the current local encounter after an actually recorded ceasefire, surrender, withdrawal or defeat. Cite exact current or accepted operation records from this encounter. A failed or merely proposed escape cannot end combat. This does not move anyone, heal, transfer property, accept unrelated terms or award victory. Player choices require the actual conversation; NPC decisions require their own recorded speech or successful action. Resolve pending reactions first.',parameters:object({operationId:field('string','Stable semantic operation identity.'),encounterId:field('string','The current exact local encounter.'),resolution:field('string','Actual outcome',{enum:['ceasefire','player-withdrawal','npc-withdrawal','player-surrender','npc-surrender','defeat']}),evidence:field('array','Exact operation references establishing the outcome, after this encounter began. Every remaining hostile must have its actual relevant speech/action recorded. Defeat can use empty only if all hostiles are already defeated.',{maxItems:20,items:object({requestId:field('string','Current request or exact accepted local request identity.'),operationId:field('string','Exact recorded operation ID.')})}),basis:field('string','Actual outcome and why initiative has ended. Do not infer successful escape or agreement from a proposal.')})};
export const LOCAL_COMBAT_TOOLS=[LOCAL_COMBAT_TOOL,END_LOCAL_COMBAT_TOOL];

function sourceNames(source){return typeof source==='string'?[source]:source&&typeof source==='object'?['id','path','sourceId','ref','url'].map(key=>source[key]).filter(value=>typeof value==='string'):[];}
function validateSources(ctx,refs){
  need(Array.isArray(refs)&&refs.length<=12&&refs.every(ref=>text(ref,1200)),'Use bounded verified source references.');
  const known=new Set([...(ctx.evidence.sources||[]),...(ctx.state.world.sourceReferences||[]),...[ctx.state.character,...ctx.state.party,...ctx.state.world.actors].flatMap(actor=>actor.sourceReferences||[])].flatMap(sourceNames));
  for(const ref of refs)need(known.has(ref),`Read the actual source before citing ${ref}.`,'SOURCE_REQUIRED');
}

// The source projection intentionally leaves mechanics unknown. Bind only a
// verified, unmodified 2014 MM entry, never a DM-supplied replacement sheet.
function importedSpider(state,actor){
  const original=state.liveState?.actors?.[actor.id];
  if(state.sourceImport?.mode!=='independent-local'||state.rules?.edition!=='2014'||
    actor.localFiction||actor.sourceController!=='dm'||original?.controller!=='dm'||
    original.name!==actor.name||!/^Giant Spider(?: [1-9]\d*)?$/.test(original.name)||
    !/^MM \(2014\) p\. ?328(?:, source pinned in SCENE_CACHE\.md)?$/.test(original.statblock_source))return;
  const sheet=monster2014('Giant Spider|MM',1);
  if(!sheet)return;
  const base=creatureInstance(sheet,'Giant Spider|MM',actor.id,actor.locationId);
  if(original.hp?.max!==base.hp.max||actor.hp?.max!==base.hp.max||
    original.ac!==base.ac||actor.ac!==base.ac||
    [actor,original].some(a=>a.speed!=null&&a.speed!==base.speed||a.initiative!=null&&a.initiative!==base.initiative||
      Object.entries(a.abilities||{}).some(([k,v])=>base.abilities[k]!==v)))return;
  const patch={};
  if(actor.speed==null)patch.speed=base.speed;
  if(actor.initiative==null)patch.initiative=base.initiative;
  if(Object.keys(actor.abilities||{}).length<6)patch.abilities=base.abilities;
  if(Object.keys(patch).length){
    for(const key of ['skills','saves','features'])if(actor[key]?.length===0)patch[key]=base[key];
    for(const key of ['speeds','senses'])if(actor[key]==null)patch[key]=base[key];
    // Preserve the entire Bite and Web text for adjudication. An ordinary
    // damage-only attack would discard poison, paralysis and restraint.
    if(original.web==='ready'&&actor.resources?.length===0&&!actor.sourceReferences.some(s=>s.key===sheet.reference.key))
      patch.resources=[{id:'web',name:'Web (Recharge 5–6)',current:1,max:1,recovery:'special'}];
    patch.sourceUnknowns=(actor.sourceUnknowns||[]).filter(k=>!Object.hasOwn(patch,k));
    patch.sourceReferences=[...actor.sourceReferences,sheet.reference];
  }
  return {patch,reference:sheet.reference};
}

export async function startLocalEncounter(service,ctx,args){
  const state=ctx.state;
  need(!ctx.ooc,'An out-of-character discussion cannot begin combat.','ACTION_AUTHORITY_REQUIRED');
  need(!state.combat,'A combat is already active; continue its actual initiative.');
  for(const id of [args.operationId,args.encounterId])need(text(id,100)&&/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(id),'Use a bounded stable encounter/operation identity.');
  need(text(args.name,200)&&text(args.basis),'Describe the actual encounter and its trigger.');
  need(['player','npc'].includes(args.triggerKind),'Use an actual player or NPC trigger.');
  need(!state.world.encounters.some(row=>row.id===args.encounterId)&&!(state.world.localEncounters||[]).some(row=>row.id===args.encounterId)&&!ctx.content.adventure?.encounters?.some(row=>row.id===args.encounterId),'A used or prepared encounter cannot be replaced.');
  validateSources(ctx,args.sourceRefs);
  need(integer(args.gridWidth,2,100)&&integer(args.gridHeight,2,100)&&integer(args.feetPerCell,5,30),'Use a bounded actual tactical grid and scale.');
  const validCell=position=>position&&integer(position.x,0,args.gridWidth-1)&&integer(position.y,0,args.gridHeight-1);
  for(const cells of [args.blockedCells,args.difficultCells])need(Array.isArray(cells)&&cells.length<=300&&cells.every(validCell)&&new Set(cells.map(p=>`${p.x}:${p.y}`)).size===cells.length,'Terrain cells must be unique and inside the actual grid.');
  const incident=state.world.journey?.incident,region=incident?.regional;
  const regional=!!region?.requiresRoster;
  need(Array.isArray(args.participants)&&args.participants.length>=2&&args.participants.length<=(regional?28:9),'Choose the actual participants within the tactical limit.');
  const ids=args.participants.map(row=>row.actorId),partyIds=new Set([state.character.id,...state.party.map(actor=>actor.id)]);
  need(new Set(ids).size===ids.length&&ids.includes(state.character.id),'Participants must be unique and include the player.');
  need(new Set(args.participants.map(p=>`${p.x}:${p.y}`)).size===ids.length,'Participants need distinct grounded initial positions.');
  const hostileIds=args.participants.filter(row=>row.side==='hostile').map(row=>row.actorId);
  need(hostileIds.length>0,'Combat needs at least one actual hostile participant.');
  if(regional){
    need(incident.severity||region.roster&&region.hostility!=='hostile','Establish actual hostility and roll severity before selecting hostile opposition.');
    need(region.binding?.status==='ready'&&region.roster?.mechanicsPending===false,'Verify the complete selected regional roster before combat.','SOURCE_REQUIRED');
    const selected=region.binding.actorIds;
    need(!incident.combatId&&hostileIds.every(id=>selected.includes(id))&&selected.every(id=>hostileIds.includes(id)),
      'Use the actual selected opposition without substitutions or resizing.');
  }
  const bindings=new Map();
  for(const participant of args.participants){
    let actor=actorById(state,participant.actorId);
    need(actor&&['ally','hostile'].includes(participant.side)&&validCell(participant),'Participant identity, side or actual position is invalid.');
    need(!partyIds.has(actor.id)||participant.side==='ally','This tool cannot turn the player or a companion hostile.');
    need(actorIsPresent(state,actor),'An absent actor cannot be moved into a combat by setup.');
    need(partyIds.has(actor.id)||state.known.actors.some(row=>row.id===actor.id),'Disclose an actually perceived NPC before using this public tactical setup.');
    if(state.sourceImport&&ctx.sourceInitiative!==false&&!partyIds.has(actor.id)){
      const binding=importedSpider(state,actor);
      if(binding){bindings.set(actor.id,binding);actor={...actor,...binding.patch};}
    }
    need(actor.hp&&integer(actor.hp.max,1,10000)&&integer(actor.hp.current,1,actor.hp.max)&&integer(actor.ac,1,40)&&integer(actor.speed,0,300)&&actor.abilities&&['str','dex','con','int','wis','cha'].every(key=>integer(actor.abilities[key],1,30))&&!actor.defeated&&!actor.dead,'Every participant needs established living HP, AC, speed and ability scores; do not guess unknown source values.','UNSUPPORTED_ACTION');
    need(Array.isArray(actor.attacks)&&Array.isArray(actor.resources)&&Array.isArray(actor.conditions)&&Array.isArray(actor.effects),'Participant mechanical records are incomplete.');
    need(!args.blockedCells.some(cell=>cell.x===participant.x&&cell.y===participant.y),'A participant cannot begin inside impassable terrain.');
  }
  if(state.scene.approximate===false&&Number.isFinite(state.scene.coordinateScale)&&state.scene.coordinateScale>0){
    for(let i=0;i<args.participants.length;i++)for(let j=i+1;j<args.participants.length;j++){
      const a=args.participants[i],b=args.participants[j],oldA=state.scene.markers.find(row=>row.id===a.actorId),oldB=state.scene.markers.find(row=>row.id===b.actorId);
      if(oldA&&oldB){const oldDistance=Math.max(Math.abs(oldA.x-oldB.x),Math.abs(oldA.y-oldB.y))*state.scene.coordinateScale,newDistance=Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))*args.feetPerCell;need(Math.abs(oldDistance-newDistance)<0.001,'Combat setup cannot alter already established tactical distances. Record actual movement first.');}
    }
  }
  need(Array.isArray(args.cover)&&args.cover.length<=ids.length&&new Set(args.cover.map(row=>row.actorId)).size===args.cover.length&&args.cover.every(row=>ids.includes(row.actorId)&&[0,2,5].includes(row.bonus)),'Cover must use actual participating targets and valid bonuses.');
  const trigger=actorById(state,args.triggerActorId);
  need(trigger&&ids.includes(trigger.id)&&!trigger.conditions.some(row=>['unconscious','paralyzed','petrified','stunned','incapacitated'].includes(conditionName(row))),'The actual triggering actor must be present and able.');
  if(args.triggerKind==='player'){
    need(trigger.id===state.character.id,'Only the actual player instruction can trigger a player-initiated encounter.');
    need(typeof service.authorizeDMOperation==='function','Player authority review is unavailable.','AUTHORITY_REVIEW_REQUIRED');
    await service.authorizeDMOperation(ctx,{operationId:args.operationId,kind:'combat-initiation',actorId:trigger.id,summary:'The player explicitly begins the stated fight or agreed practice bout, requiring genuine initiative before attacks are resolved. This starts combat without deciding hit results or spending any resource.',changes:{encounterId:args.encounterId,hostileIds,trigger:args.basis},sourceRefs:copy(args.sourceRefs)});
  }else need(trigger.id!==state.character.id&&hostileIds.includes(trigger.id),'An independent hostile NPC must actually trigger NPC-initiated combat.');

  const mapId=`local-map-${createHash('sha256').update(args.encounterId).digest('hex').slice(0,24)}`;
  const gridSize=40,scaleCell=cell=>({x:cell.x*gridSize,y:cell.y*gridSize});
  const map={id:mapId,name:args.name,width:args.gridWidth*gridSize,height:args.gridHeight*gridSize,gridSize,scaleFeet:args.feetPerCell,schematic:true,approximate:false,areas:args.blockedCells.map(cell=>({x:cell.x*gridSize-gridSize/2,y:cell.y*gridSize-gridSize/2,width:gridSize,height:gridSize,label:'Solid cover blocks sight'})),lines:[],labels:[],description:'Logical tactical diagram of the established positions; not scene artwork.',localFiction:true};
  const definition={id:args.encounterId,name:args.name,locationId:state.scene.id,actualLocationId:location(state),mapId,actorIds:ids.filter(id=>id!==state.character.id),hostileIds,allyIds:ids.filter(id=>!hostileIds.includes(id)),positions:args.participants.map(row=>{const z=state.scene.markers?.find(p=>p.id===row.actorId)?.z;return {id:row.actorId,...scaleCell(row),...(bindings.has(row.actorId)&&Number.isFinite(z)?{z}:{})};}),blockedCells:args.blockedCells.map(scaleCell),difficultCells:args.difficultCells.map(scaleCell),cover:Object.fromEntries(args.cover.map(row=>[row.actorId,row.bonus])),localFiction:true,sourceReferences:copy(args.sourceRefs),trigger:{kind:args.triggerKind,actorId:trigger.id,basis:args.basis,requestId:ctx.request.requestId,operationId:args.operationId,expectedRevision:ctx.request.expectedRevision}};
  const priorDefinitions=state.world.localEncounters,priorMaps=state.world.localTacticalMaps;
  if(regional)definition.regional=true;
  state.world.localEncounters=[...(priorDefinitions||[]),definition];state.world.localTacticalMaps=[...(priorMaps||[]),map];
  // Stage the derived sheets only after geometry and authority have passed.
  // Restore the exact objects if manual initiative pauses or a die fails.
  const previousActors=state.world.actors;
  if(bindings.size)state.world.actors=previousActors.map(a=>bindings.has(a.id)?{...a,...bindings.get(a.id).patch}:a);
  let result;
  try{result=service.startEncounter(ctx,{operationId:args.operationId,encounterId:args.encounterId,basis:args.basis,sharedInitiative:new Set(bindings.keys())});}
  catch(error){state.world.actors=previousActors;if(priorDefinitions===undefined)delete state.world.localEncounters;else state.world.localEncounters=priorDefinitions;if(priorMaps===undefined)delete state.world.localTacticalMaps;else state.world.localTacticalMaps=priorMaps;throw error;}
  if(bindings.size){
    const reference=bindings.values().next().value.reference;
    if(!ctx.evidence.sources.some(row=>row.sha256===reference.sha256))ctx.evidence.sources.push(reference);
  }
  if(regional)incident.combatId=args.encounterId;
  ctx.evidence.operations.push({id:args.operationId,kind:'start-local-encounter',basis:args.basis,sourceReferences:copy(args.sourceRefs),result:copy(result),preparationOnly:false});
  ctx.evidence.outcomes.push({action:'combat-start',...copy(result)});
  state.world.events.push({id:`${ctx.request.requestId}:${args.operationId}`,kind:'combat-start',at:copy(state.clock),encounterId:args.encounterId,basis:args.basis,sourceReferences:copy(args.sourceRefs),privateToDM:false});
  ctx.changed=true;ctx.performed=true;
  return{ok:true,...result,hostileIds:copy(hostileIds),noAttackResolved:true};
}

export async function endLocalEncounter(service,ctx,args){
  const state=ctx.state,combat=state.combat,definition=(state.world.localEncounters||[]).find(row=>row.id===args.encounterId),encounter=state.world.encounters.find(row=>row.id===args.encounterId);
  need(!ctx.ooc,'Out-of-character discussion cannot conclude combat.','ACTION_AUTHORITY_REQUIRED');
  need(text(args.operationId,100)&&/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(args.operationId)&&text(args.basis),'Use an actual outcome and stable operation identity.');
  need(combat&&combat.encounterId===args.encounterId&&definition&&encounter?.status==='active','End only the actual active local encounter.');
  need(!combat.pendingReaction,'Resolve the actual pending reaction before concluding the encounter.');
  need(['ceasefire','player-withdrawal','npc-withdrawal','player-surrender','npc-surrender','defeat'].includes(args.resolution),'Use a supported actual encounter outcome.');
  need(Array.isArray(args.evidence)&&args.evidence.length<=20,'Use bounded exact outcome evidence.');
  const evidence=args.evidence.map(ref=>{
    need(ref&&text(ref.requestId,180)&&text(ref.operationId,180),'Evidence needs an exact local request and operation.');
    let rows;
    if(ref.requestId===ctx.request.requestId)rows=ctx.evidence.operations;
    else{const prior=service.store.request(ctx.id,ref.requestId);need(prior?.status==='committed'&&(prior.requestId===definition.trigger.requestId||prior.expectedRevision>definition.trigger.expectedRevision),'Outcome evidence must be accepted in this campaign after the encounter began.');rows=prior.result?.evidence?.operations||[];}
    const index=rows.findIndex(row=>row.id===ref.operationId),operation=rows[index];
    need(operation&&operation.preparationOnly!==true,'The cited actual operation is missing or only preparation.');
    if(ref.requestId===definition.trigger.requestId){const start=rows.findIndex(row=>row.id===definition.trigger.operationId);need(start>=0&&index>start,'An event before initiative cannot establish this encounter’s ending.');}
    return{reference:copy(ref),kind:operation.kind,result:copy(operation.result),basis:operation.basis};
  });
  const alive=definition.hostileIds.filter(id=>{const actor=actorById(state,id);return actor&&!actor.defeated&&actor.hp?.current>0;});
  const actualAttempt=id=>evidence.some(row=>row.kind==='attempt'&&row.result.actorId===id&&row.result.outcome==='succeeded'&&row.result.combatPurpose==='withdrawal'&&row.result.encounterId===args.encounterId);
  const actualAgreement=(id,kinds)=>evidence.some(row=>row.kind==='relationship'&&row.result.fromId===id&&row.result.toId===state.character.id&&row.result.agreement?.encounterId===args.encounterId&&kinds.includes(row.result.agreement.kind));
  if(!legacyCombatReplay(ctx)&&isValenthia(state))
    need(!combat.order.some(o=>deathSaveDue(actorById(state,o.id))),'Resolve outstanding death saves or stabilization in initiative first.');
  if(args.resolution==='defeat')need(alive.length===0,'Living opposition is not defeated merely because a result was requested.');
  else if(args.resolution==='player-withdrawal')need(actualAttempt(state.character.id),'An actual successful withdrawal must be recorded first; a failed or uncertain attempt cannot end combat.');
  else if(args.resolution==='npc-withdrawal')need(alive.length>0&&alive.every(actualAttempt),'Every remaining hostile must have actually completed its recorded withdrawal.');
  else {const kinds=args.resolution==='npc-surrender'?['surrender']:args.resolution==='player-surrender'?['ceasefire']:['ceasefire'];need(alive.length>0&&alive.every(id=>actualAgreement(id,kinds)),'Every remaining hostile needs its actual typed agreement or surrender for this encounter; dialogue, refusal and proposed terms are not agreement.');}
  if(['ceasefire','player-withdrawal','player-surrender','npc-surrender'].includes(args.resolution)){
    need(typeof service.authorizeDMOperation==='function','Player authority review is unavailable.','AUTHORITY_REVIEW_REQUIRED');
    await service.authorizeDMOperation(ctx,{operationId:args.operationId,kind:'combat-conclusion',actorId:state.character.id,summary:`Conclude initiative by ${args.resolution} based on these actually recorded outcomes. Verify the player explicitly makes or accepts this choice; do not infer surrender, mercy, acceptance of terms or successful escape. This does not move, heal, spend or transfer anything.`,changes:{encounterId:args.encounterId,resolution:args.resolution,evidence,basis:args.basis},sourceRefs:[]});
  }
  if(!legacyCombatReplay(ctx))expireTurn(state,null,'end-combat');
  else for(const row of combat.order){const actor=actorById(state,row.id);if(actor)actor.effects=(actor.effects||[]).filter(effect=>!(effect.until==='start-of-next-turn'&&['dodge','shield'].includes(effect.id)));}
  encounter.status='resolved';encounter.resolution=args.resolution;encounter.resolvedAt=copy(state.clock);encounter.resolutionEvidence=copy(args.evidence);state.combat=null;
  const result={encounterId:args.encounterId,resolution:args.resolution,description:args.basis,noMovementOrResourceChange:true};
  ctx.evidence.operations.push({id:args.operationId,kind:'end-local-encounter',basis:args.basis,result:copy(result),preparationOnly:false});ctx.evidence.outcomes.push({action:'combat-end',...copy(result)});
  state.world.events.push({id:`${ctx.request.requestId}:${args.operationId}`,kind:'combat-end',encounterId:args.encounterId,resolution:args.resolution,at:copy(state.clock),summary:args.basis,evidence:copy(args.evidence),privateToDM:false});ctx.changed=true;ctx.performed=true;
  return{ok:true,...result};
}

export const LOCAL_COMBAT_GUIDE=`For an actual fight outside prepared encounters, use start_local_encounter after establishing present participants and their source-grounded statistics. Supply exact current positions on a plain logical grid; this never moves actors or supplies artwork. The tool rolls initiative and creates budgets, without resolving a first attack. Continue through ordinary resolve_action, npc_turn, general effects and exact turn budgets. Do not make a player act before their turn or turn a friendly participant hostile. Use end_local_encounter when actual opposition ends through defeat, ceasefire, surrender or completed withdrawal; killing everyone is not required. For ceasefire or surrender, first record each remaining hostile NPC's actual disclosed independent decision using record_fiction relationship with agreement:{kind:'ceasefire'|'surrender',encounterId:<current encounter>}, addressed to the player. Mere dialogue, threats or proposals are insufficient. The player must actually make or accept their own consequential choice. For withdrawal, record an actual attempt with combatPurpose:'withdrawal', encounterId and its real outcome/dice, after resolving movement, opposition and any genuine uncertainty. An unrelated succeeded check cannot establish escape. End tooling changes no positions, HP, resources, inventory or unrelated agreements. Cite those exact request/operation IDs as evidence; do not fabricate events merely to end initiative.`;
