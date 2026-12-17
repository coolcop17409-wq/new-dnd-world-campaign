import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {checkLevelDraft} from '../src/level-up.mjs';
import {GameService} from '../src/game.mjs';
import {CampaignStore} from '../src/store.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {VisualRepository} from '../src/visual-repository.mjs';
import {ProjectGuidance} from '../src/project-guidance.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {sorcerer} from './fixtures/level-character.mjs';
import {importedV} from './fixtures/source-level.mjs';

const stuck = "**Campaign progression:** Milestone leveling adopted. Your advancement and spell choice are confirmed, although the application's character sheet cannot currently apply the level-up and remains at Level 1 pending an update.";
const intent = 'Sorc 2, magic missile';
const explicit = 'Apply my confirmed milestone: Sorcerer 2, Magic Missile, fixed HP';
const pick = {classId:'sorcerer',targetLevel:2,learnSpells:['Magic Missile'],optionsJson:null};
const call = (name,args) => ({id:randomUUID(),namespace:'game',name,arguments:args});
const grant = (args={}) => call('apply_level_up',{...pick,operationId:'award',basis:'The player chose this spell for the accepted advancement.',...args});
const finish = () => call('finish_turn',{pendingDecision:'Change the pause?',changed:true});
const response = (...calls) => ({id:randomUUID(),text:'',toolCalls:calls,output:calls.map(c=>({
  type:'function_call',namespace:'game',name:c.name,call_id:c.id,arguments:JSON.stringify(c.arguments)
}))});
const say = text => ({...response(),text,output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]});
function setup(t,imported=null) {
  // macOS may expose its temporary directory through /var. Give the
  // reference caches the real test directory, as the desktop harness does.
  const root = realpathSync(mkdtempSync(join(tmpdir(),'level-chat-')));
  const store = new CampaignStore(join(root,'save'));
  t.after(()=>{store.close();rmSync(root,{force:true,recursive:true});});
  const rounds = [],requests = [],reviews = [];
  const provider = {async respond(req) {
    if (req.tools.length===1 && req.tools[0].name==='review_player_authority') {
      const input = JSON.parse(req.input[0].content);
      reviews.push(input);
      const allowed = !input.currentPlayerMessage.includes('decline');
      return response(call('review_player_authority',{decision:allowed?'authorized':'declined',
        playerQuote:input.currentPlayerMessage,previousQuestionQuote:null,
        finding:'Synthetic choice check.',clarification:allowed?null:'Declined.'}));
    }
    requests.push(req);
    const next=rounds.shift();
    if(!next) throw Error('Interrupted synthetic reply.');
    return typeof next==='function'?next(req):next;
  }};
  const game = new GameService({store,content:loadBundledContent(),characterCatalog:loadCharacterCatalog(),
    conversationMode:'open',model:'synthetic',provider,worldRepository:new WorldRepository({
      cacheDir:join(root,'world'),fetchImpl:async()=>{throw Error('Offline');}
    })});
  const id = imported ? store.create(imported).id : game.createCampaign({name:'Disposable',characterChoices:sorcerer()}).id;
  const submit = (input= intent,requestId=randomUUID()) => game.submit({
    campaignId:id,requestId,input,expectedRevision:store.load(id).revision
  });
  return {root,id,store,game,submit,rounds,requests,reviews};
}
function old(f,input=intent,assistant=stuck) {
  const {id,store}=f,requestId=randomUUID();
  store.beginRequest(id,{requestId,input,expectedRevision:0,command:{kind:'chat',conversationVersion:1}});
  store.commit(id,{requestId,expectedRevision:0,changed:false,state:store.load(id),assistant});
}
function verify(view) {
  assert.equal(view.character.level,2);
  assert.equal(view.character.hp.max,16);
  assert.equal(view.character.resources.find(row=>row.id==='sorceryPoints').current,2);
  assert.equal(view.character.spells.filter(row=>row.id==='magic-missile').length,1);
  assert.equal(view.rules.advancement,'milestone');
  assert.ok(view.actions.some(a=>a.id==='cast-magic-missile'));
}

test('explicit unverified level correction is visibly and durably labeled a manual override',async t=>{
  const f=setup(t);f.game.model=null;f.game.provider=null;
  assert.equal(f.store.events(f.id).length,0);
  verify(await f.submit(explicit));
  assert.match(f.store.history(f.id,1)[0].content,/Manual milestone override applied/);
  assert.equal(f.store.events(f.id)[0].evidence.operations[0].basis,'manual-override');
  assert.equal(f.requests.length,0);
});

test('DM corrects the stuck reply in the same chat turn, then levels again on a later milestone',async t=>{
  const f=setup(t),start=f.store.load(f.id);
  f.rounds.push(say(stuck),response(grant(),finish()),say('You are now a level 2 Sorcerer. You learned Magic Missile.'));
  const view=await f.submit();
  verify(view);
  assert.equal(view.pendingDecision,start.pendingDecision);
  assert.deepEqual(view.clock,start.clock);
  assert.deepEqual(f.store.load(f.id).initialization,start.initialization);
  assert.equal(f.reviews.length,1);
  assert.ok(f.requests[0].tools.some(x=>x.name==='apply_level_up'));
  assert.match(f.requests[1].input.at(-1).content,/No level has been applied/);
  assert.equal(f.store.events(f.id).length,1);
  const choices={'class:sorcerer:metamagic':['twinned-spell-phb','quickened-spell-phb']};
  const level3={targetLevel:3,learnSpells:['Misty Step']};
  f.rounds.push(response(call('preview_level_up',{...pick,...level3})),req=>{
    const peek=JSON.parse(req.input.at(-1).output);
    assert.ok(peek.requirements.groups.some(g=>g.id==='class:sorcerer:metamagic'));
    return response(grant({...level3,optionsJson:JSON.stringify({choices})}),finish());
  },say('You reach Sorcerer 3.'));
  const next=await f.submit('For my next milestone take Sorcerer 3, Misty Step, Twinned Spell and Quickened Spell.');
  assert.equal(next.character.level,3);
  assert.ok(next.character.spells.some(s=>s.id==='magic-missile'));
  assert.ok(next.character.spells.some(s=>s.id==='misty-step'));
  assert.equal(next.revision,2);
});

test('preview asks for a missing choice and never grants an award in a reference question',async t=>{
  const f=setup(t),start=f.store.load(f.id);
  f.rounds.push(response(call('preview_level_up',{...pick,learnSpells:[]})),req=>{
    const result=JSON.parse(req.input.at(-1).output);
    assert.equal(result.ready,false);
    assert.equal(result.requirements.spells.known,1);
    return response(grant());
  },say('Choose one more known spell.'));
  const view=await f.submit('OOC: What happens at Sorcerer 2?');
  assert.equal(view.revision,0);
  assert.equal(f.reviews.length,0);
  assert.deepEqual(f.store.load(f.id),start);
});

test('a dropped DM reply replays the same award once, then survives portable export and import',async t=>{
  const f=setup(t),requestId=randomUUID();
  f.rounds.push(response(grant(),grant(),finish()));
  await assert.rejects(f.submit(intent,requestId),/Interrupted synthetic/);
  assert.equal(f.store.load(f.id).character.level,1);
  assert.equal(f.game.openCampaign(f.id).revision,0);
  f.rounds.push(say('You learned Magic Missile.'));
  verify(await f.game.retry({campaignId:f.id,requestId}));
  verify(await f.game.retry({campaignId:f.id,requestId}));
  assert.equal(f.reviews.length,1);
  assert.equal(f.store.events(f.id).length,1);
  const path=join(f.root,'restored.sdndsave');
  f.store.exportCampaign(f.id,path);
  const restored=f.store.importCampaign(path,{validateState:state=>f.game.validateImport(state)});
  verify(f.game.openCampaign(restored.id));
});

test('a refused choice, skipped level and fabricated hit die cannot change the sheet',async t=>{
  const f=setup(t),before=f.store.load(f.id);
  for (const [input,op] of [['I decline Magic Missile.',grant()],[intent,grant({targetLevel:3})],
    [intent,grant({optionsJson:'{"hpGain":2}'})],[intent,grant({optionsJson:'{"abilities":{"cha":20}}'})]]) {
    f.rounds.push(response(op),req=>{
      assert.equal(JSON.parse(req.input.at(-1).output).applied,false);
      return say('The sheet is unchanged.');
    });
    await f.submit(input);
    assert.deepEqual(f.store.load(f.id),before);
  }
  assert.equal(f.reviews.length,1);
});

test('milestone preference can persist before the actual spell choice',async t=>{
  const f=setup(t);
  f.rounds.push(response(call('adopt_milestones',{operationId:'mode'}),finish()),say('We will use milestones.'));
  const view=await f.submit('Switch to milestone leveling.');
  assert.equal(view.rules.advancement,'milestone');
  assert.equal(view.character.level,1);
  f.rounds.push(response(grant(),finish()),say('You learned Magic Missile.'));
  verify(await f.submit());
});

test('recovery requires accepted unambiguous evidence, never replays history, and respects a stale target',async t=>{
  const f=setup(t);
  old(f);
  const original=f.store.history(f.id);
  assert.equal(f.game.view(f.id).character.level,1);
  verify(f.game.openCampaign(f.id));
  verify(f.game.openCampaign(f.id));
  assert.deepEqual(f.store.history(f.id).slice(0,2),original);
  verify(await f.submit(explicit));
  assert.equal(f.store.events(f.id).length,1);
  assert.equal(f.requests.length,0);
});

test('unconfirmed, ambiguous and hypothetical old replies do not change a save on open',async t=>{
  const f=setup(t);
  for(const [user,dm] of [['OOC: '+intent,stuck],['Maybe Magic Missile?',stuck],[intent,'An example: '+stuck],
    [intent,'Choose another spell.'],['Sorc 2, Fireball',stuck],['Sorc 3, Magic Missile',stuck]]) {
    old(f,user,dm);
    assert.equal(f.game.openCampaign(f.id).revision,0);
  }
  old(f,'I would like to continue.',stuck);
  verify(await f.submit(intent));
  assert.equal(f.requests.length,0);
});

test('open requests pinned before the upgrade keep the earlier schema through retry',async t=>{
  const f=setup(t),requestId=randomUUID();
  f.store.beginRequest(f.id,{requestId,input:'Look around.',expectedRevision:0,command:{kind:'chat',conversationVersion:1}});
  f.store.receipt(f.id,requestId,'dm:capabilities',{version:1},()=>({version:1,imported:false}));
  f.rounds.push(say('The quay glints.'));
  await f.game.retry({campaignId:f.id,requestId});
  assert.equal(f.requests[0].tools.some(t=>t.name==='apply_level_up'),false);
  f.rounds.push(say('The quay glints.'));
  await f.submit('Look again.');
  assert.equal(f.requests[1].tools.some(t=>t.name==='apply_level_up'),true);
});

test('a spell-only reply needs the exact pending award and stated matching class and level',t=>{
  const f=setup(t);
  old(f,'I choose Magic Missile.',stuck);
  assert.equal(f.game.openCampaign(f.id).revision,0);
  old(f,'I choose Magic Missile.','You chose Sorcerer 2. '+stuck);
  verify(f.game.openCampaign(f.id));
});

test('a reported Hit Die and a fixed gain stay distinct in accepted evidence',async t=>{
  const f=setup(t);
  f.rounds.push(response(grant({optionsJson:'{"hpGain":5}'}),finish()),say('Your Hit Die was 5.'));
  const view=await f.submit('For Sorcerer 2, I rolled a 5 for HP and chose Magic Missile.');
  assert.equal(view.character.hp.max,17);
  assert.equal(f.store.load(f.id).progression.last.reportedHitDie,5);
});

test('automatic catch-up resumes an interruption between durable request and commit exactly once',async t=>{
  for (const method of ['reopen','retry']) {
    const f=setup(t);
    old(f);
    const commit=f.store.commit;
    f.store.commit=()=>{throw Error('simulated process stop');};
    assert.throws(()=>f.game.openCampaign(f.id),/simulated process stop/);
    f.store.commit=commit;
    const [pending]=f.store.pending(f.id);
    assert.equal(pending.input,'');
    assert.equal(f.store.load(f.id).character.level,1);
    const args={campaignId:f.id,requestId:pending.requestId};
    verify(method==='retry' ? await f.game.retry(args) : f.game.openCampaign(f.id));
    verify(await f.game.retry(args));
    assert.equal(f.store.events(f.id).length,1);
    assert.equal(f.requests.length,0);
  }
});

test('a mismatched pending automatic correction cannot replace the original choice',async t=>{
  const f=setup(t);
  old(f);
  const requestId='sheet-recovery-0';
  f.store.beginRequest(f.id,{requestId,expectedRevision:0,input:'',command:{
    kind:'confirmed-milestone',sourceRequestId:f.store.history(f.id,1)[0].requestId,
    targetLevel:2,changes:{classId:'sorc',learnSpells:['Sleep']}
  }});
  assert.equal(f.game.openCampaign(f.id).revision,0);
  await assert.rejects(f.game.retry({campaignId:f.id,requestId}),{code:'REPLAY_MISMATCH'});
  assert.equal(f.store.events(f.id).length,0);
});

test('readback of the actual level is allowed, a contradictory advancement needs correction',async t=>{
  const f=setup(t),before=f.store.load(f.id);
  assert.ok(checkLevelDraft({state:before,base:before},'You have advanced to Sorcerer level 2.'));
  await f.submit(explicit);
  const state=f.store.load(f.id);
  assert.equal(checkLevelDraft({state,base:state},'You are now a level 2 Sorcerer. You know Magic Missile.'),null);
  assert.equal(checkLevelDraft({state,base:state},'You are now Sorcerer 2.'),null);
  assert.ok(checkLevelDraft({state,base:before},'You are now a level 3 Sorcerer.'));
  assert.ok(checkLevelDraft({state,base:before},'You are now Sorcerer 3.'));
});

test('sheet-only gain uses the full reference stack without blocking on old scene artwork',async t=>{
  const f=setup(t);
  const offline=async()=>{throw Error('Offline');};
  f.game.visualRepository=new VisualRepository({cacheDir:join(f.root,'visuals'),fetchImpl:offline});
  f.game.projectGuidance=new ProjectGuidance({cacheDir:join(f.root,'guidance'),fetchImpl:offline});
  f.rounds.push(response(grant(),finish()),say('You are now a level 2 Sorcerer. You know Magic Missile.'));
  verify(await f.submit());
  assert.equal(f.requests.length,2);
  assert.ok(f.requests[0].tools.some(t=>t.name==='show_visual'));
});

test('asking for a missing milestone choice keeps the pause and defers scene art',async t=>{
  const f=setup(t);
  const offline=async()=>{throw Error('Offline');};
  f.game.visualRepository=new VisualRepository({cacheDir:join(f.root,'visuals'),fetchImpl:offline});
  f.game.projectGuidance=new ProjectGuidance({cacheDir:join(f.root,'guidance'),fetchImpl:offline});
  f.rounds.push(response(call('preview_level_up',{...pick,learnSpells:[]})),say('Which new first-level spell do you want?'));
  const view=await f.submit('Apply my earned milestone. Sorcerer 2, fixed HP. What is missing?');
  assert.equal(view.revision,0);
  assert.equal(f.requests.length,2);
  assert.match(view.transcript.at(-1).content,/Which new first-level spell/);
});

test('multiclass previews show proficiency markers in the saved reply and entry preserves the world clock',async t=>{
  const f=setup(t),start=f.store.load(f.id);
  const newClass={classId:'rogue',targetLevel:2,learnSpells:[],optionsJson:null};
  f.rounds.push(response(call('preview_level_up',newClass)),say('Choose a skill and two proficiencies for expertise.'));
  await f.submit('At my milestone I want to multiclass into rogue. What can I choose?');
  assert.match(f.store.history(f.id).at(-1).content,/Insight \(Proficient\)/);
  assert.equal(f.store.load(f.id).character.level,1);
  const choices={'class.rogue.multiclass-skill':['stealth'],'class.rogue.expertise':['stealth','thieves-tools']};
  f.rounds.push(response(grant({...newClass,optionsJson:JSON.stringify({choices})}),finish()),say('You gain your first Rogue level.'));
  await f.submit('Take Rogue 1 for the milestone, with Stealth and expertise in Stealth and thieves’ tools, fixed HP.');
  const saved=f.store.load(f.id);
  assert.deepEqual(saved.character.classLevels,{sorcerer:1,rogue:1});
  assert.deepEqual(saved.clock,start.clock);
  assert.deepEqual(saved.progression.characterChoices.classOrder,['sorcerer','rogue']);
  assert.ok(saved.character.expertise.includes('thieves-tools'));
});

test('imported V receives marked previews, earned levels and a new class in local chat',async t=>{
  const f=setup(t,importedV()),start=f.store.load(f.id);
  const pick={targetLevel:9,classId:'rogue',learnSpells:[],optionsJson:null};
  f.rounds.push(response(call('preview_level_up',pick)),say('Choose your two additional expert proficiencies.'));
  await f.submit('Use my earned milestone for Rogue 6. What are the choices?');
  const answer=f.store.history(f.id).at(-1).content;
  assert.match(answer,/Insight \(Proficient\)/);
  assert.match(answer,/Stealth \(Previously selected, Expertise\)/);
  assert.equal(f.store.load(f.id).revision,0);
  const optionsJson=JSON.stringify({choices:{'class.rogue.expertise':['insight','perception']}});
  f.rounds.push(response(grant({...pick,optionsJson}),finish()),say('You are now a level 6 Rogue.'));
  await f.submit('Take Rogue 6 with expertise in Insight and Perception, fixed HP.');
  const saved=f.store.load(f.id);
  assert.equal(saved.character.level,9);
  const bard={targetLevel:10,classId:'bard',learnSpells:['Light','Mage Hand','Healing Word','Charm Person','Detect Magic','Sleep'],
    optionsJson:JSON.stringify({choices:{'class.bard.multiclass-skill':['arcana'],'class.bard.multiclass-tool':['lute']}})};
  f.rounds.push(response(grant(bard),finish()),say('You gain your first Bard level.'));
  await f.submit('For my next milestone, take Bard 1 with Arcana, lute, Light, Mage Hand, Healing Word, Charm Person, Detect Magic and Sleep. Fixed HP.');
  const after=f.store.load(f.id);
  assert.deepEqual(after.character.classLevels,{rogue:6,fighter:3,bard:1});
  assert.equal(after.sourceImport.localAcceptedTurns,2);
  assert.deepEqual(after.sourceImport.archive,start.sourceImport.archive);
  for(const key of ['clock','party','scene','liveState','pendingDecision'])
    assert.deepEqual(after[key],start[key],key);
});
