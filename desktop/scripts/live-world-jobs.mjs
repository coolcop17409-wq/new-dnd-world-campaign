/** Explicit, one-off live diagnostic. Supply the installed application's profile.
 * Never open a user save, silently switch a model, or write an account token to a report.
 */
import {app,safeStorage} from 'electron';
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {ChatGPTAuth} from '../src/auth.mjs';
import {ChatGPTProvider} from '../src/provider.mjs';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {loadCharacterCatalog} from '../src/character-catalog.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {WorldJobs,readReview} from '../src/world-jobs.mjs';
import {selectedReasoningEffort} from '../src/model-settings.mjs';
import {lanes,digest} from '../src/world-planning.mjs';
import {seedReviewScenario} from '../tests/fixtures/world-work.mjs';
import {startYear,advanceMonth} from '../tests/fixtures/world-year.mjs';

const arg=name=>process.argv.includes(name)?process.argv[process.argv.indexOf(name)+1]:null;
const profile=arg('--profile');
const only=process.argv.includes('--only');
const selected=only?(arg('--only')||'').split(','):lanes;
if(new Set(selected).size!==selected.length||selected.some(k=>!lanes.includes(k)))throw Error('Supply distinct --only job names.');
const endOnly=process.argv.includes('--year-end');
const year=endOnly||process.argv.includes('--year');
if(year&&process.argv.includes('--operating-day'))throw Error('Choose one scenario.');
if(!profile||!isAbsolute(profile)||!process.argv.includes('--live'))throw Error('Supply --live --profile <absolute installed profile>');
app.setPath('userData',profile);
const dir=mkdtempSync(join(tmpdir(),'sdnd-live-reviews-'));
const report={createdAt:new Date().toISOString(),temporary:dir,checks:[],freshCampaign:true};
const save=()=>writeFileSync(join(dir,'report.json'),JSON.stringify(report,null,2));
console.log('Report folder',dir);

app.whenReady().then(async()=>{
 let store;
 try{
  const auth=new ChatGPTAuth({storageDir:join(profile,'connection'),safeStorage,openExternal:()=>{throw Error('Sign-in is not part of this diagnostic.');}});
  const status=auth.status();
  if(!status.connected||!status.planEnabled)throw Object.assign(Error(),{code:status.error?.code||'ACCOUNT_CONNECTION_REQUIRED'});
  const prefs=JSON.parse(readFileSync(join(profile,'preferences.json'),'utf8'));
  const models=await auth.models({refresh:true});
  const model=prefs.model,entry=models.find(m=>m.slug===model);
  if(!entry)throw Object.assign(Error(),{code:'SELECTED_MODEL_UNAVAILABLE'});
  const reasoningEffort=selectedReasoningEffort(entry,prefs.reasoningEffort);
  Object.assign(report,{model,reasoningEffort});
  const provider=new ChatGPTProvider({auth}),respond=provider.respond.bind(provider);
  store=new CampaignStore(join(dir,'saves'));
  const service=new GameService({model,reasoningEffort,provider,store,conversationMode:'open',
    worldRepository:new WorldRepository({cacheDir:join(dir,'world')}),
    content:loadBundledContent(),characterCatalog:loadCharacterCatalog()});
  const {id}=service.createCampaign({name:'Isolated world review',characterName:'Meri',firstAdventureId:'orath',starterId:'wayfarer'});
  report.syntheticDay=process.argv.includes('--operating-day');
  if(report.syntheticDay)await seedReviewScenario(service,id);
  const fresh=store.load(id);
  report.opening={name:fresh.scene.name,revision:fresh.revision,clock:fresh.clock,edition:fresh.initialization.firstAdventure.edition};
  console.log('Fresh save',JSON.stringify(report.opening),model,reasoningEffort);
  let row;
  provider.respond=async request=>{
    const packet=JSON.parse(request.input[0].content);
    row.inputCharacters=request.input[0].content.length;
    row.sourcePaths=packet.refs?.map(r=>r.path);
    row.hierarchy=packet.regional?.hierarchy?.map(n=>n.name);
    row.evidence={chapter:packet.review.opening?.chapter?.id,exits:packet.review.routes?.length,
      trips:packet.review.completedLegs,roster:packet.review.active?.map(q=>q.status),closed:packet.review.opening?.closed,
      transmissions:packet.review.offscreen?.deliveredToNPC,disclosed:packet.review.offscreen?.sharedWithPlayer,
      periods:packet.review.accounts?.[0]?.operations?.history?.recordedDays,marketChecks:packet.review.history?.reviewCount,
      stockCandidates:packet.review.candidates?.length,inventory:packet.subjects.find(a=>a.role==='player')?.inventoryCount,
      coverage:packet.review.coverage,accounts:packet.review.accounts?.length,work:packet.jobCoverage?.map(a=>a.status)};
    row.callStarted=true;
    try{
      const response=await respond(request);
      row.received=true;
      row.responseHash=digest(response.id);
      row.calls=response.toolCalls.map(call=>call.name);
      row.fieldLengths=Object.fromEntries(Object.entries(response.toolCalls[0]?.arguments||{}).map(([k,v])=>[k,typeof v==='string'?v.length:null]));
      if(response.usage)row.usage={input:response.usage.input_tokens,output:response.usage.output_tokens};
      return response;
    }catch(e){row.error={code:e.code||'PROVIDER_ERROR',category:e.category??null};throw e;}
  };
  report.cycles=[];
  if(year)report.year=await startYear(service,id);
  const targets=endOnly?[360]:year?[30,180,360]:[0];
  for(const target of targets){
    if(year)while(report.year.days<target){
      const plan=await advanceMonth(service,id,report.year);
      console.log('Elapsed',report.year.days,'days, estate cash cp',plan.estates.books[0].account.cashCp);
      save();
    }
    // Advance only this disposable scheduler's injected test clock. Normal
    // reservations, storage and daily checks still apply at every milestone.
    const now=year?()=>Date.UTC(2026,0,1+target):Date.now;
    const jobs=new WorldJobs({store,id,service,account:status.account.id,now});
    const before=store.load(id),history=store.auditWorkHistory(id);
    const cycle={day:before.clock.day,revision:before.revision,historyHash:history.hash};
    report.cycles.push(cycle);
    jobs.configure(true,before.revision);
    for(let index=0;index<selected.length;index++){
      row={day:before.clock.day};const start=Date.now();
      const lane=await jobs.tick(undefined,only?selected[index]:undefined);
      if(!lane)throw Object.assign(Error(),{code:'NO_ELIGIBLE_JOB'});
      const draft=store.campaignWork(id).body.drafts.find(d=>d.lane===lane&&d.revision===before.revision);
      Object.assign(row,{lane,ms:Date.now()-start,status:jobs.status().jobs.find(r=>r.lane===lane).ai,
        draftChecksum:draft?.checksum,referenced:draft?.sources.length});
      report.checks.push(row);save();
      console.log(lane,row.status,row.ms,row.error?.code||'',row.received?'live response':'no response');
      if(row.error&&['auth','rate_limit','access','billing'].includes(row.error.category))throw Object.assign(Error(),{code:row.error.code});
    }
    cycle.noRepeat=true;
    for(const lane of only?selected:[undefined]){
      if(await jobs.tick(undefined,lane)!==undefined)cycle.noRepeat=false;
    }
    cycle.unchanged=isDeepStrictEqual(before,store.load(id))&&isDeepStrictEqual(history,store.auditWorkHistory(id))&&store.pending(id).length===0;
    jobs.configure(false,before.revision);
    store.close();store=new CampaignStore(join(dir,'saves'));
    service.store=store;
    report.restored=store.campaignWork(id).body.drafts.length;
    cycle.readBack=selected.every(lane=>{
      let text='',page;
      do{
        page=readReview(store,store.load(id),{id:lane,start:text.length});
        text+=page.text;
      }while(page.nextStart!==null);
      const draft=JSON.parse(text).drafts.find(d=>d.revision===before.revision);
      return !!draft&&draft.checksum===report.checks.find(r=>r.lane===lane&&r.day===before.clock.day).draftChecksum;
    });
    save();
  }
  for(const field of ['noRepeat','unchanged','readBack'])report[field]=report.cycles.every(c=>c[field]);
  report.passed=report.noRepeat&&report.unchanged&&report.readBack&&report.restored===selected.length*report.cycles.length&&report.checks.every(r=>r.received&&r.status==='ready');
 }catch(e){
   report.error={code:e.code||'DIAGNOSTIC_ERROR',category:e.category||null};
   console.error('Diagnostic stopped',JSON.stringify(report.error),e.stack?.split('\n').find(l=>l.includes('world-year.mjs'))||'');
 }finally{store?.close();save();app.exit(report.passed?0:1);}
});
