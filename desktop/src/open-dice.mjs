import {rage} from './rage.mjs';
import {rollTotal} from './mechanics-v5.mjs';
import {tiredRoll} from './travel-exposure.mjs';
import {randomInt,createHash} from 'node:crypto';
const copy=value=>structuredClone(value);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const need=(ok,message)=>{if(!ok)throw Object.assign(new Error(message),{code:'INVALID_ACTION'});};

// The open conversation can resolve several distinct attempts in one request.
// Bind dice to the actual semantic operation, including each concentration save.
export function drawOpenDice(service,ctx,operationId,purpose,{actorId,sides,count=1,modifier=0,dc=null,ability=null,mode='normal',visibility='public'}){
  const actor=[ctx.state.character,...ctx.state.party,...ctx.state.world.actors].find(row=>row.id===actorId);
  need(actor&&typeof operationId==='string'&&operationId.length>0&&typeof purpose==='string'&&purpose.length>0,'Dice need an actual actor, operation and purpose.');
  need(['normal','advantage','disadvantage'].includes(mode)&&['public','dm'].includes(visibility),'Invalid dice mode or visibility.');
  const armorDisadvantage=sides===20&&(tiredRoll(actor,purpose,ability)||(actor.castingBlockedByArmor===true&&['str','dex'].includes(ability))||(purpose==='check-stealth'&&actor.inventory?.some(item=>item.equipped&&item.stealthDisadvantage)));
  const conditions=(actor.conditions||[]).map(condition=>typeof condition==='string'?condition:condition.kind||condition.id||condition.name);
  const dodgeSave=sides===20&&ability==='dex'&&/save/i.test(purpose)&&actor.effects?.some(effect=>effect.id==='dodge')&&!ctx.state.combat?.budgets?.[actor.id]?.aberrantGround&&actor.hp?.current>0&&actor.speed>0&&!conditions.some(condition=>['grappled','restrained','incapacitated','paralyzed','petrified','stunned','unconscious'].includes(condition));
  const strong=ctx.fastCombat&&sides===20&&ability==='str'&&!!rage(actor)&&/check|save|saving throw/i.test(purpose);
  if(armorDisadvantage||dodgeSave||strong){const advantage=mode==='advantage'||dodgeSave||strong,disadvantage=mode==='disadvantage'||armorDisadvantage;mode=advantage===disadvantage?'normal':advantage?'advantage':'disadvantage';count=mode==='normal'?1:2;}
  need(integer(sides,2,1000)&&integer(count,1,20)&&integer(modifier,-50,100)&&(dc===null||integer(dc,0,100)),'Invalid dice specification.');
  need(mode==='normal'||sides===20&&count===2,'Advantage and disadvantage require two d20s.');
  if(actorId===ctx.state.character.id)visibility='public';
  const semanticOperation=ctx.openDMOperationId||operationId;
  operationId=`open-${createHash('sha256').update(JSON.stringify([semanticOperation,actorId])).digest('hex').slice(0,32)}`;
  const originalPurpose=purpose;
  if(purpose.length>90||!/^[A-Za-z0-9._:-]+$/.test(purpose))purpose=`roll-${createHash('sha256').update(purpose).digest('hex').slice(0,32)}`;
  const spec={actorId,purpose,sides,count,modifier,dc,mode,visibility,semanticOperation,originalPurpose};
  let supplied=null;
  const standing=originalPurpose===`pre-rest-second-wind-${actorId}`&&actor.homebrew?.preShortRest?.secondWind===true;
  if(actorId===ctx.state.character.id&&!ctx.state.authority.delegateDice&&!standing){
    supplied=service.store.receipts(ctx.id,ctx.request.requestId).find(row=>row.operationId===`player-input:${operationId}:${purpose}`)?.result.faces;
    if(!supplied)throw Object.assign(new Error(`Player roll required: ${originalPurpose}, ${count}d${sides}${modifier>=0?'+':''}${modifier}${dc===null?'':`, DC ${dc}`}${mode==='normal'?'':` with ${mode}`}. Enter your actual die faces to continue this request.`),{code:'PLAYER_ROLL_REQUIRED',details:{operationId,purpose,originalPurpose,sides,count,modifier,dc,...(mode==='normal'?{}:{mode})}});
    need(Array.isArray(supplied)&&supplied.length===count&&supplied.every(face=>integer(face,1,sides)),'Player dice do not match the pending roll.');
  }
  const result=service.store.receipt(ctx.id,ctx.request.requestId,`dice:${operationId}:${purpose}`,spec,()=>{
    const faces=supplied?copy(supplied):Array.from({length:count},()=>randomInt(1,sides+1));
    const total=rollTotal(faces,sides,mode,modifier);
    return{id:`${operationId}:${purpose}`,...spec,faces,total,source:supplied?'player_reported':'node_crypto_randomInt',...(dc===null?{}:{success:total>=dc}),...(visibility==='dm'?{privateToDM:true}:{})};
  });
  // Track execution order, including a replayed draw. Later receipts on disk
  // may belong to a correction that has not been reached on this replay.
  if(ctx.reviewAttempt)ctx.reviewAttempt.drewDice=true;
  if(!ctx.evidence.rolls.some(row=>row.id===result.id))ctx.evidence.rolls.push(copy(result));
  return result;
}
