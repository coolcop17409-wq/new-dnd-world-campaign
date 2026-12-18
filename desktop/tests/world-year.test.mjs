import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {planWorld} from '../src/world-planning.mjs';
import {refreshWork} from '../src/world-jobs.mjs';
import {advanceMonth,startYear} from './fixtures/world-year.mjs';

test('one local campaign retains all five histories through 360 operating days, reopening and portable import',async t=>{
  const root=mkdtempSync(join(tmpdir(),'sdnd-year-test-'));
  const folder=join(root,'saves');
  let store=new CampaignStore(folder);
  t.after(()=>{store.close();rmSync(root,{recursive:true,force:true});});
  const service=new GameService({store,model:'test',conversationMode:'open',content:loadBundledContent(),
    characterCatalog:loadCharacterCatalog(),worldRepository:new WorldRepository({cacheDir:join(root,'world'),
      fetchImpl:async()=>{throw Error('Unexpected network access.');}})});
  const {id}=service.createCampaign({name:'Isolated world review',characterName:'Meri',firstAdventureId:'orath',starterId:'wayfarer'});
  const stats=await startYear(service,id);
  let plan;
  for(let m=1;m<=12;m++){
    plan=await advanceMonth(service,id,stats);
    const business=plan.estates.books[0],history=business.operations.history;
    assert.equal(history.recordedDays,m*30);
    assert.equal(history.production,45*m+15);
    assert.equal(history.acceptedUnits,45*m);
    assert.equal(history.discontinuities,0);
    assert.equal(history.recentAcceptances.at(-1).actorId,'buyer');
    assert.equal(history.payrollCp,250*m);
    assert.equal(history.upkeepCp,150*m);
    assert.equal(history.last30Days.output,m===1?60:45);
    assert.equal(history.last30Days.lastBlock,'Storage full');
    assert.equal(history.revenueCp,900*m);
    assert.equal(business.account.cashCp-business.account.dueCp,500*m-history.assessedTaxCp);
    assert.equal(plan.atlas.brief.completedLegs,3+3*Math.floor((30*m+41)/90));
    assert.deepEqual(plan.quests.brief.travel.routes,plan.atlas.brief.routes);
    assert.equal(plan.quests.brief.opening.closed,true);
    assert.equal(plan.quests.brief.offscreen.deliveredToNPC,1);
    const council=plan.quests.brief.offscreen.plans.find(o=>o.id==='council');
    assert.equal(council.recorded.attempts,stats.politicalChecks);
    assert.equal(council.recorded.successfulAttempts,council.stepsAchieved);
    assert.equal(council.stepsRemaining+council.stepsAchieved,19);
    assert.equal(council.effortRemaining+stats.politicalChecks,20);
    assert.equal(plan.maintenance.brief.offscreen.sharedWithPlayer,m===1?0:1);
    assert.deepEqual(plan.maintenance.problems,[]);
    assert.equal(plan.shops.brief.history.receipts,stats.shipments);
    assert.equal(plan.shops.brief.history.rolls,stats.turnovers);
    if(m===6){
      store.close();store=new CampaignStore(folder);service.store=store;
      assert.equal(store.auditWorkHistory(id).revision,store.load(id).revision);
    }
  }
  assert.equal(stats.checks,1800);
  assert.equal(stats.shipments,3);
  assert.ok(stats.politicalChecks>=19&&stats.politicalChecks<=20);
  assert.equal(plan.estates.books[0].operations.history.assessedTaxCp,510);
  assert.equal(plan.estates.books[0].operations.history.currentTaxBaseCp,900);
  assert.equal(plan.estates.books[0].account.taxAccruedCp,90);
  assert.equal(plan.estates.books[0].account.cashCp,5645);
  assert.equal(plan.estates.books[0].account.dueCp,155);
  assert.equal(plan.shops.dealers[0].stock.length+plan.shops.dealers[0].retired.length,4);
  assert.deepEqual(plan.quests.roster.map(q=>q.status),['declined','completed','failed','offered']);
  const file=join(root,'year.sdndsave');
  store.exportCampaign(id,file);
  const restored=store.importCampaign(file);
  const copy=refreshWork(store,restored.id,{force:true});
  assert.equal(copy.consent,null);
  assert.deepEqual(copy.body.plan.estates,plan.estates);
  assert.deepEqual(copy.body.plan.shops,plan.shops);
  assert.deepEqual(copy.body.plan.quests,plan.quests);
  assert.deepEqual(copy.body.plan.atlas.routes,plan.atlas.routes);
  assert.deepEqual(copy.body.plan.maintenance,plan.maintenance);
  const corrupt=store.load(restored.id);
  const i=corrupt.world.living.ledger.findIndex(r=>r.period?.days);
  corrupt.world.living.ledger[i].period.throughMinute++;
  assert.ok(planWorld(corrupt,null,copy.body.history).maintenance.problems.some(p=>p.check==='reconcile missing shift postings'));
  corrupt.world.living.ledger.splice(i,1);
  const checked=planWorld(corrupt,null,copy.body.history);
  assert.ok(checked.maintenance.problems.some(p=>p.check==='reconcile missing shift postings'));
});
