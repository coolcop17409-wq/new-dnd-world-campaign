import {isDeepStrictEqual} from 'node:util';
import {planLevel} from './level-compiler.mjs';
import {advance,levelContext,supportsLevels} from './level-up.mjs';

// Narrow owner correction for an already earned award. Ordinary play and
// questions always take the regular DM route. Never parse an arbitrary draft.
import {explicit} from './milestone-input.mjs';
const blocked = /milestone leveling adopted\. your advancement and spell choice are confirmed, although the application['’]s character sheet cannot currently apply the level-up and remains at level (\d{1,2}) pending an update\.?$/i;
const clean = text => text.replace(/[*_\\]/g,'').replaceAll('&#x20;',' ').replace(/\s+/g,' ').trim();

function confirmed(state, store) {
  if (state.progression?.last || state.combat || levelContext(state).hpMethod!=='fixed' ||
      state.character.classes?.length!==1) return null;
  const [user,dm] = store.history(state.id,2);
  if (user?.role!=='user' || dm?.role!=='assistant' || dm.requestId!==user.requestId ||
      dm.revision!==state.revision || typeof dm.content!=='string' || typeof user.content!=='string') return null;
  const text = clean(dm.content), match = text.match(blocked);
  if (!match || Number(match[1])!==state.character.level ||
      /\b(?:roll(?:ed|ing)?|hit di[ce]|instead|declin\w*|retract\w*|hypothetic\w*|example|if|ooc)\b/i.test(text)) return null;
  return {requestId:user.requestId,player:clean(user.content),text};
}

// Only an explicit positive choice for this exact level on the original
// accepted exchange can qualify. The compiler must independently agree.
function fromExchange(state, store) {
  const prior = confirmed(state,store);
  if (!prior) return null;
  const found = prior.player.match(/^(?:i (?:choose|take|pick) )?([a-z]+)\s+(?:level\s+)?(\d{1,2})\s*,\s*(?:i (?:choose|take|pick) )?([\p{L} ’'-]+?)(?:,\s*fixed hp)?[.!]?$/iu);
  if (!found) {
    const spell = prior.player.match(/^(?:i (?:choose|take|pick|learn) )?([\p{L} ’'-]+?)[.!]?$/iu);
    const classId = state.character.classes[0].id;
    const targetLevel = state.character.level+1;
    if (!spell || !/^[a-z]+$/.test(classId)) return null;
    const explicitLevel = new RegExp('\\b(?:'+classId+' (?:level )?'+targetLevel+'|level '+targetLevel+' '+classId+')\\b','i');
    if (!explicitLevel.test(prior.text)) return null;
    return {kind:'confirmed-milestone',sourceRequestId:prior.requestId,targetLevel,
      changes:{classId,learnSpells:[spell[1]]}};
  }
  if (Number(found[2])!==state.character.level+1) return null;
  return {kind:'confirmed-milestone',sourceRequestId:prior.requestId,targetLevel:Number(found[2]),
    changes:{classId:found[1],learnSpells:[found[3]]}};
}

export function milestoneCommand(state, catalog, input, store) {
  if (state.sourceImport || !supportsLevels(state,catalog)) return null;
  const found = input.trim().match(explicit);
  if (found) return {kind:'confirmed-milestone',targetLevel:Number(found[2]),
    changes:{classId:found[1],learnSpells:found[3]?[found[3]]:[]}};
  // The player's short reply is sufficient after that known interrupted award.
  if (input.length < 200 && /\d+\s*,/.test(input) && confirmed(state,store)) {
    const short = clean(input).match(/^([a-z]+)\s+(?:level\s+)?(\d{1,2})\s*,\s*([\p{L} ’'-]+?)[.!]?$/iu);
    if (short && Number(short[2])===state.character.level+1)
      return {kind:'confirmed-milestone',targetLevel:Number(short[2]),changes:{classId:short[1],learnSpells:[short[3]]}};
  }
  return null;
}

function prepare(service,state,requestId,command) {
  const {targetLevel,changes} = command, current = state.character.level;
  if (targetLevel!==current+1) return {assistant:'The sheet is at level '+current+'. Only the next level can be added. Nothing changed.'};
  const plan = planLevel(state,service.characterCatalog,changes);
  if (!plan.ready) return {assistant:plan.issues.slice(0,3).map(i=>i.message).join(' ')+' The sheet is unchanged.'};
  let result;
  try { result = advance(state,plan,requestId,changes,service.characterCatalog); }
  catch (error) {
    if (error.code!=='INVALID_ACTION') throw error;
    return {assistant:error.message};
  }
  state.revision++;
  service.validateImport(state);
  const assistant = [command.sourceRequestId?'Milestone applied.':'Manual milestone override applied. No award was verified.',
    result.className+' '+result.toClassLevel+'.',
    result.learnedSpells.length ? 'Learned '+result.learnedSpells.join(', ')+'.' : '',
    'HP '+result.hp.current+'/'+result.hp.max+' (fixed increase of '+result.hpGain+').',
    ...result.resources.map(r=>r.name+' '+r.current+'/'+r.max+'.'),
    'Your scene and clock are unchanged.'].filter(Boolean).join(' ');
  return {assistant,result};
}

export function commitMilestone(service,id,request,prepared) {
  const {requestId,expectedRevision,command,input} = request;
  const state = prepared?.state ?? service.store.load(id);
  const {assistant,result} = prepared ?? prepare(service,state,requestId,command);
  const changed = !!result;
  const evidence = {schemaVersion:1,requestId,authority:{input,command},
    operations:changed?[{kind:'level-up',operationId:requestId,changes:command.changes,
      basis:command.sourceRequestId?'confirmed-exchange':'manual-override'}]:[],
    outcomes:changed?[result]:[],rolls:[],sources:command.sourceRequestId?[{requestId:command.sourceRequestId}]:[],
    turnStatus:{kind:changed?'resolved':'unchanged',changed,decision:state.pendingDecision},
    nextDecision:state.pendingDecision};
  return service.store.commit(id,{requestId,expectedRevision,state,evidence,assistant,changed});
}

// Run only when opening a campaign, never during a view, export, or preview.
// No new player speech. A blank input under the recovery command preserves
// the store's paired transcript and identifies the prior source exchange.
export function recoverConfirmedMilestone(service,id) {
  const {store,characterCatalog} = service;
  const pending = store.pending(id);
  if (pending.length && (pending.length!==1 || pending[0].command?.kind!=='confirmed-milestone' || pending[0].input!=='')) return;
  const state = store.load(id);
  if (state.sourceImport || !supportsLevels(state,characterCatalog)) return;
  const command = fromExchange(state,store);
  if (!command) return;
  const expectedRevision = state.revision, requestId = 'sheet-recovery-'+expectedRevision;
  // A crash may have made the request durable just before its commit. Resume
  // only this exact exchange, with the command rederived from the prior evidence.
  const existing = store.request(id,requestId);
  if (pending.length) {
    if (pending[0].requestId!==requestId || existing?.expectedRevision!==expectedRevision ||
        !isDeepStrictEqual(existing.command,command)) return;
  } else if (existing) return;
  const prepared = prepare(service,state,requestId,command);
  if (!prepared.result) return;
  const request = existing ?? store.beginRequest(id,{requestId,expectedRevision,command,input:''});
  return commitMilestone(service,id,request,{...prepared,state});
}
