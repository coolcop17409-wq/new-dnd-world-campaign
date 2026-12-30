import {breathProfile} from './monster-breath.mjs';
import {cast} from './companion-cast.mjs';
import {OPEN_DM_CONVERSATION_INSTRUCTIONS} from './conversation-context.mjs';
import {clearPath} from './combat-integrity.mjs';
import {walkingGuide} from './npc-walk.mjs';

// Persistent preferences keyed by companion identity. Current circumstances,
// injuries, relationships, knowledge and agreed orders take precedence.
const preferences={
 'kit-varro':'Use cover and distractions. Leave a way out for bystanders and allies.',
 'sela-vair':'Seek a clear line of fire. Consider who stands behind the target.',
 'pip-sedge':'Notice a faltering ally. Disrupt a threat before committing to a duel.',
 'branna-keld':'Hold a breach. Challenge attackers threatening a weaker ally.',
 'oren-malt':'Stabilize the wounded. Look for a way to prevent a second casualty.',
 'vesk-reed':'Reach isolated friends quickly. Weigh a disabling strike against care.',
 'neri-vale':'Watch exits and look for clean shots from a protected flank.',
 'torren-vask':'Draw pressure toward yourself. Weigh exposure against finishing a threat.',
 'minn-copper':'Keep a route to the wounded open while fighting from a distance.'
};
export function tacticsFor(s,a){
 const p=cast.find(p=>a.recruitId===p.id&&a.id==='companion-'+p.id);
 if(p&&!s.sourceImport)return {tendency:preferences[p.id],friction:p.friction,voice:p.battle};
 if(s.sourceImport?.mode==='independent-local'&&a.sourceController==='dm'){
   if(a.id==='fenar'&&a.classLevels?.barbarian)return {tendency:'Engage immediate threats and protect exposed allies. Weigh Reckless exposure, Shift and Rage separately.'};
   if(a.id==='cirren'&&a.classLevels?.cleric)return {tendency:'Preserve healing capacity. Compare sustained area damage with single targets and protect concentration.'};
 }
}
const pick=(o,keys)=>Object.fromEntries(keys.split(' ').filter(k=>o?.[k]!==undefined).map(k=>[k,o[k]]));
export function battlefield(s){
 const c=s.combat;if(!c)return {combatEnded:true};
 const actors=[s.character,...s.party,...s.world.actors];
 const marker=a=>s.scene.markers.find(m=>m.id===a.id&&m.visible!==false);
 const visible=c.order.map(({id})=>actors.find(a=>a.id===id)).filter(a=>a&&a.visible!==false&&marker(a)&&
   (a===s.character||s.party.includes(a)||s.known.actors.some(k=>k.id===a.id)));
 const scale=s.scene.coordinateScale||s.scene.feetPerCell,pairs=[];
 if(!s.scene.approximate&&scale>0&&visible.length<=16)for(const [i,a]of visible.entries())for(const b of visible.slice(i+1)){
    const p=marker(a),q=marker(b);
    const feet=Math.max(Math.abs(p.x-q.x)*scale,Math.abs(p.y-q.y)*scale,Math.abs((p.z||0)-(q.z||0)));
    pairs.push([a.id,b.id,feet,clearPath(s.scene,p,q)]);
 }
 return {round:c.round,active:c.order[c.index]?.id,decision:c.pendingReaction||null,
   actors:visible.map(a=>({id:a.id,hp:a.hp,...pick(marker(a),'x y z'),cover:s.scene.cover?.[a.id]??0,
     conditions:a.conditions?.map(k=>k.name??k),effects:a.effects?.map(e=>e.name??e.id),defeated:a.defeated||a.dead||false})),
   distancesAndClearLine:pairs};
}

export function focusCombat(context,ctx,{guidance,tactics,spells,visualRule}){
 const s=ctx.state,p=context.packet,u=p.current,order=new Set(s.combat.order.map(o=>o.id));
 const actors=[u.character,...u.party,...u.presentActors].filter(a=>order.has(a.id));
 const profiles=actors.map(a=>{
   const sheet=[s.character,...s.party,...s.world.actors].find(x=>x.id===a.id);
   return {...pick(a,'id name ac hp abilities saves classLevels level speed speeds senses conditions effects concentration attackCount spellSaveDC spellAttackModifier immunities resistances vulnerabilities sourceStatuses sourceCharacterExceptions sourceUnknowns sourceController homebrew passivePerception deathSaves'),tactics:tacticsFor(s,sheet),breath:breathProfile(sheet),
     resources:sheet.resources?.map(x=>pick(x,'id current max')),
     attacks:sheet.attacks?.map(x=>pick(x,'id name damage ranged reach range longRange attackBonus onHit')),
     abilitiesById:sheet.features?.map(x=>x.id||x.name),spells:sheet.spells?.filter(x=>x.prepared!==false&&x.known!==false).map(x=>x.id),
     ...pick(sheet,'multiattack specialTurn packTactics creatureType regionalRef motivation disposition objective')};
 });
 const brief={...pick(p,'campaign experience projectGuidance pacing sceneContinuity'),
    rules:pick(p.rules,'edition homebrew homebrewPin id name homebrewMechanics instruction'),
    current:{...pick(u,'clock pendingDecision authority scene combat relationships directedRelationships agreements'),
      playerId:s.character.id,actors:profiles},field:battlefield(s),
    available:'Use campaign_record_read for full actor, scene, combat or rules, more_tools for further history, adjudication, guidance and sources. A deferred record is not empty.'};
 const history=context.input.slice(1,-1).filter(x=>x.role!=='developer').slice(-6);
 const msg={role:'developer',content:'Current private combat data. Only describe what the player can perceive.\n'+JSON.stringify(brief)};
 const guide=[OPEN_DM_CONVERSATION_INSTRUCTIONS,guidance,visualRule,tactics,spells,walkingGuide(s.scene),PLAN].filter(Boolean).join('\n');
 if(msg.content.length+guide.length>75000)return;
 context.instructions=guide;
 context.input=[msg,...history,context.input.at(-1)];
 context.coverage.combatBrief=1;
 context.coverage.recentMessagesIncluded=history.length;
 context.coverage.historyComplete=context.coverage.totalTranscriptMessages===history.length;
}

export const PLAN=`Combat plan. Choose independently for each side using its own knowledge and motives. Tactics are tendencies, not orders. Consider cover, distance, control, resource costs, morale and protecting allies. Use combat_orders ONCE for the full initiative sequence up to the next player choice whenever predictable. Set endTurn true only when the player explicitly ends their own turn. Never choose player actions, speech, spending, optional reactions or rolls.
For listed breath profiles with a charge, action breath aims a ground cone at the selected target. Use multiattack for verified fixed sequences. Include all enemies AND companions in initiative order. Use short ids and a single brief reason. Each order is one plain string: actorId action targetId [via] [when]. Example: enemy bite ally close. Use - for null and target|fallback for priorities. For dash or disengage use explicit waypoints in via, spending the action. fly:, swim: and climb: before a route require verified speed, level flight or tagged surface cells. Default when ready. Append |otherId to the target to select an alternate opponent if the first falls. Use via close for an automatic safe approach to melee, within:60 for ranged or null to stay. The engine checks each square, roll, reaction and cost. A fixed sequence may cross a defeat. For Web risk, preplan BOTH a cut-web with when webbed and targetId null AND an attack with when free (e.g. rend with via close). That attack runs if never caught or if freed with a strike left. Choose Reckless on the first attack only. If using different attacks after escape choose when unbound for a whole action and remaining for one spare attack. For a spare bonus bite after both web attacks succeeded in freeing the ally use shift-fangs with when freed. For a web-using spider, charged / empty test its current Web pool, including recharge. Use via chase to approach and attack, or Dash instead if the attack cannot reach. On a verified Silareth nest descent, the first ten feet are vertical and count against speed. Prefer chase if willing to Dash. Use empty for chase and charged for Web to handle real recharge. No separate position call. Do not treat a previous Web result as a current charge. If a real new choice arises stop, inspect the result and decide. Unapplied steps never happened. Never spend the same resource twice.
Use more_tools for exceptions, special terrain, novel plans, new visuals, unknown abilities or complex reactions. Preserve creature-specific traits. Pause for any player decision. On a routine victory resolve the mechanical finish and narrate it without a second fictional event or invented loot. When back at the player, use finish_turn WITH narration once. Let the confirmed results drive the story. Convey motion and tactical cause, a specific sensory detail and character when earned. Let a dramatic reversal breathe. Weave routine misses into the action. Generally one vivid paragraph and the next decision suffice. Keep the dice arithmetic in the UI. The toll of a spell is audible, not a new physical bell. New physical discoveries still require visual checks. Show changed stakes, actual injuries and the next decision. No invented dialogue for the player. Never leak hidden information. The UI supplies rolls separately.`;

// Report only observed resource and ammunition changes. An eligible offer
// remains a decision. No reward, rest, loot or payment happens here.
export function aftermath(ctx){
 if(ctx.state.combat||!ctx.base.combat)return null;
 const s=ctx.state,prior=[ctx.base.character,...ctx.base.party];
 const participants=[s.character,...s.party].filter(a=>ctx.base.combat.order.some(o=>o.id===a.id));
 return {participants:participants.map(a=>{
   const before=prior.find(b=>b.id===a.id);
   const changes=(group,key)=>a[group].flatMap(x=>{
     const was=before?.[group]?.find(y=>y.id===x.id)?.[key];
     return Number.isFinite(was)&&was!==x[key]?[{id:x.id,was,remaining:x[key]}]:[];
   });
   return {id:a.id,hp:a.hp,resources:changes('resources','current'),inventory:changes('inventory','quantity')};
 }),review:(Array.isArray(s.world.quests)?s.world.quests:[]).filter(x=>x.status==='completed'&&!x.rewardClaimed).map(x=>x.id),
 instruction:'Confirm eligibility and authority separately. No automatic recovery, looting, rewards or time advance.'};
}
