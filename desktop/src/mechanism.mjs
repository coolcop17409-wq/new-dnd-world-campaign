// The starter's authored pressure engine. No generated dice, arbitrary state patches,
// automatic player choices, or assumption that selecting the package played a scene.
import {actorIsPresent} from './local-interaction.mjs';
const copy=x=>structuredClone(x);
const need=(x,message,code='INVALID_ACTION')=>{if(!x)throw Object.assign(new Error(message),{code});};
const int=(x,min=0,max=100000)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const actor=(s,id)=>id===s.character.id?s.character:(s.party||[]).find(a=>a.id===id)||(s.world.actors||[]).find(a=>a.id===id);
const moment=s=>(s.clock.day*1440+s.clock.minute)*60+(s.world.subMinuteSeconds||0);
const condition=c=>typeof c==='string'?c:c.kind||c.id||c.name;
const position=(s,id)=>(s.scene.markers||[]).find(m=>m.id===id);
const inside=(p,r)=>p&&r&&p.x>=r.x&&p.y>=r.y&&p.x<r.x+r.width&&p.y<r.y+r.height;
const distance=(a,b,grid)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))*5/grid;
const pixelPoint=(p,d)=>({x:p.x*d.gridSize,y:p.y*d.gridSize});
const pixelRegion=(r,d)=>({x:r.x*d.gridSize,y:r.y*d.gridSize,width:r.width*d.gridSize,height:r.height*d.gridSize});
const active=s=>s.world.mechanism;
function definition(ctx){
 const d=ctx.content.adventure?.mechanism;
 need(ctx.content.adventure?.id==='glass-below-the-water'&&d?.id==='glass-pressure-engine','No supported prepared mechanism exists.','UNSUPPORTED_ACTION');
 need(d.locationId==='desktop.glasshouse.lens-chamber'&&d.hazard?.delayRounds===2&&d.hazard?.damage?.count===2&&d.hazard?.damage?.sides===6&&d.hazard?.saveDC===12,'The mechanism mechanics require this application version.','UNSUPPORTED_ACTION');
 need(d.coordinateUnits==='grid-cells'&&d.gridSize===40&&d.scaleFeet===5,'Mechanism coordinates require the exact prepared map scale.');
 return d;
}
function machine(ctx,d){
 ctx.state.world.mechanism ||= {id:d.id,locationId:d.locationId,covered:{left:false,right:false},ventActions:0,pressureActive:true,prismRemoved:false,flooded:false,hazard:null,history:[]};
 return ctx.state.world.mechanism;
}
function evidence(ctx,args,kind){return {kind,requestId:ctx.request.requestId,operationId:args.operationId,basis:args.basis,at:copy(ctx.state.clock)};}
function visibility(ctx,result,value){
 const row=ctx.evidence?.rolls?.find(r=>r.id===result.id);if(row)row.visibility=value;
}
function advanceSeconds(ctx,helpers,seconds){
 const n=(ctx.state.world.subMinuteSeconds||0)+seconds;ctx.state.world.subMinuteSeconds=n%60;
 if(n>=60)helpers.elapse(Math.floor(n/60));
}
function approach(ctx,d,control,helpers,operator=ctx.state.character){
 const s=ctx.state;
 need(operator.hp?.current>0&&!(operator.conditions||[]).some(c=>['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(condition(c))),'You cannot operate the mechanism while incapacitated.');
 if(s.combat){
  helpers.checkBudget('action');const p=position(s,operator.id);
  need(p&&s.scene.approximate===false&&distance(p,control,d.gridSize)<=5,'Reach the actual control before operating it.');
 }else{
  need(!active(s)?.hazard,'Resolve the active pressure hazard before approaching another control.');
  need(!(s.world.actors||[]).some(a=>a.locationId===s.scene.id&&a.visible&&!a.defeated&&s.world.relationships?.[a.id]?.disposition==='hostile'),'A hostile actor prevents an unopposed approach.');
  // The selected operation authorizes approaching its named control over the
  // prepared platform/ladders. No such movement is inferred during combat.
  need(d.unopposedApproachMinutes===1,'The unopposed approach has no prepared duration.');
  helpers.elapse(1);
  s.scene.markers ||= [];let p=position(s,operator.id);
  if(!p){p={id:operator.id,name:operator.name,visible:true};s.scene.markers.push(p);}
  p.x=control.x;p.y=control.y;s.scene.approximate=false;s.scene.feetPerCell=5;
 }
}

// Only the NPC who actually agreed moves. This route never handles the
// player, operates the wheel, authorizes a lift or bypasses initiative.
export function closeHelperShutter(ctx,args,helpers,{actorId,side}){
 const s=ctx.state,d=definition(ctx);
 need(!s.combat && s.scene.id===d.locationId,'Helper shutter operations require an unopposed approach in the chamber.');
 const helper=actor(s,actorId);
 need(actorIsPresent(s,helper) && helper!==s.character && !helper.dead && !helper.defeated &&
   helper.locationId===d.locationId && (s.party.some(a=>a.id===actorId)||s.known.actors.some(a=>a.id===actorId)),
   'Use a known helper actually present at the controls.');
 const agreement=s.world.localAgreements?.[actorId+':help'];
 const relationship=s.world.directedRelationships?.[actorId+'->'+s.character.id];
 const consent=agreement?.scope==='shutters' && agreement.withId===s.character.id && agreement.sourceLocationId===d.locationId &&
   relationship?.agreement?.kind==='help' && relationship.public===true &&
   relationship.provenance?.requestId===ctx.request.requestId &&
   agreement.provenance?.operationId===relationship.provenance.operationId;
 const priorHelp=s.world.relationships?.[actorId]?.mechanismHelp===true && !relationship;
 need(consent||priorHelp,
   'The helper must independently agree to work the controls. A player instruction alone is insufficient.');
 need(side==='left'||side==='right','Specify exactly one shutter.');
 const result=operate(ctx,args,helpers,d,'cover-'+side,helper);
 return {...result,actorId,kind:'shutter',summary:helper.name+' closed the '+side+' shutter.'};
}

export function performMechanism(ctx,args,helpers){
 const d=definition(ctx),command=ctx.request.command;
 need(command?.kind==='action'&&command.actionId==='mechanism','The player must choose a mechanism operation.','ACTION_AUTHORITY_REQUIRED');
 const step=command.options?.step;need(['cover-left','cover-right','vent','lift','lift-active'].includes(step),'Choose an actual control or lifting operation.');
 return operate(ctx,args,helpers,d,step,ctx.state.character);
}
function operate(ctx,args,helpers,d,step,operator){
 const s=ctx.state,command=ctx.request.command;
 need(s.scene.id===d.locationId,'The mechanism is not at the current location.');
 const m=machine(ctx,d);need(!m.prismRemoved,'The prism is already removed.');
 let control;
 if(step.startsWith('cover-'))control=d.shutters.find(x=>x.id===step.slice(6))?.position;
 else control=step==='vent'?d.ventPosition:d.liftPosition;
 need(control&&int(control.x,0,40)&&int(control.y,0,40),'This control lacks a verified position.');
 control=pixelPoint(control,d);
 if(step==='lift'){
  need(!s.combat,'The ten-minute lift cannot complete during combat.');
  need(m.covered.left&&m.covered.right&&!m.pressureActive&&m.ventActions>=d.ventActions,'Cover both shutters and finish venting before safe extraction.');
  const ids=command.options?.helperIds||[];need(Array.isArray(ids)&&new Set(ids).size===ids.length&&ids.length===d.requiredWorkers-1,'Choose the required worker who has actually agreed to help.');
  for(const id of ids){const a=actor(s,id);need(a&&a.id!==s.character.id&&a.hp.current>0&&!a.defeated&&!a.conditions.some(c=>['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(condition(c)))&&a.locationId===d.locationId&&s.known.actors.some(k=>k.id===id),'The helper must actually be present and able to work.');need(s.world.relationships?.[id]?.mechanismHelp===true,'The NPC has not actually agreed to help with the lift.');}
  const item=d.prism;need(item&&Number.isFinite(item.weight)&&item.weight>0,'The prism weight is unverified.');
  need(!(s.character.inventory||[]).some(i=>i.id===item.id),'This recovered object already exists.');
  const weight=(s.character.inventory||[]).reduce((n,i)=>{need(Number.isFinite(i.weight)&&int(i.quantity),'Carried weight is uninitialized.');return n+i.weight*i.quantity;},0);
  need(int(s.character.abilities?.str,1,30)&&weight+item.weight<=s.character.abilities.str*15,'The prism exceeds your carrying capacity. Arrange another supported carrier.');
  approach(ctx,d,control,helpers);helpers.elapse(d.liftMinutes);
  s.character.inventory.push({id:item.id,definitionId:item.id,name:item.name,description:'An inert prism recovered from the pressure cradle. You have physical custody; ownership and sale rights remain unresolved.',quantity:1,weight:item.weight,equipped:false,attunement:false,container:null,charges:null,source:'Prepared Glass Below the Water mechanism'});
  m.prismRemoved=true;m.custody={holderId:s.character.id,title:'unresolved',...evidence(ctx,args,'physical-recovery')};m.history.push(evidence(ctx,args,'safe-lift'));
  return {action:'mechanism',step,minutes:d.liftMinutes,itemId:item.id,itemName:item.name,pressureActive:false,ownership:'unresolved'};
 }
 if(step.startsWith('cover-'))need(!m.covered[step.slice(6)],'That shutter is already covered.');
 if(step==='vent')need(m.covered.left&&m.covered.right,'Cover both shutters before venting the pressure.');
 if(step==='lift-active')need(m.pressureActive&&!m.hazard&&!m.flooded,'There is no new uncontrolled extraction to begin.');
 approach(ctx,d,control,helpers,operator);
 if(s.combat)helpers.spendBudget('action');else advanceSeconds(ctx,helpers,6);
 const sequence=s.world.playerActionSequence||0;
 if(step.startsWith('cover-')){m.covered[step.slice(6)]=true;m.ventActions=0;m.lastVentSequence=null;}
 if(step==='vent'){
  m.ventActions=m.lastVentSequence!=null&&sequence===m.lastVentSequence+1?m.ventActions+1:1;m.lastVentSequence=sequence;
  if(m.ventActions>=d.ventActions){m.pressureActive=false;m.hazard=null;}
 }
 if(step==='lift-active'){
  m.hazard={id:args.operationId,dueRound:(s.world.combatRounds||0)+d.hazard.delayRounds,dueSeconds:moment(s)+d.hazard.delayRounds*6,armedAt:copy(s.clock),snapshot:copy(s.scene.markers||[]),protection:copy(s.scene.hazardProtection||{}),blockedCells:copy(s.scene.blockedCells||[]),resolved:false};
  m.lastVentSequence=null;
 }
 const entry=evidence(ctx,args,step);
 if(operator!==s.character)entry.actorId=operator.id;
 m.history.push(entry);
 return {action:'mechanism',step,covered:copy(m.covered),ventActions:m.ventActions,pressureActive:m.pressureActive,
  ...(step==='lift-active'?{warning:(s.combat?'Two rounds':'Twelve seconds')+' of audible strain precede a basin flood. The prism is still in its cradle. The guardian is triggered.',triggerEncounterId:'lens-guardian',delayRounds:2}:{})};
}
export function mechanismHazardDue(state){
 const m=active(state),h=m?.hazard;
 return !!(m&&m.pressureActive&&h&&!h.resolved&&((state.world.combatRounds||0)>=h.dueRound||moment(state)>=h.dueSeconds));
}
export function resolveMechanismHazard(ctx,args,helpers){
 const s=ctx.state,d=definition(ctx),m=active(s),h=m?.hazard;
 need(mechanismHazardDue(s),'The pressure release is not due; do not pre-roll it.');
 const onScene=s.scene.id===d.locationId,markers=onScene?(s.scene.markers||[]):h.snapshot;
 const protections=onScene?(s.scene.hazardProtection||{}):(h.protection||{}),blockedCells=onScene?(s.scene.blockedCells||[]):(h.blockedCells||[]);
 const targets=markers.filter(p=>{
  const a=actor(s,p.id);if(!a||a.defeated||a.hp.current===0&&a.deathSaves?.failures>=3)return false;
  if(p.id===s.character.id&&!onScene)return false;
  if(p.id!==s.character.id&&a.locationId!==d.locationId)return false;
  if(protections[a.id]?.fullCover===true)return false;
  return inside(p,pixelRegion(d.hazard.basin,d))&&!(d.hazard.protectedRegions||[]).some(r=>inside(p,pixelRegion(r,d)));
 });
 // Fix affected occupants before any damage or saving throw is drawn.
 const damage=targets.length?helpers.draw(args.operationId,'pressure-release-damage',{actorId:d.id,sides:6,count:2,modifier:0,dc:null}):null;
 const known=id=>id===s.character.id||(s.party||[]).some(a=>a.id===id)||(s.known.actors||[]).some(a=>a.id===id);
 if(damage)visibility(ctx,damage,onScene&&targets.some(p=>known(p.id))?'public':'dm');
 const results=[];
 for(const p of targets){
  const a=actor(s,p.id),protection=protections[a.id];
  if(protection?.fullCover===true){results.push({actorId:a.id,protected:true});continue;}
  const saveModifier=a.saves?.find(x=>x.id==='dex'||x.ability==='dex')?.modifier??Math.floor((a.abilities.dex-10)/2);
  need(int(saveModifier,-20,40),'The Dexterity save is uninitialized.');
  const automatic=a.conditions.some(c=>['paralyzed','petrified','stunned','unconscious'].includes(condition(c)));
  const save=automatic?{success:false,automatic:true}:helpers.draw(args.operationId,`pressure-release-save-${a.id}`,{actorId:a.id,sides:20,count:1,modifier:saveModifier,dc:12});
  if(!automatic&&(!onScene||!known(a.id)))visibility(ctx,save,'dm');
  const amount=save.success?Math.floor(damage.total/2):damage.total;
  const injury=helpers.damage(`${args.operationId}-${a.id}`,a,amount,'bludgeoning',false);
  let pushed=0;
  if(protection?.anchored!==true){
   const direction=d.hazard.outletDirection;
   need(direction&&int(direction.x,-1,1)&&int(direction.y,-1,1)&&Math.abs(direction.x)+Math.abs(direction.y)===1,'The outlet direction is unverified.');
   for(let step=0;step<2;step++){const q={x:p.x+direction.x*d.gridSize,y:p.y+direction.y*d.gridSize};if(!inside(q,pixelRegion(d.hazard.basin,d))||blockedCells.some(c=>c.x===q.x&&c.y===q.y))break;p.x=q.x;p.y=q.y;pushed+=5;}
  }
  results.push({actorId:a.id,save,damage:injury.damage,pushedFeet:pushed,position:{x:p.x,y:p.y}});
 }
 h.resolved=true;h.resolvedAt=copy(s.clock);m.pressureActive=false;m.flooded=true;m.history.push(evidence(ctx,args,'pressure-release'));
 s.world.siteConditions ||= {};s.world.siteConditions[d.locationId]={flooded:true,pressureActive:false,at:copy(s.clock)};
 return {action:'pressure-release',privateToDM:!onScene,locationId:d.locationId,damageRoll:damage,targets:results,flooded:true};
}
