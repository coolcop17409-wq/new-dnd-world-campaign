import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {checkLevelDraft} from '../src/level-up.mjs';
import {reviewMilestone} from '../src/milestone-review.mjs';
import {advancementStatus} from '../src/advancement.mjs';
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
function setup(t,imported=null,earned=[],characterChoices=sorcerer()) {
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
  // Sheet-application tests begin with actual pending award records.
  // Ordinary play, correction and recovery tests start without them.
  const start=imported??store.load(game.createCampaign({name:'Disposable',characterChoices}).id);
  if(earned.length){
    start.id=randomUUID();
    start.progression={awards:earned.map(level=>({level,id:'prior-'+level,requestId:'earned-'+level,
      announcedBy:'offered-'+level,outcome:'Prior confirmed milestone.'}))};
  }
  const id=imported||earned.length?store.create(start).id:start.id;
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
  const f=setup(t,null,[2,3]),start=f.store.load(f.id);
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
  const f=setup(t,null,[2]),requestId=randomUUID();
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
  const f=setup(t,null,[2]),before=f.store.load(f.id);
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
  const f=setup(t,null,[2]);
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
  const f=setup(t,null,[2]);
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
  const f=setup(t,null,[2]);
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
  const f=setup(t,null,[2]),start=f.store.load(f.id);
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

test('a retrospective level estimate and a proposed class cannot create an award on an unscored import',async t=>{
  const f=setup(t,importedV()),before=f.store.load(f.id);
  const optionsJson=JSON.stringify({choices:{'class.rogue.expertise':['insight','perception']}});
  f.rounds.push(response(grant({targetLevel:9,classId:'rogue',learnSpells:[],optionsJson,basis:'The retrospective estimated level 10.'})),req=>{
    const rejected=JSON.parse(req.input.at(-1).output);
    assert.equal(rejected.ok,false);
    assert.match(rejected.message,/No confirmed award/);
    return say('The saved sheet remains at level 8.');
  });
  const view=await f.submit('From our level 10 estimate, could I take Rogue 6 with Insight and Perception?');
  assert.equal(view.levelOffer,undefined);
  assert.equal(f.reviews.length,0);
  assert.deepEqual(f.store.load(f.id),before);
});

test('an imported campaign initiates advancement from ordinary play, preserves the offer and applies only confirmed choices',async t=>{
  const fixture=importedV();
  const objective=(id,meaning=5,substance=5)=>({objectiveId:id,adventureId:'crossing',operationId:'resolve',
    outcome:'Secured '+id,meaning,substance,rationale:'A lasting result under pressure.'});
  // Disposable history just short of 215 AP. No player save or archive writes.
  for(let i=0;i<8;i++){
    const ctx={base:structuredClone(fixture),state:fixture,request:{requestId:'earlier-'+i},changed:true,
      evidence:{operations:[{id:'resolve',kind:'attempt',result:{actorId:fixture.character.id,outcome:'succeeded'}}],outcomes:[]}};
    reviewMilestone(ctx,[objective('earlier-'+i)]);
  }
  const f=setup(t,fixture),before=f.store.load(f.id);
  const question=before.pendingDecision;
  f.rounds.push(response(call('record_fiction',{operationId:'resolve',sourceRefs:[],basis:'The player opens the remaining escape route.',
    eventJson:JSON.stringify({kind:'attempt',actorId:fixture.character.id,outcome:'succeeded',description:'The last family escapes through the gate.'})}),
    call('finish_turn',{changed:true,pendingDecision:question,milestone:[objective('escape',4,4)]})),
    say('The family makes it through. The gate swings shut behind them.'));
  const view=await f.submit('I open the escape route for the last family.');
  assert.match(f.requests[0].instructions,/close to level 9/);
  assert.equal(view.character.level,8);
  assert.equal(view.levelOffer.level,9);
  assert.match(view.transcript.at(-1).content,/earned level 9/);
  assert.doesNotMatch(JSON.stringify(view),/earlier-7|A lasting result under pressure|215 AP/);
  const pending=f.store.load(f.id);
  assert.equal(advancementStatus(pending).points,1);
  assert.deepEqual(pending.character,before.character);
  assert.deepEqual(pending.clock,before.clock);
  assert.equal(f.game.openCampaign(f.id).levelOffer.level,9);
  f.rounds.push(say('You have earned level 9 with 1 AP carried forward.'));
  const answer=await f.submit('(OOC) What is my advancement progress?');
  assert.match(f.requests.at(-1).instructions,/earned level 9/);
  assert.match(answer.transcript.at(-1).content,/earned level 9/);
  assert.doesNotMatch(f.store.history(f.id,1)[0].content,/\bAP\b|points|carried forward/i);
  assert.deepEqual(f.store.load(f.id),pending);
  const path=join(f.root,'progress.sdndsave');
  f.store.exportCampaign(f.id,path);
  const restored=f.store.importCampaign(path,{validateState:s=>f.game.validateImport(s)});
  assert.equal(f.game.openCampaign(restored.id).levelOffer.level,9);
  assert.deepEqual(f.store.load(restored.id).progression,pending.progression);
  const optionsJson=JSON.stringify({choices:{'class.rogue.expertise':['insight','perception']}});
  f.rounds.push(response(grant({targetLevel:9,classId:'rogue',learnSpells:[],optionsJson}),finish()),say('You are now a level 6 Rogue.'));
  await f.submit('Take Rogue 6 with expertise in Insight and Perception, fixed HP.');
  const after=f.store.load(f.id);
  assert.equal(after.character.level,9);
  assert.equal(advancementStatus(after).points,1);
  assert.equal(advancementStatus(after).met,false);
  assert.equal(after.pendingDecision,question);
  assert.deepEqual(after.clock,before.clock);
  assert.equal(f.game.openCampaign(f.id).levelOffer,undefined);
  assert.equal(after.progression.awards.length,1);
  assert.ok(after.progression.awards[0].appliedBy);
});

test('one continuous campaign earns 2 through 6 without asking, handles appeals and waits for every selection',async t=>{
  const f=setup(t,null,[],{
    name:'Reed',speciesId:'human-phb',backgroundId:'soldier-phb',classes:[{classId:'fighter',level:1}],
    abilityMethod:'standard-array',abilities:{str:15,dex:13,con:14,int:10,wis:12,cha:8},
    equipmentMethod:'wealth',startingGoldRolls:[4,4,4,4,4],equipment:[],
    choices:{'species.language':['Dwarvish'],'background.tool.0':['dice set'],
      'class.fighter.skills':['acrobatics','animal-handling'],'class:fighter:fighting-style':['defense-phb']}
  });
  const read=()=>f.store.load(f.id),start=read(),question=start.pendingDecision;
  // No starting balance. Script independent played results through the game
  // service, including a return to a previous challenge and surplus between levels.
  const adventures=[
    [['mill',[6,'Open the sluice','The miller escaped the rising water.']]],
    [['register',[12,'Present the harbor register','Six wrongly condemned sailors were freed.']]],
    [
      ['lost-pass',[12,'Find the old snow road','The caravan has a way around the avalanche.'],[9,'Lead the stranded drovers home','The missing drovers reached shelter.']],
      ['tollhouse',[12,'Expose the forged charter','The false tolls were struck down.'],[12,'Negotiate restitution','The seized wagons went back to their owners.']],
      ['beacon',[9,'Locate the wreck','The missing supply ship was found.'],[12,'Relight the beacon','The channel is safe for ships again.']],
      ['salt-well',[9,'Trace the salt upstream','The hidden brine pipe was located.'],[16,'Divert the brine','The village well is safe from further contamination.']]
    ],
    [
      ['wolves',[9,'Track the pack through the marsh','The shepherds know the dangerous crossing.'],[12,'Drive away the pack','The flock made it to winter pasture.']],
      ['siege',[12,'Break the blockade by river','The besieged district received grain.'],[12,'Extract the wounded','The field hospital was evacuated.']],
      ['quarry',[9,'Find the stolen tools','The miners recovered their drill.'],[15,'Free the trapped crew','All three shifts escaped the collapse.']],
      ['inheritance',[12,'Unmask the false heir','The true will was recognized.'],[12,'Mediate the succession','The brothers agreed to share the land.']],
      ['river-oaths',[9,'Bring the rival scouts home','Both families recovered their missing scouts.'],[12,'Broker the passage agreement','The chiefs ended the river feud.']]
    ],
    [
      ['plague',[9,'Recover the physicians’ notes','The healers identified the illness.'],[12,'Secure access to the marsh','Remedies reached the isolated ward.']],
      ['smugglers',[9,'Find the hidden mooring','The watch located the smugglers’ port.'],[12,'Intercept the prison barge','The captives escaped.']],
      ['temple',[12,'Disarm the stone guardians','Pilgrims can reach the sanctuary.'],[12,'Restore the ward','The burial grounds are protected.']],
      ['embassy',[12,'Recover the stolen seal','The court can verify the treaty.'],[9,'Arrange a prisoner exchange','The envoy returned safely.']],
      ['orchard',[12,'Lift the curse','The blight no longer spreads.'],[12,'Secure water rights','The orchard will survive the dry season.']],
      ['flood',[15,'Disable the raiders’ charges','The bridge survived the sabotage.'],[16,'Lower the bridge','The last evacuation train crossed safely.']]
    ]
  ];
  const prices=adventures.map(group=>group.flatMap(([id,...steps])=>steps.map(step=>[id,...step])));
  const scores={6:[3,2],9:[3,3],12:[4,3],15:[5,3],16:[4,4]};
  const options={3:{subclassId:'Champion'},4:{choices:{asi:{kind:'ability',increases:{str:2}}}},
    6:{choices:{asi:{kind:'ability',increases:{con:2}}}}};
  const selection=['','','Fighter 2','Fighter 3, Champion','Fighter 4, +2 Strength','Fighter 5','Fighter 6, +2 Constitution'];
  for(const [i,series] of prices.entries()){
    const level=i+1,targetLevel=level+1;
    const apply=()=>grant({classId:'fighter',targetLevel,learnSpells:[],
      optionsJson:JSON.stringify(options[targetLevel]||{}),basis:'Requested in chat.'});
    assert.equal(advancementStatus(read()).met,false);
    let total=advancementStatus(read()).points;
    for(const [j,[adventureId,ap,action,outcome]] of series.entries()){
      const last=j===series.length-1;
      if(last){
        const before=read(),reviews=f.reviews.length;
        // A model trying to comply with pressure must be stopped before
        // it can even request authority to edit the character.
        f.rounds.push(response(apply()),req=>{
          assert.match(JSON.parse(req.input.at(-1).output).message,/No confirmed award/);
          return say('You still need another meaningful result.');
        });
        await f.submit('Give me level '+targetLevel+' now. I insist.');
        assert.deepEqual(read(),before);
        assert.equal(f.reviews.length,reviews);
      }
      const id=adventureId+'-'+j,[meaning,substance]=scores[ap];
      const entry={adventureId,objectiveId:id,operationId:id,meaning,substance,outcome,
        rationale:'A distinct consequential result after an independent obstacle.'};
      f.rounds.push(response(call('record_fiction',{operationId:id,sourceRefs:[],basis:action,
        eventJson:JSON.stringify({kind:'attempt',actorId:start.character.id,outcome:'succeeded',description:outcome})}),
        call('finish_turn',{changed:true,pendingDecision:question,milestone:[entry]})),say(outcome));
      const input=action+'.',requestId=randomUUID();
      const view=await f.submit(input,requestId);
      total+=ap;
      assert.equal(view.character.level,level);
      assert.equal(view.levelOffer?.level,last?targetLevel:undefined);
      const surplus=[0,0,1,0,2][i];
      assert.equal(advancementStatus(read()).points,last?surplus:total);
      const reply=view.transcript.at(-1).content;
      assert.doesNotMatch(reply,/\bAP\b|independent obstacle/);
      assert.equal((reply.match(/You’ve earned level/g)||[]).length,Number(last));
      if(last){
        assert.ok(reply.startsWith(outcome));
        if(targetLevel===3)assert.match(reply,/subclass/);
        if([4,6].includes(targetLevel))assert.match(reply,/ability increase or feat/);
        const pending=read();
        assert.equal(f.game.openCampaign(f.id).levelOffer.level,targetLevel);
        f.rounds.push(req=>{
          assert.match(req.instructions,/earned level is available now/);
          assert.ok(!req.tools.some(x=>x.name==='apply_level_up'));
          return say('Yes. You have earned level '+targetLevel+'.');
        });
        await f.submit('Can I level up now?');
        assert.deepEqual(read(),pending);
      }
    }
    f.rounds.push(response(apply(),finish()),say('The level has been applied.'));
    await f.submit('I choose '+selection[targetLevel]+', fixed HP.');
    const after=read();
    assert.equal(after.character.level,targetLevel);
    assert.equal(after.progression.awards.filter(a=>a.appliedBy).length,level);
    assert.equal(after.pendingDecision,question);
    assert.deepEqual(after.clock,start.clock);
    assert.equal(f.game.openCampaign(f.id).levelOffer,undefined);
    assert.equal(advancementStatus(after).points,[0,0,1,0,2][i]);
    const played=after.progression.accomplishments.filter(row=>row.level===level);
    assert.equal(new Set(played.map(row=>row.adventureId)).size,[1,1,4,5,6][i]);
  }
  assert.equal(read().character.abilities.str,start.character.abilities.str+2);
  assert.equal(read().character.abilities.con,start.character.abilities.con+2);
  assert.equal(read().progression.accomplishments.length,prices.flat().length);
});

test('imported V receives marked previews, earned levels and a new class in local chat',async t=>{
  const f=setup(t,importedV(),[9,10]),start=f.store.load(f.id);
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
