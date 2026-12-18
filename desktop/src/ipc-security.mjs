import {MAX_WAV,ENGINES} from './dictation.mjs';
import path from 'node:path';
export const UI_ORIGIN = 'sdnd://app';
export const METHODS = new Set(['imageDiagnostics','audioStatus','setSpeech','installSpeech','cancelSpeechInstall','permitAudioInput','startDictation','finishDictation','retryDictation','cancelDictation','bootstrap','previewCharacter','previewHomebrew','applyHomebrew','previewSourceImport','confirmSourceImport','createCampaign','openCampaign','submit','retry','editUnstartedRequest','saveNote','removeNote','journalPage','savePreferences','searchTranscript','addPortrait','exportDiagnostics','exportCampaign','deleteCampaign','importCampaign','chooseSaveFolder','openSaveFolder','connect','disconnect','cancel','models','setModel','setReasoning','refreshWorld','adoptWorld','refreshVisuals','loadAtlasImage','atlasLayers','openVisualSource','manageUsage','checkContent','adoptContent','worldJobStatus','setWorldJobs','checkWorldJobs']);
export function checkIPC(senderURL,method,args){
  if (!String(senderURL).startsWith(`${UI_ORIGIN}/`)) throw Object.assign(new Error('Untrusted application frame'),{code:'UNTRUSTED_FRAME'});
  if (!METHODS.has(method)) throw Object.assign(new Error('Unknown application command'),{code:'INVALID_COMMAND'});
  if(['worldJobStatus','setWorldJobs','checkWorldJobs'].includes(method)){
    requireText(args?.campaignId,'campaign',100);
    const keys=['campaignId',...(method==='worldJobStatus'?[]:['revision']),...(method==='setWorldJobs'?['enabled']:[])];
    if(Object.keys(args).some(k=>!keys.includes(k))||keys.includes('revision')&&(!Number.isSafeInteger(args.revision)||args.revision<0)||
       keys.includes('enabled')&&typeof args.enabled!=='boolean')throw Error('Invalid world review options.');
  }
  if (args !== undefined && (!args || typeof args !== 'object' || Array.isArray(args))) throw new Error('Expected command arguments');
  if(method==='finishDictation'||method==='retryDictation'){
    if(!(args?.wav instanceof Uint8Array)||args.wav.byteLength<44||args.wav.byteLength>MAX_WAV||args.wav.buffer.byteLength!==args.wav.byteLength)
      throw Error('Invalid microphone recording.');
    const {wav,...key}=args;
    checkIPC(senderURL,'cancelDictation',key);
    return args;
  }
  if (JSON.stringify(args ?? {}).length > 1000000) throw new Error('Command is too large');
  if(['audioStatus','cancelSpeechInstall','permitAudioInput'].includes(method)&&Object.keys(args??{}).length)throw Error('Unexpected audio options.');
  if(method==='installSpeech'&&(!['small.en','turbo'].includes(args?.model)||Object.keys(args).length!==1))throw Error('Choose a supported local model.');
  if(method==='setSpeech'&&(!ENGINES.includes(args?.engine)||typeof args.vocabulary!=='string'||args.vocabulary.length>280||Object.keys(args).length!==2))throw Error('Invalid speech setting.');
  if(['startDictation','cancelDictation'].includes(method)){
    requireText(args?.campaignId,'campaign',100);
    if(Object.keys(args).some(k=>!['campaignId','token'].includes(k))||typeof args.token!=='string'||
       !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(args.token))
      throw new Error('Invalid microphone session.');
  }
  if(method==='submit') {
    const allowed=new Set(['campaignId','requestId','expectedRevision','input']);
    if(Object.keys(args??{}).some(key=>!allowed.has(key)))throw Object.assign(new Error('Gameplay is submitted through chat text. Reference panels cannot submit actions, targets, spending or dice.'),{code:'CHAT_INPUT_REQUIRED'});
    requireText(args?.input,'chat message',20000);
  }
  return args ?? {};
}
export function requireText(value,label,max=10000){
  if (typeof value!=='string' || !value.trim() || value.length>max || value.includes('\0')) throw new Error(`Invalid ${label}`);
  return value;
}
export function safeApplicationFile(root, requestPath){
  let name;
  try {name=decodeURIComponent(requestPath)} catch {return null}
  if(name.includes('\0') || name.includes('\\') || name.split('/').includes('..')) return null;
  const file=path.resolve(root, `.${name.startsWith('/')?name:`/${name}`}`);
  return file.startsWith(`${path.resolve(root)}${path.sep}`)?file:null;
}
export function allowedExternal(url){
  let u;try{u=new URL(url)}catch{return false}
  return u.protocol==='https:' && !u.username && !u.password &&
    ((u.hostname==='auth.openai.com' && u.pathname==='/api/accounts/authorize') ||
     (u.hostname==='chatgpt.com' && u.pathname==='/settings/usage'));
}
