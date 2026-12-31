import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { json } from './store.mjs';
import { normalizeHomebrew, homebrewRulePin, HOME_BREW_DEFINITIONS } from './homebrew-rules.mjs';

const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
const digest = value => createHash('sha256').update(json(value)).digest('hex');
const flags = ['restRecovery','revival'];

/** Reviewing settings never changes accepted play or completes a pending turn. */
export function previewHomebrewChange(store, { campaignId, expectedRevision, homebrewSelection, delegateDice }) {
  const state = store.load(campaignId);
  if (state.revision !== expectedRevision) fail('STALE_REVISION', 'The campaign changed. Review its current rules before applying changes.');
  if (store.pending(campaignId).length) fail('PENDING_REQUEST', 'Finish the pending turn before changing campaign rules.');
  const before = normalizeHomebrew(state.rules?.homebrew), after = normalizeHomebrew(homebrewSelection);
  const changes = flags.filter(id => before[id] !== after[id]).map(id => ({ id, label: HOME_BREW_DEFINITIONS.find(d => d.id === id)?.label || id, before: before[id], after: after[id] }));
  const dice=typeof delegateDice==='boolean'&&delegateDice!==state.authority?.delegateDice?
    {id:'delegateDice',label:'Let the DM roll my dice',before:state.authority.delegateDice,after:delegateDice}:null;
  if(dice)changes.push(dice);
  const warnings = [{ code:'PROSPECTIVE_RULES', message:'These rules apply to future actions and recovery. Current HP, resource counts, revival history, rest progress and accepted events are preserved.' }];
  if (changes.some(c => c.id === 'restRecovery')) warnings.push({ code:'REST_PROGRESS_PRESERVED', message:'This one option links the campaign rest schedule, dawn recharge on Long Rest and species Long Rest features on Short Rest. Recorded weighted progress is preserved; switching rules does not complete a rest.' });
  return { campaignId, expectedRevision, stateHash:digest(state), before, after, changes, warnings };
}

/** A configuration receipt uses the same immutable chain as play, but has no fictional outcome. */
export function applyHomebrewChange(store, review, { requestId = randomUUID(), validateState } = {}) {
  const { campaignId, expectedRevision } = review;
  const prior = store.request(campaignId, requestId);
  if (prior?.status === 'committed') {
    if (prior.command?.kind !== 'configure-homebrew' || prior.command?.reviewHash !== digest(review)) fail('REQUEST_COLLISION', 'This configuration identity belongs to a different review.');
    return prior.result;
  }
  const state = store.load(campaignId);
  if (state.revision !== expectedRevision || digest(state) !== review.stateHash) fail('STALE_REVISION', 'The campaign changed after this rules review. Review the current state again.');
  if (store.pending(campaignId).some(r => r.requestId !== requestId)) fail('PENDING_REQUEST', 'Finish the pending turn before changing campaign rules.');
  const after = normalizeHomebrew(review.after);
  const changes = flags.filter(id => normalizeHomebrew(state.rules?.homebrew)[id] !== after[id]);
  const dice=review.changes?.find(c=>c.id==='delegateDice');
  if(dice&&(typeof dice.after!=='boolean'||dice.before!==state.authority?.delegateDice))fail('STALE_REVISION','Review dice permission again.');
  if (!changes.length&&!dice) return { saved:true, changed:false, state, revision:state.revision, requestId:null };
  const next = structuredClone(state);
  if(dice)next.authority.delegateDice=dice.after;
  if(changes.length)next.rules = { ...next.rules, homebrew:after, homebrewPin:homebrewRulePin(after) };
  next.revision++;
  validateState?.(next);
  const directory = join(store.directory, 'backups');
  mkdirSync(directory, { recursive:true, mode:0o700 });
  // Stable request identity makes an interrupted apply reuse the same verified backup.
  const backupPath = join(directory, `before-homebrew-${digest({ campaignId, requestId, expectedRevision }).slice(0,32)}.sqlite`);
  if (!existsSync(backupPath)) store.backupDatabase(backupPath);
  const command = { kind:'configure-homebrew', reviewHash:digest(review), review, selection:after };
  store.beginRequest(campaignId, { requestId, expectedRevision, input:'OOC: Apply the reviewed homebrew settings prospectively.', command });
  return store.commit(campaignId, { requestId, expectedRevision, state:next, changed:true,
    evidence:{ kind:'configuration', gameplayChanged:false, clockChanged:false, before:review.before, after, ...(dice?{dice}:{}), ...(next.rules.homebrewPin?{rulePin:next.rules.homebrewPin}:{}), preservedStateSha256:digest({ ...state, revision:0, rules:null }), backupFilename:backupPath.split(/[\\/]/).pop() },
    assistant:dice?'Campaign settings saved. '+(dice.after?'The DM will roll your dice.':'You will roll your dice.')+' Your choices and spending remain yours.':'Homebrew settings updated for future actions. Current resources, rest progress, campaign time and accepted play are preserved.' });
}

export function retryHomebrewChange(store, campaignId, requestId, options = {}) {
  const request = store.request(campaignId, requestId);
  if (request?.command?.kind !== 'configure-homebrew' || !request.command.review) fail('INVALID_REQUEST', 'This request is not a reviewed homebrew change.');
  return applyHomebrewChange(store, request.command.review, { ...options, requestId });
}
