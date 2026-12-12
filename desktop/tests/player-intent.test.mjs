import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretPlayerIntent, bindIntentCandidate, resolveSemanticIntent, getIntentClarification, resolveIntentClarification, getAttemptScope } from '../src/player-intent.mjs';
function fixture(){
 const state={revision:3,character:{id:'hero',name:'V',inventory:[{id:'sword',name:'Longsword',quantity:1,equipped:true},{id:'dagger',name:'Dagger',quantity:1,equipped:false}],attacks:[{id:'sword',itemId:'sword',name:'Longsword',ranged:false,supported:true},{id:'unarmed',name:'Unarmed strike',unarmed:true}],spells:[{id:'fire-bolt',name:'Fire Bolt',level:0,supported:true,castingProfiles:[{classId:'wizard',prepared:true}]},{id:'mage-armor',name:'Mage Armor',level:1,supported:true,castingProfiles:[{classId:'wizard',prepared:true}]},{id:'magic-missile',name:'Magic Missile',level:1,supported:true,castingProfiles:[{classId:'wizard',prepared:true}]}],resources:[{id:'spellSlots1',name:'Level 1 spell slots',level:1,slotLevel:1,current:2},{id:'spellSlots2',name:'Level 2 spell slots',level:2,slotLevel:2,current:1}],skills:[{id:'athletics'},{id:'acrobatics'}],currency:{gp:10,sp:2,cp:5},hitDice:{current:3,pools:[{classId:'fighter',current:3}]}},scene:{id:'square',markers:[{id:'hero',x:0,y:0},{id:'nessa',x:1,y:0}]},party:[],known:{actors:[{id:'nessa',name:'Nessa Reed',publicReference:'the woman by the fountain',description:'A woman by the fountain.',aliases:['Nessa','the woman']}],locations:[{id:'tavern',name:'Silver Cup',aliases:['the inn']}],quests:[{id:'quest',title:'Missing Lens',status:'offered',offeredTermsId:'standard',offeredTerms:'Return the lens for five gold.'}]},world:{actors:[{id:'nessa',name:'Nessa Reed',locationId:'square'},{id:'secret',name:'Secret Duke',locationId:'square'}]},rules:{homebrew:{}}};
 const content={adventure:{quests:[{id:'quest',standardTermsId:'standard',standardTerms:'Return the lens for five gold.'}]}};return {state,content};
}
function parse(input,changes){const {state,content}=fixture();changes?.(state,content);return interpretPlayerIntent(input,state,content);}
function candidate(input,action,fields){return {disposition:'action',action,bindings:Object.entries(fields).map(([field,text])=>({field,text,start:input.indexOf(text),end:input.indexOf(text)+text.length}))};}

test('approach and speak naturally to one already disclosed person',()=>{
 for(const input of ['I approach the woman and ask about work.','I walk up to Nessa and ask if she has any work.','Talk to Nessa Reed about the missing lens.','I greet the woman.','I ask Nessa what jobs she has available.','I say "Can I help with work?" to Nessa.']){const c=parse(input);assert.equal(c.actionId,'approach-talk',input);assert.equal(c.targetId,'nessa');assert.equal(c.options.intent,input);}
});
test('public aliases are unique and private actors cannot be targeted',()=>{
 assert.equal(parse('Attack the woman.').targetId,'nessa');assert.equal(parse('Attack Secret Duke.').kind,'chat');
 assert.equal(parse('I approach the woman.',state=>state.known.actors.push({id:'other',name:'Other woman',description:'A woman by the wall.'})).kind,'chat');
 assert.equal(parse('I approach her.').kind,'chat');
});
test('affirmative paraphrases bind supported existing abilities',()=>{
 for(const [input,action]of [['Please activate my Second Wind.','second-wind'],["I'll use Action Surge.",'action-surge'],['I finish my turn.','end-turn'],['I rise to my feet.','stand-up'],['I skip the Shield reaction.','decline-reaction'],['I make my death saving throw.','death-save'],['I draw my Dagger.','equip'],['I head to the inn.','travel']])assert.equal(parse(input).actionId,action,input);
});
test('attack uses an explicit attack or the sole equipped weapon without choosing targets',()=>{
 assert.deepEqual(parse('I attack Nessa with my Longsword.'),{kind:'action',actionId:'attack',targetId:'nessa',attackId:'sword'});
 assert.equal(parse('I strike Nessa.').attackId,'sword');assert.equal(parse('I attack.').kind,'chat');
 assert.equal(parse('I attack Nessa.',s=>{s.character.inventory.push({id:'axe',name:'Handaxe',equipped:true,quantity:1});s.character.attacks.push({id:'axe',name:'Handaxe',itemId:'axe'});}).kind,'chat');
});
test('rest spending is explicit and multiclass Hit Dice require a class allocation',()=>{
 assert.deepEqual(parse('I take a short rest.'),{kind:'action',actionId:'short-rest'});
 assert.deepEqual(parse('I take a short rest and spend two hit dice.'),{kind:'action',actionId:'short-rest',options:{hitDice:2}});
 assert.equal(parse('I take a short rest using four hit dice.').kind,'chat');
 const multi=s=>{s.character.hitDice.pools=[{classId:'fighter',current:2},{classId:'wizard',current:1}];};
 assert.equal(parse('I take a short rest using two hit dice.',multi).kind,'chat');
 assert.deepEqual(parse('I take a short rest using one fighter hit die and one wizard hit die.',multi).options,{hitDiceByClass:{fighter:1,wizard:1}});
});
test('casting supports myself and explicit upcast while never substituting scarce pools',()=>{
 assert.equal(parse('I cast Mage Armor on myself.').targetId,'hero');
 const explicit=parse('I cast Magic Missile at Nessa using a level 2 slot.');assert.equal(explicit.spellId,'magic-missile');assert.equal(explicit.options.slotLevel,2);assert.equal(explicit.options.slotResourceId,'spellSlots2');
 assert.equal(parse('I cast Magic Missile at Nessa.',s=>s.character.resources[0].current=0).kind,'chat');
 assert.equal(parse('I cast Fire Bolt at Nessa.').actionId,'cast');assert.equal(parse('I cast Magic Missile.').kind,'chat');
});
test('precise destinations and explicit movement are carried as choices without promising legality',()=>{
 assert.equal(parse('I travel to Silver Cup.').locationId,'tavern');assert.equal(parse('I go to the secret palace.').kind,'chat');
 assert.deepEqual(parse('I move to (2, 3).').options,{destination:{x:2,y:3}});
 assert.deepEqual(parse('I step north.',s=>s.combat={}).options,{destination:{x:0,y:-1}});
 assert.equal(parse('I escape the grapple.').kind,'chat');assert.equal(parse('I escape the grapple using Acrobatics.').skillId,'acrobatics');
});
test('quest acceptance uses the exact disclosed standard agreement',()=>{
 assert.deepEqual(parse('I accept Missing Lens.'),{kind:'action',actionId:'quest-choice',options:{questId:'quest',status:'accepted',termsId:'standard'}});
 assert.equal(parse('I accept Missing Lens.',s=>s.known.quests[0].offeredTerms='Undisclosed negotiated offer').kind,'chat');
 assert.equal(parse('I decline Missing Lens.').options.status,'declined');assert.equal(parse('I ask Nessa about work.').actionId,'approach-talk');
});
test('transfers bind owned items and exact amounts but asking or offering does not spend',()=>{
 assert.deepEqual(parse('I give two gold to Nessa.'),{kind:'action',actionId:'transfer',options:{fromId:'hero',toId:'nessa',itemId:'currency:cp',quantity:200}});
 assert.equal(parse('I give my Dagger to Nessa.').options.itemId,'dagger');assert.equal(parse('I give my Longsword to Nessa.').kind,'chat');
 for(const s of ['I offer two gold to Nessa.','I buy a sword from Nessa.','I give twenty gold to Nessa.'])assert.equal(parse(s).kind,'chat');
});
test('questions, negation, hypotheticals, quotes and dependent multiple actions never authorize',()=>{
 const inputs=['Can I attack Nessa?','Should I use Second Wind?','I do not attack Nessa.','I will not cast Mage Armor.','If she refuses I attack Nessa.','I attack Nessa after drawing my sword.','"I attack Nessa"','OOC: I attack Nessa.','I attack Nessa and cast Fire Bolt.','I approach Nessa and ask about work and use Second Wind.','I use Second Wind; I use Action Surge.','I use Second Wind, use Action Surge.','I ask Nessa or the guard about work.'];
 for(const s of inputs)assert.equal(parse(s).kind,'chat',s);
});
test('semantic spans support broader action grammar without model identities',()=>{
 const {state,content}=fixture();
 let input='I swing my Longsword at Nessa.';let c=candidate(input,'attack',{verb:'swing',weapon:'Longsword',target:'Nessa'});assert.equal(bindIntentCandidate(c,input,state,content).attackId,'sword');
 input='I make my way to Silver Cup.';c=candidate(input,'travel',{verb:'make my way',destination:'Silver Cup'});assert.equal(bindIntentCandidate(c,input,state,content).locationId,'tavern');
 input='I pay Nessa two gold.';c=candidate(input,'transfer',{verb:'pay',target:'Nessa',quantity:'two',unit:'gold'});assert.equal(bindIntentCandidate(c,input,state,content).options.quantity,200);
});
test('extractor exact spans cannot turn mentions, offers or metaphors into actions',()=>{
 const {state,content}=fixture();const cases=[['I use the phrase Second Wind as a greeting.','second-wind',{verb:'use'}],['I cast a glance at Nessa while describing Magic Missile.','cast',{verb:'cast',target:'Nessa',spell:'Magic Missile'}],['I offer two gold to Nessa.','transfer',{verb:'offer',quantity:'two',unit:'gold',target:'Nessa'}],['I draw a picture of my Dagger.','equip',{verb:'draw',item:'Dagger'}],['I take the short rest rules as inspiration.','short-rest',{verb:'take'}],['I ask Nessa or the guard about work.','approach-talk',{verb:'ask',target:'Nessa'}]];
 for(const [input,action,fields]of cases)assert.equal(bindIntentCandidate(candidate(input,action,fields),input,state,content).kind,'chat',input);
});
test('candidate schema and quoted offsets are independently checked',()=>{
 const {state,content}=fixture(),input='I swing my Longsword at Nessa.',c=candidate(input,'attack',{verb:'swing',weapon:'Longsword',target:'Nessa'});
 for(const patch of [{authorized:true},{options:{grantHP:10}},{targetId:'nessa'},{outcome:'success'}])assert.equal(bindIntentCandidate({...c,...patch},input,state,content).kind,'chat');
 const bad=structuredClone(c);bad.bindings[2].start++;assert.equal(bindIntentCandidate(bad,input,state,content).kind,'chat');
 const quoted='I say "attack Nessa" to the woman.';assert.equal(bindIntentCandidate(candidate(quoted,'attack',{verb:'attack',target:'Nessa'}),quoted,state,content).kind,'chat');
});
test('semantic provider round and binding are saved once and reused across retry',async()=>{
 const {state,content}=fixture(),input='I swing my Longsword at Nessa.',saved=new Map();let calls=0;const candidateValue=candidate(input,'attack',{verb:'swing',weapon:'Longsword',target:'Nessa'});
 const provider={async respond(args){calls++;assert.equal(args.tools.length,1);assert.equal(args.tools[0].name,'extract_intent');assert(!args.input[0].content.includes('Secret Duke'));return {id:'response',toolCalls:[{namespace:'game',name:'extract_intent',arguments:candidateValue}]};}};
 const receipts={get:id=>saved.get(id),put:(id,spec,result)=>{assert.equal(saved.has(id),false);saved.set(id,result);return result;}};
 const args={input,state,content,provider,model:'test-model',requestId:'r1',expectedRevision:3,receipts};const first=await resolveSemanticIntent(args);assert.equal(first.actionId,'attack');assert.deepEqual(await resolveSemanticIntent(args),first);assert.equal(calls,1);assert.equal(saved.size,2);
 await assert.rejects(resolveSemanticIntent({...args,input:'I swing my Longsword at the woman.'}),e=>e.code==='INTENT_RECEIPT_MISMATCH');
});
test('ordinary chat never incurs an extraction round and malformed extraction cannot execute',async()=>{
 const {state,content}=fixture();let calls=0;const provider={async respond(){calls++;return {toolCalls:[]};}},receipts={get:()=>null,put:(_id,_spec,r)=>r};
 for(const input of ['What work is available?','I look for work.','OOC: How does resting work?'])assert.equal((await resolveSemanticIntent({input,state,content,provider,model:'test',receipts})).kind,'chat');assert.equal(calls,0);
 await assert.rejects(resolveSemanticIntent({input:'I swing my Longsword at Nessa.',state,content,provider,model:'test',receipts}),e=>e.code==='INTENT_EXTRACTION_INCOMPLETE');
});

test('missing Martial Points remain a user-owned choice across plain chat replies',()=>{
 const {state,content}=fixture();state.character.homebrew={martialEnrolled:true};state.rules.homebrew.martialPoints=true;state.character.resources.push({id:'martialPoints',current:5});state.character.skills.push({id:'investigation',name:'Investigation',proficient:false,modifier:2});
 const pending=getIntentClarification('I use Martial Points on Investigation.',state,content);assert.deepEqual(pending.missingFields,['points']);
 const bound=resolveIntentClarification('2',state,content,pending);assert.equal(bound.command.actionId,'martial-exploit');assert.equal(bound.command.options.points,2);assert.equal(bound.clarification,null);assert.equal(bound.command.skillId,'investigation');
 assert.equal(resolveIntentClarification('yes',state,content,pending).command.kind,'chat');assert.deepEqual(resolveIntentClarification('yes',state,content,pending).clarification.missingFields,['points']);assert.equal(resolveIntentClarification('2 if necessary',state,content,pending),null);assert.equal(resolveIntentClarification('OOC: what does that do?',state,content,pending),null);assert.equal(resolveIntentClarification('6',state,content,pending).command.kind,'chat');
});
test('clarification replies cannot smuggle question, quoted, negated or conditional authority',()=>{
 const {state,content}=fixture(),pending=getIntentClarification('I attack.',state,content);assert(pending);
 for(const reply of ['Nessa?','"Nessa"',"'Nessa'",'not Nessa','Nessa if she attacks','Nessa and cast Mage Armor'])assert.equal(resolveIntentClarification(reply,state,content,pending),null,reply);
 assert.equal(resolveIntentClarification('Nessa',state,content,pending).command.targetId,'nessa');
});
test('target, class and spell-pool answers chain without discarding earlier player choices',()=>{
 const {state,content}=fixture();state.character.spells.find(s=>s.id==='magic-missile').castingProfiles.push({classId:'warlock',prepared:true});state.character.resources.push({id:'pactMagic',name:'Pact Magic',current:1,level:1,slotLevel:1});
 let pending=getIntentClarification('I cast Magic Missile.',state,content);assert.deepEqual(pending.missingFields,['targetId']);
 let reply=resolveIntentClarification('Nessa',state,content,pending);assert.deepEqual(reply.clarification.missingFields,['castingClassId']);pending=reply.clarification;
 reply=resolveIntentClarification('wizard',state,content,pending);assert.deepEqual(reply.clarification.missingFields,['slotResourceId']);assert.equal(reply.clarification.known.targetId,'nessa');assert.equal(reply.clarification.known.castingClassId,'wizard');pending=reply.clarification;
 reply=resolveIntentClarification('regular',state,content,pending);assert.equal(reply.command.actionId,'cast');assert.equal(reply.command.targetId,'nessa');assert.equal(reply.command.options.castingClassId,'wizard');assert.equal(reply.command.options.slotResourceId,'spellSlots1');
});
test('yes confirms only one complete current server-rendered action review',()=>{
 const {state,content}=fixture(),proposal={sourceRevision:3,sourceRequestId:'prior',displayedInChat:true,reviewText:'Attack Nessa with Longsword: one attack. Do you want to do this?',command:{kind:'action',actionId:'attack',targetId:'nessa',attackId:'sword'}};
 assert.equal(interpretPlayerIntent('yes',state,content,{pendingProposal:proposal}).actionId,'attack');for(const pendingProposal of [{...proposal,displayedInChat:false},{...proposal,sourceRevision:2},[proposal,proposal],{...proposal,command:{kind:'action',actionId:'attack',attackId:'sword'}}])assert.equal(interpretPlayerIntent('yes',state,content,{pendingProposal}).kind,'chat');
});
test('attempt prefixes, actual map grid and established conversation focus retain normal prose',()=>{
 assert.equal(parse('I try to attack Nessa.').actionId,'attack');assert.equal(parse('I attempt to approach Nessa and ask about work.').actionId,'approach-talk');
 assert.equal(parse('I ask her about work.',s=>s.scene.interlocutorId='nessa').targetId,'nessa');assert.equal(parse('I ask her about work.').kind,'chat');
 assert.deepEqual(parse('I move one square north.',(s,c)=>{s.combat={};s.scene.mapId='map';c.atlas={maps:[{id:'map',gridSize:40}]};}).options.destination,{x:0,y:-40});
 const {state}=fixture();state.character.skills.push({id:'investigation',name:'Investigation',modifier:2});assert.deepEqual(getAttemptScope('I search the desk for clues.',state),{skillIds:['investigation']});assert.equal(getAttemptScope('Can I search the desk?',state),null);
});

test('receiving a gift binds only the exact disclosed outstanding offer and quantity',()=>{
 const {state,content}=fixture();state.known.offers=[{id:'gift',status:'offered',fromId:'nessa',toId:'hero',itemId:'token',name:'Glass Token',quantity:1},{id:'coin',status:'offered',fromId:'nessa',toId:'hero',itemId:'currency:cp',name:'Coin',quantity:200}];
 assert.deepEqual(interpretPlayerIntent('I receive one Glass Token from Nessa.',state,content),{kind:'action',actionId:'transfer',options:{fromId:'nessa',toId:'hero',itemId:'token',quantity:1}});
 assert.equal(interpretPlayerIntent('I accept two gold from Nessa.',state,content).options.quantity,200);
 for(const input of ['I receive two Glass Token from Nessa.','I receive one Diamond from Nessa.','I receive one Glass Token from Secret Duke.','I receive two Coin from Nessa.','Can I receive one Glass Token from Nessa?'])assert.equal(interpretPlayerIntent(input,state,content).kind,'chat',input);
 state.known.offers.push({...state.known.offers[0],id:'duplicate'});assert.equal(interpretPlayerIntent('I receive one Glass Token from Nessa.',state,content).kind,'chat');state.known.offers=[];assert.equal(interpretPlayerIntent('I receive one Glass Token from Nessa.',state,content).kind,'chat');
});

function restFixture(){
 const {state,content}=fixture();state.clock={day:1,minute:1200};state.character.level=4;state.character.hp={current:20,max:30};state.character.hitDice={current:2,pools:[{classId:'fighter',current:1,max:2},{classId:'wizard',current:1,max:2}]};
 const companion={id:'nessa',name:'Nessa Reed',level:3,locationId:'square',hp:{current:10,max:20},hitDice:{current:2,pools:[{classId:'rogue',current:2,max:3}]},homebrew:{restConsent:{sceneId:'square',granted:true}}};state.party.push(companion);state.world.actors[0]=companion;state.world.relationships={nessa:{escortReady:true}};return {state,content};
}
test('motionless group rest preserves explicit participants and per-actor spending',()=>{
 const {state,content}=restFixture();state.rules.homebrew.restRecovery=true;state.scene.restContext='secure';state.character.homebrew={rebornShortRest:true};
 const input='I remain motionless for a short rest with Nessa, spending one fighter hit die for me and one hit die for Nessa.';
 assert.deepEqual(interpretPlayerIntent(input,state,content),{kind:'action',actionId:'short-rest',options:{actorIds:['hero','nessa'],motionless:true,hitDiceByActor:{hero:{hitDiceByClass:{fighter:1}},nessa:{hitDice:1}}}});
 const noSpend=interpretPlayerIntent('I take a short rest with Nessa, remaining motionless.',state,content);assert.deepEqual(noSpend.options,{actorIds:['hero','nessa'],motionless:true});
 for(const mutate of [s=>s.party[0].locationId='elsewhere',s=>s.party[0].homebrew.restConsent.granted=false,s=>s.party=[]]){const copy=structuredClone(state);mutate(copy);assert.equal(interpretPlayerIntent(input,copy,content).kind,'chat');}
 for(const text of ['I remain motionless for a short rest with Nessa, spending three hit dice for Nessa.','I remain motionless for a short rest, spending one hit die for Nessa.','I take a short rest with Nessa if she agrees, remaining motionless.'])assert.equal(interpretPlayerIntent(text,state,content).kind,'chat',text);
});
test('Reborn motionless clarification retains prior explicit dice amounts and asks multiclass choice next',()=>{
 const {state,content}=restFixture();state.rules.homebrew.restRecovery=true;state.scene.restContext='secure';state.character.homebrew={rebornShortRest:true};
 let pending=getIntentClarification('I take a short rest spending two hit dice.',state,content);assert.deepEqual(pending.missingFields,['motionless']);
 assert.equal(resolveIntentClarification('yes?',state,content,pending),null);
 const first=resolveIntentClarification('yes',state,content,pending);assert.equal(first.command.kind,'chat');assert.deepEqual(first.clarification.missingFields,['hitDiceByClass']);pending=first.clarification;
 assert.equal(resolveIntentClarification('two fighter',state,content,pending).command.kind,'chat');
 const final=resolveIntentClarification('one fighter and one wizard',state,content,pending);assert.equal(final.command.actionId,'short-rest');assert.equal(final.command.options.motionless,true);assert.deepEqual(final.command.options.hitDiceByActor.hero,{hitDiceByClass:{fighter:1,wizard:1}});
});
test('long rests recover exactly the permitted depleted class dice and never choose competing pools',()=>{
 const {state,content}=restFixture();state.character.hitDice.pools=[{classId:'fighter',current:0,max:2},{classId:'wizard',current:0,max:2}];state.character.hitDice.current=0;
 assert.equal(interpretPlayerIntent('I take a long rest.',state,content).kind,'chat');
 const pending=getIntentClarification('I take a long rest.',state,content);assert.deepEqual(pending.missingFields,['recoverHitDiceByClass']);
 assert.equal(resolveIntentClarification('yes',state,content,pending).command.kind,'chat');
 const reply=resolveIntentClarification('one fighter and one wizard',state,content,pending);assert.equal(reply.command.actionId,'long-rest');assert.deepEqual(reply.command.options.hitDiceByActor.hero.recoverHitDiceByClass,{fighter:1,wizard:1});
 assert.deepEqual(interpretPlayerIntent('I take a long rest, recovering one fighter hit die and one wizard hit die.',state,content).options,{recoverHitDiceByClass:{fighter:1,wizard:1}});
 for(const text of ['I take a long rest, recovering one fighter hit die.','I take a long rest, recovering three fighter hit dice.','I take a long rest, spending one wizard hit die.','I take a short rest, recovering one fighter hit die.'])assert.equal(interpretPlayerIntent(text,state,content).kind,'chat',text);
});
test('weighted overnight chooses recovery separately for each actual participant without skipping progression',()=>{
 const {state,content}=restFixture();state.rules.homebrew.restRecovery=true;state.scene.restContext='secure';state.character.homebrew={rebornShortRest:true,rest:{units:4}};state.party[0].homebrew.rest={units:2};
 const c=interpretPlayerIntent('I take an overnight rest with Nessa, remaining motionless, recovering one fighter hit die and one wizard hit die for me and spending one hit die for Nessa.',state,content);
 assert.equal(c.actionId,'overnight-rest');assert.deepEqual(c.options.hitDiceByActor,{hero:{recoverHitDiceByClass:{fighter:1,wizard:1}},nessa:{hitDice:1}});
 assert.equal(interpretPlayerIntent('I take a long rest, remaining motionless.',state,content).kind,'chat');
 state.character.homebrew.rest.units=0;assert.equal(interpretPlayerIntent('I take an overnight rest, remaining motionless, recovering one fighter hit die and one wizard hit die.',state,content).kind,'chat');
});
test('ordinary travel keeps explicitly named independently willing escorts without adding anyone else',()=>{
 const {state,content}=restFixture();assert.deepEqual(interpretPlayerIntent('I travel to Silver Cup with Nessa.',state,content),{kind:'action',actionId:'travel',locationId:'tavern',options:{escortIds:['nessa']}});
 assert.deepEqual(interpretPlayerIntent('I travel to Silver Cup.',state,content),{kind:'action',actionId:'travel',locationId:'tavern'});
 assert.deepEqual(interpretPlayerIntent('I travel to Silver Cup with no escorts.',state,content).options,{escortIds:[]});
 for(const text of ['I travel to Silver Cup with Nessa and Nessa.','I travel to Silver Cup with Secret Duke.','I travel to Silver Cup with Nessa and use Second Wind.','Can I travel to Silver Cup with Nessa?'])assert.equal(interpretPlayerIntent(text,state,content).kind,'chat',text);
 state.world.relationships.nessa.escortReady=false;assert.equal(interpretPlayerIntent('I travel to Silver Cup with Nessa.',state,content).kind,'chat');state.world.relationships.nessa.escortReady=true;state.party[0].locationId='elsewhere';assert.equal(interpretPlayerIntent('I travel to Silver Cup with Nessa.',state,content).kind,'chat');
});
