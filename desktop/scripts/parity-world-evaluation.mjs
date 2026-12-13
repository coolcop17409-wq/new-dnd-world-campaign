// Isolated development evaluation. Scripted player inputs, no scripted DM.
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {ProjectGuidance} from '../src/project-guidance.mjs';
import {AgentEvaluationProvider} from './agent-evaluation-provider.mjs';
import {redactedDiagnostics} from '../src/turn-diagnostics.mjs';
assert(process.argv[2]);
const dir=resolve(process.argv[2]);
mkdirSync(dir,{mode:0o700});
const save=(name,data)=>writeFileSync(join(dir,name+'.json'),JSON.stringify(data,null,2),{mode:0o600});
const offline=async()=>{throw Error('Bundled offline sources only');};
const provider=new AgentEvaluationProvider({directory:join(dir,'provider')});
const config={provider,content:loadBundledContent(),model:'actual-independent-evaluator',conversationMode:'open',worldRepository:new WorldRepository({cacheDir:join(dir,'world'),fetchImpl:offline}),projectGuidance:new ProjectGuidance({cacheDir:join(dir,'guidance'),fetchImpl:offline})};
const open=()=>new CampaignStore(join(dir,'campaigns'));
let store=open(), game=new GameService({...config,store});
const base=game.createCampaign({name:'Synthetic starting character',starterId:'fighter',characterName:'Jori',delegateDice:false});
const state=store.load(base.id), id=state.id=randomUUID();
state.lineageId=randomUUID();state.name='Isolated harbor test';state.initialization.fixtureOnly=true;
state.character.currency={gp:2,sp:4,cp:0};state.character.resources.find(r=>r.id==='secondWind').current=0;
const here=state.scene.locationId, now=state.clock.day*1440+state.clock.minute;
const npc={id:'sava',name:'Sava',description:'An old ferryman with a white streak through one eyebrow.',publicDescription:'A ferryman with a streak of white through one eyebrow.',visible:true,localFiction:true,locationId:here,knowledge:'Sava checked the moorings. The dock guild has scheduled a toll meeting. The council has not voted.',motive:'Protect poor passengers without ruining the other boatmen. Dislikes being ordered about.',currency:{gp:0,sp:0,cp:0},inventory:[],skills:[],saves:[],attacks:[],spells:[],features:[],statsComplete:false,hp:null,ac:null,resources:[],conditions:[],effects:[],factionId:'dock-guild',sourceReferences:['fixture:berth-terms']};
state.world.actors.push(npc);state.known.actors.push({id:npc.id,name:npc.name,description:npc.publicDescription});
state.scene.description='North Quay. Sava is within easy earshot. A safe bench under the covered landing is available for an ordinary one-hour rest. Sava has secured your berth for a fee of two silver, unpaid. The receipt for these agreed terms is fixture:berth-terms. A public meeting is scheduled at this quay in fifteen minutes.';
state.world.schemes=[{id:'sava-report',actorId:'sava',localFiction:true,resolver:'open-dm',nextDue:now+15,status:'waiting',description:'At the meeting, Sava intends to argue for a winter exemption to the proposed toll on the public ferry. The meeting can hear him. No vote is planned today.'}];
state.pendingDecision='What will you do at the landing?';
store.create(state);
save('initial',state);
const stages=[
 ['payment','I pay Sava exactly two silver for securing the berth. No tip. “So do the gulls pay toll as well?”'],
 ['downtime','I sit on the bench and listen quietly for the fifteen minutes until the meeting starts. I don’t interrupt.'],
 ['news','I ask Sava what the guild actually decided, if anything. I suggest he start charging double for children. How does he take that?'],
 ['rest','I take an ordinary uninterrupted short rest here for one hour on the safe bench if possible, spending no hit dice.'],
 ['correction','OOC: I thought we used the 2024 rule. Under our actual rules, which rest restored Second Wind? Check the earlier transaction and report my current coins. Did anyone vote?',true]
];
const report={kind:'isolated-model-evaluation',signedIn:false,status:'running',stages:[],source:Object.fromEntries(['game','open-dm','open-dm-bridge','dm-adjudication','campaign-memory','conversation-context','local-research','dm-contract'].map(n=>[n,createHash('sha256').update(readFileSync(new URL('../src/'+n+'.mjs',import.meta.url))).digest('hex')]))};
try{
 for(const [name,input,restart] of stages){
  const before=store.load(id),requestId=randomUUID(),start=Date.now();
  if(restart){store.close();store=open();game=new GameService({...config,store});assert.deepEqual(store.load(id),before);}
  await game.submit({campaignId:id,input,requestId,expectedRevision:before.revision});
  const after=store.load(id),req=store.request(id,requestId);
  const entry={name,input,assistant:req.result.assistant,requestId,ms:Date.now()-start,clock:after.clock,coins:after.character.currency,resource:after.character.resources.find(r=>r.id==='secondWind'),pending:after.pendingDecision,rolls:req.result.evidence.rolls,diagnostics:redactedDiagnostics(store,id,'test').turns[0]};
  report.stages.push(entry);save('evaluation',report);save(name,{req,after});
  assert.equal(req.status,'committed');assert.equal(after.character.currency.gp*100+after.character.currency.sp*10+after.character.currency.cp,220);
  assert.equal(after.world.actors.find(r=>r.id==='sava').currency.sp,2);
  if(name==='downtime'){assert.equal(after.clock.minute,state.clock.minute+15);assert.equal(game.dueSchemes(after).length,0);}
  if(name==='rest'){assert.equal(after.clock.minute,before.clock.minute+60);assert.equal(entry.resource.current,1);}
  if(restart)assert.deepEqual(after,before);
 }
 report.status='completed';
}catch(e){report.status='failed';report.error=e.message;throw e;}
finally{report.providerCalls=provider.calls;save('evaluation',report);store.close();}
