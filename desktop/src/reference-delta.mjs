// Cumulative, reviewed data relative to the shipped Git catalogue. Changes to
// rule implementations or executable assets never travel on this channel.
import {makeWorldIndex,gitBlobHash} from './world-retrieval.mjs';
import {sharedPath,sharedText,digestText,personal} from './shared-projection.mjs';
import {makeScopedGuidance} from './project-guidance.mjs';

const hex40 = /^[a-f0-9]{40}$/, hex64 = /^[a-f0-9]{64}$/;
const need=(ok,message)=>{if(!ok)throw Object.assign(new Error(message),{code:'RELEASE_INCOMPATIBLE'});};
const only=(obj,fields)=>need(obj && Object.getPrototypeOf(obj)===Object.prototype &&
  Object.keys(obj).every(k=>fields.includes(k)), 'Unexpected shared release data.');
export const deltaFile='shared-changes.json.gz';
export function lockedRule(path) {
  return /^(rulesets|world\/setting-rules)\//.test(path) && !/\.md$/.test(path);
}
const unsafe=/\b(?:(?<!ooc-)D\d{3,5}|V|accepted knowledge|campaign[-_ ]?state|accepted[-_ ]?history|standing[-_ ]?permissions|private[-_ ]?history)\b|campaigns\/|trackers\/|live\/current\.json|<!--\s*Source:|\b(?:bearer |sk-)[a-z0-9_-]{15,}|<script\b/i;
export function checkPrivate(text){
  need(typeof text==='string'&&!personal.test(text)&&!unsafe.test(text)&&!text.includes('\0'),
    'A new source contains personal or unapproved data. Review its scoped edition.');
}
// Cast sheets carry several different NPCs. Keep their individual headings
// and unplayed characterization passages. Never take dated schemes, player
// relationships or character knowledge from a hosted campaign.
export function releasedText(path,text) {
  if(!sharedPath(path))return '';
  if(path.startsWith('prep/dm-only/npcs/')){
    const cast=path.endsWith('-cast.md');
    return text.split('\n').map(line=>{
      const allowed=cast?/^(?:#{1,2} |[A-Z]|- \*\*|\*\*At an actual )/.test(line):
        /^(?:# |\*\*(?:Focus|Identity and voice|Identity and ambition|Means and ties|Beliefs, desires and vulnerabilities|Finite resources and authority|Knowledge and boundaries)\.\*\*)/.test(line);
      return allowed && !personal.test(line) && !unsafe.test(line) ? line : '';
    }).join('\n');
  }
  return sharedText(path,text);
}
export function projectChange(entry,original){
  const bytes=Buffer.from(original);
  need(bytes.length===entry.bytes && gitBlobHash(bytes)===entry.gitBlob,'Source does not match its immutable Git object.');
  const text=releasedText(entry.path,original);
  checkPrivate(text);
  return {path:entry.path,gitBlob:entry.gitBlob,bytes:entry.bytes,originalSha256:digestText(bytes),sha256:digestText(text),text};
}

export function reviewDelta(base,patch){
  only(patch,['version','commit','tree','base','updates','removed','guidance','atlas']);
  need(patch.version===1 && base && patch.base===base.indexSha256 && hex40.test(patch.commit) &&
    hex40.test(patch.tree) && patch.commit!==base.commit,'This release needs a different reference baseline.');
  need(Array.isArray(patch.updates)&&Array.isArray(patch.removed)&&patch.updates.length+patch.removed.length<=3000,
    'Invalid reference changes.');
  const files=new Map(base.entries.map(row=>[row.path,row]));
  const changed=new Set(),editions={};
  for(const path of patch.removed){
    need(files.has(path)&&!lockedRule(path),'Unknown item or mechanical rules removed.');
    files.delete(path);changed.add(path);
  }
  for(const row of patch.updates){
    only(row,['path','gitBlob','bytes','sha256','originalSha256','text']);
    const {path,gitBlob,bytes,sha256,originalSha256,text}=row;
    need(typeof path==='string'&&sharedPath(path)&&!lockedRule(path)&&!changed.has(path)&&
      files.get(path)?.gitBlob!==gitBlob&&hex40.test(gitBlob)&&hex64.test(originalSha256)&&
      hex64.test(sha256)&&typeof text==='string'&&text.trim().length>0&&
      Buffer.byteLength(text)<=2*1024*1024&&digestText(text)===sha256,'Invalid or unreviewed reference change.');
    checkPrivate(text);
    need(releasedText(path,text)===text,'The shared source is outside the approved projection.');
    if(sha256===originalSha256)need(Buffer.byteLength(text)===bytes && gitBlobHash(Buffer.from(text))===gitBlob,
      'Original document no longer matches its Git blob.');
    else need(gitBlobHash(Buffer.from(text))!==gitBlob && !/^(rulesets|world\/setting-rules)\//.test(path),
      'Edited rules must be verified directly.');
    files.set(path,{path,gitBlob,bytes});
    editions[path]={version:1,sha256,originalSha256};
    changed.add(path);
  }
  const entries=Array.from(files.values(),e=>({mode:'100644',type:'blob',path:e.path,sha:e.gitBlob,size:e.bytes}));
  const {indexSha256:unused,...index}=makeWorldIndex({commit:patch.commit,tree:patch.tree,entries});
  need(index.entries.length===files.size,'The delta contains unsupported ownership paths.');
  index.editions=editions;
  const guidance=patch.guidance?makeScopedGuidance(patch.guidance):null;
  if(guidance){
    need(guidance.commit===index.commit && guidance.tree===index.tree,'Instruction source revision mismatch.');
    for(const row of guidance.sources)checkPrivate(row.text);
  }
  if(patch.atlas){
    const pin=patch.atlas;
    only(pin,['repository','commit','tree','manifestSha256','manifestGitBlob','catalogueSha256','policyVersion']);
    need(pin.repository===index.repository && pin.commit===index.commit && pin.tree===index.tree &&
      hex64.test(pin.catalogueSha256) && hex64.test(pin.manifestSha256) && hex40.test(pin.manifestGitBlob) &&
      pin.policyVersion===1,'Atlas does not match the reviewed revision.');
  }
  return {index:{...index,indexSha256:digestText(JSON.stringify(index))},guidance};
}
