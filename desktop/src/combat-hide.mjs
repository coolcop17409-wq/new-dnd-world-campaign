import {conditionName,incapacitated,requireBudget,turnExpiry} from './combat-integrity.mjs';
import {rollTotal} from './mechanics-v5.mjs';

const check=(ok,message)=>{if(!ok)throw Object.assign(new Error(message),{code:'INVALID_ADJUDICATION'});};
const marker=(s,id)=>s.scene.markers.find(m=>m.id===id&&m.visible!==false);
const place=m=>m&&[m.x,m.y,m.z??0].join(',');
const hideRoll=r=>r?.sides===20&&/\b(?:stealth|hide)\b/i.test(r.originalPurpose||r.purpose);
export const waitingForHide=s=>/\b(?:bonus.action|cunning action)\b/i.test(s?.pendingDecision)&&
  /\bhide\b/i.test(s.pendingDecision)&&/\bstealth\b[^.!?;\n]{0,55}\b(?:already|resolved|rolled|held|\d+)\b/i.test(s.pendingDecision)&&
  /\b(?:confirm\w*|preserve|resume)\b/i.test(s.pendingDecision);

// Only route dice here. The actual choice still requires authority review.
export function checkHideSequence(ctx,purpose){
 const s=ctx.state,a=s.character;
 if(!(ctx.tacticalVersion>=9&&s.combat))return;
 const held=waitingForHide(ctx.base),attempt=s.combat.budgets[a.id]?.hideAttempt;
 const input=ctx.request.input;
 if(/\b(?:hide|stealth|hiding)\b/i.test(purpose)&&
    (held||attempt||/\b(?:hide|hiding|cunning action)\b/i.test(purpose+' '+input)))
  check(false,'Use apply_effects with one typed hide effect to verify the check and spend the action together. Do not roll a second time.');
 if(held&&!attempt&&/\battack\b/i.test(purpose)&&
    /^\s*(?:yes|confirm(?:ed)?|i confirm|resume|use (?:my )?(?:cunning action|hide))\b/i.test(input)&&
    !/\b(?:skip|cancel|without|abandon|instead|forgo)\b/i.test(input))
  check(false,'Resolve the confirmed bonus-action Hide with the held check before attacking.');
}

// Only the immediately preceding accepted request can supply a held check.
// A pasted total, another actor's check or a fresh die is never a substitute.
function priorCheck(service,ctx,target,skill,dc){
 const s=ctx.state,a=s.character,b=s.combat.budgets[a.id];
 if(!waitingForHide(ctx.base)||b.hideAttempt)return;
 const row=service.store.history(ctx.id,6).reverse().find(r=>r.role==='assistant'&&r.revision===ctx.base.revision);
 const old=row&&service.store.request(ctx.id,row.requestId,{hydrate:false});
 const evidence=old?.result?.evidence,then=old?.result?.state;
 const candidates=evidence?.rolls?.filter(r=>r.actorId===a.id&&hideRoll(r));
 const die=candidates?.[0];
 check(old?.status==='committed'&&old.expectedRevision===ctx.base.revision-1&&then?.revision===ctx.base.revision&&
  then.combat?.encounterId===s.combat.encounterId&&then.combat.round===s.combat.round&&
  then.combat.order[then.combat.index]?.id===a.id&&then.combat.budgets[a.id].bonus===b.bonus&&
  place(marker(then,a.id))===place(marker(s,a.id))&&place(marker(then,target.id))===place(marker(s,target.id))&&
  evidence.authorityReviews?.some(x=>x.kind==='player-attempt'&&x.decision==='authorized'&&/\bhide\b/i.test(x.playerQuote))&&
  candidates.length===1&&evidence.rolls.at(-1).id===die.id&&die.visibility==='public'&&
  ['node_crypto_randomInt','player_reported'].includes(die.source)&&die.modifier===skill.modifier&&die.dc===dc&&
  die.basis?.split(/[^a-z0-9_-]+/i).includes(target.id)&&
  ['normal','advantage','disadvantage'].includes(die.mode)&&die.faces.length===(die.mode==='normal'?1:2)&&
  die.faces.every(n=>Number.isInteger(n)&&n>=1&&n<=20)&&die.total===rollTotal(die.faces,20,die.mode,die.modifier)&&
  die.success===(die.total>=dc),
  'Cannot bind the held Hide check to this position and observer. Preserve the original roll and review the record.');
 // Older turns described the dismount as an effect while deducting only
 // the walk. Charge the missing cost only when both ledgers agree exactly.
 const dismount=a.effects.find(f=>/^Dismounted\b/.test(f.name)&&f.expiresRound===s.combat.round&&f.turnActorId===a.id);
 let owed=0;
 if(dismount&&!b.dismounted){
  const op=evidence.operations?.find(o=>o.id===dismount.sourceOperation);
  const spent=Number(dismount.name.match(/^Dismounted — (\d+) ft spent$/)?.[1]);
  const left=Number(then.pendingDecision.match(/\b(\d+) ft movement left\b/i)?.[1]);
  check(op?.result?.actorId===a.id&&op.result.effects?.some(f=>f.kind==='effect'&&f.id===dismount.id)&&
    op.result.effects.some(f=>f.kind==='position'&&f.actorId===a.id&&place(f.position)===place(marker(s,a.id)))&&
    evidence.authorityReviews.some(x=>x.kind==='mechanical-resolution'&&x.operationId===op.id&&x.decision==='authorized'&&/\bdismount\b/i.test(x.playerQuote))&&
    spent===a.speed/2&&left>=0&&b.movement===then.combat.budgets[a.id].movement&&[left,left+spent].includes(b.movement),
    'Check the original dismount and movement balance before resuming.');
  owed=b.movement-left;
 }
 return {die,requestId:row.requestId,owed};
}

function observer(s,id){
 const target=s.world.actors.find(t=>t.id===id),from=marker(s,s.character.id),to=marker(s,id);
 const scale=s.scene.coordinateScale||s.scene.feetPerCell;
 check(target&&s.known.actors.some(k=>k.id===id)&&s.combat.hostileIds?.includes(id)&&target.visible!==false&&
   target.hp?.current>0&&!target.defeated&&s.combat.order.some(o=>o.id===id)&&from&&to&&
   s.scene.approximate===false&&Number.isFinite(scale)&&scale>0,'Choose a verified, visible combat observer.');
 const distance=Math.max(Math.abs(to.x-from.x)*scale,Math.abs(to.y-from.y)*scale,Math.abs((to.z??0)-(from.z??0)));
 for(const sense of ['blindsight','tremorsense','truesight']){
   const range=target.senses?.[sense];
   if(range==null)continue;
   const ft=typeof range==='number'?range:Number(String(range).match(/^(\d+)\s*ft\.?$/i)?.[1]);
   check(Number.isFinite(ft)&&distance>ft,'Check the observer’s special senses before resolving Hide.');
 }
 return target;
}

export function prepareHide(service,ctx,actorId,budget,effect){
 const s=ctx.state,a=s.character,c=s.combat;
 check(c&&a.id===actorId&&a.id===effect.actorId&&!incapacitated(a)&&c.order[c.index]?.id===a.id,'Hide on the acting player’s turn only.');
 check(budget==='action'||budget==='bonus'&&a.classLevels?.rogue>=2,'Bonus-action Hide requires Cunning Action.');
 const b=requireBudget(s,a.id,budget);
 check(!waitingForHide(ctx.base)||budget==='bonus','The held Cunning Action uses a bonus action.');
 check(!b.hideAttempt&&!ctx.evidence.rolls.some(r=>r.actorId===a.id&&hideRoll(r)),'This attempt already has a roll. Do not repeat Hide.');
 check(effect.screen?.trim?.().length>0&&effect.screen.length<=350,'Verify actual concealment from the observer first.');
 const target=observer(s,effect.targetId),skill=a.skills?.find(x=>x.id==='stealth');
 const dc=target.passivePerception??target.senses?.passive_perception;
 check(Number.isInteger(skill?.modifier)&&skill.ability==='dex'&&Number.isInteger(dc)&&dc>=0&&dc<=100,'Verify Stealth and passive Perception.');
 const prior=priorCheck(service,ctx,target,skill,dc);
 return {dc,modifier:skill.modifier,prior};
}

export function resolveHide(service,ctx,args,effect,plan){
 const s=ctx.state,a=s.character,b=s.combat.budgets[a.id];
 const {prior,dc,modifier}=plan;
 const die=prior?.die??service.draw(ctx,args.operationId,'check-stealth',{actorId:a.id,sides:20,ability:'dex',modifier,dc});
 if(prior?.owed){b.movement-=prior.owed;b.dismounted=true;}
 b.hideAttempt=die.id;
 if(die.success){
  a.effects.push({id:'local-hide',name:'Hidden from '+s.world.actors.find(x=>x.id===effect.targetId).name,
   description:effect.screen,hideFrom:effect.targetId,hideRoll:die.id,origin:place(marker(s,a.id)),
   observer:place(marker(s,effect.targetId)),sourceOperation:args.operationId,
   ...turnExpiry(s,{actorId:a.id,until:'end-of-turn'})});
 }
 return {kind:'hide',actorId:a.id,targetId:effect.targetId,success:die.success,rollId:die.id,
  total:die.total,dc,remainingMovement:b.movement,...(prior?{priorRequestId:prior.requestId,dismountDebit:prior.owed}:{})};
}

export function dismount(s,actor,cause,legacyFraction=false){
 const c=s.combat;
 check(c&&actor===s.character&&actor===cause&&c.order[c.index]?.id===actor.id&&!incapacitated(actor)&&
  actor.speed>0&&!(actor.conditions||[]).some(x=>['restrained','grappled'].includes(conditionName(x))),
  'Dismount requires the mounted player’s turn and available movement.');
 const b=c.budgets[actor.id],cost=legacyFraction?actor.speed/2:Math.floor(actor.speed/2);
 check(!b.dismounted&&!actor.effects.some(f=>/^Dismounted\b/.test(f.name))&&b.movement>=cost,'Already dismounted or insufficient movement.');
 b.movement-=cost;b.dismounted=true;
 return {kind:'dismount',actorId:actor.id,cost,remainingMovement:b.movement};
}

export function hiddenAttack(s,actor,target){
 const b=s.combat?.budgets[actor.id];
 const hide=b?.hideAttempt&&actor.effects?.find(x=>x.id==='local-hide'&&x.hideRoll===b.hideAttempt);
 if(!hide||hide.hideFrom!==target.id)return false;
 check(hide.expiresRound===s.combat.round&&hide.origin===place(marker(s,actor.id))&&
   hide.observer===place(marker(s,target.id)),'Reassess concealment from the current positions.');
 observer(s,target.id);
 return true;
}
export function revealAfterAttack(s,actor){
 const roll=s.combat?.budgets[actor.id]?.hideAttempt;
 if(roll)actor.effects=actor.effects.filter(x=>x.id!=='local-hide'||x.hideRoll!==roll);
}
