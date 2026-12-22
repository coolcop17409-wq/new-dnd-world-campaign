import { publicRollRecord, publicSheetRecord } from './roll-record.mjs';
import {webAssetValid} from './web-images.mjs';
import {isStreamedReference,validStreamSource} from './reference-images.mjs';
import {riversideArt} from './scene-artwork.mjs';
import {portraitArt} from './portrait-artwork.mjs';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, existsSync, lstatSync, readFileSync, openSync, writeFileSync, fsyncSync, closeSync, linkSync, unlinkSync, chmodSync, copyFileSync, constants } from 'node:fs';
import { resolve, dirname, join } from 'node:path';

const VERSION = 1;
const MAX_JSON_BYTES = 96 * 1024 * 1024;
const MAX_SAVE_BYTES = 512 * 1024 * 1024;
const CREDENTIAL_KEYS = new Set(['access_token', 'refresh_token', 'id_token', 'client_secret', 'api_key', 'authorization', 'accessToken', 'refreshToken', 'idToken', 'clientSecret', 'apiKey']);

export class StoreError extends Error {
  constructor(code, message, options) { super(message, options); this.name = 'StoreError'; this.code = code; }
}
const fail = (code, message) => { throw new StoreError(code, message); };
const requireThat = (condition, code, message) => { if (!condition) fail(code, message); };
const now = () => new Date().toISOString();
const sha = text => createHash('sha256').update(text).digest('hex');
const parse = text => JSON.parse(text);
const clone = value => parse(json(value));
const validId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,179}$/.test(value);
const integer = n => Number.isSafeInteger(n) && n >= 0;

/** Canonical JSON is an integrity format, not a claim of authenticity from an untrusted export. */
export function json(value, {maxBytes=MAX_JSON_BYTES} = {}) {
  const seen = new Set();
  function walk(v, depth) {
    requireThat(depth <= 80, 'INVALID_DATA', 'Saved data is nested too deeply.');
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') { requireThat(Number.isFinite(v), 'INVALID_DATA', 'Saved numbers must be finite.'); return v; }
    requireThat(v && typeof v === 'object' && !seen.has(v), 'INVALID_DATA', 'Only acyclic JSON can be saved.');
    requireThat(Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null, 'INVALID_DATA', 'Saved values must be plain JSON objects.');
    seen.add(v);
    let out;
    if (Array.isArray(v)) out = v.map(x => walk(x, depth + 1));
    else {
      out = Object.create(null);
      for (const key of Object.keys(v).sort()) {
        requireThat(!['__proto__', 'constructor', 'prototype'].includes(key), 'INVALID_DATA', 'Unsafe data key.');
        requireThat(!CREDENTIAL_KEYS.has(key), 'CREDENTIAL_DATA', 'Credentials cannot be stored in a campaign or portable save.');
        out[key] = walk(v[key], depth + 1);
      }
    }
    seen.delete(v);
    return out;
  }
  const result = JSON.stringify(walk(value, 0));
  requireThat(Buffer.byteLength(result) <= maxBytes, 'DATA_TOO_LARGE', 'The save exceeds the supported size.');
  return result;
}

// Only for fresh JSON.parse results, which cannot have cycles, accessors or
// custom prototypes. Most SQLite rows are already in canonical key order.
// Validate them once without rebuilding every object in the saved history.
function checkedParsed(value,depth=0){
  requireThat(depth<=80,'INVALID_DATA','Saved data is nested too deeply.');
  if(value===null||typeof value!=='object'){
    if(typeof value==='number')requireThat(Number.isFinite(value),'INVALID_DATA','Saved numbers must be finite.');
    return true;
  }
  let ordered=true;
  if(Array.isArray(value)){
    for(const item of value)if(!checkedParsed(item,depth+1))ordered=false;
  }else{
    let previous='';
    for(const key of Object.keys(value)){
      requireThat(key!=='__proto__'&&key!=='constructor'&&key!=='prototype','INVALID_DATA','Unsafe data key.');
      requireThat(!CREDENTIAL_KEYS.has(key),'CREDENTIAL_DATA','Credentials cannot be stored in a campaign or portable save.');
      if(key<previous)ordered=false;
      previous=key;
      if(!checkedParsed(value[key],depth+1))ordered=false;
    }
  }
  return ordered;
}

function parsedEncoding(value,ordered){
  if(!ordered)return json(value);
  const result=JSON.stringify(value);
  requireThat(Buffer.byteLength(result)<=MAX_JSON_BYTES,'DATA_TOO_LARGE','The save exceeds the supported size.');
  return result;
}

function checkState(state,expectedId){
  requireThat(state?.schemaVersion === 1, 'SCHEMA_UNSUPPORTED', 'This campaign uses an unsupported save schema. No data was changed.');
  requireThat(validId(state.id) && (!expectedId || state.id === expectedId), 'CAMPAIGN_MISMATCH', 'Campaign identity does not match this save.');
  requireThat(typeof state.name === 'string' && state.name.trim().length > 0 && state.name.length <= 200, 'INVALID_STATE', 'A campaign name is required.');
  requireThat(integer(state.revision), 'INVALID_STATE', 'Campaign revision must be a nonnegative integer.');
  requireThat(!state.rules || state.rules.edition === '2014', 'RULESET_UNSUPPORTED', 'The desktop runtime requires an explicitly selected 2014 ruleset.');
}
function validateState(state,expectedId){
  checkState(state,expectedId);
  return json(state);
}

// The starter content is part of the campaign, but its bytes never change.
// A null parent denotes a top-level field. Only the storage adapter sees the
// compact representation. Existing inline originals are never rewritten.
const OBJECT_SLOTS = [
  ['sourceImport','archive','archiveRef'],
  ['campaignDomains','sourceRecords','sourceRecordsRef'],
  [null,'contentSnapshot','contentSnapshotRef']
];
const kindFor = (parent,field) => parent ? `${parent}.${field}` : field;
function packState(state, inlineContent = false) {
  const objects=[];
  let packed=state;
  for(const [parent,field,reference] of OBJECT_SLOTS) {
    if(!parent && inlineContent)continue;
    const owner=parent ? state[parent] : state;
    if(!owner?.[field])continue;
    const value=json(owner[field]),hash=sha(value),{[field]:ignored,...rest}=owner;
    requireThat(!rest[reference]||rest[reference]===hash,'SOURCE_OBJECT_CHANGED','An immutable campaign source object changed.');
    if(parent)packed={...packed,[parent]:{...rest,[reference]:hash}};
    else {packed={...packed,[reference]:hash};delete packed[field];}
    objects.push({hash,kind:kindFor(parent,field),value_json:value});
  }
  return {state:packed,objects};
}
function objectRefs(state) {
  return OBJECT_SLOTS.flatMap(([parent,field,ref])=>{
    const hash=(parent ? state[parent] : state)?.[ref];
    return hash?[{hash,kind:kindFor(parent,field)}]:[];
  });
}
function inflateState(state,lookup) {
  for(const [parent,field,reference] of OBJECT_SLOTS) {
    const owner=parent ? state[parent] : state;
    if(!owner?.[reference])continue;
    const hash=owner[reference],object=lookup(hash);
    requireThat(object&&object.kind===kindFor(parent,field)&&sha(object.value_json)===hash,'SOURCE_OBJECT_MISSING','An immutable campaign source object is missing or damaged.');
    owner[field]=parse(object.value_json);
    if(!parent)delete owner[reference];
  }
  return state;
}

function diskError(error) {
  if (error instanceof StoreError) return error;
  const code = String(error?.code || '');
  if (/BUSY|LOCKED/.test(code) || /locked|busy/i.test(error?.message || '')) return new StoreError('STORE_BUSY', 'Another writer is using this save. Retry after it finishes.', { cause: error });
  if (/FULL|ENOSPC|READONLY|EACCES|EPERM|EROFS/.test(code) || /disk is full|readonly|read-only/i.test(error?.message || '')) return new StoreError('STORAGE_UNAVAILABLE', 'The save could not be written. Check disk space and folder permissions. Your last committed state remains authoritative.', { cause: error });
  return new StoreError('STORE_FAILURE', 'The local save operation failed. No successful save has been confirmed.', { cause: error });
}

const SCHEMA = `
CREATE TABLE campaigns (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision >= 0),
 state_json TEXT NOT NULL, state_hash TEXT NOT NULL, initial_json TEXT NOT NULL, initial_hash TEXT NOT NULL,
 head_hash TEXT NOT NULL, origin_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
CREATE TABLE requests (
 campaign_id TEXT NOT NULL REFERENCES campaigns(id), id TEXT NOT NULL, expected_revision INTEGER NOT NULL,
 input_json TEXT NOT NULL, command_json TEXT NOT NULL, fingerprint TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('pending','failed','committed','abandoned')),
 error_json TEXT, result_json TEXT, payload_hash TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 PRIMARY KEY(campaign_id,id)
) STRICT;
CREATE UNIQUE INDEX one_unresolved_request ON requests(campaign_id) WHERE status IN ('pending','failed');
CREATE TABLE receipt_intents (
 campaign_id TEXT NOT NULL, request_id TEXT NOT NULL, operation_id TEXT NOT NULL,
 spec_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(campaign_id,request_id,operation_id),
 FOREIGN KEY(campaign_id,request_id) REFERENCES requests(campaign_id,id)
) STRICT;
CREATE TABLE receipts (
 campaign_id TEXT NOT NULL, request_id TEXT NOT NULL, operation_id TEXT NOT NULL,
 spec_json TEXT NOT NULL, result_json TEXT NOT NULL, result_hash TEXT NOT NULL, created_at TEXT NOT NULL,
 PRIMARY KEY(campaign_id,request_id,operation_id),
 FOREIGN KEY(campaign_id,request_id) REFERENCES requests(campaign_id,id)
) STRICT;
CREATE TABLE accepted_events (
 campaign_id TEXT NOT NULL, request_id TEXT NOT NULL, revision INTEGER NOT NULL,
 predecessor_hash TEXT NOT NULL, event_hash TEXT NOT NULL, evidence_json TEXT NOT NULL,
 state_json TEXT NOT NULL, state_hash TEXT NOT NULL, assistant_json TEXT NOT NULL, created_at TEXT NOT NULL,
 PRIMARY KEY(campaign_id,revision), UNIQUE(campaign_id,request_id),
 FOREIGN KEY(campaign_id,request_id) REFERENCES requests(campaign_id,id)
) STRICT;
CREATE TABLE transcript (
 sequence INTEGER PRIMARY KEY, campaign_id TEXT NOT NULL, request_id TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('user','assistant')), content_json TEXT NOT NULL,
 revision INTEGER NOT NULL, created_at TEXT NOT NULL,
 UNIQUE(campaign_id,request_id,role), FOREIGN KEY(campaign_id,request_id) REFERENCES requests(campaign_id,id)
) STRICT;
CREATE TABLE notes (
 campaign_id TEXT NOT NULL REFERENCES campaigns(id), id TEXT NOT NULL, revision INTEGER NOT NULL,
 value_json TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(campaign_id,id)
) STRICT;
CREATE TABLE note_history (
 campaign_id TEXT NOT NULL REFERENCES campaigns(id), id TEXT NOT NULL, revision INTEGER NOT NULL,
 value_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(campaign_id,id,revision)
) STRICT;
CREATE TABLE preferences (
 campaign_id TEXT PRIMARY KEY REFERENCES campaigns(id), revision INTEGER NOT NULL, value_json TEXT NOT NULL
) STRICT;
CREATE TABLE projections (
 campaign_id TEXT NOT NULL REFERENCES campaigns(id), revision INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('queued','complete')), receipt_json TEXT, PRIMARY KEY(campaign_id,revision)
) STRICT;
CREATE TRIGGER immutable_events_update BEFORE UPDATE ON accepted_events BEGIN SELECT RAISE(ABORT,'accepted evidence is immutable'); END;
CREATE TRIGGER immutable_events_delete BEFORE DELETE ON accepted_events BEGIN SELECT RAISE(ABORT,'accepted evidence is immutable'); END;
CREATE TRIGGER immutable_receipts_update BEFORE UPDATE ON receipts BEGIN SELECT RAISE(ABORT,'operation receipts are immutable'); END;
CREATE TRIGGER immutable_receipts_delete BEFORE DELETE ON receipts BEGIN SELECT RAISE(ABORT,'operation receipts are immutable'); END;
CREATE TRIGGER immutable_intents_update BEFORE UPDATE ON receipt_intents BEGIN SELECT RAISE(ABORT,'operation intents are immutable'); END;
CREATE TRIGGER immutable_intents_delete BEFORE DELETE ON receipt_intents BEGIN SELECT RAISE(ABORT,'operation intents are immutable'); END;
CREATE TRIGGER immutable_transcript_update BEFORE UPDATE ON transcript BEGIN SELECT RAISE(ABORT,'accepted transcript is immutable'); END;
CREATE TRIGGER immutable_transcript_delete BEFORE DELETE ON transcript BEGIN SELECT RAISE(ABORT,'accepted transcript is immutable'); END;
CREATE TRIGGER immutable_note_history_update BEFORE UPDATE ON note_history BEGIN SELECT RAISE(ABORT,'note history is immutable'); END;
CREATE TRIGGER immutable_note_history_delete BEFORE DELETE ON note_history BEGIN SELECT RAISE(ABORT,'note history is immutable'); END;
PRAGMA user_version = 1;
`;

// Derived at connection time. A dice reply is an immutable receipt, not a
// second turn. Keep the parent's transcript sequence stable across lookups.
// The correlated query uses the receipt PK and never reads provider drafts.
const TRANSCRIPT_CONTEXT = `CREATE TEMP VIEW transcript_context AS
  SELECT t.sequence,t.campaign_id,t.request_id,t.role,t.revision,t.created_at,
    CASE WHEN t.role='user' THEN json_quote(json_extract(t.content_json,'$') || COALESCE((
      SELECT group_concat(char(10) || '[Player roll' ||
        CASE WHEN json_type(r.spec_json,'$.required.originalPurpose')='text'
          THEN ' · ' || json_extract(r.spec_json,'$.required.originalPurpose') ELSE '' END ||
        CASE WHEN json_extract(r.spec_json,'$.required.mode') IN ('advantage','disadvantage')
          THEN ' · ' || json_extract(r.spec_json,'$.required.mode') ELSE '' END ||
        ']' || char(10) || json_extract(r.result_json,'$.input'),'' ORDER BY r.created_at,r.operation_id)
      FROM main.receipts r WHERE r.campaign_id=t.campaign_id AND r.request_id=t.request_id
        AND r.operation_id GLOB 'player-input-chat:*' AND json_type(r.result_json,'$.input')='text'
      ), '')) ELSE t.content_json END AS content_json
  FROM main.transcript t;`;

// Local measurements are intentionally absent from campaign exports.
const TIMING_SCHEMA = `CREATE TABLE IF NOT EXISTS turn_timings (
  campaign_id TEXT NOT NULL, request_id TEXT NOT NULL, attempts INTEGER NOT NULL,
  active_ms INTEGER NOT NULL, visible_ms INTEGER, verified_ms INTEGER, media_ms INTEGER NOT NULL,
  PRIMARY KEY(campaign_id,request_id),
  FOREIGN KEY(campaign_id,request_id) REFERENCES requests(campaign_id,id) ON DELETE CASCADE
) STRICT;`;

const OBJECT_SCHEMA = `CREATE TABLE IF NOT EXISTS immutable_objects (hash TEXT PRIMARY KEY,kind TEXT NOT NULL,value_json TEXT NOT NULL) STRICT;
CREATE TRIGGER IF NOT EXISTS immutable_objects_update BEFORE UPDATE ON immutable_objects BEGIN SELECT RAISE(ABORT,'source objects are immutable'); END;
CREATE TRIGGER IF NOT EXISTS immutable_objects_delete BEFORE DELETE ON immutable_objects BEGIN SELECT RAISE(ABORT,'source objects are immutable'); END;`;


// Presentation assets are immutable local references, not campaign events or
// instructions. This additive table leaves every existing schema-1 row intact.
const MEDIA_SCHEMA = `CREATE TABLE IF NOT EXISTS media_assets (
 campaign_id TEXT NOT NULL REFERENCES campaigns(id), sha256 TEXT NOT NULL,
 asset_json TEXT NOT NULL, data_base64 TEXT NOT NULL, created_at TEXT NOT NULL,
 PRIMARY KEY(campaign_id,sha256)
) STRICT;
CREATE TRIGGER IF NOT EXISTS immutable_media_update BEFORE UPDATE ON media_assets BEGIN SELECT RAISE(ABORT,'presentation assets are immutable'); END;
CREATE TRIGGER IF NOT EXISTS immutable_media_delete BEFORE DELETE ON media_assets BEGIN SELECT RAISE(ABORT,'presentation assets are immutable'); END;`;

// Only run inside BEGIN IMMEDIATE. SQLite rolls back trigger DDL along with
// the affected rows on failure. Never execute SQL supplied by a save file.
function withMaintenanceGuards(db, names, work) {
  requireThat(db.isTransaction, 'STORE_FAILURE', 'Maintenance requires a write transaction.');
  const schema=[SCHEMA,OBJECT_SCHEMA,MEDIA_SCHEMA].join('\n').split('\n');
  const definitions=names.map(name=>schema.find(line=>line.startsWith('CREATE TRIGGER ') && line.includes(' '+name+' BEFORE ')));
  requireThat(definitions.every(Boolean), 'STORE_FAILURE', 'Missing save protection.');
  for(const name of names) db.exec('DROP TRIGGER '+name);
  work();
  for(const definition of definitions) db.exec(definition);
}
const MAX_MEDIA_BYTES = 12 * 1024 * 1024;
const MAX_CAMPAIGN_MEDIA_BYTES = 256 * 1024 * 1024;
const MEDIA_FIELDS = ['id','name','kind','subject','locationName','mediaType','width','height','sha256','bytes','sourceUrl','sourceCommit','sourcePath','gitBlob','approvalSource','attribution','license','licenseUrl','referenceOnly','canonicalSubjectId','depicts','provider','originalSha1','timestamp','streamUrl','sourceBytes'];
const mediaText = (value,max=2000) => typeof value==='string' && value.length>0 && value.length<=max && !value.includes('\0');
export function museumSourceURL(value){
  return typeof value==='string'&&/^https:\/\/www\.clevelandart\.org\/art\/[0-9]{3,4}(?:\.[a-zA-Z0-9-]{1,18}){1,5}$/.test(value);
}
function publicMediaURL(value) {
  if(museumSourceURL(value))return true;
  if(typeof value==='string'&&/^local-portrait:[a-f0-9]{64}$/.test(value))return true;
  try { const u=new URL(value); return u.protocol==='https:' && !u.username && !u.password && !u.port && !u.hash && ['github.com','raw.githubusercontent.com','commons.wikimedia.org','creativecommons.org','www.wikidata.org','www.gnu.org','gnu.org','artlibre.org'].includes(u.hostname); } catch { return false; }
}
/** Check actual raster container dimensions; arbitrary markup/data URLs never
 * enter the asset table. A native decoder still determines display success. */
export function validateMediaRaster(data, mediaType) {
  requireThat(Buffer.isBuffer(data)||data instanceof Uint8Array,'MEDIA_INVALID','Image bytes are required.');
  const b=Buffer.from(data); requireThat(b.length>16&&b.length<=MAX_MEDIA_BYTES,'MEDIA_TOO_LARGE','Images must be bounded raster files of at most 12 MB.');
  let width=0,height=0;
  if(mediaType==='image/png') {
    requireThat(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),'MEDIA_INVALID','Invalid PNG signature.');
    let offset=8,first=true,ended=false,imageData=false;
    while(offset+12<=b.length) {
      const size=b.readUInt32BE(offset),type=b.toString('ascii',offset+4,offset+8);
      requireThat(size<=MAX_MEDIA_BYTES && offset+12+size<=b.length,'MEDIA_INVALID','Truncated PNG chunk.');
      if(first) { requireThat(type==='IHDR'&&size===13,'MEDIA_INVALID','PNG dimensions are missing.');width=b.readUInt32BE(offset+8);height=b.readUInt32BE(offset+12);first=false; }
      if(type==='IDAT')imageData=true;
      offset+=12+size;
      if(type==='IEND'){requireThat(size===0&&offset===b.length,'MEDIA_INVALID','PNG has invalid trailing content.');ended=true;break;}
    }
    requireThat(ended&&imageData,'MEDIA_INVALID','PNG raster data is incomplete.');
  } else if(mediaType==='image/jpeg') {
    requireThat(b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217,'MEDIA_INVALID','Invalid JPEG container.');
    let offset=2;
    while(offset+4<b.length) {
      requireThat(b[offset]===255,'MEDIA_INVALID','Invalid JPEG marker.');while(b[offset]===255)offset++;
      const type=b[offset++];if(type===217||type===218)break;
      if(type===1||(type>=208&&type<=215))continue;
      const size=b.readUInt16BE(offset); requireThat(size>=2&&offset+size<=b.length,'MEDIA_INVALID','Truncated JPEG segment.');
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(type)){requireThat(size>=8,'MEDIA_INVALID','JPEG dimensions are missing.');height=b.readUInt16BE(offset+3);width=b.readUInt16BE(offset+5);}
      offset+=size;
    }
  } else if(mediaType==='image/webp') {
    requireThat(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'&&b.readUInt32LE(4)+8===b.length,'MEDIA_INVALID','Invalid WebP container.');
    let offset=12,hasImage=false;
    while(offset+8<=b.length){
      const type=b.toString('ascii',offset,offset+4),size=b.readUInt32LE(offset+4),start=offset+8;
      requireThat(start+size<=b.length,'MEDIA_INVALID','Truncated WebP chunk.');
      if(type==='VP8X'){requireThat(size>=10,'MEDIA_INVALID','Missing WebP dimensions.');width=1+b.readUIntLE(start+4,3);height=1+b.readUIntLE(start+7,3);}
      if(type==='VP8 '){requireThat(size>=10&&b.subarray(start+3,start+6).equals(Buffer.from([157,1,42])),'MEDIA_INVALID','Invalid WebP image frame.');hasImage=true;if(!width){width=b.readUInt16LE(start+6)&16383;height=b.readUInt16LE(start+8)&16383;}}
      if(type==='VP8L'){requireThat(size>=5&&b[start]===47,'MEDIA_INVALID','Invalid lossless WebP frame.');hasImage=true;if(!width){const bits=b.readUInt32LE(start+1);width=1+(bits&16383);height=1+((bits>>>14)&16383);}}
      // Animated images are deliberately outside this static reference format.
      requireThat(type!=='ANIM'&&type!=='ANMF','MEDIA_INVALID','Use a static image reference.');
      offset=start+size+(size%2);
    }
    requireThat(offset===b.length&&hasImage,'MEDIA_INVALID','Incomplete WebP image.');
  } else fail('MEDIA_INVALID','Only PNG, JPEG and static WebP images are supported.');
  requireThat(integer(width)&&integer(height)&&width>0&&height>0&&width<=32768&&height<=32768&&width*height<=80_000_000,'MEDIA_INVALID','Image dimensions exceed the supported limits.');
  return {width,height,bytes:b.length,sha256:sha(b),mediaType};
}
export function validatedMediaAsset(asset,data) {
  return checkedMediaMetadata(asset,validateMediaRaster(data,asset?.mediaType));
}
function checkedMediaMetadata(asset,facts) {
  requireThat(asset&&typeof asset==='object'&&!Array.isArray(asset),'MEDIA_INVALID','Verified image metadata is required.');
  json(asset); // reject credentials/unsafe values even in fields we do not retain
  const result=Object.fromEntries(MEDIA_FIELDS.filter(key=>asset[key]!==undefined&&!(key==='licenseUrl'&&!asset[key])).map(key=>[key,asset[key]]));
  if(isStreamedReference(result)||result.sourceBytes!==undefined)
    requireThat(validStreamSource(result),'MEDIA_INVALID','Invalid remote artwork reference.');
  requireThat(validId(result.id)&&mediaText(result.name,300)&&mediaText(result.kind,80),'MEDIA_INVALID','Image identity is invalid.');
  for(const key of ['width','height','bytes','sha256'])requireThat(result[key]===facts[key],'MEDIA_INTEGRITY','Image metadata does not match its actual bytes.');
  if(result.depicts!==undefined) {
    // Local cache binding only. Older media without it are resolved from the
    // immutable visual outcomes that identified their original subjects.
    requireThat(result.referenceOnly===true&&Array.isArray(result.depicts)&&result.depicts.length>0&&result.depicts.length<=12&&
      result.depicts.every(s=>s&&Object.keys(s).every(key=>['id','kind','label'].includes(key))&&
        ['scene','person','creature','object','reference'].includes(s.kind)&&
        (s.kind===result.kind||s.kind==='reference'&&s.id===result.id)&&mediaText(s.id,180)&&mediaText(s.label,300)),
      'MEDIA_INVALID','Invalid image subject binding.');
  }
  if(result.provider==='approved-local'||String(result.sourceUrl).startsWith('local-portrait:'))
    requireThat(result.sourceUrl==='local-portrait:'+facts.sha256&&result.provider==='approved-local'&&result.id==='portrait:'+facts.sha256&&validId(result.canonicalSubjectId)&&result.sourcePath==='owner-selected'&&result.sourceCommit===facts.sha256&&result.kind==='person'&&result.referenceOnly===false,'MEDIA_INVALID','Invalid local portrait.');
  if(result.provider==='cleveland-art'||(result.provider!=='openai-web'&&museumSourceURL(result.sourceUrl))){
    requireThat(museumSourceURL(result.sourceUrl)&&result.provider==='cleveland-art'&&result.sourceUrl.endsWith('/'+result.sourcePath)&&
      result.referenceOnly===true&&result.mediaType==='image/jpeg'&&result.license==='CC0 1.0'&&result.licenseUrl==='https://creativecommons.org/publicdomain/zero/1.0/'&&
      result.id==='cma:'+result.sourceCommit&&/^[a-f0-9]{64}$/.test(result.sourceCommit)&&mediaText(result.attribution,1000),'MEDIA_INVALID','Invalid CC0 collection source.');
  }
  requireThat((result.provider==='openai-web'?webAssetValid(result):publicMediaURL(result.sourceUrl))&&mediaText(result.sourcePath,1000)&&mediaText(result.sourceCommit,100),'MEDIA_INVALID','Image provenance is missing or invalid.');
  for(const key of ['subject','locationName','canonicalSubjectId','provider','timestamp','gitBlob','originalSha1'])if(result[key]!==undefined)requireThat(mediaText(result[key],1000),'MEDIA_INVALID','Image metadata is invalid.');
  for(const key of ['attribution','license'])if(result[key]!==undefined)requireThat(mediaText(result[key],5000),'MEDIA_INVALID','Image attribution is invalid.');
  if(result.licenseUrl!==undefined)requireThat(publicMediaURL(result.licenseUrl),'MEDIA_INVALID','Image license address is invalid.');
  if(result.referenceOnly!==undefined)requireThat(typeof result.referenceOnly==='boolean','MEDIA_INVALID','Image reference status is invalid.');
  requireThat(json(result).length<=18000,'MEDIA_INVALID','Image metadata is too large.');
  return clone(result);
}
function mediaRow(row,campaignId) {
  requireThat(row&&json(Object.keys(row).sort())===json(['campaign_id','sha256','asset_json','data_base64','created_at'].sort())&&row.campaign_id===campaignId,'INVALID_EXPORT','An image belongs to another campaign or has unsupported fields.');
  requireThat(typeof row.data_base64==='string'&&row.data_base64.length<=Math.ceil(MAX_MEDIA_BYTES/3)*4&&/^[A-Za-z0-9+/]*={0,2}$/.test(row.data_base64),'MEDIA_INVALID','Invalid encoded image bytes.');
  const bytes=Buffer.from(row.data_base64,'base64');requireThat(bytes.toString('base64')===row.data_base64,'MEDIA_INVALID','Image encoding is not canonical.');
  const original=parse(row.asset_json);
  // An empty payload is reserved for verified web sources. It is never a
  // substitute for missing bytes of a portrait, built-in illustration or map.
  const link=bytes.length===0;
  if(link)requireThat(validStreamSource(original),'MEDIA_INVALID','Missing image bytes or invalid streaming reference.');
  const asset=link?checkedMediaMetadata(original,original):validatedMediaAsset(original,bytes);
  requireThat(json(original)===json(asset),'MEDIA_INVALID','Saved image metadata has unsupported fields.');
  requireThat(row.sha256===asset.sha256,'MEDIA_INTEGRITY','Image identity does not match its hash.');
  return {asset,data:link?null:bytes};
}
function checkMediaEvidence(evidence,lookup) {
  const subjectOK=s=>s&&['scene','person','creature','object','reference'].includes(s.kind)&&mediaText(s.id,180)&&mediaText(s.label,300);
  for(const item of evidence?.outcomes||[])if(['visual','visual-unavailable'].includes(item?.kind)&&item.schemaVersion===1){
    requireThat(Array.isArray(item.subjects)&&item.subjects.length>0&&item.subjects.length<=12&&item.subjects.every(subjectOK),'MEDIA_INVALID','Visual subjects are invalid.');
    if(item.kind==='visual-unavailable'){requireThat(mediaText(item.reason,600),'MEDIA_INVALID','Visual notice is invalid.');continue;}
    const asset=item.asset,saved=lookup(asset?.sha256);requireThat(saved,'MEDIA_MISSING','A delivered image is missing its verified source.');
    requireThat(asset&&validId(asset.id)&&(asset.provider==='openai-web'?webAssetValid(asset)&&asset.id===saved.asset.id:publicMediaURL(asset.sourceUrl))&&mediaText(asset.sourcePath,1000)&&mediaText(asset.sourceCommit,100)&&mediaText(item.caption,600),'MEDIA_INVALID','Delivered image metadata is invalid.');
    for(const key of ['sha256','mediaType','width','height','bytes'])requireThat(asset[key]===saved.asset[key],'MEDIA_INTEGRITY','A delivered image differs from its saved raster.');
    for(const key of ['attribution','license'])if(asset[key]!==undefined)requireThat(mediaText(asset[key],5000),'MEDIA_INVALID','Delivered image credit is invalid.');
    if(asset.licenseUrl)requireThat(publicMediaURL(asset.licenseUrl),'MEDIA_INVALID','Delivered image license address is invalid.');
  }
}

function receiptValue(row) {
  requireThat(sha(row.result_json) === row.result_hash, 'CORRUPT_SAVE', 'An operation receipt failed its checksum.');
  return { operationId: row.operation_id, spec: parse(row.spec_json), result: parse(row.result_json), createdAt: row.created_at };
}

function eventHash(event) {
  return sha(json({ requestId: event.request_id, revision: event.revision, predecessorHash: event.predecessor_hash,
    evidence: parse(event.evidence_json), stateHash: event.state_hash, assistant: parse(event.assistant_json) }));
}

// Many rolls share one immutable state. Always reread both rows inside
// the transaction. Only reuse validation for exactly the same scalar values,
// including all evidence and originals, never just an id, hash or revision.
const checkedHeads = new WeakMap();
function identicalRecord(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every(key => Object.hasOwn(b, key) && a[key] === b[key]);
}

/** One SQLite database holds independent campaigns; no Git, network, or provider credentials. */
export class CampaignStore {
  constructor(directory, options = {}) {
    this.directory = resolve(directory);
    this.path = join(this.directory, 'campaigns.sqlite');
    this.readOnly = options.readOnly === true;
    this.failureHook = options.failureHook || null; // test injection only; never persisted
    try {
      if (!this.readOnly) mkdirSync(this.directory, { recursive: true, mode: 0o700 });
      if (existsSync(this.path)) requireThat(!lstatSync(this.path).isSymbolicLink(), 'UNSAFE_PATH', 'The save database must be a regular file.');
      this.db = new DatabaseSync(this.path, { readOnly: this.readOnly });
      this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
      const version = this.db.prepare('PRAGMA user_version').get().user_version;
      if (version === 0 && !this.readOnly) {
        const tables = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
        requireThat(tables.length === 0, 'SCHEMA_UNSUPPORTED', 'An unrecognized database was found. It has not been changed.');
        this.db.exec('BEGIN IMMEDIATE');
        try { this.db.exec(SCHEMA); this.db.exec('COMMIT'); } catch (e) { this.db.exec('ROLLBACK'); throw e; }
      } else requireThat(version === VERSION, 'SCHEMA_UNSUPPORTED', `Save schema ${version} is unsupported. No migration or data change was performed.`);
      if (!this.readOnly) { this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;'); chmodSync(this.path, 0o600); }
      if(!this.readOnly){
        this.db.exec(OBJECT_SCHEMA);this.db.exec(MEDIA_SCHEMA);this.db.exec(TIMING_SCHEMA);
        // Separate from player preferences and the immutable play journal.
        // Background inference consent and reservations never travel with an export.
        this.db.exec(`CREATE TABLE IF NOT EXISTS campaign_work(
          campaign_id TEXT PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE,
          version INTEGER NOT NULL, body TEXT NOT NULL, digest TEXT NOT NULL,
          consent TEXT NOT NULL, attempts TEXT NOT NULL
        ) STRICT;`);
      }
      this.hasWork=!!this.db.prepare("SELECT 1 FROM sqlite_master WHERE name='campaign_work' AND type='table'").get();
      this.db.exec(TRANSCRIPT_CONTEXT);
      this.hasMediaTable=!!this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='media_assets'").get();
      this.hasObjects=!!this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='immutable_objects'").get();
      requireThat(this.db.prepare('PRAGMA quick_check').get().quick_check === 'ok', 'CORRUPT_SAVE', 'The save failed its integrity check. Restore a verified backup.');
      for (const row of this.db.prepare('SELECT id FROM campaigns').all()) validateExport(this._exportPayload(row.id,true),this);
    } catch (e) { try { this.db?.close(); } catch {} throw diskError(e); }
  }

  _transaction(work) {
    requireThat(!this.readOnly, 'STORAGE_UNAVAILABLE', 'This save is open read-only.');
    let begun = false;
    try {
      this.db.exec('BEGIN IMMEDIATE'); begun = true;
      const result = work();
      this.failureHook?.('beforeCommit');
      this.db.exec('COMMIT'); begun = false;
      this.failureHook?.('afterCommit');
      return result;
    } catch (e) { if (begun) { try { this.db.exec('ROLLBACK'); } catch {} } throw diskError(e); }
  }

  _campaign(id, db = this.db) {
    if (!db.isTransaction) {
      db.exec('BEGIN');
      try { const row = this._campaign(id, db); db.exec('COMMIT'); return row; }
      catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
    }
    requireThat(validId(id), 'INVALID_ID', 'Invalid campaign identity.');
    const row = db.prepare('SELECT * FROM campaigns WHERE id=?').get(id);
    requireThat(row, 'CAMPAIGN_MISSING', 'That campaign was not found in this save folder.');
    const event = db.prepare('SELECT * FROM accepted_events WHERE campaign_id=? ORDER BY revision DESC LIMIT 1').get(id);
    const prior = checkedHeads.get(db);
    if (prior && identicalRecord(prior.row, row) && identicalRecord(prior.event, event)) return row;
    checkedHeads.delete(db);
    requireThat(sha(row.state_json) === row.state_hash, 'CORRUPT_SAVE', 'The campaign state checksum does not match.');
    const state = parse(row.state_json);
    validateState(state, id);
    requireThat(state.revision === row.revision, 'CORRUPT_SAVE', 'The campaign revision does not match its state.');
    requireThat(sha(row.initial_json) === row.initial_hash, 'CORRUPT_SAVE', 'The initialization checksum does not match.');
    if (event) {
      requireThat(event.revision === row.revision && event.event_hash === row.head_hash && sha(event.state_json) === event.state_hash && eventHash(event) === event.event_hash, 'CORRUPT_SAVE', 'The accepted head failed its evidence check.');
      requireThat(json({ ...parse(event.state_json), id }) === row.state_json, 'CORRUPT_SAVE', 'The current state does not match its accepted original.');
    } else requireThat(row.revision === 0 && row.head_hash === row.initial_hash && json({ ...parse(row.initial_json), id }) === row.state_json, 'CORRUPT_SAVE', 'The initial campaign state does not match its original.');
    // Keep one bounded snapshot per database, independent of returned objects.
    const chars = record => Object.values(record || {}).reduce((n, v) => n + (typeof v === 'string' ? v.length : 0), 0);
    if (chars(row) + chars(event) <= 12_000_000)
      checkedHeads.set(db, { row: { ...row }, event: event && { ...event } });
    return row;
  }

  // Original interview drafts stay in this database, outside portable save
  // payloads, DM reads and renderer projections. One token per confirmed draft.
  openingDraft(id) {
    this._campaign(id);
    if(!this.db.prepare("SELECT 1 FROM sqlite_master WHERE name='opening_drafts'").get())return;
    const row=this.db.prepare('SELECT original FROM opening_drafts WHERE campaign_id=?').get(id);
    if(row)return parse(row.original);
  }
  create(state,opening) {
    const packed=packState(state);state=packed.state;
    const value = validateState(state);
    requireThat(state.revision === 0, 'INVALID_STATE', 'A new campaign must begin at revision zero.');
    const time = now();
    let created=state.id;
    this._transaction(() => {
      if(opening){
        this.db.exec('CREATE TABLE IF NOT EXISTS opening_drafts(campaign_id TEXT PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE, token TEXT UNIQUE, digest TEXT, original TEXT)');
        const prior=this.db.prepare('SELECT campaign_id,digest FROM opening_drafts WHERE token=?').get(opening.token);
        if(prior){
          requireThat(prior.digest===opening.digest,'REQUEST_COLLISION','The reviewed character changed. Start a new draft.');
          created=prior.campaign_id;
          return;
        }
      }
      requireThat(!this.db.prepare('SELECT id FROM campaigns WHERE id=?').get(state.id), 'CAMPAIGN_EXISTS', 'That campaign already exists.');
      this._writeObjects(packed.objects);
      this._checkObjects(state);
      const hash = sha(value);
      this.db.prepare('INSERT INTO campaigns VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(state.id, state.name, 0, value, hash, value, hash, hash, '{}', time, time);
      if(opening){
        this.db.prepare('INSERT INTO opening_drafts VALUES (?,?,?,?)').run(state.id,opening.token,opening.digest,json(opening.original));
        this.db.prepare('INSERT INTO preferences VALUES (?,1,?)').run(state.id,json(opening.preferences));
      }
    });
    return this.load(created);
  }

  list() {
    return this.db.prepare('SELECT id,name,revision,created_at,updated_at FROM campaigns ORDER BY updated_at DESC,id').all()
      .map(r => ({ id: r.id, name: r.name, revision: r.revision, createdAt: r.created_at, updatedAt: r.updated_at }));
  }

  deleteCampaign(id, expectedRevision) {
    this._transaction(()=>{
      const campaign=this._campaign(id);
      requireThat(campaign.revision===expectedRevision,'STALE_REVISION','Campaign changed. Review it before deleting.');
      // Objects may be shared by imported copies. Only collect this game's
      // objects, including historical references, and exclude surviving owners.
      const references=(comparison,visit)=>{
        const query=this.db.prepare(`SELECT state_json FROM campaigns WHERE id ${comparison} ?
          UNION ALL SELECT initial_json FROM campaigns WHERE id ${comparison} ?
          UNION ALL SELECT state_json FROM accepted_events WHERE campaign_id ${comparison} ?`);
        for(const row of query.iterate(id,id,id)) for(const ref of objectRefs(parse(row.state_json))) visit(ref.hash);
      };
      const unused=new Set();
      references('=',hash=>unused.add(hash));
      if(unused.size) references('<>',hash=>unused.delete(hash));
      const guards=['immutable_events_delete','immutable_receipts_delete','immutable_intents_delete',
        'immutable_transcript_delete','immutable_note_history_delete','immutable_media_delete','immutable_objects_delete'];
      withMaintenanceGuards(this.db,guards,()=>{
        for(const table of ['receipt_intents','receipts','accepted_events','transcript','notes','note_history',
          'preferences','projections','media_assets','requests']) {
          this.db.prepare(`DELETE FROM ${table} WHERE campaign_id=?`).run(id);
        }
        this.db.prepare('DELETE FROM campaigns WHERE id=?').run(id);
        const remove=this.db.prepare('DELETE FROM immutable_objects WHERE hash=?');
        for(const hash of unused) remove.run(hash);
      });
    });
  }
  _object(hash) {return this.hasObjects?this.db.prepare('SELECT * FROM immutable_objects WHERE hash=?').get(hash):null;}
  _checkObjects(state) {for(const ref of objectRefs(state)){const object=this._object(ref.hash);requireThat(object&&object.kind===ref.kind&&sha(object.value_json)===ref.hash,'SOURCE_OBJECT_MISSING','An immutable campaign source object is missing or damaged.');}}
  _writeObjects(objects) {for(const object of objects){requireThat(sha(object.value_json)===object.hash,'SOURCE_OBJECT_CHANGED','Source object checksum differs.');const prior=this._object(object.hash);requireThat(!prior||prior.kind===object.kind&&prior.value_json===object.value_json,'SOURCE_OBJECT_CHANGED','Source identity collision.');if(!prior)this.db.prepare('INSERT INTO immutable_objects VALUES (?,?,?)').run(object.hash,object.kind,object.value_json);}}
  load(id) { return inflateState(parse(this._campaign(id).state_json),hash=>this._object(hash)); }
  campaignWork(id) {
    const row=this.hasWork&&this.db.prepare('SELECT * FROM campaign_work WHERE campaign_id=?').get(id);
    if(!row)return {version:0,body:{},consent:null,attempts:{}};
    // A broken secondary cache must not prevent opening any campaign.
    // Preserve the budget fence and pause inference until re-enabled.
    if(row.digest!==sha(row.body))return {version:row.version,body:{},consent:false,attempts:parse(row.attempts)};
    return {version:row.version,body:parse(row.body),consent:parse(row.consent),attempts:parse(row.attempts)};
  }
  auditWorkHistory(id,prior) {
    const c=this._campaign(id);
    const link=prior?.revision>0&&prior.revision<=c.revision&&this.db.prepare(
      'SELECT event_hash FROM accepted_events WHERE campaign_id=? AND revision=?').get(id,prior.revision);
    const resume=link&&link.event_hash===prior.hash;
    let revision=resume?prior.revision:0, hash=resume?prior.hash:c.initial_hash;
    const scan=this.db.prepare(`SELECT a.*,r.status AS request_status FROM accepted_events a
      JOIN requests r ON r.campaign_id=a.campaign_id AND r.id=a.request_id
      WHERE a.campaign_id=? AND a.revision>? ORDER BY a.revision`);
    for(const e of scan.iterate(id,revision)){
      requireThat(e.request_status==='committed'&&e.revision===revision+1&&e.predecessor_hash===hash&&
        sha(e.state_json)===e.state_hash&&eventHash(e)===e.event_hash,'CORRUPT_SAVE','Campaign history requires recovery.');
      revision=e.revision;hash=e.event_hash;
    }
    requireThat(revision===c.revision&&hash===c.head_hash,'CORRUPT_SAVE','Campaign history is incomplete.');
    return {revision,hash};
  }
  stopCampaignWork(id,revision){
    this._transaction(()=>{
      requireThat(this._campaign(id).revision===revision,'STALE_REVISION','A newer turn superseded these settings.');
      // Stopping also works before the first local check or while a turn is pending.
      this.db.prepare(`INSERT INTO campaign_work VALUES (?,1,'{}',?,'false','{}')
        ON CONFLICT(campaign_id) DO UPDATE SET consent='false',version=version+1`).run(id,sha('{}'));
    });
  }
  saveCampaignWork(id, revision, {version,body,consent,attempts}) {
    return this._transaction(()=>{
      requireThat(this._campaign(id).revision===revision && this.campaignWork(id).version===version,
        'STALE_REVISION','A newer campaign review or turn has superseded this work.');
      requireThat(!this.pending(id).length,'PENDING_REQUEST','Finish the outstanding turn before preparing the campaign.');
      const encoded=json(body,{maxBytes:2_000_000});
      this.db.prepare(`INSERT INTO campaign_work VALUES (?,?,?,?,?,?) ON CONFLICT(campaign_id) DO UPDATE SET
        version=excluded.version,body=excluded.body,digest=excluded.digest,consent=excluded.consent,attempts=excluded.attempts`)
        .run(id,version+1,encoded,sha(encoded),json(consent),json(attempts));
      return version+1;
    });
  }
  // These are the same public name fields in both standard and imported
  // player views. Check the accepted head without unpacking its source archives.
  speechContext(id) {
    const {character,scene,party}=parse(this._campaign(id).state_json);
    const nameOnly=actor=>({name:actor?.name});
    return {character:nameOnly(character),scene:nameOnly(scene),party:(party||[]).slice(0,8).map(nameOnly)};
  }
  request(id, requestId, {hydrate=true}={}) {
    this._campaign(id);
    const r = this.db.prepare('SELECT * FROM requests WHERE campaign_id=? AND id=?').get(id, requestId);
    if (!r) return null;
    const result = r.result_json ? parse(r.result_json) : null;
    if (result?.state) {result.state.id = id;if(hydrate)inflateState(result.state,hash=>this._object(hash));} // import preserves original result bytes, but returns its local identity
    return { requestId: r.id, expectedRevision: r.expected_revision, input: parse(r.input_json), command: parse(r.command_json),
      status: r.status, error: r.error_json ? parse(r.error_json) : null, result, createdAt: r.created_at, updatedAt: r.updated_at };
  }
  beginRequest(id, { requestId, expectedRevision, input = '', command = null }) {
    requireThat(validId(requestId) && integer(expectedRevision), 'INVALID_REQUEST', 'Request identity and expected revision are required.');
    requireThat(typeof input === 'string' && input.length <= 100_000, 'INVALID_REQUEST', 'The submitted message is too large or invalid.');
    const inputJson = json(input), commandJson = json(command);
    const fingerprint = sha(json({ expectedRevision, input, command }));
    this._transaction(() => {
      const campaign = this._campaign(id);
      const existing = this.db.prepare('SELECT * FROM requests WHERE campaign_id=? AND id=?').get(id, requestId);
      if (existing) {
        requireThat(existing.fingerprint === fingerprint, 'REQUEST_COLLISION', 'This request identity was already used with different input.');
        requireThat(existing.status !== 'abandoned', 'REQUEST_ABANDONED', 'This request was withdrawn. Submit a new request.');
        return;
      }
      requireThat(campaign.revision === expectedRevision, 'STALE_REVISION', 'The campaign changed. Refresh the action before submitting it.');
      const pending = this.db.prepare("SELECT id FROM requests WHERE campaign_id=? AND status IN ('pending','failed')").get(id);
      requireThat(!pending, 'PENDING_REQUEST', 'Finish or recover the pending turn before starting another.');
      const time = now();
      this.db.prepare('INSERT INTO requests VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(id, requestId, expectedRevision, inputJson, commandJson, fingerprint, 'pending', null, null, null, time, time);
    });
    return this.request(id, requestId);
  }
  pending(id) {
    this._campaign(id);
    return this.db.prepare("SELECT id FROM requests WHERE campaign_id=? AND status IN ('pending','failed') ORDER BY created_at,id").all(id).map(r => this.request(id, r.id));
  }
  receipt(id, requestId, operationId, spec, producer) {
    requireThat(validId(operationId) && typeof producer === 'function', 'INVALID_RECEIPT', 'A stable operation identity and synchronous producer are required.');
    const specification = json(spec);
    const intent = this._transaction(() => {
      const request = this.request(id, requestId);
      requireThat(request, 'REQUEST_MISSING', 'The request must be persisted before an operation is executed.');
      const existing = this.db.prepare('SELECT * FROM receipts WHERE campaign_id=? AND request_id=? AND operation_id=?').get(id, requestId, operationId);
      if (existing) {
        requireThat(existing.spec_json === specification, 'RECEIPT_COLLISION', 'This operation already has a different recorded specification. It cannot be rerolled or replaced.');
        requireThat(existing.result_hash === sha(existing.result_json), 'CORRUPT_SAVE', 'An operation receipt failed its checksum.');
        return { existing: true, result: parse(existing.result_json) };
      }
      requireThat(['pending', 'failed'].includes(request.status), 'REQUEST_CLOSED', 'A completed or withdrawn request cannot execute another operation.');
      requireThat(this._campaign(id).revision === request.expectedRevision, 'STALE_REVISION', 'The pending operation no longer matches the accepted state.');
      const priorIntent = this.db.prepare('SELECT spec_json FROM receipt_intents WHERE campaign_id=? AND request_id=? AND operation_id=?').get(id, requestId, operationId);
      requireThat(!priorIntent || priorIntent.spec_json === specification, 'RECEIPT_COLLISION', 'This operation already has a different durable specification.');
      requireThat(!priorIntent, 'OPERATION_UNCERTAIN', 'This operation was interrupted before its result became durable. It will not be executed or rolled again automatically. Preserve this save for recovery.');
      this.db.prepare('INSERT INTO receipt_intents VALUES (?,?,?,?,?)').run(id, requestId, operationId, specification, now());
      return { existing: false };
    });
    if (intent.existing) return intent.result;
    return this._transaction(() => {
      const request = this.request(id, requestId);
      requireThat(request && ['pending','failed'].includes(request.status), 'REQUEST_CLOSED', 'The request was closed before this operation could finish.');
      const value = producer();
      requireThat(!value?.then, 'ASYNC_RECEIPT', 'Receipt producers must be synchronous. Complete network work first, then persist its result.');
      const result = json(value);
      this.db.prepare('INSERT INTO receipts VALUES (?,?,?,?,?,?,?)').run(id, requestId, operationId, specification, result, sha(result), now());
      return parse(result);
    });
  }
  // Never reparse every model response, campaign packet and image result just
  // to check one prior permission. Preserve the ordinary receipt checksum.
  requestReceipt(id, requestId, operationId) {
    this._campaign(id);
    requireThat(validId(requestId)&&validId(operationId),'INVALID_RECEIPT','A request and operation identity are required.');
    const row=this.db.prepare('SELECT * FROM receipts WHERE campaign_id=? AND request_id=? AND operation_id=?').get(id,requestId,operationId);
    return row?receiptValue(row):null;
  }
  receiptByOperation(id, operationId) {
    this._campaign(id);
    requireThat(validId(operationId), 'INVALID_RECEIPT', 'A stable operation identity is required.');
    const rows = this.db.prepare('SELECT * FROM receipts WHERE campaign_id=? AND operation_id=?').all(id, operationId);
    requireThat(rows.length <= 1, 'RECEIPT_COLLISION', 'This operation identity belongs to more than one campaign request.');
    if (!rows.length) return null;
    const row = rows[0];
    return { requestId: row.request_id, ...receiptValue(row) };
  }
  receipts(id, requestId, {chatRepliesOnly=false}={}) {
    this._campaign(id);
    return this.db.prepare(`SELECT * FROM receipts WHERE campaign_id=? AND request_id=? ${chatRepliesOnly?"AND operation_id GLOB 'player-input-chat:*'":""} ORDER BY created_at,operation_id`).all(id, requestId).map(receiptValue);
  }
  // Read only player replies for the visible parents. Keep the same receipt
  // checks and tie-break order as individual reads, including across restarts.
  chatReplies(id, requestIds) {
    requireThat(Array.isArray(requestIds)&&requestIds.length<=2000,'INVALID_LIMIT','Read replies for at most 2000 requests.');
    requireThat(requestIds.every(validId),'INVALID_ID','Invalid request identity.');
    this._campaign(id);
    const ids=[...new Set(requestIds)], replies=new Map();
    for(let start=0;start<ids.length;start+=800){
      const page=ids.slice(start,start+800);
      const rows=this.db.prepare(`SELECT request_id,operation_id,spec_json,result_json,result_hash,created_at
        FROM receipts WHERE campaign_id=? AND request_id IN (${page.map(()=>'?').join(',')})
        AND operation_id GLOB 'player-input-chat:*' ORDER BY request_id,created_at,operation_id`).all(id,...page);
      for(const row of rows){
        if(!replies.has(row.request_id))replies.set(row.request_id,[]);
        replies.get(row.request_id).push(receiptValue(row));
      }
    }
    return replies;
  }
  failRequest(id, requestId, error) {
    const safeError = { code: String(error?.code || 'REQUEST_FAILED').slice(0,100), message: String(error?.message || 'The request could not finish.').slice(0,2000) };
    if (safeError.code === 'PLAYER_ROLL_REQUIRED' && error?.details && typeof error.details === 'object') {
      const source = error.details, details = {};
      if (validId(source.operationId)) details.operationId = source.operationId;
      if (typeof source.purpose === 'string') details.purpose = source.purpose.slice(0,1000);
      if (typeof source.originalPurpose === 'string' && source.originalPurpose.trim())
        details.originalPurpose = source.originalPurpose.slice(0,1000);
      if (['advantage','disadvantage','normal'].includes(source.mode)) details.mode = source.mode;
      for (const key of ['sides','count','modifier','dc']) {
        if (source[key] === null) details[key] = null;
        else if (Number.isSafeInteger(source[key]) && Math.abs(source[key]) <= 1_000_000) details[key] = source[key];
      }
      safeError.details = details;
    }
    this._transaction(() => {
      const request = this.request(id, requestId);
      requireThat(request, 'REQUEST_MISSING', 'Request not found.');
      if (request.status === 'committed') return;
      requireThat(request.status !== 'abandoned', 'REQUEST_ABANDONED', 'This request was withdrawn.');
      this.db.prepare("UPDATE requests SET status='failed',error_json=?,updated_at=? WHERE campaign_id=? AND id=?").run(json(safeError), now(), id, requestId);
    });
    return this.request(id, requestId);
  }
  canWithdrawSetup(id, request) {
    if(request?.status!=='failed'||request.command?.kind!=='chat'||
       !['MODEL_REQUIRED','CONNECTION_REQUIRED'].includes(request.error?.code))return false;
    // Older builds could write these two setup receipts before noticing
    // there was no model. Never discard an intent with an uncertain result.
    const ops=this.db.prepare(`SELECT i.operation_id, i.spec_json, r.result_hash
      FROM receipt_intents i LEFT JOIN receipts r USING(campaign_id,request_id,operation_id)
      WHERE i.campaign_id=? AND i.request_id=?`).all(id,request.requestId);
    return ops.every(op=>op.result_hash&&(
      op.operation_id==='presentation:profile'&&op.spec_json===json({kind:'local-presentation-profile',version:1})||
      op.operation_id==='dm:capabilities'&&op.spec_json===json({version:1})));
  }
  abandonRequest(id, requestId) {
    this._transaction(() => {
      const request = this.request(id, requestId);
      requireThat(request && ['pending','failed'].includes(request.status), 'REQUEST_CLOSED', 'Only an unresolved request can be withdrawn.');
      requireThat(!this.db.prepare('SELECT 1 FROM receipt_intents WHERE campaign_id=? AND request_id=? LIMIT 1').get(id, requestId)||this.canWithdrawSetup(id,request), 'RECOVERY_REQUIRED', 'This request contains executed or unresolved operations. Recover it without discarding or rerolling them.');
      this.db.prepare("UPDATE requests SET status='abandoned',updated_at=? WHERE campaign_id=? AND id=?").run(now(), id, requestId);
    });
  }

  commit(id, { requestId, expectedRevision, state, evidence = {}, assistant = '', changed = true }) {
    // Exact retries and OOC answers still use the representation that owned
    // that request. A legacy save adopts deduplication on its next real change.
    const inlineContent=!!state.contentSnapshot && !!this.db.prepare(`
      SELECT CASE WHEN r.status='committed'
        THEN json_type(r.result_json,'$.state.contentSnapshot') IS NOT NULL
        ELSE ? AND json_type(c.state_json,'$.contentSnapshot') IS NOT NULL END AS inlineContent
      FROM campaigns c JOIN requests r ON c.id=r.campaign_id WHERE c.id=? AND r.id=?`
    ).get(changed?0:1,id,requestId)?.inlineContent;
    const packed=packState(state,inlineContent);state=packed.state;
    requireThat(typeof changed === 'boolean' && integer(expectedRevision), 'INVALID_COMMIT', 'Commit revision and changed flag are required.');
    const stateJson = validateState(state, id), evidenceJson = json(evidence), assistantJson = json(assistant);
    requireThat(typeof assistant === 'string' && assistant.length <= 1_000_000, 'INVALID_COMMIT', 'A complete assistant response is required.');
    const payloadHash = sha(json({ expectedRevision, state, evidence, assistant, changed }));
    this._transaction(() => {
      const previous = this._campaign(id);
      checkMediaEvidence(evidence,hash=>{if(!this.hasMediaTable||typeof hash!=='string')return null;const row=this.db.prepare('SELECT asset_json FROM media_assets WHERE campaign_id=? AND sha256=?').get(id,hash);return row?{asset:parse(row.asset_json)}:null;});
      const request = this.db.prepare('SELECT * FROM requests WHERE campaign_id=? AND id=?').get(id, requestId);
      requireThat(request, 'REQUEST_MISSING', 'The submitted request is not durable.');
      if (request.status === 'committed') {
        requireThat(request.payload_hash === payloadHash, 'COMMIT_COLLISION', 'This request already has an accepted result. Its evidence cannot be replaced.');
        return;
      }
      requireThat(['pending','failed'].includes(request.status), 'REQUEST_CLOSED', 'This request cannot be committed.');
      const unfinished = this.db.prepare('SELECT i.operation_id FROM receipt_intents i LEFT JOIN receipts r ON r.campaign_id=i.campaign_id AND r.request_id=i.request_id AND r.operation_id=i.operation_id WHERE i.campaign_id=? AND i.request_id=? AND r.operation_id IS NULL LIMIT 1').get(id, requestId);
      requireThat(!unfinished, 'OPERATION_UNCERTAIN', 'A started operation has no durable result. This turn cannot be accepted until the original evidence is recovered.');
      requireThat(previous.revision === expectedRevision && request.expected_revision === expectedRevision, 'STALE_REVISION', 'The accepted state changed before this turn could be saved.');
      requireThat(state.revision === expectedRevision + (changed ? 1 : 0), 'INVALID_REVISION', 'The next revision must advance exactly once for a changed turn.');
      const priorState=parse(previous.state_json);
      const comparable=priorState.contentSnapshot && !inlineContent ? packState(priorState).state : priorState;
      requireThat(json(objectRefs(state))===json(objectRefs(comparable)),'SOURCE_OBJECT_CHANGED','Accepted turns cannot replace their starter content, imported source archive or original ledgers.');
      this._writeObjects(packed.objects);
      this._checkObjects(state);
      requireThat(changed || stateJson === previous.state_json, 'OOC_STATE_CHANGE', 'An out-of-character response cannot change accepted campaign state.');
      const time = now(), stateHash = sha(stateJson);
      let headHash = previous.head_hash;
      if (changed) {
        const event = { request_id: requestId, revision: state.revision, predecessor_hash: previous.head_hash, evidence_json: evidenceJson, state_json: stateJson, state_hash: stateHash, assistant_json: assistantJson };
        headHash = eventHash(event);
        this.db.prepare('INSERT INTO accepted_events VALUES (?,?,?,?,?,?,?,?,?,?)').run(id, requestId, state.revision, previous.head_hash, headHash, evidenceJson, stateJson, stateHash, assistantJson, time);
        this.db.prepare("INSERT INTO projections VALUES (?,?,'queued',NULL)").run(id, state.revision);
      }
      const result = { requestId, revision: state.revision, state: parse(stateJson), assistant, evidence: parse(evidenceJson), changed, saved: true };
      this.db.prepare('UPDATE campaigns SET name=?,revision=?,state_json=?,state_hash=?,head_hash=?,updated_at=? WHERE id=? AND revision=?').run(state.name, state.revision, stateJson, stateHash, headHash, time, id, expectedRevision);
      this.db.prepare("UPDATE requests SET status='committed',error_json=NULL,result_json=?,payload_hash=?,updated_at=? WHERE campaign_id=? AND id=?").run(json(result), payloadHash, time, id, requestId);
      this.db.prepare("INSERT INTO transcript (campaign_id,request_id,role,content_json,revision,created_at) VALUES (?,?,'user',?,?,?)").run(id, requestId, request.input_json, state.revision, time);
      this.db.prepare("INSERT INTO transcript (campaign_id,request_id,role,content_json,revision,created_at) VALUES (?,?,'assistant',?,?,?)").run(id, requestId, assistantJson, state.revision, time);
    });
    // A fresh connection checks durable bytes independently of this writer's prepared statements.
    const reader = new DatabaseSync(this.path, { readOnly: true });
    try {
      const row = reader.prepare("SELECT result_json,payload_hash,status FROM requests WHERE campaign_id=? AND id=?").get(id, requestId);
      requireThat(row?.status === 'committed' && row.payload_hash === payloadHash, 'SAVE_UNVERIFIED', 'The commit readback did not match. Retry the same request identity.');
      const result = parse(row.result_json);
      requireThat(json(result.state) === stateJson, 'SAVE_UNVERIFIED', 'The accepted result did not match the saved state.');
      this._campaign(id, reader);
      return {...result,state:inflateState(result.state,hash=>this._object(hash))};
    } finally { reader.close(); }
  }

  history(id, limit = 100) {
    this._campaign(id);
    requireThat(Number.isSafeInteger(limit) && limit > 0 && limit <= 100_000, 'INVALID_LIMIT', 'Invalid transcript limit.');
    return this.db.prepare('SELECT * FROM (SELECT * FROM transcript WHERE campaign_id=? ORDER BY sequence DESC LIMIT ?) ORDER BY sequence').all(id, limit)
      .map(r => ({ id: String(r.sequence), requestId: r.request_id, role: r.role, content: parse(r.content_json), revision: r.revision, createdAt: r.created_at }));
  }
  historyForDM(id,limit=100) {
    this._campaign(id);
    requireThat(Number.isSafeInteger(limit) && limit>0 && limit<=100_000,'INVALID_LIMIT','Invalid history limit.');
    return this.db.prepare('SELECT * FROM (SELECT * FROM transcript_context WHERE campaign_id=? ORDER BY sequence DESC LIMIT ?) ORDER BY sequence').all(id,limit)
      .map(r=>({id:String(r.sequence),requestId:r.request_id,role:r.role,content:parse(r.content_json),revision:r.revision,createdAt:r.created_at}));
  }
  searchTranscript(id, query, limit = 200) {
    this._campaign(id);
    requireThat(typeof query === 'string' && query.length <= 500 && !query.includes('\0'), 'INVALID_QUERY', 'Enter a search phrase of at most 500 characters.');
    requireThat(Number.isSafeInteger(limit) && limit > 0 && limit <= 1000, 'INVALID_LIMIT', 'Search can return between 1 and 1000 matching entries.');
    const phrase = query.trim();
    if (!phrase) return [];
    // Search the decoded message rather than its JSON escapes. instr treats SQL
    // wildcard characters as literal text; both campaign and phrase are bound.
    // Search only accepted replies in this campaign, including saves from
    // before roll replies were indexed. Return the original chat bubble.
    const results = this.db.prepare(`SELECT * FROM (
      SELECT sequence,request_id,role,content_json,revision,created_at,
             NULL AS parent_id,NULL AS operation_id,NULL AS result_json,NULL AS result_hash,NULL AS spec_json
        FROM transcript WHERE campaign_id=? AND instr(lower(json_extract(content_json,'$')),lower(?))>0
      UNION ALL
      SELECT t.sequence,json_extract(r.result_json,'$.replyRequestId'),'user',NULL,t.revision,r.created_at,
             t.request_id,r.operation_id,r.result_json,r.result_hash,r.spec_json
        FROM receipts r JOIN transcript t ON t.campaign_id=r.campaign_id AND t.request_id=r.request_id AND t.role='user'
        WHERE r.campaign_id=? AND r.operation_id GLOB 'player-input-chat:*'
          AND instr(lower(json_extract(r.result_json,'$.input')),lower(?))>0
      ) ORDER BY sequence DESC, parent_id IS NOT NULL DESC, created_at DESC, operation_id DESC LIMIT ?`)
      .all(id,phrase,id,phrase,limit);
    return results.reverse().map(r=>({
      id:r.parent_id?'reply-'+r.request_id:String(r.sequence),requestId:r.request_id,
      ...(r.parent_id?{parentRequestId:r.parent_id}:{}),role:r.role,
      content:r.parent_id?receiptValue(r).result.input:parse(r.content_json),revision:r.revision,createdAt:r.created_at
    }));
  }
  // Keyset pagination over the event index. Never deserialize a saved world or
  // pass private operation receipts to the journal just to show an entry.
  journalPage(id, {before=null,query=''}={}) {
    this._campaign(id);
    requireThat(before===null || Number.isSafeInteger(before)&&before>0,'INVALID_QUERY','Invalid journal cursor.');
    requireThat(typeof query==='string' && query.length<=500 && !query.includes('\0'),'INVALID_QUERY','Invalid journal search.');
    const phrase=query.trim();
    const rows=this.db.prepare(`SELECT a.revision,a.request_id,a.created_at,
      json_extract(a.assistant_json,'$') AS reply, json_extract(t.content_json,'$') AS prompt
      FROM accepted_events a LEFT JOIN transcript_context t
        ON t.campaign_id=a.campaign_id AND t.request_id=a.request_id AND t.role='user'
      WHERE a.campaign_id=? AND a.revision<? AND json_extract(a.evidence_json,'$.gameplayChanged') IS NOT 0
        ${phrase?"AND (instr(lower(json_extract(a.assistant_json,'$')),lower(?)) OR instr(lower(json_extract(t.content_json,'$')),lower(?)))":''}
      ORDER BY a.revision DESC LIMIT 21`).all(id,before??Number.MAX_SAFE_INTEGER,...(phrase?[phrase,phrase]:[]));
    const entries=rows.slice(0,20).map(r=>({id:r.request_id,requestId:r.request_id,revision:r.revision,createdAt:r.created_at,
      title:typeof r.prompt==='string'?r.prompt:'', text:typeof r.reply==='string'?r.reply:''}));
    return {entries,nextBefore:rows.length>20?entries.at(-1).revision:null};
  }
  events(id) {
    this._campaign(id);
    return this.db.prepare('SELECT * FROM accepted_events WHERE campaign_id=? ORDER BY revision').all(id).map(r => ({ requestId: r.request_id, revision: r.revision, predecessorHash: r.predecessor_hash, hash: r.event_hash, evidence: parse(r.evidence_json), state: parse(r.state_json), assistant: parse(r.assistant_json), createdAt: r.created_at }));
  }
  notes(id) {
    this._campaign(id);
    return this.db.prepare('SELECT * FROM notes WHERE campaign_id=? ORDER BY updated_at DESC,id').all(id).map(r => ({ ...parse(r.value_json), revision: r.revision, updatedAt: r.updated_at }));
  }
  saveNote(id, { id: noteId = randomUUID(), title = '', body = '', tags = [], expectedRevision = 0 }) {
    requireThat(validId(noteId) && integer(expectedRevision), 'INVALID_NOTE', 'A valid note identity and revision are required.');
    requireThat(typeof title === 'string' && title.length <= 200 && typeof body === 'string' && body.length <= 500_000 && Array.isArray(tags) && tags.length <= 100 && tags.every(t => typeof t === 'string' && t.length <= 100), 'INVALID_NOTE', 'The note is invalid or too large.');
    const value = json({ id: noteId, title, body, tags }), time = now();
    this._transaction(() => {
      this._campaign(id);
      const old = this.db.prepare('SELECT revision FROM notes WHERE campaign_id=? AND id=?').get(id, noteId);
      requireThat((old?.revision || 0) === expectedRevision && (old || !this.db.prepare('SELECT 1 FROM note_history WHERE campaign_id=? AND id=? LIMIT 1').get(id,noteId)), 'STALE_NOTE', 'This note was edited elsewhere. Reload it before saving.');
      this.db.prepare('INSERT INTO notes VALUES (?,?,?,?,?) ON CONFLICT(campaign_id,id) DO UPDATE SET revision=excluded.revision,value_json=excluded.value_json,updated_at=excluded.updated_at').run(id, noteId, expectedRevision + 1, value, time);
      this.db.prepare('INSERT INTO note_history VALUES (?,?,?,?,?)').run(id, noteId, expectedRevision + 1, value, time);
    });
    return { ...parse(value), revision: expectedRevision + 1, updatedAt: time };
  }
  removeNote(id,{id:noteId,expectedRevision}) {
    requireThat(typeof noteId==='string'&&noteId.length>0&&Number.isSafeInteger(expectedRevision)&&expectedRevision>0,'INVALID_NOTE','A saved note and revision are required.');
    this._transaction(()=>{
      this._campaign(id);
      const result=this.db.prepare('DELETE FROM notes WHERE campaign_id=? AND id=? AND revision=?').run(id,noteId,expectedRevision);
      requireThat(result.changes===1,'STALE_NOTE','This note has changed. Reopen it before removing it.');
      // note_history is immutable. A deletion marker prevents obsolete drafts
      // from becoming a new note with an old identity.
      this.db.prepare('INSERT INTO note_history VALUES (?,?,?,?,?)').run(id,noteId,expectedRevision+1,json({id:noteId,removed:true}),now());
    });
    return {removed:noteId};
  }
  preferences(id) { this._campaign(id); const r = this.db.prepare('SELECT * FROM preferences WHERE campaign_id=?').get(id); return r ? parse(r.value_json) : {}; }
  savePreferences(id, value) {
    const encoded = json(value);
    requireThat(encoded.length < 100_000, 'INVALID_PREFERENCES', 'Preferences are too large.');
    this._transaction(() => { this._campaign(id); this.db.prepare('INSERT INTO preferences VALUES (?,1,?) ON CONFLICT(campaign_id) DO UPDATE SET revision=preferences.revision+1,value_json=excluded.value_json').run(id, encoded); });
    return parse(encoded);
  }
  projections(id) { this._campaign(id); return this.db.prepare('SELECT revision,status,receipt_json FROM projections WHERE campaign_id=? ORDER BY revision').all(id).map(r => ({ revision: r.revision, status: r.status, receipt: r.receipt_json ? parse(r.receipt_json) : null })); }
  queuedRevisions(id) {
    this._campaign(id);
    return this.db.prepare("SELECT revision FROM projections WHERE campaign_id=? AND status='queued' ORDER BY revision").all(id);
  }
  completeProjection(id, revision, receipt) {
    this._transaction(() => {
      this._campaign(id);
      const row = this.db.prepare('SELECT * FROM projections WHERE campaign_id=? AND revision=?').get(id, revision);
      requireThat(row, 'PROJECTION_MISSING', 'No accepted revision exists for this projection.');
      const data = json(receipt);
      requireThat(row.status !== 'complete' || row.receipt_json === data, 'PROJECTION_COLLISION', 'This projection already has a different completion receipt.');
      this.db.prepare("UPDATE projections SET status='complete',receipt_json=? WHERE campaign_id=? AND revision=?").run(data, id, revision);
    });
  }

  /** Read only accepted presentation evidence for the visible transcript page.
   * Do not inflate imported source archives or parse any campaign state here. */
  visualEvidence(id,requestIds) {
    requireThat(validId(id),'INVALID_ID','Invalid campaign identity.');
    requireThat(Array.isArray(requestIds)&&requestIds.length<=2000,'INVALID_LIMIT','Read visual evidence for at most 2000 requests.');
    requireThat(requestIds.every(validId),'INVALID_ID','Invalid request identity.');
    requireThat(this.db.prepare('SELECT id FROM campaigns WHERE id=?').get(id),'CAMPAIGN_MISSING','That campaign was not found in this save folder.');
    const ids=[...new Set(requestIds)],result=new Map();
    for(let offset=0;offset<ids.length;offset+=800){
      const chunk=ids.slice(offset,offset+800);
      // Changed turns already have a separate, compact evidence record. Only
      // OOC / unchanged replies need extraction from the full saved result.
      const rows=this.db.prepare(`SELECT r.id,
        json_extract(e.evidence_json,'$.sheetChanges') AS sheet,
        CASE WHEN e.request_id IS NULL THEN json_extract(r.result_json,'$.evidence.rolls')
             ELSE json_extract(e.evidence_json,'$.rolls') END AS rolls,
        CASE WHEN e.request_id IS NULL THEN json_extract(r.result_json,'$.evidence.outcomes')
             ELSE json_extract(e.evidence_json,'$.outcomes') END AS outcomes
        FROM requests r LEFT JOIN accepted_events e
          ON e.campaign_id=r.campaign_id AND e.request_id=r.id
        WHERE r.campaign_id=? AND r.status='committed' AND r.id IN (${chunk.map(()=>'?').join(',')})`).all(id,...chunk);
      for(const row of rows){
        const values=row.outcomes?parse(row.outcomes):[];
        const publicRolls=publicRollRecord(row.rolls?parse(row.rolls):[], values);
        const sheetChanges=publicSheetRecord(row.sheet?parse(row.sheet):[]);
        result.set(row.id,{
          outcomes:Array.isArray(values)?values.filter(item=>['visual','visual-unavailable'].includes(item?.kind)&&item.schemaVersion===1):[],
          ...(publicRolls.length?{publicRolls}:{}),
          ...(sheetChanges.length?{sheetChanges}:{})
        });
      }
    }
    return result;
  }
  // Consult accepted visual outcomes only, never private world or preparation.
  scenePicture(id,scene,label){
    const record=this.db.prepare(`SELECT o.value AS picture FROM
      (SELECT r.id,CASE WHEN e.request_id IS NULL THEN json_extract(r.result_json,'$.evidence.outcomes')
                ELSE json_extract(e.evidence_json,'$.outcomes') END AS outcomes
       FROM requests r LEFT JOIN accepted_events e ON e.request_id=r.id AND e.campaign_id=r.campaign_id
       WHERE r.campaign_id=? AND r.status='committed' ORDER BY r.rowid DESC LIMIT 400 OFFSET 500) v,
      json_each(v.outcomes) o, json_each(o.value,'$.subjects') s
      WHERE json_extract(o.value,'$.kind')='visual' AND json_extract(o.value,'$.schemaVersion')=1
        AND json_extract(o.value,'$.asset.id') NOT LIKE 'atlas:%'
        AND json_extract(s.value,'$.kind')='scene' AND json_extract(s.value,'$.id')=?
        AND json_extract(s.value,'$.label')=? COLLATE NOCASE LIMIT 1`).get(id,scene,label);
    return record?parse(record.picture):null;
  }
  hasMissingScene(id,scene,label) {
    this._campaign(id);
    return !!this.db.prepare(`SELECT 1 FROM requests AS r,
      json_each(r.result_json,'$.evidence.outcomes') AS o,
      json_each(o.value,'$.subjects') AS s
      WHERE r.campaign_id=? AND r.status='committed'
      AND json_extract(o.value,'$.kind')='visual-unavailable'
      AND json_extract(o.value,'$.schemaVersion')=1
      AND json_extract(s.value,'$.kind')='scene'
      AND json_extract(s.value,'$.id')=? AND json_extract(s.value,'$.label')=? LIMIT 1`).get(id,scene,label);
  }

  visualHistory(id,limit=400) {
    this._campaign(id);requireThat(integer(limit)&&limit>0&&limit<=2000,'INVALID_LIMIT','Invalid visual history limit.');
    return this.db.prepare("SELECT json_extract(result_json,'$.evidence.outcomes') AS outcomes FROM requests WHERE campaign_id=? AND status='committed' ORDER BY updated_at DESC LIMIT ?").all(id,limit).flatMap(row=>row.outcomes?parse(row.outcomes):[]).filter(item=>['visual','visual-unavailable'].includes(item?.kind)&&item.schemaVersion===1).map(item=>clone(item));
  }

  // Explicit migration only. Verify every original against the source before
  // taking a write lock. No network call or change to gameplay inside the lock.
  async streamLegacyReferences(id, images) {
    const before=this._campaign(id), replacements=[];
    for(const asset of this.listMedia(id)) {
      const map=images.atlas?.streamDescriptor(asset);
      if(!map&&!['openai-web','wikimedia-commons','cleveland-art'].includes(asset.provider))continue;
      const saved=this.getMedia(id,asset.sha256);
      if(!saved.data)continue;
      let source=map||asset;
      if(!isStreamedReference(source)){
        const candidate=images.get(asset.id);
        requireThat(candidate?.id===asset.id && candidate.sourceCommit===asset.sourceCommit &&
          candidate.sourceUrl===asset.sourceUrl,'MEDIA_MISSING','Original artwork source is missing or has changed.');
        source={...asset,streamUrl:candidate.downloadUrl,sourceBytes:candidate.bytes};
      }
      requireThat(validStreamSource(source),'MEDIA_INVALID','Invalid artwork source.');
      const {data}=await images.load(asset.id,source);
      requireThat(saved.data.equals(data),'MEDIA_INTEGRITY','The original artwork no longer matches this save.');
      replacements.push({original:json(asset),replacement:json(validatedMediaAsset(source,data)),hash:asset.sha256});
    }
    if(!replacements.length)return 0;
    this._transaction(()=>{
      requireThat(this._campaign(id).head_hash===before.head_hash,'STALE_REVISION','Campaign changed during verification.');
      withMaintenanceGuards(this.db,['immutable_media_update'],()=>{
        const update=this.db.prepare("UPDATE media_assets SET asset_json=?,data_base64='' WHERE campaign_id=? AND sha256=? AND asset_json=? AND data_base64<>''");
        for(const row of replacements){
          requireThat(update.run(row.replacement,id,row.hash,row.original).changes===1,'MEDIA_INTEGRITY','Saved artwork changed during verification.');
        }
      });
      validateExport(this._exportPayload(id));
    });
    return replacements.length;
  }

  /** External art retains only a verified source and subject binding. */
  putMedia(id,{asset,data}) {
    // Only the shipped, hash-pinned catalogue can introduce a new link
    // without first downloading the bytes for review.
    const preset=data===null&&[...riversideArt,...portraitArt].find(([,entry])=>entry.asset.id===asset.id);
    if(data===null)requireThat(preset&&Object.entries(preset[1].asset).every(([k,v])=>asset[k]===v),
      'MEDIA_INVALID','Only reviewed catalogue artwork can be linked directly.');
    const bytes=preset?null:Buffer.from(data),metadata=preset?checkedMediaMetadata(asset,preset[1].asset):validatedMediaAsset(asset,bytes);
    const streamed=isStreamedReference(metadata),encoded=streamed?'':bytes.toString('base64');
    this._transaction(()=>{
      this._campaign(id);
      const existing=this.db.prepare('SELECT * FROM media_assets WHERE campaign_id=? AND sha256=?').get(id,metadata.sha256);
      if(existing){
        const checked=mediaRow(existing,id);
        requireThat(checked.data&&bytes?checked.data.equals(bytes):streamed&&checked.asset.id===metadata.id,'MEDIA_INTEGRITY','Saved image identity changed.');
        return;
      }
      const rows=this.db.prepare("SELECT asset_json,data_base64<>'' AS embedded FROM media_assets WHERE campaign_id=?").all(id);
      const total=rows.reduce((sum,row)=>sum+(row.embedded?parse(row.asset_json).bytes:0),0);
      requireThat(rows.length<512&&total+(streamed?0:bytes.length)<=MAX_CAMPAIGN_MEDIA_BYTES,'MEDIA_TOO_LARGE','This campaign has reached its media limit. Existing images and play are preserved.');
      this.db.prepare('INSERT INTO media_assets VALUES (?,?,?,?,?)').run(id,metadata.sha256,json(metadata),encoded,now());
    });
    const saved=this.getMedia(id,metadata.sha256);
    requireThat(saved?.data&&bytes?saved.data.equals(bytes):streamed&&saved?.asset.id===metadata.id,'SAVE_UNVERIFIED','Image save readback failed.');
    return metadata;
  }
  hasMedia(id,hash) {
    this._campaign(id);requireThat(typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash),'MEDIA_INVALID','Invalid image identity.');
    return this.hasMediaTable&&!!this.db.prepare('SELECT 1 FROM media_assets WHERE campaign_id=? AND sha256=?').get(id,hash);
  }

  getMedia(id,hash) {
    this._campaign(id);requireThat(typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash),'MEDIA_INVALID','Invalid image identity.');
    if(!this.hasMediaTable)return null;
    const row=this.db.prepare('SELECT * FROM media_assets WHERE campaign_id=? AND sha256=?').get(id,hash);
    return row?mediaRow(row,id):null;
  }
  listMedia(id) {
    this._campaign(id);if(!this.hasMediaTable)return [];
    return this.db.prepare('SELECT sha256,asset_json FROM media_assets WHERE campaign_id=? ORDER BY sha256').all(id).map(row=>{const asset=parse(row.asset_json);requireThat(asset.sha256===row.sha256&&/^[a-f0-9]{64}$/.test(row.sha256)&&(asset.provider==='openai-web'?webAssetValid(asset):publicMediaURL(asset.sourceUrl)),'MEDIA_INTEGRITY','Image metadata is damaged.');return clone(asset);});
  }

  _exportPayload(id,deferObjects=false) {
    const campaign = { ...this._campaign(id) };
    const tables = {};
    for (const table of ['requests','receipt_intents','receipts','accepted_events','transcript','notes','note_history','preferences','projections']) {
      const order = table === 'transcript' ? 'sequence' : table === 'accepted_events' || table === 'projections' ? 'revision' : 'rowid';
      tables[table] = this.db.prepare(`SELECT * FROM ${table} WHERE campaign_id=? ORDER BY ${order}`).all(id).map(r => ({ ...r }));
    }
    const references=new Map();
    if(!deferObjects)for(const encoded of [campaign.state_json,campaign.initial_json,...tables.accepted_events.map(e=>e.state_json)])for(const ref of objectRefs(parse(encoded)))references.set(ref.hash,ref);
    const objects=[...references.keys()].sort().map(hash=>{const object=this._object(hash);requireThat(object,'SOURCE_OBJECT_MISSING','The campaign is missing an immutable source object.');return {...object};});
    const media=this.hasMediaTable?this.db.prepare('SELECT * FROM media_assets WHERE campaign_id=? ORDER BY sha256').all(id).map(row=>{
      const {asset}=mediaRow(row,id);
      return {...row,data_base64:isStreamedReference(asset)?'':row.data_base64};
    }):[];
    const drafts=this.campaignWork(id).body.drafts;
    return { campaign, ...tables, ...(objects.length?{immutable_objects:objects}:{}),...(media.length?{media_assets:media}:{}),
      ...(drafts?.length?{privateDrafts:drafts}:{}) };
  }
  exportCampaign(id, path) {
    let payload;
    // A consistent read transaction includes committed state and all pending receipts.
    this.db.exec('BEGIN');
    try { payload = this._exportPayload(id); this.db.exec('COMMIT'); } catch (e) { try { this.db.exec('ROLLBACK'); } catch {} throw diskError(e); }
    validateExport(payload);
    const envelope = { format: 'solo-dnd-world-save', schemaVersion: VERSION, exportedAt: now(), payload, sha256: sha(json(payload,{maxBytes:MAX_SAVE_BYTES})) };
    const bytes = json(envelope,{maxBytes:MAX_SAVE_BYTES});
    atomicNewFile(resolve(path), bytes);
    const readback = readFileSync(resolve(path), 'utf8');
    requireThat(sha(readback) === sha(bytes), 'EXPORT_UNVERIFIED', 'The exported file did not match its readback.');
    return { path: resolve(path), campaignId: id, revision: payload.campaign.revision, sha256: sha(bytes), includes: ['campaign','accepted history','conversation','pending operations','notes','preferences','embedded content and assets'], containsCredentials: false };
  }
  importCampaign(path, { validateState: validateImportedState } = {}) {
    const file = resolve(path);
    requireThat(lstatSync(file).isFile() && lstatSync(file).size <= MAX_SAVE_BYTES, 'INVALID_EXPORT', 'Select a supported portable campaign save.');
    let envelope;
    try { envelope = parse(readFileSync(file, 'utf8')); } catch { fail('INVALID_EXPORT', 'The selected file is not a valid portable save.'); }
    requireThat(envelope?.format === 'solo-dnd-world-save' && envelope.schemaVersion === VERSION, 'SCHEMA_UNSUPPORTED', 'This export format or schema is unsupported.');
    requireThat(sha(json(envelope.payload,{maxBytes:MAX_SAVE_BYTES})) === envelope.sha256, 'CORRUPT_EXPORT', 'The export checksum does not match. No campaign was imported.');
    validateExport(envelope.payload);
    const data = envelope.payload, id = randomUUID(), originalId = data.campaign.id;
    const current = parse(data.campaign.state_json); current.id = id;
    const stateJson = validateState(current, id);
    if (validateImportedState) {
      requireThat(typeof validateImportedState === 'function', 'INVALID_VALIDATOR', 'Import validation must be a synchronous function.');
      const checked = validateImportedState(inflateState(clone(current),hash=>(data.immutable_objects||[]).find(o=>o.hash===hash)));
      requireThat(!checked?.then, 'INVALID_VALIDATOR', 'Import validation must complete before anything is saved.');
    }
    this._transaction(() => {
      const c = data.campaign;
      this._writeObjects(data.immutable_objects||[]);
      const origin = { importedFrom: originalId, exportSha256: envelope.sha256, importedAt: now(), previousOrigin: parse(c.origin_json) };
      this.db.prepare('INSERT INTO campaigns VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id, c.name, c.revision, stateJson, sha(stateJson), c.initial_json, c.initial_hash, c.head_hash, json(origin), c.created_at, now());
      if(data.privateDrafts?.length){
        const encoded=json({drafts:data.privateDrafts});
        this.db.prepare('INSERT INTO campaign_work VALUES (?,?,?,?,?,?)').run(id,1,encoded,sha(encoded),'null','{}');
      }
      for(const row of data.media_assets||[])this.db.prepare('INSERT INTO media_assets VALUES (?,?,?,?,?)').run(id,row.sha256,row.asset_json,isStreamedReference(parse(row.asset_json))?'':row.data_base64,row.created_at);
      for (const table of ['requests','receipt_intents','receipts','accepted_events','transcript','notes','note_history','preferences','projections']) {
        for (const source of data[table]) {
          const row = { ...source, campaign_id: id };
          if (table === 'transcript') delete row.sequence;
          const keys = Object.keys(row);
          this.db.prepare(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map(k => row[k]));
        }
      }
    });
    this.load(id);
    return { id, state: this.load(id), importedFrom: originalId, revision: current.revision };
  }
  /** Use before a future registered migration; backup is a SQLite snapshot, never a live file copy. */
  backupDatabase(path) {
    const target = resolve(path);
    requireThat(!existsSync(target), 'FILE_EXISTS', 'Choose a new backup filename. Existing backups are never overwritten.');
    try {
      this.db.prepare('VACUUM INTO ?').run(target);
      chmodSync(target, 0o600);
      const verify = new DatabaseSync(target, { readOnly: true });
      try {
        requireThat(verify.prepare('PRAGMA integrity_check').get().integrity_check === 'ok', 'BACKUP_UNVERIFIED', 'The database backup did not pass its integrity check.');
        const snapshot=Object.create(this);snapshot.db=verify;
        snapshot.hasMediaTable=!!verify.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='media_assets'").get();
        snapshot.hasObjects=!!verify.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='immutable_objects'").get();
        for(const row of verify.prepare('SELECT id FROM campaigns').all())validateExport(snapshot._exportPayload(row.id));
      }
      finally { verify.close(); }
      return { path: target, schemaVersion: VERSION, verified: true };
    } catch (e) { throw diskError(e); }
  }
  close() { checkedHeads.delete(this.db); this.db?.close(); this.db = null; }
}

const EXPORT_COLUMNS = {
 requests: ['campaign_id','id','expected_revision','input_json','command_json','fingerprint','status','error_json','result_json','payload_hash','created_at','updated_at'],
  receipt_intents: ['campaign_id','request_id','operation_id','spec_json','created_at'],
 receipts: ['campaign_id','request_id','operation_id','spec_json','result_json','result_hash','created_at'],
 accepted_events: ['campaign_id','request_id','revision','predecessor_hash','event_hash','evidence_json','state_json','state_hash','assistant_json','created_at'],
 transcript: ['sequence','campaign_id','request_id','role','content_json','revision','created_at'],
 notes: ['campaign_id','id','revision','value_json','updated_at'],
 note_history: ['campaign_id','id','revision','value_json','created_at'],
 preferences: ['campaign_id','revision','value_json'], projections: ['campaign_id','revision','status','receipt_json']
};

// A local snapshot has known tables of flat SQL records. Size each encoded
// row, including its JSON escaping, instead of building a second database-
// sized string. Non-table fields and external exports use the full validator.
function validateSnapshotSize(payload){
  const header={...payload};
  let upper=0;
  for(const table of Object.keys(EXPORT_COLUMNS)){
    const rows=payload[table];
    header[table]=[];
    for(const row of rows){
      upper+=3; // braces and row separator
      for(const [key,value] of Object.entries(row)){
        requireThat(value===null||typeof value==='string'||Number.isFinite(value),'INVALID_DATA','Invalid SQLite value.');
        upper+=key.length*6+4; // key, quotes, colon and comma
        // Quotes and backslashes can double a UTF-8 string. Control
        // characters and unmatched surrogates can expand further.
        upper+=typeof value==='string'?2+(/[\u0000-\u001f\ud800-\udfff]/.test(value)?6*value.length:2*Buffer.byteLength(value)):32;
      }
    }
  }
  let bytes=Buffer.byteLength(json(header,{maxBytes:MAX_SAVE_BYTES}));
  if(upper+bytes<=MAX_SAVE_BYTES)return;
  for(const table of Object.keys(EXPORT_COLUMNS)){
    bytes+=Math.max(0,payload[table].length-1);
    for(const row of payload[table])bytes+=Buffer.byteLength(JSON.stringify(row));
  }
  requireThat(bytes<=MAX_SAVE_BYTES,'DATA_TOO_LARGE','The save exceeds the supported size.');
}
function validateExport(payload,localSnapshot=null) {
  if(!localSnapshot)json(payload,{maxBytes:MAX_SAVE_BYTES});
  const c = payload?.campaign;
  if(payload?.privateDrafts!==undefined){
    requireThat(Array.isArray(payload.privateDrafts)&&payload.privateDrafts.length<=25&&
      payload.privateDrafts.every(row=>row&&typeof row.lane==='string'&&integer(row.revision)&&row.revision<=c?.revision),
      'INVALID_EXPORT','Invalid private preparation history.');
    json(payload.privateDrafts,{maxBytes:500000});
  }
  requireThat(c && validId(c.id), 'INVALID_EXPORT', 'The exported campaign identity is invalid.');
  requireThat(json(Object.keys(c).sort()) === json(['id','name','revision','state_json','state_hash','initial_json','initial_hash','head_hash','origin_json','created_at','updated_at'].sort()), 'INVALID_EXPORT', 'The campaign header has unsupported fields.');
  const state = parse(c.state_json), initial = parse(c.initial_json);
  const media=new Map();let mediaBytes=0;
  requireThat(payload.media_assets===undefined||Array.isArray(payload.media_assets),'INVALID_EXPORT','Image assets must be a list.');
  requireThat((payload.media_assets||[]).length<=512,'MEDIA_TOO_LARGE','Too many archived images.');
  for(const row of payload.media_assets||[]){const checked=mediaRow(row,c.id);requireThat(!media.has(row.sha256),'INVALID_EXPORT','Duplicate image assets.');media.set(row.sha256,checked);mediaBytes+=checked.data?.length??0;}
  requireThat(mediaBytes<=MAX_CAMPAIGN_MEDIA_BYTES,'MEDIA_TOO_LARGE','The image archive exceeds its size limit.');
  const objects=new Map();
  requireThat(payload.immutable_objects===undefined||Array.isArray(payload.immutable_objects),'INVALID_EXPORT','Immutable source objects must be a list.');
  function addObject(object) {
    requireThat(object&&json(Object.keys(object).sort())===json(['hash','kind','value_json'])&&typeof object.value_json==='string'&&/^[a-f0-9]{64}$/.test(object.hash)&&!objects.has(object.hash)&&OBJECT_SLOTS.some(([parent,field])=>object.kind===kindFor(parent,field)),'INVALID_EXPORT','Invalid or repeated source object.');
    requireThat(sha(object.value_json)===object.hash,'CORRUPT_EXPORT','Source object checksum does not match.');json(parse(object.value_json));objects.set(object.hash,object);
  }
  for(const object of payload.immutable_objects||[])addObject(object);
  const starterHash=initial.contentSnapshotRef || (initial.contentSnapshot && sha(json(initial.contentSnapshot)));
  const externalRefs=[];
  function checkReferences(value,accepted=true) {
    if('contentSnapshotRef' in value) {
      requireThat(!('contentSnapshot' in value) && typeof value.contentSnapshotRef==='string' &&
        /^[a-f0-9]{64}$/.test(value.contentSnapshotRef) && value.contentSnapshotRef===starterHash,
        'CORRUPT_EXPORT','Invalid or conflicting starter content.');
    }
    for(const ref of objectRefs(value)){
      if(localSnapshot&&!objects.has(ref.hash)){
        if(!accepted){externalRefs.push(ref);continue;}
        const object=localSnapshot._object(ref.hash);
        requireThat(object,'SOURCE_OBJECT_MISSING','The campaign is missing an immutable source object.');
        addObject({...object});
      }
      requireThat(objects.get(ref.hash)?.kind===ref.kind,'CORRUPT_EXPORT','A saved source reference is missing its original bytes.');
    }
  }
  checkReferences(state);checkReferences(initial);
  validateState(state, c.id); validateState(initial);
  requireThat(state.revision === c.revision && sha(c.state_json) === c.state_hash && sha(c.initial_json) === c.initial_hash && initial.revision === 0, 'CORRUPT_EXPORT', 'Exported state or initialization failed integrity validation.');
  let head = c.initial_hash, revision = 0, latestState = initial;
  const requestMap = new Map(), committed = new Map();
  for (const [table, columns] of Object.entries(EXPORT_COLUMNS)) {
    requireThat(Array.isArray(payload[table]), 'INVALID_EXPORT', `The ${table} records are missing.`);
    const expectedColumns = json([...columns].sort());
    for (const row of payload[table]) {
      requireThat(row && json(Object.keys(row).sort()) === expectedColumns && row.campaign_id === c.id, 'INVALID_EXPORT', 'An exported record contains invalid columns or belongs to another campaign.');
      for (const [key, value] of Object.entries(row)) if (key.endsWith('_json') && value !== null) {
        // Validate these large records at the point of use below. Their
        // canonical encodings must still match in full, byte for byte.
        if (table==='requests' && key==='result_json' && row.status==='committed') continue;
        if (table==='accepted_events' && key==='state_json') continue;
        const parsed=parse(value);
        parsedEncoding(parsed,checkedParsed(parsed));
      }
    }
  }
  const eventsByRequest=new Map(payload.accepted_events.map(e=>[e.request_id,e]));
  requireThat(eventsByRequest.size===payload.accepted_events.length,'CORRUPT_EXPORT','Duplicate event for one request.');
  let unresolved = 0;
  for (const r of payload.requests) {
    requireThat(validId(r.id) && !requestMap.has(r.id) && integer(r.expected_revision), 'INVALID_EXPORT', 'Duplicate or invalid request in export.');
    requireThat(r.fingerprint === sha(json({ expectedRevision: r.expected_revision, input: parse(r.input_json), command: parse(r.command_json) })), 'CORRUPT_EXPORT', 'A request fingerprint does not match.');
    requireThat(['pending','failed','committed','abandoned'].includes(r.status), 'INVALID_EXPORT', 'Unknown request status.');
    if (r.status === 'pending' || r.status === 'failed') { unresolved++; requireThat(r.expected_revision === c.revision, 'CORRUPT_EXPORT', 'Pending request does not match the accepted revision.'); }
    if (r.status === 'committed') {
      const result = parse(r.result_json);
      const ordered=checkedParsed(result);
      // An encoded JSON scalar can grow when normalizing exponents or
      // escapes. Above the conservative bound measure the exact encoding.
      if(typeof r.result_json!=='string'||r.result_json.length*32>=MAX_JSON_BYTES)parsedEncoding(result,ordered);
      checkMediaEvidence(result.evidence,hash=>media.get(hash));
      const event=eventsByRequest.get(r.id);
      checkReferences(result.state,!!event);
      const encodedState=parsedEncoding(result.state,ordered);
      // State is the final key of the canonical payload. Feed its already
      // checked encoding directly into the digest and the event comparison.
      const prefix=json({assistant:result.assistant,changed:result.changed,evidence:result.evidence,expectedRevision:r.expected_revision}).slice(0,-1)+',"state":';
      requireThat(Buffer.byteLength(prefix)+Buffer.byteLength(encodedState)+1<=MAX_JSON_BYTES,'DATA_TOO_LARGE','The save exceeds the supported size.');
      const digest=createHash('sha256').update(prefix).update(encodedState).update('}').digest('hex');
      requireThat(digest === r.payload_hash && result.requestId === r.id && result.revision === r.expected_revision + (result.changed ? 1 : 0), 'CORRUPT_EXPORT', 'A committed result failed integrity validation.');
      if(event){
        checkState(result.state);
        // Exact canonical equality validates the nested event state as
        // well. Reject alternate encodings, extra fields and stale revisions.
        requireThat(result.changed===true && encodedState===event.state_json, 'CORRUPT_EXPORT', 'An accepted event does not match its committed request.');
        requireThat(result.state.revision===event.revision,'CORRUPT_EXPORT','An accepted state has the wrong revision.');
      }
      committed.set(r.id,{revision:result.revision,assistant:json(result.assistant)});
    }
    requestMap.set(r.id, r);
  }
  if(localSnapshot){
    for(const ref of externalRefs)requireThat(objects.get(ref.hash)?.kind===ref.kind,'CORRUPT_EXPORT','A saved source reference is missing its original bytes.');
    if(objects.size)payload.immutable_objects=[...objects.values()];
    validateSnapshotSize(payload);
  }
  requireThat(unresolved <= 1, 'INVALID_EXPORT', 'The export contains competing unresolved requests.');
  // An operation ID is unique only within a request. Index both columns
  // independently and consume exactly one matching intent per receipt.
  const outstanding=new Map();
  for (const intent of payload.receipt_intents) {
    requireThat(requestMap.has(intent.request_id) && validId(intent.operation_id), 'CORRUPT_EXPORT', 'An operation intent is missing its request.');
    const byId=outstanding.get(intent.request_id) || new Map();
    requireThat(!byId.has(intent.operation_id),'CORRUPT_EXPORT','Duplicate operation intent.');
    byId.set(intent.operation_id,intent.spec_json);
    outstanding.set(intent.request_id,byId);
  }
  for (const r of payload.receipts) {
    const byId=outstanding.get(r.request_id);
    requireThat(byId?.has(r.operation_id) && byId.get(r.operation_id)===r.spec_json && sha(r.result_json)===r.result_hash, 'CORRUPT_EXPORT', 'An operation receipt is missing its request/intent or failed its checksum.');
    byId.delete(r.operation_id);
  }
  for(const [requestId,byId] of outstanding)if(committed.has(requestId))requireThat(byId.size===0,'CORRUPT_EXPORT','A committed request has an unresolved operation.');
  for (const event of payload.accepted_events) {
    requireThat(event.revision === revision + 1 && event.predecessor_hash === head && sha(event.state_json) === event.state_hash && eventHash(event) === event.event_hash, 'CORRUPT_EXPORT', 'The accepted evidence chain is incomplete or damaged.');
    requireThat(committed.has(event.request_id), 'CORRUPT_EXPORT', 'An accepted event does not match its committed request.');
    head = event.event_hash; revision = event.revision;
  }
  if(revision)latestState=parse(payload.accepted_events.at(-1).state_json);
  const operationalLatest = { ...latestState, id: c.id };
  requireThat(revision === c.revision && head === c.head_hash && json(operationalLatest) === c.state_json, 'CORRUPT_EXPORT', 'The exported head does not match accepted evidence.');
  const transcriptKeys = new Set();
  for (const row of payload.transcript) {
    const request = requestMap.get(row.request_id), key = row.request_id + ':' + row.role;
    requireThat(request?.status === 'committed' && ['user','assistant'].includes(row.role) && !transcriptKeys.has(key), 'CORRUPT_EXPORT', 'Invalid or duplicate transcript row.');
    const entry = committed.get(row.request_id);
    const expected = row.role === 'user' ? request.input_json : entry.assistant;
    requireThat(row.content_json === expected && row.revision === entry.revision, 'CORRUPT_EXPORT', 'Transcript content does not match its accepted request.');
    transcriptKeys.add(key);
  }
  for (const r of requestMap.values()) if (r.status === 'committed') requireThat(transcriptKeys.has(r.id + ':user') && transcriptKeys.has(r.id + ':assistant'), 'CORRUPT_EXPORT', 'An accepted conversation exchange is incomplete.');
  for (const note of payload.notes) requireThat(payload.note_history.some(h => h.id === note.id && h.revision === note.revision && h.value_json === note.value_json), 'CORRUPT_EXPORT', 'A note is missing its revision history.');
  return true;
}

function atomicNewFile(target, bytes) {
  requireThat(!existsSync(target), 'FILE_EXISTS', 'Choose a new export filename. Existing backups are never overwritten.');
  const temporary = join(dirname(target), '.' + randomUUID() + '.partial');
  let fd;
  try {
    fd = openSync(temporary, 'wx', 0o600); writeFileSync(fd, bytes, 'utf8'); fsyncSync(fd); closeSync(fd); fd = undefined;
    // A hard link publishes the already-fsynced file without an overwrite race.
    try { linkSync(temporary, target); }
    catch (error) {
      if(error.code==='EEXIST')fail('FILE_EXISTS','Choose a new filename. This destination already exists.');
      if(!['EPERM','ENOTSUP','EOPNOTSUPP','ENOSYS','EXDEV','EMLINK','EINVAL','EACCES'].includes(error.code))throw error;
      // Some Windows and removable volumes permit new files but prohibit links.
      // Exclusive creation still protects a backup created concurrently.
      try { copyFileSync(temporary,target,constants.COPYFILE_EXCL); }
      catch (copyError) {
        if(copyError.code==='EEXIST')fail('FILE_EXISTS','Choose a new filename. This destination already exists.');
        throw copyError;
      }
      // Export verifies the complete file by digest before reporting success.
      fd=openSync(target,'r+');
      fsyncSync(fd);closeSync(fd);fd=undefined;
    }
    unlinkSync(temporary);
    // Directory fsync is supported by POSIX; Windows may refuse directory handles.
    let dir;
    try { dir = openSync(dirname(target), 'r'); fsyncSync(dir); } catch (e) { if (process.platform !== 'win32') throw e; } finally { if (dir !== undefined) closeSync(dir); }
  } catch (e) {
    if (fd !== undefined) closeSync(fd);
    try { unlinkSync(temporary); } catch {}
    if(['EPERM','EACCES','ENOTSUP','EOPNOTSUPP','EROFS','ENOENT','ENOTDIR'].includes(e.code))
      throw new StoreError('STORAGE_UNAVAILABLE','Backup could not be verified here. Choose a writable folder and a new filename. Your original campaign is unchanged.',{cause:e});
    throw diskError(e);
  }
}
