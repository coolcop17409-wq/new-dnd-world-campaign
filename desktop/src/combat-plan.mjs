import {ordersTool} from './combat-orders.mjs';
import {conditionName,incapacitated} from './combat-integrity.mjs';

export const planTool=structuredClone(ordersTool);
planTool.description='Give a conditional plan through the next player decision in one call. Only named actors, targets and choices. Each step is checked against actual results. Never plan for the player.';
planTool.parameters.properties.guardShield={type:['array','null'],items:{type:'string'},maxItems:2,
  description:'Optional recruited caster IDs permitted to use a first-level Shield reaction on a preventable hit during this plan. Null otherwise.'};
planTool.parameters.required.push('guardShield');
const list=planTool.parameters.properties.orders;
list.maxItems=16;
const item=list.items;
Object.assign(item.properties,{
  when:{type:'string',enum:['ready','webbed','free','wounded','adjacent','unbound','remaining','if-downed','bonus','bloodied'],
    description:'ready normally. webbed to cut a Web. free to attack if mobile and an attack remains (also after escape). unbound only with entire action free. Other conditions check actor except adjacent, wounded and if-downed check target.'},
  fallbackId:{type:['string','null'],description:'One other visible opponent to use if this one falls. Null to pause.'},
  via:{type:['string','null'],description:'close for a safe path to melee, within:N for range in feet, or exact x,y;x,y route. Null to stay still.'}
});
item.required.push('when','fallbackId');
// Provider tokens are comparatively costly. Compile short named orders
// into the same typed checks before rolling anything. Keep v5 for retries.
export const shortPlan=structuredClone(planTool);
shortPlan.parameters.properties.orders.items={type:'string',minLength:3,maxLength:460,
  description:'One order: ACTOR ACTION TARGET [via] [when]. Use - for no target. TARGET may be id|fallbackId. Optional via close, chase, within:60 or x,y;x,y. Optional when ready (default), webbed, free, remaining, unbound, wounded, adjacent, bonus, bloodied, if-downed, charged, empty or freed. Examples: wolf attack ally close / mage toll-the-dead wolf|bear / ally cut-web - webbed / ally rend wolf|bear close free.'};
export function decodePlan(args){
  const need=ok=>{if(!ok)throw Object.assign(Error('Use one order string per action: ACTOR ACTION TARGET [via] [when]. Use - for no target.'),{code:'INVALID_TOOL_ARGUMENTS'});};
  const orders=args.orders.map(row=>{
    const [actorId,action,who,...flags]=row.trim().split(/\s+/);
    need(actorId&&actorId.length<=120&&action&&action.length<=115&&who&&who.length<=241&&flags.length<=2);
    const ids=who.split('|');
    need(ids.length<=2&&ids.every(x=>x&&x.length<=120)&&!(ids[0]==='-'&&ids.length>1));
    let via=null,when=null;
    for(const flag of flags){
      if(flag==='-')continue;
      if([...item.properties.when.enum,'charged','empty','freed'].includes(flag)){need(!when);when=flag;}
      else{
        need(!via&&flag.length<=160&&/^(?:close|chase|within:[1-9]\d{0,2}|(?:(?:fly|swim|climb):)?\d+,\d+(?:;\d+,\d+)*)$/.test(flag));
        via=flag;
      }
    }
    return {actorId,action,targetId:['-','null'].includes(ids[0])?null:ids[0],fallbackId:ids[1]||null,via,when:when||'ready'};
  });
  return {...args,orders};
}
const actor=(s,id)=>[s.character,...s.party,...s.world.actors].find(a=>a.id===id);
const alive=a=>a?.hp?.current>0&&!a.dead&&!a.defeated;
const down=a=>a?.hp?.current===0||a?.dead||a?.defeated;
const seen=(s,id)=>s.combat.order.some(o=>o.id===id)&&s.scene.markers.some(m=>m.id===id&&m.visible!==false)
  &&actor(s,id)?.visible!==false&&(id===s.character.id||s.party.some(a=>a.id===id)||s.known.actors.some(a=>a.id===id));
const side=(s,id)=>s.combat.hostileIds?.includes(id);

// Resolve each condition immediately before dispatch. Missing choices pause the
// plan. Only the selected step reaches the normal validated, receipted tools.
export function selectOrder(s,args,o) {
  const {actorId:id,when,fallbackId,via}=o;
  const c=s.combat,a=actor(s,id),b=c?.budgets[id];
  const pause=reason=>({pause:reason});
  if(!c||c.pendingReaction||id===s.character.id||!alive(s.character))return pause('Player decision or combat boundary.');
  if(down(a)&&c.order.some(x=>x.id===id))return {skip:true};
  if(!alive(a)||c.order[c.index].id!==id||!b||!seen(s,id))return pause('Check current initiative and actor.');
  const web=a.effects?.some(e=>e.id==='spider-web-'+e.sourceActorId&&e.name==='Webbing');
  const restrained=a.conditions?.some(x=>conditionName(x)==='restrained');
  let t=actor(s,o.targetId);
  if(o.targetId&&(!t||!seen(s,o.targetId)))return pause('Target no longer verified.');
  if(t&&down(t)&&when!=='if-downed'&&!/^(healing-word|cure-wounds|mass-healing-word)\b/.test(o.action)){
    if(!fallbackId||!seen(s,fallbackId)||!alive(actor(s,fallbackId))||side(s,id)===side(s,fallbackId)||
       side(s,id)===side(s,t.id))return pause('Chosen target fell. Choose the next action.');
    t=actor(s,fallbackId);
  }
  const markers=s.scene.markers,p=markers.find(x=>x.id===id),q=markers.find(x=>x.id===t?.id);
  const adjacent=p&&q&&Math.max(Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y))*
    (s.scene.coordinateScale||s.scene.feetPerCell),Math.abs((p.z||0)-(q.z||0)))<=5;
  const charge=a.resources?.find(r=>r.id==='web')?.current;
  const checks={ready:true,charged:charge===1,empty:charge===0,freed:!!b.webRend&&!restrained&&b.action===0&&!b.attacksRemaining&&b.bonus>0,webbed:web,unbound:!restrained&&b.action>0,free:!restrained&&(b.action>0||b.attacksRemaining>0),
    remaining:b.attacksRemaining>0,wounded:t&&t.hp.current<t.hp.max,'if-downed':t?.hp?.current===0,
    bonus:b.bonus>0,adjacent,bloodied:a.hp.current*2<a.hp.max};
  if(!Object.hasOwn(checks,when))return pause('Unknown condition.');
  if(!checks[when])return {skip:true};
  if(incapacitated(a)&&o.action!=='wait')return pause('Actor incapacitated.');
  let action=o.action;
  // Reckless is declared on the first attack only. Preserve that choice.
  if(b.webRend&&b.attacksRemaining&&action.startsWith('reckless-rend')){
    if(!a.effects.some(e=>e.reckless))return pause('Reckless was not chosen on the first attack.');
    action=action.slice(9);
  }
  if(via==='chase'||via==='close'||/^within:\d+$/.test(via)){
    if(!t||action==='walk')return pause('Choose a target and action for the approach.');
    action=(via==='chase'?'chase:5':'approach:'+(via==='close'?5:via.slice(7)))+'>'+action;
  }else if(via)action=(/^(fly|swim|climb):/.test(via)?via:'walk:'+via)+(action==='walk'?'':'>'+action);
  return {args:{...args,action,targetId:t?.id??null}};
}

export function planStopped(s,result){
  const c=s.combat;
  if(!c||c.pendingReaction||result?.pendingReaction||result?.ok===false||result?.askPlayer||
    result?.stopForDecision||result?.completed===false||!alive(s.character))return true;
  const id=c.order[c.index]?.id;
  if(!id||id===s.character.id||result?.nextActorId!==id)return true;
  // Only already-planned actor choices may follow these local boundaries.
  if(result.stop&&!result.web&&!Object.hasOwn(result,'freed')&&!result.form&&!result.shift)return true;
  return false;
}
