import path from 'node:path';
export const UI_ORIGIN = 'sdnd://app';
export const METHODS = new Set(['bootstrap','previewCharacter','previewHomebrew','applyHomebrew','previewSourceImport','confirmSourceImport','createCampaign','openCampaign','submit','retry','provideRolls','saveNote','savePreferences','searchTranscript','exportCampaign','importCampaign','chooseSaveFolder','openSaveFolder','connect','disconnect','cancel','models','setModel','manageUsage','checkContent','adoptContent']);
export function checkIPC(senderURL,method,args){
  if (!String(senderURL).startsWith(`${UI_ORIGIN}/`)) throw Object.assign(new Error('Untrusted application frame'),{code:'UNTRUSTED_FRAME'});
  if (!METHODS.has(method)) throw Object.assign(new Error('Unknown application command'),{code:'INVALID_COMMAND'});
  if (args !== undefined && (!args || typeof args !== 'object' || Array.isArray(args))) throw new Error('Expected command arguments');
  if (JSON.stringify(args ?? {}).length > 1000000) throw new Error('Command is too large');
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
