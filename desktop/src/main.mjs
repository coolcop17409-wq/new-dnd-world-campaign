import {ReferenceReleases,currentWorldPin,releaseSelection} from './shared-release.mjs';
import {validateInterview,validateReader,preferencesFor} from './opening-choice-v3.mjs';
import {publicIntroduction} from './first-adventures.mjs';
import { LocalWhisper } from './local-whisper.mjs';
import { audioPermissions } from './audio-permission.mjs';
import { DraftDictation, speechPreferences } from './dictation.mjs';
import { portraitAsset } from './portrait.mjs';
import { nativeImage, app, BrowserWindow, ipcMain, protocol, session, safeStorage, shell, dialog } from 'electron';
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, realpathSync, lstatSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { redactedDiagnostics } from './turn-diagnostics.mjs';
import { CampaignStore } from './store.mjs';
import { ChatGPTAuth } from './auth.mjs';
import { ChatGPTProvider, USAGE_URL } from './provider.mjs';
import { modelSelectionStatus, selectedReasoningEffort } from './model-settings.mjs';
import { WorldRepository } from './world-retrieval.mjs';
import { VisualRepository } from './visual-repository.mjs';
import { historicalSceneMedia } from './scene-references.mjs';
import { ReferenceImages } from './reference-images.mjs';
import { ProjectGuidance } from './project-guidance.mjs';
import { knownAtlasAssets, projectAtlasImages, projectVisualRows, mediaResponse, safeVisualSource } from './visual-projection.mjs';
import { GameService } from './game.mjs';
import { loadCharacterCatalog } from './character-catalog.mjs';
import { previewCharacter } from './character-creator.mjs';
import { HOME_BREW_DEFINITIONS, normalizeHomebrew } from './homebrew-rules.mjs';
import { previewHomebrewChange, applyHomebrewChange, retryHomebrewChange } from './campaign-settings.mjs';
import { previewSourceImport, prepareSourceImport } from './campaign-import.mjs';
import { refreshPlayerView } from './local-maintenance.mjs';
import { WorldJobs, refreshWork } from './world-jobs.mjs';
import { gazetteer } from './world-planning.mjs';
import { saveMapNote } from './map-notes.mjs';
import * as contentModule from './content.mjs';
import { checkIPC, safeApplicationFile, allowedExternal, requireText } from './ipc-security.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const buildId=app.isPackaged
 ? createHash('sha256').update(createRequire(import.meta.url)('original-fs').readFileSync(app.getAppPath())).digest('hex').slice(0,12)
 : 'development';
// Test harnesses get a separate empty application profile. No fixture mode or fake provider.
if(process.env.SDND_TEST_USER_DATA) app.setPath('userData',path.resolve(process.env.SDND_TEST_USER_DATA));
protocol.registerSchemesAsPrivileged([{scheme:'sdnd',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
let win, store, auth, provider, service, content, characterCatalog, worldRepository, visualRepository, visualSnapshot, referenceImages, projectGuidance, guidanceSnapshot, config, configPath, models=[], catalogueLoaded=false, activeId=null;
let visualNotice=null,starterNotice=null,referenceReleases;
let busy=false, activeConversationController=null;
let reviewTimer,reviewController,shuttingDown=false;
function jobs(id){
 const selectedService=service;
 return new WorldJobs({store,id,service,account:()=>{
  const status=auth.status();
  return id===activeId&&service===selectedService&&status.connected&&status.planEnabled&&status.account?.id;
 }});
}
function pauseReviews(){
 clearTimeout(reviewTimer);
 reviewController?.abort();
}
function scheduleReviews(delay=12000){
 clearTimeout(reviewTimer);
 if(shuttingDown||!activeId)return;
 reviewTimer=setTimeout(async()=>{
  if(busy||reviewController){scheduleReviews();return;}
  const controller=reviewController=new AbortController();
  let lane;
  try{lane=await jobs(activeId).tick(controller.signal);}
  catch{ /* Recheck locally on the next idle pass. Never replay a reserved call. */ }
  finally{
   if(reviewController===controller)reviewController=null;
   if(!controller.signal.aborted)scheduleReviews(lane?12000:300000);
  }
 },delay);
}
const homebrewReviews=new Map();
let pendingSourceImport=null;
const CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
function event(payload){if(win&&!win.isDestroyed())win.webContents.send('solo-dnd:event',payload);}
const grant=audioPermissions(()=>win);
let dictation,localSpeech,download=null;
function cancelSpeech(){
 grant.clear();
 dictation?.cancel();
}
function audioStatus(){
 const status=localSpeech.status();
 return {...status,windows:process.platform==='win32',settings:speechPreferences(config.speech,status),
  downloading:download?{model:download.model,received:download.received,total:download.total}:null};
}
function persistConfig(next){
 const tmp=`${configPath}.tmp`;writeFileSync(tmp,JSON.stringify(next),'utf8');renameSync(tmp,configPath);config=next;
}
function reasoningChoice(){
 if(config.reasoningEffort!==undefined)return config.reasoningEffort;
 return selectedReasoningEffort(models.find(model=>model.slug===config.model)||{slug:config.model});
}
function createService(){
 service=new GameService({store,content,provider,model:config.model||null,reasoningEffort:reasoningChoice(),conversationMode:'open',worldRepository,characterCatalog,visualRepository,referenceImages,projectGuidance});
 service.modelAvailable=!catalogueLoaded||models.some(m=>m.slug===config.model);
}
async function runConversation(operation){
 const currentService=service,controller=new AbortController();activeConversationController=controller;currentService.abortSignal=controller.signal;
 try{return await operation(currentService);}
 finally{if(activeConversationController===controller)activeConversationController=null;if(currentService.abortSignal===controller.signal)currentService.abortSignal=null;}
}
function publicContent(){
 const {starters,...catalog}=contentModule.publicCatalog(content);
 return {...catalog,introduction:publicIntroduction(3,content.atlas.locations),starter:contentModule.starterStatus(content,!!config.contentHash),characterOptions:characterCatalog};}
function currentView(id,completedView){
 const {view,maintenance}=refreshPlayerView({store,service,campaignId:id,completedView});
 if(!store.readOnly&&!view.pending?.length){
  try{refreshWork(store,id);}
  catch{maintenance.status='pending';maintenance.error={message:'Local world checks are pending. Recheck in Settings.'};}
 }
 for(const row of view.pending||[])if(row.status==='failed'&&store.canWithdrawSetup(id,store.request(id,row.requestId)))row.canEdit=true;
 return {...projectAtlasImages(store,id,view,visualSnapshot),maintenance,knownPlaces:gazetteer(view.known)};
}
async function warmAtlas(id,existingView){
 if(!visualSnapshot)return;
 const view=existingView??service.view(id),assets=knownAtlasAssets(view,visualSnapshot);
 const selected=[assets.find(asset=>asset.kind==='city-map'),assets.find(asset=>asset.kind==='world-map')].filter(Boolean);
 for(const asset of selected){
  if(store.hasMedia(id,asset.sha256))continue;
  try{store.putMedia(id,await visualSnapshot.load(asset.id));}
  catch{visualNotice='Some map images are unavailable. Previously verified images and campaign saves are unchanged.';}
 }
}
async function refreshVisualSources(){
 const next=await visualRepository.snapshot({refresh:true});
 visualSnapshot=next;visualNotice=next.status().notice||null;
 if(activeId)await warmAtlas(activeId);
}
function worldContextStatus(){
 const status=worldRepository?.status()||null;if(!status||!activeId)return status;
 const pin=currentWorldPin(store,activeId),selection=releaseSelection(store,activeId);
 return {...status,campaignCommit:pin?.commit||null,sequence:selection?.active.sequence,canRollback:!!selection?.previous};
}
async function bootstrap(){return {version:app.getVersion(),buildId,starterNotice,campaigns:store.list(),connection:auth.status(),models,model:config.model||null,modelSettings:{...modelSelectionStatus(models,config.model,config.reasoningEffort),catalogueLoaded,...(!catalogueLoaded?{available:null,error:null,reasoningEffort:reasoningChoice()}: {})},worldContext:worldContextStatus(),worldVisuals:{...visualSnapshot?.status?.(),commit:visualSnapshot?.pin?.commit||null,notice:visualNotice||visualSnapshot?.status?.().notice||null,available:!!visualSnapshot},projectGuidance:{...guidanceSnapshot?.status,commit:(activeId&&releaseSelection(store,activeId)?.active.guidance.commit)||guidanceSnapshot?.pin?.commit||null,available:!!guidanceSnapshot},content:publicContent(),homebrew:{definitions:HOME_BREW_DEFINITIONS,defaultSelection:normalizeHomebrew()},saveFolder:store.directory,view:activeId?currentView(activeId):null};}
function selected(args){
 const id=requireText(args.campaignId,'campaign',100);
 if(id!==activeId)throw Object.assign(new Error('Open this campaign before changing it.'),{code:'CAMPAIGN_MISMATCH'});
 return id;
}
async function modelList(){
 models=await provider.models({refresh:true});catalogueLoaded=true;
 // A refreshed catalogue must not silently switch the player's DM model.
 createService();return models;
}
async function dispatch(method,args){
 if(['openCampaign','createCampaign','importCampaign','confirmSourceImport','chooseSaveFolder','disconnect','connect'].includes(method))cancelSpeech();
 if(dictation.active&&['submit','retry'].includes(method))throw new Error('Finish or cancel dictation first.');
 switch(method){
 case 'worldJobStatus':return jobs(selected(args)).status();
 case 'checkWorldJobs':return jobs(selected(args)).check(args.revision);
 case 'setWorldJobs':return jobs(selected(args)).configure(args.enabled,args.revision);
 case 'bootstrap': return bootstrap();
 case 'audioStatus':return audioStatus();
 case 'setSpeech':{
  if(dictation.active)throw Error('Finish or cancel dictation first.');
  if(args.engine==='windows'&&process.platform!=='win32')throw Error('Windows Speech requires Windows.');
  const status=localSpeech.status();
  if(['small.en','turbo'].includes(args.engine)&&(!status.available||!status.models.some(row=>row.id===args.engine&&row.installed)))throw Error('Download this model before selecting it.');
  persistConfig({...config,speech:{engine:args.engine,vocabulary:args.vocabulary.trim()}});
  event({type:'audioSettings',engine:args.engine});
  return audioStatus();
 }
 case 'installSpeech':{
  if(download)throw Error('A speech model is already downloading.');
  const controller=new AbortController();
  const job=download={model:args.model,controller,received:0,total:0};
  let last=0;
  try{
   await localSpeech.install(args.model,{signal:controller.signal,onProgress:(received,total)=>{
     job.received=received;job.total=total;
     if(download===job&&(Date.now()-last>160||received===total)){last=Date.now();event({type:'audioDownload',model:args.model,received,total});}
   }});
  }catch(error){throw Error(controller.signal.aborted?'Speech download cancelled.':'Could not install the speech model. Check your network and free space, then retry.');}
  finally{download=null;event({type:'audioDownloadEnd'});}
  return audioStatus();
 }
 case 'cancelSpeechInstall':download?.controller.abort();return true;
 case 'permitAudioInput':
  if(!win.isVisible()||win.isMinimized()||dictation.active)throw Error('Finish recording before testing a microphone.');
  grant.open();return true;
 case 'startDictation': {
  selected(args);
  if(!win.isVisible()||win.isMinimized())throw Error('Open the chat window before dictating.');
  const state=dictation.start(args);
  if(state.started)grant.open();
  return state;
 }
 case 'finishDictation':selected(args);grant.clear();return dictation.finish(args,args.wav);
 case 'retryDictation':{
  selected(args);
  if(!win.isVisible()||win.isMinimized())throw Error('Open the chat window before retrying.');
  grant.clear();
  const {wav,...key}=args;
  if(!dictation.start(key).started)throw Error('Choose a working local engine in Audio settings and retry this recording.');
  return dictation.finish(key,wav);
 }
 case 'cancelDictation':grant.clear();return dictation.cancel(args);
 case 'previewCharacter':return previewCharacter(args.characterChoices||{},characterCatalog);
 case 'createCampaign':{
  if(!args.characterChoices||args.starterId!=null||!['arden','orath','namarra'].includes(args.firstAdventureId))
    throw Error('Build a level 1 character and choose a starting adventure.');
  validateInterview(args.openingAnswers);
  const view=await service.createCampaign({name:requireText(args.name,'campaign name',120),characterName:requireText(args.characterName,'character name',100),characterChoices:args.characterChoices,firstAdventureId:args.firstAdventureId,openingAnswers:args.openingAnswers,delegateDice:args.delegateDice===true,homebrewSelection:normalizeHomebrew(args.homebrewSelection)});
  const newId=view.id||view.campaignId||view.campaign?.id;
  const referenceOffer=await referenceReleases.preview(store,newId,{bundled:true});
  if(referenceOffer.available)await referenceReleases.adopt(store,newId,referenceOffer.token);
  activeId=newId;persistConfig({...config,lastCampaignId:activeId});await warmAtlas(activeId,view);return currentView(activeId);
 }
 case 'openCampaign': {const id=requireText(args.campaignId,'campaign',100);const view=service.openCampaign(id);activeId=id;persistConfig({...config,lastCampaignId:activeId});await warmAtlas(id,view);return currentView(id);}
 case 'editUnstartedRequest':{
  const id=selected(args),requestId=requireText(args.requestId,'request',160),request=store.request(id,requestId);
  if(!store.canWithdrawSetup(id,request))throw Error('Recover the original request to preserve its operations.');
  store.abandonRequest(id,requestId);
  return {input:request.input,view:currentView(id)};
 }
 case 'submit':
 case 'retry':{
  const id=selected(args),requestId=requireText(args.requestId,'request',160);
  if(method==='retry'&&store.request(id,requestId)?.command?.kind==='configure-homebrew'){
   retryHomebrewChange(store,id,requestId,{validateState:s=>service.validateImport(s)});
   return currentView(id);
  }
  const delta=(text,meta={})=>event({type:'delta',text,reset:meta.reset===true,phase:meta.phase||'responding',requestId:meta.requestId||requestId,campaignId:id});
  const request={campaignId:id,requestId};
  if(method==='submit'){
   if(!Number.isSafeInteger(args.expectedRevision)||args.expectedRevision<0)throw new Error('Invalid campaign revision');
   request.expectedRevision=args.expectedRevision;
   request.input=requireText(args.input,'chat message',20000);
  }
  // The invoking chat accepts this return value. Sending a second IPC copy
  // would clone and render the entire transcript twice for the same turn.
  const view=await runConversation(current=>method==='submit'?current.submit(request,delta):current.retry(request,delta));
  return currentView(id,view);
 }
 case 'previewHomebrew':{
  const id=selected(args),review=previewHomebrewChange(store,{campaignId:id,expectedRevision:args.expectedRevision,homebrewSelection:args.homebrewSelection,delegateDice:args.delegateDice}),token=randomUUID();
  homebrewReviews.clear();homebrewReviews.set(token,{review,requestId:randomUUID()});return {...review,token};
 }
 case 'applyHomebrew':{
  const id=selected(args),token=requireText(args.token,'review token',160),saved=homebrewReviews.get(token);
  if(!saved||saved.review.campaignId!==id||saved.review.expectedRevision!==args.expectedRevision)throw new Error('Review the current homebrew settings before applying them.');
  applyHomebrewChange(store,saved.review,{requestId:saved.requestId,validateState:s=>service.validateImport(s)});homebrewReviews.delete(token);return currentView(id);
 }
 case 'searchTranscript':{const id=selected(args);return projectVisualRows(store,id,store.searchTranscript(id,requireText(args.query,'search text',500)));}
 case 'atlasLayers':{
  const id=selected(args),assetId=requireText(args.assetId,'map',200),view=service.view(id);
  const asset=knownAtlasAssets(view,visualSnapshot).find(a=>a.id===assetId);
  if(!asset || asset.sha256!==args.sha256)throw Error('Reopen the verified map before displaying its layers.');
  return visualSnapshot.layers(assetId,view.known?.locations||[]);
 }
 case 'loadAtlasImage':{
  const id=selected(args),assetId=requireText(args.assetId,'map',200);
  if(!knownAtlasAssets(service.view(id),visualSnapshot).some(asset=>asset.id===assetId))throw new Error('This map is outside the current campaign’s known locations.');
  store.putMedia(id,await visualSnapshot.load(assetId));return currentView(id);
 }
 case 'openVisualSource':{
  const id=selected(args),sha=requireText(args.sha256,'image',64),media=store.getMedia(id,sha)||historicalSceneMedia(store,id,sha),url=safeVisualSource(media?.asset,store,id);
  if(!url)throw new Error('This saved image has no supported source page.');
  await shell.openExternal(url);return {opened:true};
 }
 case 'refreshVisuals':await refreshVisualSources();return bootstrap();
 case 'journalPage':return store.journalPage(selected(args),{before:args.before,query:args.query});
 case 'removeNote':return store.removeNote(selected(args),{id:args.id,expectedRevision:args.expectedRevision});
 case 'saveNote':{
  const id=requireText(args.campaignId,'campaign',100);const note=store.saveNote(id,{id:args.id||undefined,title:args.title||'',body:args.body||'',tags:args.tags||[],expectedRevision:args.expectedRevision??0});return {note};
 }
 case 'savePreferences':{
  const id=selected(args),preferences=store.preferences(id);
  if(args.mapNote)return {preferences:saveMapNote(store,id,args.mapNote)};
  // Merge at the SQLite boundary so a delayed map save cannot undo a sheet toggle.
  if(args.actionPin){
   const {kind,id:key,enabled}=args.actionPin;
   if(!['items','spells'].includes(kind)||typeof enabled!=='boolean')throw Error('Invalid sheet preference.');
   requireText(key,'entry',500);
   const c=store.load(id).character,entries=kind==='items'?c.inventory:c.spells;
   if(!entries.some(r=>r.id===key))throw Error('This entry is no longer on the sheet.');
   const list=preferences.actionList||{};
   const ids=new Set(Array.isArray(list[kind])?list[kind]:[]);
   if(enabled)ids.add(key);else ids.delete(key);
   preferences.actionList={...list,[kind]:[...ids]};
   store.savePreferences(id,preferences);
   return {preferences};
  }
  // Only the verified release review can set a selection. An old map save
  // cannot override it, even when the renderer sends an earlier preferences object.
  const value={...args.value};
  delete value.play;
  delete value.reader;
  if(args.play!==undefined||args.reader!==undefined){
    const state=store.load(id),pin=state.initialization?.firstAdventure;
    if(pin?.edition!==3||state.sourceImport||store.pending(id).length)throw Error('Finish any pending turn in this campaign before editing the reader or limits.');
    if(args.play!==undefined)preferences.play=preferencesFor(args.play,pin.inputs.facts.map(f=>f.id));
    if(args.reader!==undefined)preferences.reader=validateReader(args.reader);
    store.savePreferences(id,preferences);
    return currentView(id);
  }
  if(preferences.play)value.play=preferences.play;
  if(preferences.reader)value.reader=preferences.reader;
  delete value.battleNotes;
  if(preferences.battleNotes)value.battleNotes=preferences.battleNotes;
  delete value.referenceRelease;
  if(preferences.referenceRelease)value.referenceRelease=preferences.referenceRelease;
  store.savePreferences(id,{...value,...(preferences.actionList?{actionList:preferences.actionList}:{})});
  return currentView(id);
 }
 case 'addPortrait':{
  const id=selected(args), subject=requireText(args.actorId,'character',180), view=service.view(id);
  if(view.pending?.length)throw Error('Finish the pending response before adding portraits.');
  const result=await dialog.showOpenDialog(win,{title:'Choose an approved character portrait',properties:['openFile'],filters:[{name:'PNG or JPEG',extensions:['png','jpg','jpeg']}]});
  if(result.canceled)return {canceled:true};
  const file=result.filePaths[0],info=lstatSync(file);
  if(!info.isFile()||info.isSymbolicLink()||info.size>12*1024*1024)throw Error('Choose a local PNG or JPEG up to 12 MB.');
  const data=readFileSync(file),image=portraitAsset(view,subject,data,/\.png$/i.test(file)?'image/png':'image/jpeg');
  if(nativeImage.createFromBuffer(data).isEmpty())throw Error('The selected portrait could not be decoded.');
  const existing=store.getMedia(id,image.asset.sha256);
  if(existing&&existing.asset.canonicalSubjectId!==subject)throw Error('This image already has a different identity.');
  store.putMedia(id,image);return {saved:true};
 }
 case 'imageDiagnostics':{
  const id=selected(args);
  return redactedDiagnostics(store,id,app.getVersion()).turns
    .filter(t=>t.visuals.searches.length).slice(0,3).map(t=>t.visuals);
 }
 case 'exportDiagnostics':{
  const id=selected(args);
  const result=await dialog.showSaveDialog(win,{title:'Save redacted DM diagnostics',defaultPath:`DM-check-${Date.now()}.json`,filters:[{name:'Redacted diagnostics',extensions:['json']}]});
  if(result.canceled)return {canceled:true};
  const report=redactedDiagnostics(store,id,app.getVersion());
  writeFileSync(result.filePath,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  return {saved:true};
 }
 case 'exportCampaign':{
  const id=selected(args);const result=await dialog.showSaveDialog(win,{title:'Export a complete campaign backup',defaultPath:`${store.load(id).name.replace(/[^a-z0-9-]/gi,'-')}-${Date.now()}.sdndsave`,filters:[{name:'Solo DnD World backup',extensions:['sdndsave']}]});
  if(result.canceled)return {canceled:true};store.exportCampaign(id,result.filePath);return {saved:true,path:result.filePath};
 }
 case 'deleteCampaign':{
  const id=selected(args), campaign=store.list().find(row=>row.id===id);
  if(!campaign||campaign.revision!==args.expectedRevision)throw new Error('Reopen the campaign to review the latest save before deleting it.');
  const result=await dialog.showMessageBox(win,{
   type:'warning',title:'Delete campaign',message:`Delete “${campaign.name}”?`,
   detail:`Revision ${campaign.revision} · Created ${new Date(campaign.createdAt).toLocaleString()}\n\nThis permanently deletes its progress, chat, notes and pending turns from this save folder. Other campaigns and exported backups will be kept.`,
   buttons:['Cancel','Delete campaign'],defaultId:0,cancelId:0,noLink:true
  });
  if(result.response!==1)return {canceled:true};
  store.deleteCampaign(id,campaign.revision);
  activeId=null;homebrewReviews.clear();pendingSourceImport=null;cancelSpeech();
  // A stale preference is ignored on startup. A failed preference write
  // must not leave the renderer pointing at a deleted game.
  try{persistConfig({...config,lastCampaignId:null});}catch{config.lastCampaignId=null;}
  return {deleted:true};
 }
 case 'importCampaign':{
  const result=await dialog.showOpenDialog(win,{title:'Import or restore as a separate campaign',properties:['openFile'],filters:[{name:'Solo DnD World backup',extensions:['sdndsave']}]});
  if(result.canceled)return {canceled:true};const imported=store.importCampaign(result.filePaths[0],{validateState:state=>service.validateImport(state)});activeId=imported.id||imported.state?.id||imported.campaignId;persistConfig({...config,lastCampaignId:activeId});await warmAtlas(activeId);return bootstrap();
 }
 case 'previewSourceImport':{
  const result=await dialog.showOpenDialog(win,{title:'Review a source campaign import',properties:['openFile'],filters:[{name:'Solo DnD World source campaign',extensions:['sdndsource']}]});
  if(result.canceled)return {canceled:true};
  const file=result.filePaths[0],info=lstatSync(file);
  if(!info.isFile()||info.isSymbolicLink()||info.size>64*1024*1024)throw new Error('Select a source campaign archive smaller than 64 MB.');
  const archive=JSON.parse(readFileSync(file,'utf8')),preview=previewSourceImport(archive),token=randomUUID();
  pendingSourceImport={archive,preview,token};return {...preview,token};
 }
 case 'confirmSourceImport':{
  const token=requireText(args.token,'source review token',160),pending=pendingSourceImport;
  if(!pending||pending.token!==token)throw new Error('Select and review the source campaign before importing it.');
  const state=prepareSourceImport(pending.archive,{reviewedDigest:pending.preview.archiveDigest,...(args.name?{name:requireText(args.name,'campaign name',120)}:{})});
  service.validateImport(state);store.create(state);activeId=state.id;pendingSourceImport=null;persistConfig({...config,lastCampaignId:activeId});await warmAtlas(activeId);return currentView(activeId);
 }
 case 'chooseSaveFolder':{
  const result=await dialog.showOpenDialog(win,{title:'Choose campaign save folder',properties:['openDirectory','createDirectory']});if(result.canceled)return {canceled:true};
  const directory=realpathSync(path.resolve(result.filePaths[0]));const installs=[realpathSync(root),...(app.isPackaged?[path.dirname(app.getPath('exe')),process.resourcesPath]:[])];if(installs.some(install=>directory===install||directory.startsWith(install+path.sep)))throw new Error('Choose a save folder outside the application installation.');
  const replacement=new CampaignStore(directory);try{persistConfig({...config,saveFolder:directory,lastCampaignId:null});}catch(e){replacement.close();throw e}
  store.close();store=replacement;activeId=null;createService();return bootstrap();
 }
 case 'openSaveFolder': {const error=await shell.openPath(store.directory);if(error)throw new Error('Could not open the save folder.');return {opened:true};}
 case 'connect':{
  if(args.accountId)auth.selectAccount(requireText(args.accountId,'account',160));else await provider.connect({enablePlan:args.enablePlan===true,newAccount:args.newAccount===true});
  try{if(auth.status().planEnabled)await modelList();else {models=[];catalogueLoaded=false;}}finally{event({type:'status',connection:auth.status()});}return bootstrap();
 }
 case 'cancel':activeConversationController?.abort();return provider.cancel();
 case 'disconnect':{const result=await provider.disconnect();models=[];catalogueLoaded=false;persistConfig({...config,model:null,reasoningEffort:null});createService();event({type:'status',connection:auth.status()});return {...await bootstrap(),disconnect:result};}
 case 'models': return modelList();
 case 'setModel':{
  const model=requireText(args.model,'model',160),entry=models.find(x=>x.slug===model);if(!entry)throw new Error('Choose a model available to your account.');const reasoningEffort=selectedReasoningEffort(entry,args.reasoningEffort);persistConfig({...config,model,reasoningEffort});createService();return {model,reasoningEffort};
 }
 case 'setReasoning':{
  const entry=models.find(x=>x.slug===config.model);if(!entry)throw new Error('Refresh models and select an available model first.');const reasoningEffort=selectedReasoningEffort(entry,args.reasoningEffort);persistConfig({...config,reasoningEffort});createService();return {model:config.model,reasoningEffort};
 }
 case 'refreshWorld':return referenceReleases.preview(store,selected(args),{rollback:args.rollback===true,bundled:args.bundled===true});
 case 'adoptWorld':return referenceReleases.adopt(store,selected(args),args.token);
 case 'manageUsage':await shell.openExternal(USAGE_URL);return {opened:true};
 default:throw new Error('Unsupported command');
 }
}
function publicError(error){return {code:typeof error?.code==='string'?error.code:'APP_ERROR',message:typeof error?.message==='string'?error.message:'The operation did not complete. Your last accepted state remains available.'};}
const reads=new Set(['imageDiagnostics','audioStatus','installSpeech','cancelSpeechInstall','permitAudioInput','finishDictation','cancelDictation','bootstrap','previewCharacter','openSaveFolder','manageUsage','saveNote','removeNote','journalPage','savePreferences','cancel','searchTranscript','loadAtlasImage','atlasLayers','openVisualSource']);
async function initialize(){
 const userData=app.getPath('userData');mkdirSync(userData,{recursive:true,mode:0o700});configPath=path.join(userData,'preferences.json');
 const initial={saveFolder:path.join(userData,'campaigns'),model:null,lastCampaignId:null};
 if(existsSync(configPath)){try{config={...initial,...JSON.parse(readFileSync(configPath,'utf8'))};}catch{throw new Error('Application preferences could not be read. Campaign saves have not been changed.')}}else config=initial;
 store=new CampaignStore(config.saveFolder);
 ({content,notice:starterNotice}=contentModule.starterAtStartup(path.join(userData,'content-cache'),config.contentHash));
 characterCatalog=loadCharacterCatalog();
 auth=new ChatGPTAuth({storageDir:path.join(userData,'connection'),safeStorage,openExternal:async url=>{if(!allowedExternal(url))throw new Error('Unapproved sign-in address');await shell.openExternal(url);}});
 provider=new ChatGPTProvider({auth});
 localSpeech=new LocalWhisper({
   userData,
   runtimeDir:app.isPackaged?path.join(process.resourcesPath,'whisper'):path.join(root,'node_modules/.cache/sdnd-whisper'),
   bundledDir:app.isPackaged?path.join(process.resourcesPath,'speech-models'):path.join(root,'node_modules/.cache/sdnd-voice/speech-models')
 });
 if(config.speech?.engine==='cloud'){
   const upgraded=speechPreferences(config.speech,localSpeech.status());
   // Avoid preventing launch if preferences are temporarily read-only.
   try{persistConfig({...config,speech:upgraded});}catch{config.speech=upgraded;}
 }
 dictation=new DraftDictation({local:localSpeech,view:id=>store.speechContext(id),settings:()=>config.speech||{},notify:event});
 worldRepository=new WorldRepository({cacheDir:path.join(userData,'world-cache')});
 visualRepository=new VisualRepository({cacheDir:path.join(userData,'visual-cache'),streamMaps:true});visualSnapshot=await visualRepository.snapshot();
 projectGuidance=new ProjectGuidance({cacheDir:path.join(userData,'project-guidance')});guidanceSnapshot=await projectGuidance.snapshot();
 referenceReleases=new ReferenceReleases(worldRepository,projectGuidance,{channel:'desktop/shared-references',visual:visualRepository});
 referenceImages=new ReferenceImages({cacheDir:path.join(userData,'reference-images'),atlas:visualRepository});createService();
 if(store.list().some(c=>c.id===config.lastCampaignId))activeId=config.lastCampaignId;
 if(activeId)await warmAtlas(activeId,service.openCampaign(activeId));
 await protocol.handle('sdnd',async request=>{
  const u=new URL(request.url);if(u.hostname!=='app')return new Response('Not found',{status:404});
  if(u.pathname.startsWith('/media/')){
    const current=store,id=activeId;
    return mediaResponse(current,id,request,referenceImages,()=>store===current&&activeId===id);
  }
  const p=u.pathname==='/'?'/index.html':u.pathname;
  // Only application UI is served. Content/private state/auth directories are never static roots.
  const file=safeApplicationFile(path.join(root,'dist'),p);
  if(!file||!['.html','.css','.js','.svg','.png','.woff2'].includes(path.extname(file)))return new Response('Not found',{status:404});
  try{const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};return new Response(await readFile(file),{headers:{'Content-Type':types[path.extname(file)],'Content-Security-Policy':CSP,'X-Content-Type-Options':'nosniff'}});}catch{return new Response('Not found',{status:404});}
 });
 session.defaultSession.setPermissionRequestHandler(grant.request);
 session.defaultSession.setPermissionCheckHandler(grant.check);
 ipcMain.handle('solo-dnd:command',async (evt,method,input)=>{
  try{
   if(evt.sender!==win?.webContents||evt.senderFrame!==win?.webContents.mainFrame)throw new Error('Untrusted application frame');
   const args=checkIPC(evt.senderFrame.url,method,input);
   if(method==='worldJobStatus')return {ok:true,data:await dispatch(method,args)};
   if(busy&&!reads.has(method))throw Object.assign(new Error('Finish the current operation before changing campaigns or settings.'),{code:'APP_BUSY'});
   if(reads.has(method))return {ok:true,data:await dispatch(method,args)};
   pauseReviews();
   busy=true;try{return {ok:true,data:await dispatch(method,args)}}finally{busy=false;scheduleReviews()}
  }catch(error){return {ok:false,error:publicError(error)}}
 });
 win=new BrowserWindow({width:1440,height:960,minWidth:880,minHeight:640,backgroundColor:'#10191b',show:false,title:'Solo DnD World',webPreferences:{preload:path.join(root,'src/preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false}});
 win.removeMenu();win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',event=>event.preventDefault());win.webContents.on('will-attach-webview',event=>event.preventDefault());
 for(const signal of ['blur','hide','minimize','close'])win.on(signal,cancelSpeech);
 for(const signal of ['did-start-navigation','render-process-gone','destroyed'])win.webContents.on(signal,cancelSpeech);
 win.once('ready-to-show',()=>win.show());await win.loadURL('sdnd://app/index.html');
 // Only the open campaign gets idle reviews while connected, unless turned off.
 scheduleReviews();
}
if(!app.requestSingleInstanceLock()){app.quit();}else{
 app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
 app.whenReady().then(initialize).catch(error=>{dialog.showErrorBox('Solo DnD World could not open',publicError(error).message);app.quit();});
 app.on('window-all-closed',()=>app.quit());
 app.on('before-quit',()=>{shuttingDown=true;pauseReviews();cancelSpeech();download?.controller.abort();auth?.cancelSignIn();try{store?.close();}catch{}});
}
