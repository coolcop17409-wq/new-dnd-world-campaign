import { createHash, randomUUID } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createCampaignDomains, projectCampaignDomains, reconcileSchemes, parseCSV, gpToCopper } from './campaign-domains.mjs';
import {indexOrders,orderPath,attachCivicCalendar,economyPolicy} from './estate-orders.mjs';
import {shopPaths} from './market-life.mjs';
import {assetPath,openOperations} from './estate-work.mjs';
import { applyHomebrewSelection, normalizeHomebrew, activeResource, effectiveRecovery } from './homebrew-rules.mjs';
import { deriveSourceContinuity, continuityCoverage } from './source-continuity.mjs';
import { copperPurse } from './purse.mjs';
import { enrichSourceActors } from './source-character.mjs';

// This module never executes archived code or writes to GitHub. Source evidence is
// immutable initialization, not a newly accepted local turn.
const FORMAT = 'solo-dnd-world-source-import';
const MAX_FILE = 12 * 1024 * 1024, MAX_TOTAL = 128 * 1024 * 1024;
const validatedArchives=new Map();
const clone = value => structuredClone(value);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hex = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const nn = value => Number.isSafeInteger(value) && value >= 0;
const text = value => typeof value === 'string' && value.trim().length > 0;
const fail = message => { throw Object.assign(new Error(message), {code:'SOURCE_IMPORT_INVALID'}); };
const need = (value, message) => { if (!value) fail(message); };
const pathOK = path => text(path) && path.length < 600 && !path.startsWith('/') && !path.includes('\\') && !path.split('/').some(p=>!p||['.','..','__proto__','constructor','prototype'].includes(p));
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
  return value;
}
const json = value => JSON.stringify(canonical(value));
function boundedData(value,depth=0,counter={n:0}) {
  need(depth<60&&++counter.n<800000,'Source manifest exceeds its structural limits.');
  if(value&&typeof value==='object')for(const [key,child]of Object.entries(value)){need(!['__proto__','prototype','constructor'].includes(key),'Unsafe source manifest property.');boundedData(child,depth+1,counter);}
}
export const sourceDigest = value => sha(json(value));
export function gitObjectHash(bytes, type='blob') { return createHash('sha1').update(`${type} ${bytes.length}\0`).update(bytes).digest('hex'); }
const crcTable=Array.from({length:256},(_,value)=>{for(let n=0;n<8;n++)value=(value&1)?0xedb88320^(value>>>1):value>>>1;return value>>>0;});
function pngCRC(bytes){let crc=0xffffffff;for(const byte of bytes)crc=crcTable[(crc^byte)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
export function approvedWorldMap(bytes,{sourceFileId,uploadedName}={}){
  need(Buffer.isBuffer(bytes)&&bytes.length>24&&bytes.length<=10*1024*1024&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.subarray(12,16).toString()==='IHDR','Approved map must be a bounded PNG raster.');
  const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
  need(width>0&&height>0&&width<=12000&&height<=12000&&width*height<=50000000,'Approved map dimensions exceed the limit.');
  let offset=8,hasPixels=false,ended=false;
  while(offset<bytes.length){
    need(offset+12<=bytes.length,'Truncated PNG raster.');const length=bytes.readUInt32BE(offset),end=offset+12+length;
    need(end<=bytes.length,'Truncated PNG chunk.');const kind=bytes.subarray(offset+4,offset+8).toString('ascii');
    need(/^[A-Za-z]{4}$/.test(kind)&&pngCRC(bytes.subarray(offset+4,end-4))===bytes.readUInt32BE(end-4),'Invalid PNG chunk checksum.');
    if(offset===8)need(kind==='IHDR'&&length===13,'Invalid PNG header.');else need(kind!=='IHDR','Repeated PNG header.');
    if(kind==='IDAT'&&length>0)hasPixels=true;
    if(kind==='IEND'){need(length===0&&end===bytes.length,'Invalid PNG end marker.');ended=true;}
    offset=end;
  }
  need(hasPixels&&ended,'PNG raster is missing its image data.');
  need(/^file_[A-Za-z0-9_]+$/.test(sourceFileId||'')&&text(uploadedName),'Approved map attachment provenance is required.');
  return {id:'approved-world-map',kind:'world-map',name:'Approved world map',mediaType:'image/png',size:bytes.length,width,height,sha256:sha(bytes),bytes:bytes.toString('base64'),provenance:{kind:'owner-approved-attachment',sourceFileId,uploadedName}};
}

export function encodeSourceFile(path, bytes, gitBlob=gitObjectHash(bytes)) {
  need(pathOK(path) && Buffer.isBuffer(bytes) && bytes.length <= MAX_FILE, 'Invalid source file.');
  need(gitObjectHash(bytes) === gitBlob, `Source blob differs: ${path}`);
  return {path,gitBlob,sha256:sha(bytes),encoding:'gzip+base64',size:bytes.length,bytes:gzipSync(bytes,{level:9,mtime:0}).toString('base64')};
}
export function sourceBytes(archive, path) {
  const file=archive.files.find(f=>f.path===path);
  need(file, `Required source is absent: ${path}`);
  need(['base64','gzip+base64'].includes(file.encoding) && typeof file.bytes==='string' && file.bytes.length <= MAX_FILE*2, `Unsupported source encoding: ${path}`);
  need(file.bytes.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(file.bytes), `Invalid source bytes: ${path}`);
  let bytes;
  try { bytes=Buffer.from(file.bytes,'base64');if(file.encoding==='gzip+base64')bytes=gunzipSync(bytes,{maxOutputLength:MAX_FILE}); } catch { fail(`Unreadable source bytes: ${path}`); }
  need(bytes.length===file.size && bytes.length<=MAX_FILE && sha(bytes)===file.sha256 && gitObjectHash(bytes)===file.gitBlob, `Source checksum differs: ${path}`);
  return bytes;
}
export function sourceText(archive,path) {
  const bytes=sourceBytes(archive,path), value=bytes.toString('utf8');
  need(Buffer.from(value,'utf8').equals(bytes), `Source is not exact UTF-8: ${path}`);
  return value;
}
export function sourceJSON(archive,path) { try { return JSON.parse(sourceText(archive,path)); } catch(error) { fail(`Invalid source JSON ${path}: ${error.message}`); } }
export function sourceOriginalBytes(archive,path,gitBlob){
  const current=archive.files.find(file=>file.path===path&&file.gitBlob===gitBlob);
  if(current)return sourceBytes(archive,path);
  const original=(archive.baselineFiles||[]).find(file=>file.path===path&&file.gitBlob===gitBlob);
  need(original,`Pinned historical source bytes are unavailable: ${path}`);return sourceBytes({files:[original]},path);
}
export function sourceReference(archive,path) {
  const file=archive.files.find(f=>f.path===path);need(file,`Required source is absent: ${path}`);
  return {repository:archive.source.repository,commit:archive.source.commit,path,gitBlob:file.gitBlob,sha256:file.sha256};
}

// Verify the full Git tree independently, including entries whose bytes are not
// relevant to this campaign. A checksum proves integrity, not publisher trust.
export function treeHash(entries) {
  const root=new Map();
  for(const entry of entries){
    need(pathOK(entry.path)&&hex(entry.gitBlob)&&['100644','100755','120000'].includes(entry.mode),'Invalid Git tree entry.');
    const parts=entry.path.split('/');let node=root;
    for(const part of parts.slice(0,-1)){if(!node.has(part))node.set(part,new Map());need(node.get(part) instanceof Map,'Git tree path collision.');node=node.get(part);}
    need(!node.has(parts.at(-1)),'Repeated Git tree path.');node.set(parts.at(-1),entry);
  }
  function walk(node){
    const rows=[...node].map(([name,value])=>({name,mode:value instanceof Map?'40000':value.mode,hash:value instanceof Map?walk(value):value.gitBlob,sort:Buffer.from(name+(value instanceof Map?'/':''))}));
    rows.sort((a,b)=>Buffer.compare(a.sort,b.sort));
    const bytes=Buffer.concat(rows.flatMap(r=>[Buffer.from(`${r.mode} ${r.name}\0`),Buffer.from(r.hash,'hex')]));
    return gitObjectHash(bytes,'tree');
  }
  return walk(root);
}

function archiveDigest(archive){ const {manifestSha256,...body}=archive;return sourceDigest(body); }
export function sealSourceArchive(body) {
  const archive={format:FORMAT,version:1,...body};archive.manifestSha256=archiveDigest(archive);validateSourceArchive(archive);return archive;
}
// Freshly inflated JSON only. A turn and a player view each own their
// snapshot. Mark it only after freezing every descendant and validating the
// entire manifest. Never trust a caller's shallow freeze or a digest alone.
const sealedSnapshots=new WeakSet();
export function sealSourceSnapshot(state){
  const archive=state.sourceImport?.archive;
  if(archive&&!sealedSnapshots.has(archive)){
    const freeze=value=>{
      if(value&&typeof value==='object'){
        for(const child of Object.values(value))freeze(child);
        Object.freeze(value);
      }
    };
    freeze(archive);
    validateSourceArchive(archive);
    sealedSnapshots.add(archive);
  }
  return state;
}
export function validateSourceArchive(archive,{expectedRepository,expectedCommit}={}) {
  need(archive?.format===FORMAT&&archive.version===1,'Unsupported source campaign archive.');
  need(Array.isArray(archive.files)&&archive.files.length<=10000&&Array.isArray(archive.treeEntries)&&archive.treeEntries.length<=30000,'Source inventory exceeds its limit.');
  if(sealedSnapshots.has(archive)&&validatedArchives.has(archive.manifestSha256)){
    need(!expectedRepository||archive.source.repository===expectedRepository,'Source repository differs from the reviewed repository.');
    need(!expectedCommit||archive.source.commit===expectedCommit,'Source commit differs from the reviewed commit.');
    return clone(validatedArchives.get(archive.manifestSha256));
  }
  boundedData(archive);
  need(!archive.approvedAssets||Array.isArray(archive.approvedAssets)&&archive.approvedAssets.length<=5,'Invalid approved asset inventory.');
  for(const asset of archive.approvedAssets||[]){
    need(asset?.kind==='world-map'&&asset.mediaType==='image/png'&&typeof asset.bytes==='string'&&asset.bytes.length<=14*1024*1024,'Only bounded approved raster maps are supported.');
    const bytes=Buffer.from(asset.bytes,'base64'),checked=approvedWorldMap(bytes,asset.provenance);
    need(json(asset)===json(checked),'Approved raster bytes or source metadata changed.');
  }
  need(archive.manifestSha256===archiveDigest(archive),'Source archive manifest changed.');
  const s=archive.source;
  need(s&&/^[\w.-]+\/[\w.-]+$/.test(s.repository)&&text(s.campaignId)&&hex(s.commit)&&hex(s.tree),'Source identity is incomplete.');
  need(!expectedRepository||s.repository===expectedRepository,'Source repository differs from the reviewed repository.');
  need(!expectedCommit||s.commit===expectedCommit,'Source commit differs from the reviewed commit.');
  // Recompute the complete manifest digest before consulting this bounded cache.
  // Mutation or an import with different bytes therefore cannot reuse validation.
  if(validatedArchives.has(archive.manifestSha256))return clone(validatedArchives.get(archive.manifestSha256));
  need([s.profilePath,s.activationPath,s.headPath].every(pathOK),'Unsafe source routing.');
  need(Array.isArray(archive.treeEntries)&&archive.treeEntries.length<=30000&&treeHash(archive.treeEntries)===s.tree,'Source Git tree does not match.');
  const commit=Buffer.from(archive.commitObject||'','base64');
  need(commit.length<=100000&&gitObjectHash(commit,'commit')===s.commit&&commit.toString('utf8').startsWith(`tree ${s.tree}\n`),'Source commit object does not bind the tree.');
  need(Array.isArray(archive.files)&&archive.files.length>0&&archive.files.length<=10000,'Invalid source inventory.');
  const paths=new Set(), tree=new Map(archive.treeEntries.map(e=>[e.path,e]));let total=0;
  for(const file of archive.files){
    need(pathOK(file.path)&&!paths.has(file.path),'Duplicate or unsafe source path.');paths.add(file.path);
    need(tree.get(file.path)?.gitBlob===file.gitBlob&&tree.get(file.path)?.mode!=='120000','Source bytes do not belong to the exact tree.');
    total+=sourceBytes(archive,file.path).length;need(total<=MAX_TOTAL,'Source archive is too large.');
  }
  const profile=sourceJSON(archive,s.profilePath),activation=sourceJSON(archive,s.activationPath),head=sourceJSON(archive,s.headPath);
  need(profile.campaign_id===s.campaignId&&head.campaign_id===s.campaignId&&profile.repository===s.repository,'Campaign identity mismatch.');
  need(activation.mode==='active'&&head.mode==='active'&&activation.entrypoint===s.headPath&&activation.profile_path===s.profilePath,'Unsupported campaign activation.');
  need(tree.get(s.profilePath)?.gitBlob===activation.profile_blob,'Campaign profile does not match activation.');
  const historyPath=`${profile.live_root}/history-index.json`, history=sourceJSON(archive,historyPath);
  need(tree.get(historyPath)?.gitBlob===activation.history_blob,'Historical guard differs from activation.');
  need(head.schema_version===2&&nn(head.revision)&&text(head.checkpoint)&&head.baseline_checkpoint===activation.baseline_checkpoint,'Unsupported live head.');
  need(head.state&&head.state.clock&&nn(head.state.clock.day)&&head.state.clock.day>=1&&nn(head.state.clock.minute)&&head.state.clock.minute<1440,'Invalid source clock.');
  need(!archive.baselineFiles||Array.isArray(archive.baselineFiles)&&archive.baselineFiles.length<=1000,'Invalid historical source inventory.');
  const historicalPaths=new Set();
  for(const file of archive.baselineFiles||[]){need(pathOK(file.path)&&!historicalPaths.has(file.path)&&head.baseline_sources?.[file.path]===file.gitBlob,'Historical source pin differs from accepted head.');historicalPaths.add(file.path);total+=sourceBytes({files:[file]},file.path).length;need(total<=MAX_TOTAL,'Historical source inventory is too large.');}
  for(const [path,pin]of Object.entries(head.baseline_sources||{}))need(paths.has(path)&&((archive.files.find(f=>f.path===path)?.gitBlob===pin)||historicalPaths.has(path)),`Pinned historical owner bytes are missing: ${path}`);
  for(const entry of archive.treeEntries.filter(e=>(profile.owner_prefixes||[]).some(prefix=>e.path.startsWith(prefix))))need(paths.has(entry.path),`An owning campaign source is missing: ${entry.path}`);
  need(head.state.actors&&head.state.positions&&head.state.scene&&head.state.rest&&head.state.domain_facts&&head.state.schemes,'Incomplete source state.');
  need(Array.isArray(profile.required_actor_ids)&&profile.required_actor_ids.every(id=>head.state.actors[id])&&Array.isArray(profile.context_paths)&&Array.isArray(profile.scheme_paths)&&Array.isArray(profile.effective_rule_sources),'A tracked actor or owning source route is missing.');
  need(Array.isArray(profile.player_view_actor_ids)&&profile.player_view_actor_ids.includes(profile.player_id)&&profile.player_view_actor_ids.every(id=>profile.required_actor_ids.includes(id)),'Player-view boundary is missing.');
  for(const [id,a] of Object.entries(head.state.actors)){
    need(text(a.name)&&['player','dm'].includes(a.controller)&&a.resources,`Invalid actor: ${id}`);
    need(a.hp===null||a.hp&&nn(a.hp.current)&&nn(a.hp.max)&&a.hp.max>0&&a.hp.current<=a.hp.max,`Invalid HP: ${id}`);
    need(Object.values(a.resources).every(p=>nn(p.current)&&nn(p.max)&&p.current<=p.max),`Invalid resource: ${id}`);
  }
  for(const [id,p]of Object.entries(head.state.positions))need(head.state.actors[id]&&p&&Number.isSafeInteger(p.x)&&Number.isSafeInteger(p.y)&&(!Object.hasOwn(p,'z')||Number.isSafeInteger(p.z)),`Invalid tactical position: ${id}`);
  need(Array.isArray(head.state.scene.present)&&head.state.scene.present.every(id=>head.state.actors[id])&&text(head.state.scene.pending),'Exact source scene is incomplete.');
  if(head.state.combat!==null)need(head.state.combat&&typeof head.state.combat==='object'&&!Array.isArray(head.state.combat),'Invalid source combat.');
  const originals=Object.fromEntries(archive.treeEntries.filter(e=>e.path.startsWith(profile.recovery_root+'/')&&e.path.endsWith('.json')).map(e=>[e.path,e.gitBlob]));
  need(Object.keys(originals).every(path=>paths.has(path)),'An immutable original is missing.');
  need(Object.keys(originals).length===head.recovery.count&&sourceDigest(originals)===head.recovery.sha256,'Immutable recovery inventory mismatch.');
  need(history.recovery.count+head.revision===head.recovery.count&&history.checkpoint===head.baseline_checkpoint,'Historical guard and current head disagree.');
  need(paths.has(head.baseline_original)&&Array.isArray(head.turns)&&head.turns.length===head.revision,'Incomplete accepted history.');
  let checkpoint=head.baseline_checkpoint;const requests=new Set();
  for(const turn of head.turns){need(turn.source_checkpoint===checkpoint&&!requests.has(turn.request_id)&&paths.has(turn.path)&&tree.get(turn.path)?.gitBlob===turn.blob,'Accepted original chain is broken.');requests.add(turn.request_id);checkpoint=turn.destination_checkpoint;}
  need(checkpoint===head.checkpoint,'Accepted head checkpoint differs from original chain.');
  const verification=archive.verification;
  need(verification?.method==='activation-pinned-openHot'&&verification.connectorBlob===activation.connector_bundle_blob&&verification.packet?.ref===s.commit&&verification.packet.head_blob===tree.get(s.headPath)?.gitBlob,'Read-only runtime receipt is missing or mismatched.');
  if(verification.connectorSource)need(verification.connectorSource.gitBlob===activation.connector_bundle_blob&&sourceBytes({files:[verification.connectorSource]},verification.connectorSource.path).length>0,'Activation-pinned writer source differs.');
  const {schemes,...hotState}=head.state;
  need(json(verification.packet.state)===json(hotState)&&verification.packet.checkpoint===head.checkpoint&&verification.packet.revision===head.revision,'Verified playable packet differs from source.');
  const selection=sourceJSON(archive,profile.ruleset_path);
  need(selection.id===profile.ruleset_id&&selection.campaign_id===s.campaignId,'Selected ruleset identity differs.');
  for(const path of [selection.base,selection.setting,...selection.modules,...(selection.character_overrides?[selection.character_overrides]:[]),...(profile.effective_rule_sources||[])])need(paths.has(path),`Selected rule source is missing: ${path}`);
  const knowledge=sourceJSON(archive,profile.discovery_path);
  need(knowledge.campaign_id===s.campaignId&&Array.isArray(knowledge.discoveries)&&tree.get(profile.discovery_path)?.gitBlob===activation.discovery_seed_blob,'Known atlas seed differs from activation.');
  if(archive.playerScene){
    const p=archive.playerScene;need(p.headBlob===tree.get(s.headPath)?.gitBlob&&text(p.description)&&text(p.pendingDecision)&&Array.isArray(p.visibleActorIds)&&p.visibleActorIds.every(id=>head.state.scene.present.includes(id))&&text(p.reviewBasis),'Player scene requires exact source-bound disclosure review.');
  }
  const continuity=deriveSourceContinuity({head,profile,knowledge,headPath:s.headPath,has:path=>paths.has(path),
    readText:path=>sourceText(archive,path),reference:path=>sourceReference(archive,path)});
  const domains=importedDomains(archive,head,profile);
  const status=continuityCoverage({head,profile,continuity,domains,reviewed:!!archive.playerScene});
  const result={profile,activation,head,selection,knowledge,continuity,status,schemeCoverage:domains.schemeCoverage,sourceBytes:total,originalCount:Object.keys(originals).length};
  validatedArchives.set(archive.manifestSha256,clone(result));
  if(validatedArchives.size>4)validatedArchives.delete(validatedArchives.keys().next().value);
  return result;
}

function importedDomains(archive,head,profile) {
  return createCampaignDomains({source:archive.source,head,profile,readText:path=>sourceText(archive,path),sourceReference:path=>sourceReference(archive,path)});
}

// Existing saves retain their original archive, liveState and accepted local
// receipts. Only a new request can adopt additional private review records.
export function projectImportedPlans(state,includeOrders=false,includeWork=false) {
  if(includeOrders){
    const d=state.campaignDomains;
    const archive=state.sourceImport?.archive;
    const missing=archive&&d?[shopPaths.rules,shopPaths.templates,economyPolicy,...(includeWork?[assetPath]:[])].filter(p=>!d.sourceRefs[p]&&archive.files.some(f=>f.path===p)):[];
    const refreshWork=includeWork&&d&&!d.operatingVersion&&['Miregate','Reedbed','Western Customs Tower','Silverward Crossing'].some(k=>d.estates[k]);
    if(d&&archive&&(refreshWork||missing.length||!d.orderCoverage&&Object.values(d.estates).some(a=>a.coverage?.open_order_ids?.length))){
      validateSourceArchive(archive);
      const updated=clone(d);
      let roster;
      if(d.sourceRefs[orderPath]?.gitBlob&&d.sourceRefs[orderPath].gitBlob===archive.files.find(f=>f.path===orderPath)?.gitBlob)
        roster=parseCSV(sourceText(archive,orderPath));
      if(!d.orderCoverage)indexOrders(updated,roster,gpToCopper);
      for(const path of missing)updated.sourceRefs[path]=sourceReference(archive,path);
      if(missing.includes(economyPolicy))attachCivicCalendar(updated,sourceText(archive,economyPolicy));
      if(refreshWork){
        const pinned=path=>updated.sourceRefs[path]?.gitBlob&&updated.sourceRefs[path].gitBlob===archive.files.find(f=>f.path===path)?.gitBlob;
        openOperations(updated,roster,pinned(assetPath)?parseCSV(sourceText(archive,assetPath)):null,
          pinned(economyPolicy)?sourceText(archive,economyPolicy):null,gpToCopper);
      }
      state={...state,campaignDomains:updated};
    }
  }
  const d=state.campaignDomains;
  if (!state.sourceImport || !d || d.schemeCoverage) return state;
  const archive=state.sourceImport.archive;
  const {head,profile}=validateSourceArchive(archive);
  if (!profile.scheme_paths.length && !Object.keys(head.state.schemes).length) return state;
  const result=reconcileSchemes({head,profile,readText:path=>sourceText(archive,path),
    sourceReference:path=>sourceReference(archive,path)});
  const conflict=reason=>({...state,campaignDomains:{...d,schemeCoverage:{...result.coverage,status:'partial',reason},
    gaps:[...d.gaps,{domain:'schemes',reason}]}});
  if (result.coverage.status!=='verified') return conflict(result.coverage.reason);
  const schemes={...result.schemes};
  for (const [path,ref] of Object.entries(result.refs)) {
    if (d.sourceRefs[path] && d.sourceRefs[path].gitBlob!==ref.gitBlob) return conflict('Local plan source differs from archive');
  }
  const cursors=new Map(Object.entries(schemes).map(([id,row])=>[id,[row.last_review,row.next_check]]));
  const receipts=Object.values(d.receipts).sort((a,b)=>a.revision-b.revision);
  for (const {original:tx} of receipts) {
    for (const [i,op] of tx.operations.entries()) {
      if (op.type!=='scheme_review') continue;
      const prior=cursors.get(op.schemeId);
      if (!prior || prior[0]!==op.previous || prior[1]==='closed' || !Object.hasOwn(d.schemes,op.schemeId))
        return conflict('Local plan reviews diverge from the archive');
      cursors.set(op.schemeId,[tx.id+'/'+(i+1),op.nextCheck]);
    }
  }
  for (const [id,row] of Object.entries(d.schemes)) {
    const cursor=cursors.get(id);
    if (!cursor || row.scheme_id!==id || row.last_review!==cursor[0] || row.next_check!==cursor[1] ||
      row.actor_id!==schemes[id].actor_id || row.owner_path!==schemes[id].owner_path)
      return conflict('Local plan position cannot be verified');
    schemes[id]=row;
  }
  return {...state,campaignDomains:{...d,schemes,schemeCoverage:result.coverage,
    sourceRefs:{...d.sourceRefs,...result.refs}}};
}

const resourceIds={'Hit Dice':'hitDice','Action Surge':'actionSurge','Second Wind':'secondWind','Psi Recovery':'psiRecovery','Psionic Energy Dice':'psionicEnergyDice','Superiority Dice':'superiorityDice','Knowledge from Past Life':'knowledgeFromPastLife','Psychic Whispers free use':'psychicWhispers','Channel Divinity':'channelDivinity','Harness Divine Power':'harnessDivinePower','Rage':'rage','Shift':'shift'};
const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
// Only accept a complete affirmative declaration. Quotes, qualifications
// and later ambiguous changes fail closed. The local setting then owns it.
export function importedDice(text){
  if(typeof text!=='string')return false;
  return /^dice (?:remain |are )?delegated(?:; no wider player agency delegated by this fact)?[.;]?$/i.test(text.trim());
}

export function actorProjection(archive,head,profile,id){
  const a=head.state.actors[id], result={id,name:a.name,level:a.level??null,hp:clone(a.hp),ac:a.ac??null,speed:a.speed??null,initiative:a.initiative??null,abilities:{},skills:[],saves:[],spells:[],inventory:[],features:[],attacks:[],conditions:[],effects:[],resources:[],sourceReferences:[sourceReference(archive,archive.source.headPath)],sourceUnknowns:[],sourceStatuses:clone(a.statuses||{}),sourceController:a.controller};
  for(const field of ['conditions','effects','concentration','deathSaves']){
    const owner=Object.hasOwn(a.combat??{},field)?a.combat:a;
    if(!Object.hasOwn(owner,field)||(['conditions','effects'].includes(field)&&!Array.isArray(owner[field]))){
      if(field!=='deathSaves')result.sourceUnknowns.push(field);
    }else result[field]=clone(owner[field]);
  }
  if(!a.hp)result.sourceUnknowns.push('hp');
  if(a.speed==null)result.sourceUnknowns.push('speed');
  const sheet=`trackers/csv/${id}/${id}-character.csv`;
  if(archive.files.some(f=>f.path===sheet)){
    const body=sourceText(archive,sheet), first=body.split(/TRACKED RESOURCES/)[0];
    for(const m of first.matchAll(/^(STR|DEX|CON|INT|WIS|CHA),(\d+),(-?\d+),(Yes|No),(-?\d+)/gm)){
      result.abilities[m[1].toLowerCase()]=Number(m[2]);result.saves.push({id:m[1].toLowerCase(),name:m[1],modifier:Number(m[5]),proficient:m[4]==='Yes'});
    }
    const pb=first.match(/,PROFICIENCY,(\d+)/);if(pb)result.proficiencyBonus=Number(pb[1]);
    const classes=[...first.split(/\bAccepted\b/i)[0].matchAll(/\b(Barbarian|Bard|Cleric|Druid|Fighter|Monk|Paladin|Ranger|Rogue|Sorcerer|Warlock|Wizard|Artificer)\s*(\d+)/gi)].map(m=>({id:m[1].toLowerCase(),name:m[1],level:Number(m[2])}));
    if(classes.length&&classes.reduce((n,c)=>n+c.level,0)===a.level){result.classes=classes;result.classLevels=Object.fromEntries(classes.map(c=>[c.id,c.level]));result.class=classes.map(c=>c.name).join(' / ');}
    result.sourceReferences.push(sourceReference(archive,sheet));
  }
  const skills=`trackers/csv/${id}/${id}-skills.csv`;
  if(archive.files.some(f=>f.path===skills)){
    const body=sourceText(archive,skills);
    for(const m of body.matchAll(/^([A-Za-z ]+),(STR|DEX|CON|INT|WIS|CHA),(Yes|No),(Yes|No),(-?\d+),(-?\d+)/gm))result.skills.push({id:slug(m[1]),name:m[1],ability:m[2].toLowerCase(),proficient:m[3]==='Yes',expertise:m[4]==='Yes',modifier:Number(m[6])});
    const pp=body.match(/^Passive Perception,(\d+)/m);if(pp)result.passivePerception=Number(pp[1]);
    result.sourceReferences.push(sourceReference(archive,skills));
  }
  for(const [name,pool] of Object.entries(a.resources)){
    if(name.includes('RETIRED')||!activeResource({name}))continue;
    const slot=name.match(/^Spell Slots \((\d)/), recovery=/Short/i.test(pool.recovery)?'short':/Long/i.test(pool.recovery)?'long':null;
    result.resources.push({id:resourceIds[name]||(slot?`spellSlots${slot[1]}`:`source-${slug(name)}`),name,current:pool.current,max:pool.max,recovery,sourceRecovery:pool.recovery??null,sourceName:name});
  }
  if(id===profile.player_id||nn(a.purse_cp)){
    result.currency=nn(a.purse_cp)?copperPurse(a.purse_cp):null;
    if(!result.currency)result.sourceUnknowns.push('currency');
  }
  if(head.state.positions[id])result.position=clone(head.state.positions[id]);
  result.sourceRest=clone(head.state.rest[id]||null);
  const hd=result.resources.find(p=>p.id==='hitDice'), dice={barbarian:12,fighter:10,paladin:10,ranger:10,rogue:8,cleric:8,bard:8,druid:8,monk:8,warlock:8,artificer:8,sorcerer:6,wizard:6};
  if(hd&&result.classes?.length&&(hd.current===hd.max||result.classes.length===1))result.hitDice={current:hd.current,max:hd.max,pools:result.classes.map(c=>({classId:c.id,sides:dice[c.id],max:c.level,current:result.classes.length===1?hd.current:c.level}))};
  else if(hd)result.sourceUnknowns.push('hitDiceAllocation');
  return result;
}

function facts(head){return Object.entries(head.state.domain_facts).filter(([,f])=>f.visibility==='player_known'&&text(f.disclosure)).map(([id,f])=>({id:'source-fact-'+sha(id).slice(0,24),text:f.disclosure,certainty:'accepted',kind:f.kind}));}
function reviewParty(archive,head,profile){
  return profile.player_view_actor_ids.map(id=>{
    const a=actorProjection(archive,head,profile,id);
    const missing=[
      ...a.sourceUnknowns.map(field=>({hp:'HP',hitDiceAllocation:'hit dice by class'}[field]??field)),
      ...(!a.resources.length?['resource pools']:[]),
      ...(!a.sourceRest?['rest progress']:[]),
      ...(a.ac==null?['AC']:[]),
      ...(a.level==null?['level']:[]),
      ...(head.state.scene.present.includes(id)&&!a.position?['position']:[])
    ];
    return {id,name:a.name,level:a.level,hp:a.hp,ac:a.ac,missing,
      resources:a.resources.map(({name,current,max})=>({name,current,max})),
      rest:a.sourceRest?{progress:a.sourceRest.progress,limit:profile.rest_progress_limit}:null};
  });
}
function coverage(archive,parsed){
  const {profile}=parsed,paths=new Set(archive.files.map(f=>f.path));
  const domains=[['scene','Current packet, pending decision and recorded positions and counters preserved.',[archive.source.headPath]],['rules','Selected rules and character exceptions retained with original source pins.',[profile.ruleset_path,...profile.effective_rule_sources]],['companions','Sheets, relationship and knowledge owners retained; private records stay private.',profile.context_paths],['inventory-history','Owning inventory, quests and all immutable accepted originals retained.',[profile.owner_checkpoint,...profile.context_paths]],['economy-schemes','Owner ledgers and independent scheme state retained; import advances no time.',profile.scheme_paths],['atlas-artwork','Only explicitly known atlas entries project to the player; external artwork stays referenced.',[profile.discovery_path]]];
  return domains.map(([domain,detail,required])=>({domain,status:required.every(p=>paths.has(p))?'preserved':'incomplete',detail}));
}
export function previewSourceImport(archive){
  const parsed=validateSourceArchive(archive),{head,profile,selection,continuity}=parsed;
  const warnings=[{code:'LOCAL_FORK',message:'This creates an independent local campaign. It does not change the source campaign or its GitHub writer.'},{code:'SOURCE_BACKED_DOMAINS',message:'Detailed owning records and originals are preserved. Only verified typed mechanics are automated.'},{code:'EXTERNAL_ART',message:'External artwork links are preserved; unavailable assets are not generated or substituted.'}];
  const blockers=[];
  if(parsed.schemeCoverage.status==='partial') warnings.push({code:'SCHEME_COVERAGE',message:'Plan records are incomplete or conflict with accepted reviews. Check the source before advancing time.'});
  else if(parsed.schemeCoverage.changed.length) warnings.push({code:'SCHEME_REFRESH',message:'The plan tables changed since the saved packet. The local schedule includes the reconciled records.'});
  if(!archive.playerScene)blockers.push({code:'PLAYER_SCENE_REVIEW',message:'The raw scene includes DM information. A source-bound player scene projection is required before local play.'});
  return {schemaVersion:1,archiveDigest:archive.manifestSha256,campaignId:archive.source.campaignId,campaignName:head.state.actors[profile.player_id].name,repository:archive.source.repository,sourceCommit:archive.source.commit,sourceRevision:head.revision,checkpoint:head.checkpoint,clock:clone(head.state.clock),location:head.state.scene.location,pauseText:archive.playerScene?.pendingDecision||'Exact pending decision preserved in the private source packet.',party:reviewParty(archive,head,profile),counts:{sources:archive.files.length,originals:parsed.originalCount,knownLocations:continuity.locations.length,approvedAssets:(archive.approvedAssets||[]).length},rules:{edition:'2014',id:selection.id,modules:selection.modules.map(p=>p.split('/').at(-2))},coverage:coverage(archive,parsed),continuity:parsed.status,blockers,warnings,capabilities:['source-backed-inspection','exact-party-counters','known-skill-checks','explicit-homebrew-resources','causal-domain-receipts'],unresolved:['Unmapped mechanics require source adjudication; no replacement stats are assumed.','External asset references without attached approved bytes remain unavailable offline.'],canImport:true,canPlay:blockers.length===0};
}

export function prepareSourceImport(archive,{localId=randomUUID(),name,reviewedDigest}={}){
  const {head,profile,selection,continuity}=validateSourceArchive(archive),preview=previewSourceImport(archive);
  need(!reviewedDigest||reviewedDigest===archive.manifestSha256,'The source changed after review.');
  need(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,179}$/.test(localId),'Invalid local campaign identity.');
  const all=Object.keys(head.state.actors).map(id=>actorProjection(archive,head,profile,id)), character=all.find(a=>a.id===profile.player_id), party=profile.required_actor_ids.filter(id=>id!==profile.player_id).map(id=>all.find(a=>a.id===id));
  const visible=new Set(archive.playerScene?.visibleActorIds||profile.player_view_actor_ids);
  const scene={id:head.state.scene.id,name:head.state.scene.location,description:archive.playerScene?.description||'The exact scene is preserved privately pending player disclosure review.',markers:[...visible].filter(id=>head.state.positions[id]).map(id=>({id,...clone(head.state.positions[id]),visible:true})),approximate:false,feetPerCell:1,coordinateScale:1,mapId:null,phase:head.state.scene.phase,safeShortRest:false,safeLongRest:false};
  if(continuity.locationId)scene.locationId=continuity.locationId;
  for(const actor of all)if(!profile.required_actor_ids.includes(actor.id)&&head.state.scene.present.includes(actor.id))actor.locationId=scene.locationId||scene.id;
  const state={schemaVersion:1,id:localId,lineageId:randomUUID(),name:(name||`${character.name} — local campaign`).trim(),revision:0,rules:{edition:'2014',id:selection.id,name:selection.id},clock:clone(head.state.clock),character,party,scene,combat:clone(head.state.combat),pendingDecision:archive.playerScene?.pendingDecision||'Player scene disclosure review is required.',authority:{delegateDice:importedDice(head.state.context?.delegation)},known:{locations:continuity.locations,actors:all.filter(a=>visible.has(a.id)&&!profile.required_actor_ids.includes(a.id)).map(a=>({id:a.id,name:a.name})),facts:facts(head),quests:continuity.quests},world:{actors:all.filter(a=>!profile.required_actor_ids.includes(a.id)),schemes:[],encounters:[],events:[],lastLongRest:null},liveState:clone(head.state),sourceImport:{schemaVersion:1,archive:clone(archive),archiveDigest:archive.manifestSha256,sourceRevision:head.revision,checkpoint:head.checkpoint,mode:'independent-local',writer:'local-sqlite',readiness:{canPlay:preview.canPlay,blockers:preview.blockers},localAcceptedTurns:0},initialization:{kind:'verified_source_import',sourceCampaignId:archive.source.campaignId,sourceCommit:archive.source.commit,sourceRevision:head.revision,sourceCheckpoint:head.checkpoint,archiveDigest:archive.manifestSha256,acceptedEvents:0}};
  const overrides=selection.character_overrides?sourceJSON(archive,selection.character_overrides).characters:{};
  for(const actor of all){
    const o=overrides[actor.id]||{},r=head.state.rest[actor.id];
    actor.homebrew={rebornShortRest:o.reborn_short_rest===true,preShortRest:{psiRecovery:o.pre_short_rest?.psi_recovery===true,secondWind:o.pre_short_rest?.second_wind===true},...(r?{rest:{units:r.progress,lastOvernightDay:head.state.clock.day,countedOvernightIds:[],context:'wilderness',sourceLastFullDay:r.last_full_day}}:{})};
    actor.sourceCharacterExceptions=clone(o);
    delete actor.sourceCharacterExceptions.martial_enrolled;
  }
  state.campaignDomains=importedDomains(archive,head,profile);
  const {sourceRefs,knowledge,...details}=continuity.dm;
  Object.assign(state.campaignDomains.sourceRefs,sourceRefs);
  Object.assign(state.campaignDomains.knowledge,knowledge);
  state.campaignDomains.continuity=details;
  const modules=new Set(selection.modules.map(p=>p.split('/').at(-2)));
  Object.assign(state,applyHomebrewSelection(state,{preset:'custom',weightedRests:modules.has('weighted-resting'),revival:modules.has('revival'),dawnToLongRest:modules.has('item-recharge'),speciesLongToShortRest:true}));
  state.initialization.prospectiveRuleSelection={speciesLongToShortRest:true,basis:'Owner requested species features that recover on Long Rest to recover on Short Rest; applies only to subsequent local rests. Existing counters and source evidence unchanged.'};
  if(profile.campaign_id==='valenthia'&&modules.has('martial-points')){
    state.initialization.prospectiveRuleSelection.martialPoints=false;
    state.initialization.prospectiveRuleSelection.basis+=' Owner retired Martial Points for local Valenthia play. Preserve historical evidence and separate Superiority Dice.';
  }
  if(profile.campaign_id==='valenthia')Object.assign(state,enrichSourceActors({state,head,profile,readText:path=>sourceText(archive,path),sourceReference:path=>sourceReference(archive,path)}));
  need(text(state.name)&&state.name.length<=200,'Invalid campaign name.');return state;
}
export function validateSourceState(state){
  need(state?.schemaVersion===1&&state.sourceImport?.schemaVersion===1&&state.sourceImport.mode==='independent-local'&&state.sourceImport.writer==='local-sqlite','Unsupported imported campaign state.');
  need(nn(state.revision)&&text(state.id)&&state.rules?.edition==='2014','Invalid local source campaign identity.');
  need(state.sourceImport.archiveDigest===state.sourceImport.archive.manifestSha256,'Source origin identity changed.');
  const {head,profile}=validateSourceArchive(state.sourceImport.archive);
  need(json(state.liveState)===json(head.state),'The immutable imported playable baseline changed.');
  need(state.character?.id===profile.player_id&&Array.isArray(state.party)&&Array.isArray(state.world?.actors),'Local source actor identities are incomplete.');
  const actors=[state.character,...state.party,...state.world.actors],ids=new Set();
  for(const actor of actors){need(text(actor.id)&&!ids.has(actor.id)&&text(actor.name),'Repeated or invalid local actor identity.');ids.add(actor.id);need(actor.hp===null||actor.hp&&nn(actor.hp.current)&&nn(actor.hp.max)&&actor.hp.max>0&&actor.hp.current<=actor.hp.max,'Invalid local source actor HP.');need(Array.isArray(actor.resources)&&actor.resources.every(p=>text(p.id)&&nn(p.current)&&nn(p.max)&&p.current<=p.max),'Invalid local source resource.');need(new Set(actor.resources.map(p=>p.id)).size===actor.resources.length,'Duplicate local resource identity.');}
  for(const actor of actors){
    const uninitializedLocal=actor.localFiction===true&&actor.statsComplete===false&&!head.state.actors[actor.id]&&state.world.actors.some(row=>row.id===actor.id)&&!state.combat?.order?.some(row=>row.id===actor.id);
    need(actor.hp!==null||head.state.actors[actor.id]?.hp===null||uninitializedLocal,'Known numeric HP cannot become unknown.');
    need(Array.isArray(actor.inventory)&&actor.inventory.every(item=>text(item.id)&&text(item.name)&&(nn(item.quantity)||item.quantity===null&&item.unlimited===true)),'Invalid local inventory quantity.');
    need(Array.isArray(actor.conditions)&&Array.isArray(actor.effects)&&Array.isArray(actor.skills)&&Array.isArray(actor.saves)&&Array.isArray(actor.attacks)&&Array.isArray(actor.spells),'Incomplete local source mechanics.');
    need(Object.values(actor.abilities||{}).every(n=>Number.isSafeInteger(n)&&n>=1&&n<=30),'Invalid local ability score.');
    if(actor.position)need(Number.isFinite(actor.position.x)&&Number.isFinite(actor.position.y)&&(!Object.hasOwn(actor.position,'z')||Number.isFinite(actor.position.z)),'Invalid local actor position.');
  }
  need(profile.required_actor_ids.every(id=>ids.has(id)),'A tracked companion is missing from local state.');
  need(state.scene&&text(state.scene.id)&&text(state.scene.name)&&text(state.pendingDecision)&&Array.isArray(state.scene.markers)&&state.scene.markers.every(m=>ids.has(m.id)&&Number.isFinite(m.x)&&Number.isFinite(m.y)),'Invalid local scene projection.');
  need(state.known&&['actors','locations','facts','quests'].every(key=>Array.isArray(state.known[key])),'Invalid local player knowledge.');
  need(state.known.actors.every(a=>ids.has(a.id)),'Unknown actor was granted to player knowledge.');
  need(state.sourceImport.readiness?.canPlay===Boolean(state.sourceImport.archive.playerScene),'The source disclosure readiness changed.');
  need(state.clock&&nn(state.clock.day)&&nn(state.clock.minute)&&state.clock.minute<1440&&state.clock.day*1440+state.clock.minute>=head.state.clock.day*1440+head.state.clock.minute,'Local time predates the imported source.');
  need(state.initialization?.archiveDigest===state.sourceImport.archiveDigest&&state.initialization?.acceptedEvents===0,'Source import cannot invent accepted turns.');
  return state;
}
export function sourceCampaignView(state,{transcript=[],pending=[],notes=[],preferences={},actions=[],journal=[]}={}){
  validateSourceState(state);const archive=state.sourceImport.archive,preview=previewSourceImport(archive);
  const pick=(row,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,clone(row[k])]));
  const publicActor=a=>{
    const out=pick(a,['id','name','level','class','classes','classLevels','ancestry','background','speciesId','species','subspecies','size','senses','speeds','traits','feats','proficiencies','expertise','languages','toolProficiencies','spellcasting','spellcastingAbility','spellAttackModifier','spellSaveDC','passivePerception','attackCount','armorProficiencies','weaponProficiencies','hitDice','deathSaves','hp','ac','speed','initiative','abilities','skills','saves','spells','inventory','features','attacks','conditions','effects','proficiencyBonus','currency','sourceUnknowns','sourceReferences']);
    for(const key of ['conditions','effects']){
      out[key]=out[key].filter(row=>row?.private!==true&&row?.visible!==false&&
        (!row?.visibility||['player_known','public'].includes(row.visibility)))
        .map(row=>typeof row==='string'?row:pick(row||{},['id','kind','name','level','label','duration','expires','remaining','rounds','expiresAt']));
    }
    out.resources=a.resources.filter(activeResource).map(pool=>({...pick(pool,['id','name','current','max','recovery','sourceRecovery','origin']),effectiveRecovery:effectiveRecovery(pool,state.rules.homebrew)}));
    if(a.homebrew){out.homebrew=pick(a.homebrew,['rebornShortRest','preShortRest']);if(a.homebrew.rest)out.homebrew.rest=pick(a.homebrew.rest,['units','lastOvernightDay','context']);if(a.homebrew.revival)out.homebrew.revival=pick(a.homebrew.revival,['dc','requiresWish']);}
    // Companion source descriptions can contain personal knowledge and private
    // correspondence. Their item contents are not inferred from party membership.
    if(a.id!==state.character.id)out.inventory=a.inventory.map(item=>pick(item,['id','name','quantity','equipped','identified','automation','sourceReferences']));
    return out;
  };
  const known={actors:state.known.actors.map(a=>pick(a,['id','name','description'])),locations:state.known.locations.map(l=>pick(l,['id','name','region','description','kind','parentId','mapId'])),facts:state.known.facts.map(f=>pick(f,['id','text','certainty','speakerId','speakerName'])),quests:state.known.quests.map(q=>pick(q,['id','title','description','status','terms','rewards']))};
  const playerIds=new Set(preview.party.map(actor=>actor.id));
  const shownParty=state.party.filter(actor=>playerIds.has(actor.id)||known.actors.some(row=>row.id===actor.id));
  const disclosed=new Map([...known.actors,...shownParty,state.character].map(a=>[a.id,a.name]));
  const scene={...pick(state.scene,['id','name','description','locationId','mapId','approximate','feetPerCell','coordinateScale','gridSize','phase']),markers:state.scene.markers.filter(m=>m.visible!==false&&disclosed.has(m.id)).map(m=>({...pick(m,['id','label','x','y','z','visible']),name:disclosed.get(m.id)||'Known actor'})),map:null};
  const order=state.combat?.order||[], currentId=order[state.combat?.index]?.id;
  const combat=state.combat?{round:state.combat.round,index:state.combat.index,
    currentActorId:disclosed.has(currentId)?currentId:null,
    order:order.filter(row=>disclosed.has(row.id)).map(row=>({id:row.id,name:disclosed.get(row.id),initiative:row.initiative})),
    ...(state.combat.pendingReaction?.targetId===state.character.id?{pendingReaction:{
      kind:state.combat.pendingReaction.kind,attacker:disclosed.get(state.combat.pendingReaction.actorId)||null,
      targetId:state.character.id,attackTotal:state.combat.pendingReaction.total,options:['shield','decline']}}:{}),
    playerBudget:clone(state.combat.budgets?.[state.character.id]??null)}:null;
  return {id:state.id,name:state.name,revision:state.revision,clock:clone(state.clock),pendingDecision:state.pendingDecision,character:publicActor(state.character),party:shownParty.map(publicActor),known,scene,atlas:{locations:clone(known.locations),maps:publicSourceMaps(archive)},combat,actions,proposals:[],transcript,pending,notes,preferences,rules:{edition:'2014',name:state.rules.name||state.rules.id,homebrew:normalizeHomebrew(state.rules.homebrew),...(state.progression?.mode?{advancement:state.progression.mode}:{})},delegateDice:state.authority.delegateDice,journal,domains:state.campaignDomains?projectCampaignDomains(state.campaignDomains,Object.fromEntries([state.character,...state.party].map(a=>[a.id,a]))):null,content:{id:`source-${archive.source.campaignId}`,version:archive.source.commit,sha256:archive.manifestSha256},sourceImport:{sourceCommit:archive.source.commit,sourceRevision:state.sourceImport.sourceRevision,checkpoint:state.sourceImport.checkpoint,mode:'independent-local',readiness:clone(state.sourceImport.readiness),coverage:preview.coverage},limitations:preview.warnings.map(w=>w.message)};
}

export function sourceContentFor(state){
  validateSourceState(state);
  return {id:`source-${state.sourceImport.archive.source.campaignId}`,version:state.sourceImport.archive.source.commit,sha256:state.sourceImport.archiveDigest,edition:'2014',rules:clone(state.rules),starters:[],atlas:{locations:clone(state.known.locations),maps:publicSourceMaps(state.sourceImport.archive)},adventure:{actors:[],monsters:[],encounters:[],schemes:[],sites:[],quests:[],routes:[]},startingScene:clone(state.scene)};
}
function publicSourceMaps(archive){return (archive.approvedAssets||[]).map(asset=>({id:asset.id,name:asset.name,assetId:asset.id,asset:`data:${asset.mediaType};base64,${asset.bytes}`,width:asset.width,height:asset.height,approximate:true,description:'Owner-approved reference map; no new discoveries, route distances or tactical coordinates are inferred.'}));}
