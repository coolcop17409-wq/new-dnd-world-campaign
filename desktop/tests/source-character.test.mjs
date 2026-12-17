import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { enrichSourceActors, sourceSheetRows } from '../src/source-character.mjs';
import { effectiveRecovery, normalizeHomebrew } from '../src/homebrew-rules.mjs';
import { GameService } from '../src/game.mjs';

// Read-only regression against the actual owning source records. No campaign is
// played, migrated in place, written, or rolled by these tests.
const readText = path => readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
const head = JSON.parse(readText('campaigns/valenthia/live/current.json'));
const profile = JSON.parse(readText('campaigns/valenthia/profile.json'));
const ids = {'Martial Points':'martialPoints','Hit Dice':'hitDice','Action Surge':'actionSurge','Second Wind':'secondWind','Psi Recovery':'psiRecovery','Psionic Energy Dice':'psionicEnergyDice','Superiority Dice':'superiorityDice','Knowledge from Past Life':'knowledgeFromPastLife','Psychic Whispers free use':'psychicWhispers','Channel Divinity':'channelDivinity','Harness Divine Power':'harnessDivinePower','Rage':'rage','Shift':'shift'};
const sourceReference = path => ({path,sha256:createHash('sha256').update(readText(path)).digest('hex')});
function original() {
  const actor = id => {
    const a = head.state.actors[id];
    return {id,name:a.name,level:a.level,hp:structuredClone(a.hp),speed:a.speed,abilities:{},skills:[],saves:[],inventory:[],features:[],spells:[],attacks:[],sourceUnknowns:['speed','hitDiceAllocation'],sourceReferences:[],resources:Object.entries(a.resources).filter(([name])=>!name.includes('RETIRED')).map(([name,pool])=>({id:ids[name]||name,name,...pool})),homebrew:{rest:{units:head.state.rest[id].progress},martialEnrolled:['v','fenar'].includes(id)}};
  };
  return {character:actor('v'),party:['fenar','cirren'].map(actor),world:{actors:[]},clock:structuredClone(head.state.clock),liveState:structuredClone(head.state),revision:0};
}
const enriched = (state=original(), extra={}) => enrichSourceActors({state,head,profile,readText,sourceReference,...extra});

test('ragged source CSV handles quoted commas, escaped quotes and multiline historical notes', () => {
  assert.deepEqual(sourceSheetRows('Title\nITEM,QTY,DETAIL\n"A, B",1,"Line1\nLine ""2"""'),[['Title'],['ITEM','QTY','DETAIL'],['A, B','1','Line1\nLine "2"']]);
  assert.throws(()=>sourceSheetRows('"unfinished'),/Unterminated/);
});

test('source enrichment preserves the exact playable head and fixes repeated milestone class parsing', () => {
  const before=original(),snapshot=structuredClone(before),result=enriched(before);
  assert.deepEqual(before,snapshot); assert.deepEqual(result.clock,snapshot.clock); assert.deepEqual(result.liveState,snapshot.liveState); assert.equal(result.revision,0);
  for (const actor of [result.character,...result.party]) {
    assert.deepEqual(actor.hp,head.state.actors[actor.id].hp);
    for (const pool of snapshot.character.id===actor.id?snapshot.character.resources:snapshot.party.find(a=>a.id===actor.id).resources) {
      const next=actor.resources.find(r=>r.id===pool.id);assert.equal(next.current,pool.current);assert.equal(next.max,pool.max);
    }
    assert.equal(actor.homebrew.rest.units,4);
  }
  assert.deepEqual(result.character.classLevels,{rogue:5,fighter:3});
  assert.deepEqual(result.party[0].classLevels,{barbarian:7});assert.equal(result.party[0].speed,40);
  assert.deepEqual(result.party[1].classLevels,{cleric:7});
  assert.equal(result.character.hitDice.pools.reduce((n,p)=>n+p.current,0),8);
});

test('V basic attacks use exact sheet bonuses, actual sword custody and distinct native bonus requirements', () => {
  const actor=enriched().character;
  const thrown=actor.attacks.find(a=>a.name==='Psychic Blade (thrown)'),bonus=actor.attacks.find(a=>a.name==='Bonus Blade (thrown)'),dart=actor.attacks.find(a=>a.name==='Dart (thrown)');
  assert.equal(thrown.attackBonus,9);assert.equal(thrown.range,60);assert.deepEqual(thrown.damage,{count:1,sides:6,modifier:4,type:'psychic'});
  assert.ok(thrown.sourceRequirements.includes('psychic-blade-attack'));assert.ok(bonus.sourceRequirements.includes('psychic-blade-bonus'));assert.equal(bonus.actionType,'bonus');assert.equal(bonus.damage.sides,4);
  assert.equal(dart.range,20);assert.equal(dart.longRange,60);assert.equal(dart.unlimitedAmmunition,true);assert.ok(!dart.sourceRequirements.includes('psychic-blade-attack'));
  assert.ok(actor.attacks.every(a=>a.itemId==='inherited-silver-sword'));
  assert.equal(actor.inventory.find(i=>i.channelForPsychicBlades).custody,'carried');
  assert.equal(actor.features.find(f=>f.id==='source-sneak-attack').automation,'reference');
});

test('inventory replays posted owning acquisitions/transfers once and keeps supply head ahead of historical notes', () => {
  const result=enriched(),v=result.character,cirren=result.party.find(a=>a.id==='cirren');
  assert.ok(!v.inventory.some(i=>i.name==='Boots of Elvenkind'));
  assert.equal(cirren.inventory.find(i=>i.name==='Boots of Elvenkind').quantity,1);
  assert.ok(!v.inventory.some(i=>i.name==='Helm of Teleportation'));
  assert.equal(cirren.inventory.find(i=>i.name==='Helm of Teleportation').quantity,1);
  assert.equal(v.inventory.find(i=>i.name==='Rations (1 day)').quantity,head.state.supplies.ration_days);
  assert.equal(v.inventory.find(i=>i.name==='Feed (1 day)').quantity,head.state.supplies.feed_days);
  assert.equal(v.inventory.find(i=>i.name==='Dart').unlimited,true);
  assert.ok(v.inventory.find(i=>i.name==='A-01 Consciousness Preservation Capsule').custodyUncertain);
  assert.ok(!v.inventory.some(i=>/Net personal transaction|Quarry hoist/.test(i.name)));
  for(const actor of [v,...result.party]) assert.ok(!actor.inventory.some(i=>/Current campaign ledger|Possible next phase|^TOTAL$|^Days88|PDF personal coins|Carry capacity|Push \/ drag|Gear weight|Rations purchased Day130/.test(i.name)));
  assert.ok(!v.inventory.some(i=>/gifted to Mara|left at kiln|staged cache/.test(i.name)));
  assert.equal(v.inventory.find(i=>i.name==='A-01 Consciousness Preservation Capsule').transferable,false);
  assert.ok(v.inventory.every(i=>i.description.length<=700));
});

test('source species recovery affects Past Life and Shift but never class Rage or Psionic Energy', () => {
  const result=enriched(),rules=normalizeHomebrew('campaign-homebrew'),v=result.character,f=result.party[0];
  assert.equal(effectiveRecovery(v.resources.find(r=>r.id==='knowledgeFromPastLife'),rules),'short');
  assert.equal(effectiveRecovery(f.resources.find(r=>r.id==='shift'),rules),'short');
  assert.equal(effectiveRecovery(f.resources.find(r=>r.id==='rage'),rules),'long');
  assert.equal(effectiveRecovery(v.resources.find(r=>r.id==='psionicEnergyDice'),rules),'long');
});

test('current shared item pools have one mutable owner and helm retains actual attuned holder and d3 recharge', () => {
  const result=enriched(),v=result.character,cirren=result.party[1];
  for (const id of ['sending-v-tamsin','sending-v-meret']) {
    const pool=v.resources.find(p=>p.id===id),item=v.inventory.find(i=>i.resourceId===id);
    assert.equal(pool.current,head.state.item_state[id].current);assert.equal(pool.sharedPairId,id);assert.equal(pool.recharge.mode,'full');assert.equal(item.localQuantity,1);assert.equal(item.quantity,1);assert.equal(item.custody,'carried');assert.equal(item.sourceCustody,head.state.item_state[id].custody);assert.equal(item.transferable,false);assert.equal(item.current,undefined);
  }
  const pool=cirren.resources.find(p=>p.id==='helm-teleportation'),item=cirren.inventory.find(i=>i.resourceId===pool.id);
  assert.deepEqual(pool.recharge,{count:1,sides:3,modifier:0,requiresAttunement:true,itemId:item.id});assert.equal(pool.current,3);assert.equal(item.attunedTo,'cirren');assert.equal(item.ownerId,'v');assert.equal(item.current,undefined);
  assert.ok(!v.resources.some(p=>/clockwork/i.test(p.id)));
  assert.ok(v.inventory.filter(i=>i.custodyUncertain).every(i=>i.custody!=='carried'));
});

test('actual imported Sending Stone profiles recharge both distinct pools only on a qualifying linked-rest completion',()=>{
  // Synthetic rest on a detached clone; no actual campaign time or save changes.
  const state=enriched(),v=state.character;
  state.rules={homebrew:normalizeHomebrew({restRecovery:true})};state.sourceImport={};state.combat=null;
  state.scene={id:'synthetic-secure-rest',safeLongRest:true,restContext:'secure'};state.clock={day:500,minute:1200};state.world.schemes=[];state.world.lastLongRest=null;
  for(const actor of [v,...state.party]){actor.conditions=[];actor.effects=[];}
  v.homebrew.rest={units:4,lastOvernightDay:500};v.homebrew.rebornShortRest=true;
  for(const id of ['sending-v-tamsin','sending-v-meret'])v.resources.find(r=>r.id===id).current=0;
  const game=Object.create(GameService.prototype);
  const outcome=game.rest({state,content:{atlas:{locations:[]},adventure:{sites:[]}}},'synthetic-rest',{actionId:'overnight-rest',options:{motionless:true}});
  assert.equal(outcome.participants[0].completedLongRest,true);
  for(const id of ['sending-v-tamsin','sending-v-meret'])assert.equal(v.resources.find(r=>r.id===id).current,1);
  assert.equal(outcome.participants[0].recharges.filter(r=>/^sending-v-/.test(r.poolId)).length,2);
});

test('Cirren retains eleven chosen spells and eight domain spells while candidates remain unavailable', () => {
  const actor=enriched().party[1];
  assert.equal(actor.spells.filter(s=>s.level===0).length,4);assert.equal(actor.spells.filter(s=>s.level>0).length,19);
  for (const id of ['sending','water-walk','aid','bless']) assert.ok(!actor.spells.some(s=>s.id===id),id);
  for (const id of ['gentle-repose','revivify','arcane-eye','confusion']) assert.ok(actor.spells.some(s=>s.id===id),id);
  assert.ok(actor.spells.every(s=>s.automation==='reference'));
  assert.deepEqual(actor.spells.find(s=>s.id==='revivify').sourceApprovedRevival,{actionType:'action',range:'touch',maximumDeadMinutes:1,componentCostCp:30000,componentConsumed:true,campaignRecipientCheck:true});
});
