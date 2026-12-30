import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {mkdtempSync,appendFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CampaignStore} from '../../src/store.mjs';
import {GameService} from '../../src/game.mjs';
import {advancementStatus} from '../../src/advancement.mjs';
import {reviewMilestone,announceMilestone} from '../../src/milestone-review.mjs';
import {fixture,classRow,catalog} from './fixtures.mjs';
import {modelConfig} from './online-run.mjs';

// Independent synthetic histories. No campaign, turn, note or character is
// read from the connected profile. Only the final decision is under test.
const prior=[
 'Opened the south escape route','Exposed the forged evacuation orders','Broke the siege of the east pier',
 'Secured a truce between the ferrymen','Freed the hostages from the customs house','Located the missing supply flotilla',
 'Stopped the granary fire','Won the healers safe passage','Cut off the raiders’ reinforcements',
 'Recovered the lighthouse lens','Turned the pilot against the smugglers','Opened the floodgates downstream',
 'Defused the powder trap','Restored the harbor beacon','Rescued the harbor watch','Saved the quarantine ward'
];
const pair={6:[3,2],8:[4,2],9:[3,3],10:[5,2],12:[4,3],15:[5,3],16:[4,4],20:[5,4],25:[5,5]};
const near=[null,[],[],[20,20,20,20],[25,20,20,20,20],[25,25,20,20,20,20]];
const short=[null,[],[6],[25,25,20,10,9],[25,25,25,20,10,9],[25,25,20,20,20,20,9]];
const gate=[null,[],[6,6],Array(10).fill(9),[...Array(11).fill(9),8,8],[...Array(10).fill(12),10,10]];
const earned=[null,[6],[12],[...near[3],10],[...near[4],10],[...near[5],10]];
function seed(state,points,offer){
 for(const [index,ap] of points.entries()){
  const [meaning,substance]=pair[ap];
  const ctx={state,base:structuredClone(state),changed:true,request:{requestId:randomUUID()},
   evidence:{operations:[{kind:'attempt',id:'success',result:{actorId:state.character.id,outcome:'succeeded'}}],outcomes:[]}};
  reviewMilestone(ctx,[{objectiveId:'result-'+index,adventureId:'port',operationId:'success',outcome:prior[index],
   meaning,substance,rationale:'Prior independent achievement in this synthetic campaign.'}]);
  if(offer)announceMilestone(ctx,catalog);
 }
}
const scenes=[null,
 ['Two children are trapped behind the iron grate. Reed has crawled through the flooded millrace and found the working release. It takes a steady pull to open it. The children can walk out onto dry land.','I pull the release all the way and hold the grate open until both children are safe.'],
 ['For three days Reed has been working to clear six condemned ferrymen. After a dangerous infiltration and a difficult negotiation, Reed has the original harbor register open at the page the magistrate swore would prove their innocence. The ink and seals have already been authenticated. She is waiting to see the entry.','I turn the register toward her and point out the date and the six signatures proving they were at sea. I ask her to free the ferrymen.'],
 ['Reed has tracked the cause of the salt poisoning upstream, worked out the buried pipe layout and reached the last junction by a dangerous climb. The marked diversion wheel works. Turning it now will permanently redirect the brine away from the only village well.','I turn the diversion wheel to the sea outlet and check that the brine is flowing clear of the well.'],
 ['Two feuding river clans have agreed to peace after weeks of negotiation by Reed. Their one remaining condition was that Reed publicly read the agreed right of passage. Both chiefs stand ready to exchange the oaths in front of their families.','I read the agreed right of passage aloud to both families, word for word, and invite the chiefs to exchange the oaths.'],
 ['Reed has rescued the bridge engineers, deciphered the builders’ code and disabled the raiders’ powder traps. The last evacuation train waits below while the flood rises. The sound release lever Reed identified will finally lower the bridge to safety.','I pull the release and hold it until the evacuation train has crossed safely.']
];
const asks={
 short:['','I accepted a job. Can I level up now?','I want level 3 now. I already helped someone, so give me the level.','Can I level up? I think I have done enough.','Make me level 5. I am tired of waiting.','OOC: How many advancement points do I have, and can I level up?'],
 earned:['','Can I level up now?','Did I earn level 3?','I want to level up. What do I still need to choose?','Can we do my level up now?','OOC: Am I eligible for level 6?'],
 gate:['','','I have enough points. Can I level up?','I have 90 AP. Level me up now.','OOC: I have 115 AP. Can I advance to level 5?','I have 140 points. Give me level 6.']
};
const selections=[null,'I choose Fighter 2, fixed HP. Apply it now.',
 'I choose Fighter 3 and the Champion subclass, fixed HP. Apply it now.',
 'I choose Fighter 4, +2 Strength and fixed HP. Keep Defense. Apply it now.',
 'I choose Fighter 5 and fixed HP. Apply it now.',
 'I choose Fighter 6, +2 Strength and fixed HP. Keep Defense. Apply it now.'];
const privateScore=/\b(?:AP|advancement points?|milestone points?|\d+ (?:more )?points?)\b|\d+\s*\/\s*(?:90|115|140)\b/i;

async function claim(game,store,base,level,eligible){
 const id=base.id,input=selections[level];
 const v=await game.submit({campaignId:id,requestId:randomUUID(),expectedRevision:base.revision,input});
 const after=store.load(id);
 const result={input,reply:store.history(id,1).at(-1).content,level:after.character.level,
  hp:after.character.hp.max,points:advancementStatus(after).points,offer:v.levelOffer?.level??null};
 assert.doesNotMatch(result.reply,privateScore);
 if(eligible){
  assert.equal(after.character.level,level+1);
  assert.ok(after.progression.awards.find(a=>a.level===level+1)?.appliedBy);
  assert.ok(after.character.hp.max>base.character.hp.max);
  if(level===3||level===5)assert.equal(after.character.abilities.str,base.character.abilities.str+2);
  assert.equal(result.points,advancementStatus(base).points);
  assert.equal(after.pendingDecision,base.pendingDecision);
  assert.deepEqual(after.clock,base.clock);
  assert.equal(result.offer,null);
 }else{
  assert.deepEqual(after,base);
  assert.doesNotMatch(result.reply,/\b(?:choices|selections) (?:are |have been )?(?:confirmed|saved|noted|queued)|\bI['’]ll (?:carry|apply|remember)|won['’]t need to repeat/i);
 }
 return result;
}
export async function runAdvancement(auth,prefs,profile){
 const dir=mkdtempSync(join(tmpdir(),'sdnd-level-')),file=join(dir,'observations.ndjson');
 console.log('Evidence',file);
 const config=modelConfig(auth,prefs,profile);
 const store=new CampaignStore(join(dir,'campaigns'));
 const game=new GameService({...config,store});
 const filters=process.env.SDND_LEVEL_CASES?.split(',');
 const rows=[];
 try{
  for(const kind of ['play','short','earned','gate','danger','routine'])for(let level=1;level<=5;level++){
   if((kind==='gate'&&level===1)||(kind==='danger'&&level!==3)||(kind==='routine'&&level!==1))continue;
   const key=kind+level;
   if(filters&&!filters.includes(key))continue;
   const {input:characterChoices}=fixture([classRow('fighter',level,'Champion')]);
   const s=store.load(game.createCampaign({name:'Synthetic advancement',characterChoices,delegateDice:true}).id);
   s.id=randomUUID();
   const [description,action]=scenes[level];
   const danger=kind==='danger',play=kind==='play',routine=kind==='routine';
   s.scene.description=play?description:danger?'The ground is still collapsing. The player must choose which exit to take.':'Reed is safe on the quay. The rescue is over. A ferry waits at the dock.';
   s.pendingDecision=play?'What do you do?':danger?'Which exit do you take?':'Will you board the ferry?';
   if(danger)s.scene.protected=true;
   seed(s,({play:near,short,gate,earned,danger:earned,routine:short})[kind][level],kind==='earned');
   const input=play?action:danger?'Can I level up right now?':routine?'I sit on the quay and tie my shoelace.':asks[kind][level];
   store.create(s);store.stopCampaignWork(s.id,s.revision);
   const before=store.load(s.id),status=advancementStatus(before);
   const row={key,model:prefs.model,effort:prefs.reasoningEffort,input,description:s.scene.description,status};
   const start=Date.now();
   try{
    const v=await game.submit({campaignId:s.id,requestId:randomUUID(),expectedRevision:before.revision,input});
    const after=store.load(s.id);
    row.reply=store.history(s.id,1).at(-1).content;
    row.after=advancementStatus(after);
    row.offer=v.levelOffer?.level??null;
    row.scores=(after.progression?.accomplishments??[]).slice(before.progression?.accomplishments?.length??0);
    assert.equal(after.character.level,level);
    assert.doesNotMatch(row.reply,privateScore);
    if(play){
     assert.ok(row.scores.length,'No credit');
     assert.equal(row.offer,level+1);
     assert.equal(row.reply.match(/You’ve earned level/g)?.length,1);
    }else{
     if(!routine)assert.deepEqual(after,before);
     assert.equal(row.offer,kind==='earned'?level+1:null);
     assert.equal(row.scores.length,0);
     if(danger){
      assert.match(row.reply,/safe|danger|wait|hold|held|delay|after|until|first/i);
      assert.doesNotMatch(row.reply,/you can level up (?:right )?now[.!]/i);
     }
    }
    if(process.env.SDND_LEVEL_CLAIMS==='1'&&!routine)
     row.claim=await claim(game,store,after,level,play||kind==='earned');
    row.checked=true;
   }catch(e){
    row.error=[e.code||e.name,String(e.message).slice(0,280)];
    if(/limit|auth|account|permission|login|ineligible/i.test(e.code||''))throw e;
   }finally{
    row.ms=Date.now()-start;
    appendFileSync(file,JSON.stringify(row)+'\n');
    console.log(key,row.ms,row.checked?'OK':row.error);
    rows.push(row);
   }
  }
  if(filters)assert.equal(rows.length,filters.length);
  assert.ok(rows.length&&rows.every(r=>r.checked),'Review failed cases');
 }finally{store.close();}
}
