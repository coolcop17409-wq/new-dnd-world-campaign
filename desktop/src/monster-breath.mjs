import {monster2014} from './srd-2014.mjs';
import {consumeBudget,incapacitated,conditionName} from './combat-integrity.mjs';
import {savingThrow} from './travel-exposure.mjs';
import {holdPlayerReaction} from './dm-authority.mjs';
const need=(ok,msg)=>{if(!ok)throw Object.assign(Error(msg),{code:'UNSUPPORTED_ACTION'});};
const pool=a=>a.resources?.find(x=>x.id==='breath-weapon');
export function breathProfile(a,extended=false){
 if(!a.regionalRef||!a.cr)return;
 const sheet=monster2014(a.regionalRef,String(a.cr));
 if(!sheet||!a.sourceReferences?.some(r=>r.key===sheet.reference.key&&r.sha256===sheet.reference.sha256))return;
 const moves=sheet.row.actions.filter(x=>x.name.endsWith(' Breath'));
 if(moves.length!==1)return;
 const move=moves[0],d=move.damage?.[0];
 const dice=/^(\d+)d(\d+)$/.exec(d?.damage_dice);
 const shape=/a (\d+)-foot cone\./.exec(move.desc);
 const cold=extended&&a.localFiction&&a.regionalRef==='Young White Dragon|MM'&&move.name==='Cold Breath';
 const ability=cold?'con':'dex';
 if(!shape||!dice||move.damage.length!==1||Number(dice[1])>20||move.usage?.dice!=='1d6'||
    ![5,6].includes(move.usage.min_value)||move.dc?.success_type!=='half'||
    move.dc.dc_type.index!==ability||!move.desc.includes('half as much')||
    !move.desc.includes('DC '+move.dc.dc_value+(cold?' Constitution':' Dexterity'))||
    !a.features?.some(f=>f.name===move.name&&f.description===move.desc))return;
 return {name:move.name,...(cold?{ability}:{}),feet:Number(shape[1]),count:Number(dice[1]),sides:Number(dice[2]),
   type:d.damage_type.index,dc:move.dc.dc_value,recharge:move.usage.min_value};
}
export function rechargeBreath(service,ctx,a){
 const r=pool(a);
 if(!r?.localBreath||r.current!==0)return;
 const move=breathProfile(a,ctx.creatureStrikes&&!ctx.state.sourceImport);if(!move)return;
 const id='breath-recharge-'+ctx.state.combat.round+'-'+a.id;
 const roll=service.draw(ctx,id,id,{actorId:a.id,sides:6,dc:move.recharge,visibility:'dm'});
 if(roll.success)r.current=1;
 ctx.evidence.outcomes.push({action:'breath-recharge',actorId:a.id,ready:!!r.current,roll,privateToDM:true});
}
export function breathTurn(service,ctx,args,h){
 const s=ctx.state,c=s.combat,{actorId,targetId,operationId:id,basis}=args;
 const extended=ctx.creatureStrikes&&!s.sourceImport;
 const a=h.actorById(s,actorId),move=breathProfile(a,extended),r=pool(a);
 need(move&&(!r||r.localBreath&&r.current===1)&&!incapacitated(a)&&a.visible!==false&&
   c.hostileIds.includes(a.id)&&s.scene.approximate===false,'Verify the source, combatant and recharge first.');
 const p=service.position(s,actorId),q=service.position(s,targetId),scale=s.scene.coordinateScale||s.scene.feetPerCell;
 const length=Math.hypot(q.x-p.x,q.y-p.y),dx=(q.x-p.x)/length,dy=(q.y-p.y)/length;
 need(length>0&&scale>0&&!(p.z||q.z)&&!s.scene.blockedCells?.length&&!s.scene.solidAreas?.length,
   'Use a clear ground cone or adjudicate the terrain separately.');
 const targets=[];
 for(const o of c.order){
   if(o.id===actorId)continue;
   const t=h.actorById(s,o.id),m=service.position(s,o.id);
   need(!m.z&&m.visible!==false&&h.knownActor(s,o.id),'Check concealed or elevated targets first.');
   const x=(m.x-p.x)*scale,y=(m.y-p.y)*scale,forward=x*dx+y*dy;
   if(forward<=0||forward>move.feet||2*Math.abs(x*dy-y*dx)>forward)continue;
   if(t.dead||t.defeated)continue;
   need(h.opposedActors(s,actorId,t.id)&&t.hp?.current>0&&t.visible!==false&&!s.scene.cover?.[o.id]&&
     Number.isInteger(t.saves?.find(x=>x.id===(move.ability||'dex'))?.modifier)&&
     (move.ability==='con'||!t.features?.some(f=>/evasion|shield master|danger sense/i.test(f.name)))&&
     (!t.spells?.some(x=>x.id==='absorb-elements')||extended&&t===s.character&&holdPlayerReaction(ctx))&&
     !t.resistances?.some(x=>x!==move.type&&x.includes(move.type)),
     'Check mixed targets, special saves, cover and reactions before rolling.');
   targets.push(t);
 }
 need(targets.some(t=>t.id===targetId),'No legal primary target in this cone.');
 consumeBudget(s,actorId,'action');
 if(r)r.current=0;
 else a.resources.push({id:'breath-weapon',name:move.name,localBreath:true,max:1,current:0,recovery:'special'});
 const roll=service.draw(ctx,id,'breath-damage',{actorId,sides:move.sides,count:move.count});
 const result={actorId,action:'breath',basis,targetId,roll,targets:[]};
 for(const t of targets){
   const scoped={...ctx,openDMOperationId:id+':breath:'+t.id};
   const dex=!move.ability,restrained=dex&&t.conditions.some(x=>conditionName(x)==='restrained');
   const dodge=dex&&extended&&ctx.openDM&&t.effects?.some(e=>e.id==='dodge')&&t.speed>0&&
     !c.budgets[t.id]?.aberrantGround&&!incapacitated(t)&&!t.conditions.some(x=>['restrained','grappled'].includes(conditionName(x)));
   const save=savingThrow(service,scoped,id,t,'breath-save',move.ability||'dex',move.dc,restrained,dodge);
   result.targets.push({targetId:t.id,save,...service.damage(scoped,id,t,save.success?Math.floor(roll.total/2):roll.total,move.type)});
 }
 result.stopForDecision=targets.some(t=>!t.hp.current);
 ctx.evidence.outcomes.push(structuredClone(result));
 service.nextTurn(s,ctx);service.maybeEndCombat(s,ctx);
 return {...result,nextActorId:s.combat?.order[s.combat.index]?.id??null};
}
