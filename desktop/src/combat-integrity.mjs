import {spendBudget} from './mechanics-v5.mjs';

// An already receipted step must reconstruct its original result. New steps,
// including those made while completing an interrupted request, use today's rules.
export const legacyCombatReplay = ctx => ctx?.trustVersion === 0 && ctx.reviewAttempt?.replay === true;
const requireCombat = (ok, message) => {
  if (!ok) throw Object.assign(new Error(message), {code:'INVALID_ACTION'});
};
export const conditionName = row => typeof row === 'string' ? row : row.kind || row.id || row.name;
const incapacitating = new Set(['incapacitated','paralyzed','petrified','stunned','unconscious','dead']);
export const incapacitated = actor => actor.dead === true || actor.hp?.current === 0 ||
  (actor.conditions || []).some(row => incapacitating.has(String(conditionName(row)).toLowerCase()));
const current = combat => combat.order[combat.index]?.id;

// A pass costs nothing. A reaction can be spent out of turn, but a pending
// reaction suspends every other operation until that precise choice is resolved.
export function requireBudget(state, actorId, kind, {resolvingReaction=false, legacy=false}={}) {
  const combat = state.combat;
  if (!combat) return;
  requireCombat(!combat.pendingReaction || legacy || (resolvingReaction && kind==='reaction' &&
    combat.pendingReaction.targetId===actorId), 'Resolve the pending reaction first.');
  if (kind === 'none') return;
  const budget = combat.budgets?.[actorId];
  if (legacy) {
    // Match the old general resolver's error receipts as well as its successes.
    if (!(budget?.[kind]>0) || (kind!=='reaction' && current(combat)!==actorId)) {
      const message = !(budget?.[kind]>0) ? 'No '+kind+' remains.' : 'This actor cannot take a turn action out of initiative order.';
      throw Object.assign(new Error(message), {code:'INVALID_ADJUDICATION'});
    }
    return budget;
  }
  requireCombat(kind==='reaction' || current(combat)===actorId, 'Wait for your combat turn. This actor cannot act out of initiative order.');
  requireCombat(budget?.[kind]>0, 'No '+kind+' remaining this turn.');
  return budget;
}
export function consumeBudget(state, actorId, kind, options) {
  const budget = requireBudget(state, actorId, kind, options);
  if (budget) budget[kind] = spendBudget(budget,kind)[kind];
}

export function recoverFromZero(actor) {
  if (actor.hp.current<=0 || actor.dead || actor.deathSaves?.failures>=3) return;
  actor.conditions = (actor.conditions||[]).filter(row => !['unconscious','stable'].includes(conditionName(row)));
  if (actor.defeated) actor.defeated = false;
  if (actor.stable) actor.stable = false;
  actor.deathSaves = {successes:0, failures:0};
}
const stable = actor => actor.deathSaves?.successes>=3 || actor.stable===true ||
  actor.conditions?.some(row => conditionName(row)==='stable');
export const deathSaveDue = actor => actor.hp?.current===0 && actor.dead!==true &&
  actor.deathSaves?.failures<3 && !stable(actor);
export function damageAtZero(actor, critical, massive) {
  const saves = actor.deathSaves;
  if (saves.failures>=3) return;
  if (stable(actor)) {
    saves.successes = saves.failures = 0;
    if (actor.stable) actor.stable=false;
    actor.conditions=actor.conditions.filter(row => conditionName(row)!=='stable');
  }
  saves.failures = massive ? 3 : Math.min(3, saves.failures+(critical?2:1));
}

export function turnExpiry(state, effect) {
  if (effect.until == null && effect.turnActorId == null) return {};
  const combat = state.combat, turnActorId = effect.turnActorId ?? effect.actorId;
  const index = combat?.order.findIndex(row => row.id===turnActorId);
  requireCombat(combat && index>=0 && ['start-of-next-turn','end-of-turn','end-of-next-turn'].includes(effect.until) &&
    effect.add!==false && !effect.remove && effect.durationMinutes==null,'Choose an actual combat turn boundary for this effect.');
  const thisTurn = effect.until==='end-of-turn';
  requireCombat(!thisTurn || index===combat.index, 'End of turn requires the current combatant.');
  const expiresRound = combat.round + (!thisTurn && index<=combat.index ? 1 : 0);
  return {until:effect.until,turnActorId,expiresRound};
}

// A condition may expire on the caster's turn even when its recipient or
// caster cannot act. Do not remove the caster's other concentration targets.
export function expireTurn(state, actorId, phase) {
  const actors = [state.character,...(state.party||[]),...(state.world.actors||[])];
  const owners = new Set();
  const anchors = new Set(phase==='end-combat' ? state.combat.order.map(row=>row.id) : [actorId]);
  for (const actor of actors) {
    for (const field of ['effects','conditions']) {
      const rows = actor[field];
      if (!Array.isArray(rows)) continue;
      const keep = rows.filter(row => {
        if (!row || typeof row==='string' || !anchors.has(row.turnActorId??actor.id)) return true;
        const until = row.until || (field==='effects' && ['shield','dodge'].includes(row.id) ? 'start-of-next-turn' : null);
        const starts = until==='start-of-next-turn';
        const ends = until==='end-of-turn' || until==='end-of-next-turn';
        if (!starts && !ends) return true;
        if (phase!=='end-combat' && (row.expiresRound>state.combat.round || (phase==='start' ? !starts : !ends))) return true;
        if (row.concentrationOwner) owners.add(row.concentrationOwner);
        if (row.id && actor.concentration?.id===row.id) owners.add(actor.id);
        return false;
      });
      if (keep.length!==rows.length) actor[field]=keep;
    }
  }
  for (const id of owners) {
    const owner=actors.find(actor => actor.id===id);
    if (!owner?.concentration) continue;
    const key=owner.concentration.id||owner.concentration;
    if (!actors.some(actor => (actor.effects||[]).some(row => row.concentrationOwner===id || !row.concentrationOwner && row.id===key) ||
      (actor.conditions||[]).some(row => row.concentrationOwner===id || !row.concentrationOwner && row.sourceEffectId===key))) owner.concentration=null;
  }
}

// Clip the segment to each solid rectangle. Sampling at fixed intervals can
// miss a narrow barrier. Merely touching the outer edge does not enter it.
function crosses(a,b,r) {
  let start=0,end=1;
  for (const [axis,size] of [['x','width'],['y','height']]) {
    const lo=r[axis],hi=lo+r[size],d=b[axis]-a[axis];
    if (!(hi>lo)) return false;
    if (!d) { if (a[axis]<=lo || a[axis]>=hi) return false; continue; }
    const first=(lo-a[axis])/d,last=(hi-a[axis])/d;
    start=Math.max(start,Math.min(first,last));
    end=Math.min(end,Math.max(first,last));
    if (start>=end) return false;
  }
  return true;
}
export function clearPath(scene,a,b) {
  if ((scene.solidAreas||[]).some(area=>crosses(a,b,area))) return false;
  const width=scene.gridSize||1;
  return !(scene.blockedCells||[]).some(cell=>crosses(a,b,{x:cell.x-width/2,y:cell.y-width/2,width,height:width}));
}
