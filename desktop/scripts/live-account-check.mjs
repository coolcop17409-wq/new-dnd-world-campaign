// Opt-in diagnostic using only an explicitly selected installed-app profile.
// No account discovery, browser sign-in, environment credentials, or API keys.
import {app,safeStorage} from 'electron';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import {ChatGPTAuth} from '../src/auth.mjs';
import {ChatGPTProvider} from '../src/provider.mjs';
import {CampaignStore} from '../src/store.mjs';
import {GameService} from '../src/game.mjs';
import {WorldRepository} from '../src/world-retrieval.mjs';
import {loadBundledContent} from '../src/content.mjs';
import {selectedReasoningEffort} from '../src/model-settings.mjs';

const arg=name=>{const at=process.argv.indexOf(name);return at<0?null:process.argv[at+1];};
const profile=arg('--profile'),reportFile=arg('--report');
if(!profile||!path.isAbsolute(profile)||!reportFile||!path.isAbsolute(reportFile)) {
  process.stderr.write('Usage: electron scripts/live-account-check.mjs --profile <absolute installed-app profile> --report <absolute JSON output> [--model <discovered model>]\n');
  app.exit(2);
} else {
  app.setPath('userData',profile);
  app.whenReady().then(async()=>{
  let store;
  const report={schemaVersion:1,syntheticProvider:false,realAccount:false,isolatedDiagnosticCampaign:true,liveCampaignsOpened:false,githubWrites:false,checks:[]};
  try {
    const auth=new ChatGPTAuth({storageDir:path.join(profile,'connection'),safeStorage,openExternal:()=>{throw new Error('This diagnostic does not open sign-in. Connect in the installed app first.');}});
    const status=auth.status();
    if(!status.connected||!status.planEnabled)throw Object.assign(new Error(status.error?.message||'The explicitly selected profile does not have an enabled ChatGPT plan connection. Connect in the installed app first.'),{code:status.error?.code||'ACCOUNT_CONNECTION_REQUIRED'});
    const models=await auth.models({refresh:true});
    const prefs=JSON.parse(await readFile(path.join(profile,'preferences.json'),'utf8'));
    const model=arg('--model')||prefs.model,entry=models.find(row=>row.slug===model);
    if(!entry)throw Object.assign(new Error('The selected model is unavailable. Select an available model in the app or pass --model explicitly.'),{code:'MODEL_REQUIRED'});
    const reasoningEffort=selectedReasoningEffort(entry,model===prefs.model?prefs.reasoningEffort:undefined);
    report.model=model;report.reasoningEffort=reasoningEffort;
    const temporary=await mkdtemp(path.join(os.tmpdir(),'solo-dnd-live-diagnostic-'));
    store=new CampaignStore(path.join(temporary,'campaigns'));
    const provider=new ChatGPTProvider({auth});
    const worldRepository=new WorldRepository({cacheDir:path.join(temporary,'world-cache')});
    const content=loadBundledContent();
    const service=new GameService({store,content,provider,model,reasoningEffort,conversationMode:'open',worldRepository});
    const created=await service.createCampaign({name:'Isolated connection diagnostic',characterName:'Diagnostic Adventurer',starterId:content.starters[0].id,delegateDice:true});
    const campaignId=created.id;
    for(const input of [
      'OOC: Consult the shared GitHub reference tools for Orsaven. Tell me briefly what this new character can observe in the current starting scene. Do not advance time, invent a discovery or spend any resources.',
      'I look around for someone to talk to and ask what ordinary work they need help with. I have not accepted a job or offered payment.',
      'OOC: What exactly did I ask, who answered, and was any job accepted? Consult the local conversation if necessary. Do not advance time or change the campaign.'
    ]) {
      const requestId=randomUUID(),before=store.load(campaignId),started=Date.now();
      let deltas=0,firstDeltaMs=null;
      await service.submit({campaignId,requestId,expectedRevision:before.revision,input},(text)=>{if(text){deltas++;firstDeltaMs??=Date.now()-started;}});
      const request=store.request(campaignId,requestId),after=store.load(campaignId),receipts=store.receipts(campaignId,requestId);
      if(request.status!=='committed')throw Object.assign(new Error('The diagnostic response was not committed.'),{code:'DIAGNOSTIC_NOT_COMMITTED'});
      report.realAccount=true;
      if(input.startsWith('OOC:')&&after.revision!==before.revision)throw Object.assign(new Error('An OOC diagnostic changed accepted gameplay.'),{code:'DIAGNOSTIC_OOC_MUTATION'});
      const assistant=store.history(campaignId,2).find(row=>row.role==='assistant'&&row.requestId===requestId)?.content||'';
      report.checks.push({requestId,elapsedMs:Date.now()-started,firstDeltaMs,deltas,revisionBefore:before.revision,revisionAfter:after.revision,assistantSHA256:createHash('sha256').update(assistant).digest('hex'),assistantCharacters:assistant.length,providerRounds:receipts.filter(row=>row.operationId.startsWith('provider:open-dm:round:')).length,tools:[...new Set(receipts.filter(row=>row.operationId.startsWith('tool:open-dm:')).map(row=>row.spec.name))]});
    }
    report.realAccount=true;report.status='passed';report.worldContext=worldRepository.status();
    report.localDiagnosticFolder=temporary;
    process.stdout.write('PASS: live authorized account completed an isolated open DM diagnostic. The report contains metadata only.\n');
  } catch(error) {
    report.status='blocked';report.error={code:error.code||'DIAGNOSTIC_FAILED',category:error.category||null,message:error.message};
    process.stderr.write(`BLOCKED: ${report.error.code}: ${report.error.message}\n`);
  } finally {
    store?.close();
    await mkdir(path.dirname(reportFile),{recursive:true});
    await writeFile(reportFile,JSON.stringify(report,null,2));
    app.exit(report.status==='passed'?0:1);
  }
  });
}
