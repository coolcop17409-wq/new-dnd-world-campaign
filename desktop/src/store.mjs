import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, existsSync, lstatSync, readFileSync, openSync, writeFileSync, fsyncSync, closeSync, linkSync, unlinkSync, chmodSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';

const VERSION = 1;
const MAX_JSON_BYTES = 96 * 1024 * 1024;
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
export function json(value) {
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
  requireThat(Buffer.byteLength(result) <= MAX_JSON_BYTES, 'DATA_TOO_LARGE', 'The save exceeds the supported size.');
  return result;
}

function validateState(state, expectedId) {
  requireThat(state?.schemaVersion === 1, 'SCHEMA_UNSUPPORTED', 'This campaign uses an unsupported save schema. No data was changed.');
  requireThat(validId(state.id) && (!expectedId || state.id === expectedId), 'CAMPAIGN_MISMATCH', 'Campaign identity does not match this save.');
  requireThat(typeof state.name === 'string' && state.name.trim().length > 0 && state.name.length <= 200, 'INVALID_STATE', 'A campaign name is required.');
  requireThat(integer(state.revision), 'INVALID_STATE', 'Campaign revision must be a nonnegative integer.');
  requireThat(!state.rules || state.rules.edition === '2014', 'RULESET_UNSUPPORTED', 'The desktop runtime requires an explicitly selected 2014 ruleset.');
  return json(state);
}

// Source archives and original ledgers are immutable initialization objects.
// They are stored once; accepted states and portable history retain hash refs.
const OBJECT_SLOTS = [['sourceImport','archive','archiveRef'],['campaignDomains','sourceRecords','sourceRecordsRef']];
function packState(state) {
  const objects=[];let packed=state;
  for(const [parent,field,reference] of OBJECT_SLOTS)if(state[parent]?.[field]) {
    const value=json(state[parent][field]),hash=sha(value),{[field]:ignored,...rest}=state[parent];
    requireThat(!rest[reference]||rest[reference]===hash,'SOURCE_OBJECT_CHANGED','An immutable imported source object changed.');
    packed={...packed,[parent]:{...rest,[reference]:hash}};objects.push({hash,kind:`${parent}.${field}`,value_json:value});
  }
  return {state:packed,objects};
}
function objectRefs(state) {return OBJECT_SLOTS.flatMap(([parent,field,ref])=>state[parent]?.[ref]?[{hash:state[parent][ref],kind:`${parent}.${field}`}]:[]);}
function inflateState(state,lookup) {
  for(const [parent,field,reference] of OBJECT_SLOTS)if(state[parent]?.[reference]) {
    const hash=state[parent][reference],object=lookup(hash);
    requireThat(object&&object.kind===`${parent}.${field}`&&sha(object.value_json)===hash,'SOURCE_OBJECT_MISSING','An immutable campaign source object is missing or damaged.');
    state[parent][field]=parse(object.value_json);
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

const OBJECT_SCHEMA = `CREATE TABLE IF NOT EXISTS immutable_objects (hash TEXT PRIMARY KEY,kind TEXT NOT NULL,value_json TEXT NOT NULL) STRICT;
CREATE TRIGGER IF NOT EXISTS immutable_objects_update BEFORE UPDATE ON immutable_objects BEGIN SELECT RAISE(ABORT,'source objects are immutable'); END;
CREATE TRIGGER IF NOT EXISTS immutable_objects_delete BEFORE DELETE ON immutable_objects BEGIN SELECT RAISE(ABORT,'source objects are immutable'); END;`;

function eventHash(event) {
  return sha(json({ requestId: event.request_id, revision: event.revision, predecessorHash: event.predecessor_hash,
    evidence: parse(event.evidence_json), stateHash: event.state_hash, assistant: parse(event.assistant_json) }));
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
      if(!this.readOnly)this.db.exec(OBJECT_SCHEMA);
      this.hasObjects=!!this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='immutable_objects'").get();
      requireThat(this.db.prepare('PRAGMA quick_check').get().quick_check === 'ok', 'CORRUPT_SAVE', 'The save failed its integrity check. Restore a verified backup.');
      for (const row of this.db.prepare('SELECT id FROM campaigns').all()) validateExport(this._exportPayload(row.id));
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
    requireThat(sha(row.state_json) === row.state_hash, 'CORRUPT_SAVE', 'The campaign state checksum does not match.');
    const state = parse(row.state_json);
    validateState(state, id);
    requireThat(state.revision === row.revision, 'CORRUPT_SAVE', 'The campaign revision does not match its state.');
    requireThat(sha(row.initial_json) === row.initial_hash, 'CORRUPT_SAVE', 'The initialization checksum does not match.');
    const event = db.prepare('SELECT * FROM accepted_events WHERE campaign_id=? ORDER BY revision DESC LIMIT 1').get(id);
    if (event) {
      requireThat(event.revision === row.revision && event.event_hash === row.head_hash && sha(event.state_json) === event.state_hash && eventHash(event) === event.event_hash, 'CORRUPT_SAVE', 'The accepted head failed its evidence check.');
      requireThat(json({ ...parse(event.state_json), id }) === row.state_json, 'CORRUPT_SAVE', 'The current state does not match its accepted original.');
    } else requireThat(row.revision === 0 && row.head_hash === row.initial_hash && json({ ...parse(row.initial_json), id }) === row.state_json, 'CORRUPT_SAVE', 'The initial campaign state does not match its original.');
    return row;
  }

  create(state) {
    const packed=packState(state);state=packed.state;
    const value = validateState(state);
    requireThat(state.revision === 0, 'INVALID_STATE', 'A new campaign must begin at revision zero.');
    const time = now();
    this._transaction(() => {
      requireThat(!this.db.prepare('SELECT id FROM campaigns WHERE id=?').get(state.id), 'CAMPAIGN_EXISTS', 'That campaign already exists.');
      this._writeObjects(packed.objects);
      this._checkObjects(state);
      const hash = sha(value);
      this.db.prepare('INSERT INTO campaigns VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(state.id, state.name, 0, value, hash, value, hash, hash, '{}', time, time);
    });
    return this.load(state.id);
  }

  list() {
    return this.db.prepare('SELECT id,name,revision,created_at,updated_at FROM campaigns ORDER BY updated_at DESC,id').all()
      .map(r => ({ id: r.id, name: r.name, revision: r.revision, createdAt: r.created_at, updatedAt: r.updated_at }));
  }
  _object(hash) {return this.hasObjects?this.db.prepare('SELECT * FROM immutable_objects WHERE hash=?').get(hash):null;}
  _checkObjects(state) {for(const ref of objectRefs(state)){const object=this._object(ref.hash);requireThat(object&&object.kind===ref.kind&&sha(object.value_json)===ref.hash,'SOURCE_OBJECT_MISSING','An immutable campaign source object is missing or damaged.');}}
  _writeObjects(objects) {for(const object of objects){requireThat(sha(object.value_json)===object.hash,'SOURCE_OBJECT_CHANGED','Source object checksum differs.');const prior=this._object(object.hash);requireThat(!prior||prior.kind===object.kind&&prior.value_json===object.value_json,'SOURCE_OBJECT_CHANGED','Source identity collision.');if(!prior)this.db.prepare('INSERT INTO immutable_objects VALUES (?,?,?)').run(object.hash,object.kind,object.value_json);}}
  load(id) { return inflateState(parse(this._campaign(id).state_json),hash=>this._object(hash)); }
  request(id, requestId) {
    this._campaign(id);
    const r = this.db.prepare('SELECT * FROM requests WHERE campaign_id=? AND id=?').get(id, requestId);
    if (!r) return null;
    const result = r.result_json ? parse(r.result_json) : null;
    if (result?.state) {result.state.id = id;inflateState(result.state,hash=>this._object(hash));} // import preserves original result bytes, but returns its local identity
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
  receiptByOperation(id, operationId) {
    this._campaign(id);
    requireThat(validId(operationId), 'INVALID_RECEIPT', 'A stable operation identity is required.');
    const rows = this.db.prepare('SELECT * FROM receipts WHERE campaign_id=? AND operation_id=?').all(id, operationId);
    requireThat(rows.length <= 1, 'RECEIPT_COLLISION', 'This operation identity belongs to more than one campaign request.');
    if (!rows.length) return null;
    const row = rows[0];
    requireThat(sha(row.result_json) === row.result_hash, 'CORRUPT_SAVE', 'An operation receipt failed its checksum.');
    return { requestId: row.request_id, operationId: row.operation_id, spec: parse(row.spec_json), result: parse(row.result_json), createdAt: row.created_at };
  }
  receipts(id, requestId) {
    this._campaign(id);
    return this.db.prepare('SELECT * FROM receipts WHERE campaign_id=? AND request_id=? ORDER BY created_at,operation_id').all(id, requestId).map(r => {
      requireThat(sha(r.result_json) === r.result_hash, 'CORRUPT_SAVE', 'An operation receipt failed its checksum.');
      return { operationId: r.operation_id, spec: parse(r.spec_json), result: parse(r.result_json), createdAt: r.created_at };
    });
  }
  failRequest(id, requestId, error) {
    const safeError = { code: String(error?.code || 'REQUEST_FAILED').slice(0,100), message: String(error?.message || 'The request could not finish.').slice(0,2000) };
    if (safeError.code === 'PLAYER_ROLL_REQUIRED' && error?.details && typeof error.details === 'object') {
      const source = error.details, details = {};
      if (validId(source.operationId)) details.operationId = source.operationId;
      if (typeof source.purpose === 'string') details.purpose = source.purpose.slice(0,1000);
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
  abandonRequest(id, requestId) {
    this._transaction(() => {
      const request = this.request(id, requestId);
      requireThat(request && ['pending','failed'].includes(request.status), 'REQUEST_CLOSED', 'Only an unresolved request can be withdrawn.');
      requireThat(!this.db.prepare('SELECT 1 FROM receipt_intents WHERE campaign_id=? AND request_id=? LIMIT 1').get(id, requestId), 'RECOVERY_REQUIRED', 'This request contains executed or unresolved operations. Recover it without discarding or rerolling them.');
      this.db.prepare("UPDATE requests SET status='abandoned',updated_at=? WHERE campaign_id=? AND id=?").run(now(), id, requestId);
    });
  }

  commit(id, { requestId, expectedRevision, state, evidence = {}, assistant = '', changed = true }) {
    const packed=packState(state);state=packed.state;
    requireThat(typeof changed === 'boolean' && integer(expectedRevision), 'INVALID_COMMIT', 'Commit revision and changed flag are required.');
    const stateJson = validateState(state, id), evidenceJson = json(evidence), assistantJson = json(assistant);
    requireThat(typeof assistant === 'string' && assistant.length <= 1_000_000, 'INVALID_COMMIT', 'A complete assistant response is required.');
    const payloadHash = sha(json({ expectedRevision, state, evidence, assistant, changed }));
    this._transaction(() => {
      const previous = this._campaign(id);
      requireThat(json(objectRefs(state))===json(objectRefs(parse(previous.state_json))),'SOURCE_OBJECT_CHANGED','Accepted turns cannot replace their imported source archive or original ledgers.');
      this._writeObjects(packed.objects);
      this._checkObjects(state);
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
  searchTranscript(id, query, limit = 200) {
    this._campaign(id);
    requireThat(typeof query === 'string' && query.length <= 500 && !query.includes('\0'), 'INVALID_QUERY', 'Enter a search phrase of at most 500 characters.');
    requireThat(Number.isSafeInteger(limit) && limit > 0 && limit <= 1000, 'INVALID_LIMIT', 'Search can return between 1 and 1000 matching entries.');
    const phrase = query.trim();
    if (!phrase) return [];
    // Search the decoded message rather than its JSON escapes. instr treats SQL
    // wildcard characters as literal text; both campaign and phrase are bound.
    return this.db.prepare("SELECT * FROM (SELECT * FROM transcript WHERE campaign_id=? AND instr(lower(json_extract(content_json, '$')),lower(?))>0 ORDER BY sequence DESC LIMIT ?) ORDER BY sequence").all(id, phrase, limit)
      .map(r => ({ id: String(r.sequence), requestId: r.request_id, role: r.role, content: parse(r.content_json), revision: r.revision, createdAt: r.created_at }));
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
      requireThat((old?.revision || 0) === expectedRevision, 'STALE_NOTE', 'This note was edited elsewhere. Reload it before saving.');
      this.db.prepare('INSERT INTO notes VALUES (?,?,?,?,?) ON CONFLICT(campaign_id,id) DO UPDATE SET revision=excluded.revision,value_json=excluded.value_json,updated_at=excluded.updated_at').run(id, noteId, expectedRevision + 1, value, time);
      this.db.prepare('INSERT INTO note_history VALUES (?,?,?,?,?)').run(id, noteId, expectedRevision + 1, value, time);
    });
    return { ...parse(value), revision: expectedRevision + 1, updatedAt: time };
  }
  preferences(id) { this._campaign(id); const r = this.db.prepare('SELECT * FROM preferences WHERE campaign_id=?').get(id); return r ? parse(r.value_json) : {}; }
  savePreferences(id, value) {
    const encoded = json(value);
    requireThat(encoded.length < 100_000, 'INVALID_PREFERENCES', 'Preferences are too large.');
    this._transaction(() => { this._campaign(id); this.db.prepare('INSERT INTO preferences VALUES (?,1,?) ON CONFLICT(campaign_id) DO UPDATE SET revision=preferences.revision+1,value_json=excluded.value_json').run(id, encoded); });
    return parse(encoded);
  }
  projections(id) { this._campaign(id); return this.db.prepare('SELECT revision,status,receipt_json FROM projections WHERE campaign_id=? ORDER BY revision').all(id).map(r => ({ revision: r.revision, status: r.status, receipt: r.receipt_json ? parse(r.receipt_json) : null })); }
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

  _exportPayload(id) {
    const campaign = { ...this._campaign(id) };
    const tables = {};
    for (const table of ['requests','receipt_intents','receipts','accepted_events','transcript','notes','note_history','preferences','projections']) {
      const order = table === 'transcript' ? 'sequence' : table === 'accepted_events' || table === 'projections' ? 'revision' : 'rowid';
      tables[table] = this.db.prepare(`SELECT * FROM ${table} WHERE campaign_id=? ORDER BY ${order}`).all(id).map(r => ({ ...r }));
    }
    const references=new Map();
    for(const encoded of [campaign.state_json,campaign.initial_json,...tables.accepted_events.map(e=>e.state_json)])for(const ref of objectRefs(parse(encoded)))references.set(ref.hash,ref);
    const objects=[...references.keys()].sort().map(hash=>{const object=this._object(hash);requireThat(object,'SOURCE_OBJECT_MISSING','The campaign is missing an immutable source object.');return {...object};});
    return { campaign, ...tables, ...(objects.length?{immutable_objects:objects}:{}) };
  }
  exportCampaign(id, path) {
    let payload;
    // A consistent read transaction includes committed state and all pending receipts.
    this.db.exec('BEGIN');
    try { payload = this._exportPayload(id); this.db.exec('COMMIT'); } catch (e) { try { this.db.exec('ROLLBACK'); } catch {} throw diskError(e); }
    validateExport(payload);
    const envelope = { format: 'solo-dnd-world-save', schemaVersion: VERSION, exportedAt: now(), payload, sha256: sha(json(payload)) };
    const bytes = json(envelope);
    atomicNewFile(resolve(path), bytes);
    const readback = readFileSync(resolve(path), 'utf8');
    requireThat(sha(readback) === sha(bytes), 'EXPORT_UNVERIFIED', 'The exported file did not match its readback.');
    return { path: resolve(path), campaignId: id, revision: payload.campaign.revision, sha256: sha(bytes), includes: ['campaign','accepted history','conversation','pending operations','notes','preferences','embedded content and assets'], containsCredentials: false };
  }
  importCampaign(path, { validateState: validateImportedState } = {}) {
    const file = resolve(path);
    requireThat(lstatSync(file).isFile() && lstatSync(file).size <= MAX_JSON_BYTES, 'INVALID_EXPORT', 'Select a supported portable campaign save.');
    let envelope;
    try { envelope = parse(readFileSync(file, 'utf8')); } catch { fail('INVALID_EXPORT', 'The selected file is not a valid portable save.'); }
    requireThat(envelope?.format === 'solo-dnd-world-save' && envelope.schemaVersion === VERSION, 'SCHEMA_UNSUPPORTED', 'This export format or schema is unsupported.');
    requireThat(sha(json(envelope.payload)) === envelope.sha256, 'CORRUPT_EXPORT', 'The export checksum does not match. No campaign was imported.');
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
        snapshot.hasObjects=!!verify.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='immutable_objects'").get();
        for(const row of verify.prepare('SELECT id FROM campaigns').all())validateExport(snapshot._exportPayload(row.id));
      }
      finally { verify.close(); }
      return { path: target, schemaVersion: VERSION, verified: true };
    } catch (e) { throw diskError(e); }
  }
  close() { this.db?.close(); this.db = null; }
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

function validateExport(payload) {
  json(payload); // validates nested values, size, credential keys and unsafe keys before dynamic SQL
  const c = payload?.campaign;
  requireThat(c && validId(c.id), 'INVALID_EXPORT', 'The exported campaign identity is invalid.');
  requireThat(json(Object.keys(c).sort()) === json(['id','name','revision','state_json','state_hash','initial_json','initial_hash','head_hash','origin_json','created_at','updated_at'].sort()), 'INVALID_EXPORT', 'The campaign header has unsupported fields.');
  const state = parse(c.state_json), initial = parse(c.initial_json);
  const objects=new Map();
  requireThat(payload.immutable_objects===undefined||Array.isArray(payload.immutable_objects),'INVALID_EXPORT','Immutable source objects must be a list.');
  for(const object of payload.immutable_objects||[]) {
    requireThat(object&&json(Object.keys(object).sort())===json(['hash','kind','value_json'])&&typeof object.value_json==='string'&&/^[a-f0-9]{64}$/.test(object.hash)&&!objects.has(object.hash)&&OBJECT_SLOTS.some(([parent,field])=>object.kind===`${parent}.${field}`),'INVALID_EXPORT','Invalid or repeated source object.');
    requireThat(sha(object.value_json)===object.hash,'CORRUPT_EXPORT','Source object checksum does not match.');json(parse(object.value_json));objects.set(object.hash,object);
  }
  function checkReferences(value) {for(const ref of objectRefs(value))requireThat(objects.get(ref.hash)?.kind===ref.kind,'CORRUPT_EXPORT','A saved source reference is missing its original bytes.');}
  checkReferences(state);checkReferences(initial);
  validateState(state, c.id); validateState(initial);
  requireThat(state.revision === c.revision && sha(c.state_json) === c.state_hash && sha(c.initial_json) === c.initial_hash && initial.revision === 0, 'CORRUPT_EXPORT', 'Exported state or initialization failed integrity validation.');
  let head = c.initial_hash, revision = 0, latestState = initial;
  const requestMap = new Map();
  for (const [table, columns] of Object.entries(EXPORT_COLUMNS)) {
    requireThat(Array.isArray(payload[table]), 'INVALID_EXPORT', `The ${table} records are missing.`);
    for (const row of payload[table]) {
      requireThat(row && json(Object.keys(row).sort()) === json([...columns].sort()) && row.campaign_id === c.id, 'INVALID_EXPORT', 'An exported record contains invalid columns or belongs to another campaign.');
      for (const [key, value] of Object.entries(row)) if (key.endsWith('_json') && value !== null) json(parse(value));
    }
  }
  let unresolved = 0;
  for (const r of payload.requests) {
    requireThat(validId(r.id) && !requestMap.has(r.id) && integer(r.expected_revision), 'INVALID_EXPORT', 'Duplicate or invalid request in export.');
    requireThat(r.fingerprint === sha(json({ expectedRevision: r.expected_revision, input: parse(r.input_json), command: parse(r.command_json) })), 'CORRUPT_EXPORT', 'A request fingerprint does not match.');
    requireThat(['pending','failed','committed','abandoned'].includes(r.status), 'INVALID_EXPORT', 'Unknown request status.');
    if (r.status === 'pending' || r.status === 'failed') { unresolved++; requireThat(r.expected_revision === c.revision, 'CORRUPT_EXPORT', 'Pending request does not match the accepted revision.'); }
    if (r.status === 'committed') {
      const result = parse(r.result_json);
      checkReferences(result.state);
      const body = { expectedRevision: r.expected_revision, state: result.state, evidence: result.evidence, assistant: result.assistant, changed: result.changed };
      requireThat(sha(json(body)) === r.payload_hash && result.requestId === r.id && result.revision === r.expected_revision + (result.changed ? 1 : 0), 'CORRUPT_EXPORT', 'A committed result failed integrity validation.');
    }
    requestMap.set(r.id, r);
  }
  requireThat(unresolved <= 1, 'INVALID_EXPORT', 'The export contains competing unresolved requests.');
  for (const intent of payload.receipt_intents) requireThat(requestMap.has(intent.request_id) && validId(intent.operation_id), 'CORRUPT_EXPORT', 'An operation intent is missing its request.');
  for (const r of payload.receipts) requireThat(requestMap.has(r.request_id) && sha(r.result_json) === r.result_hash && payload.receipt_intents.some(i => i.request_id === r.request_id && i.operation_id === r.operation_id && i.spec_json === r.spec_json), 'CORRUPT_EXPORT', 'An operation receipt is missing its request/intent or failed its checksum.');
  for (const intent of payload.receipt_intents) if (requestMap.get(intent.request_id).status === 'committed') requireThat(payload.receipts.some(r => r.request_id === intent.request_id && r.operation_id === intent.operation_id), 'CORRUPT_EXPORT', 'A committed request has an unresolved operation.');
  for (const event of payload.accepted_events) {
    requireThat(event.revision === revision + 1 && event.predecessor_hash === head && sha(event.state_json) === event.state_hash && eventHash(event) === event.event_hash, 'CORRUPT_EXPORT', 'The accepted evidence chain is incomplete or damaged.');
    const request = requestMap.get(event.request_id);
    requireThat(request?.status === 'committed' && parse(request.result_json).changed === true && json(parse(request.result_json).state) === event.state_json, 'CORRUPT_EXPORT', 'An accepted event does not match its committed request.');
    latestState = parse(event.state_json); validateState(latestState);
    checkReferences(latestState);
    requireThat(latestState.revision === event.revision, 'CORRUPT_EXPORT', 'An accepted state has the wrong revision.');
    head = event.event_hash; revision = event.revision;
  }
  const operationalLatest = { ...latestState, id: c.id };
  requireThat(revision === c.revision && head === c.head_hash && json(operationalLatest) === c.state_json, 'CORRUPT_EXPORT', 'The exported head does not match accepted evidence.');
  const transcriptKeys = new Set();
  for (const row of payload.transcript) {
    const request = requestMap.get(row.request_id), key = row.request_id + ':' + row.role;
    requireThat(request?.status === 'committed' && ['user','assistant'].includes(row.role) && !transcriptKeys.has(key), 'CORRUPT_EXPORT', 'Invalid or duplicate transcript row.');
    const expected = row.role === 'user' ? request.input_json : json(parse(request.result_json).assistant);
    requireThat(row.content_json === expected && row.revision === parse(request.result_json).revision, 'CORRUPT_EXPORT', 'Transcript content does not match its accepted request.');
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
    linkSync(temporary, target);
    unlinkSync(temporary);
    // Directory fsync is supported by POSIX; Windows may refuse directory handles.
    let dir;
    try { dir = openSync(dirname(target), 'r'); fsyncSync(dir); } catch (e) { if (process.platform !== 'win32') throw e; } finally { if (dir !== undefined) closeSync(dir); }
  } catch (e) { if (fd !== undefined) closeSync(fd); try { unlinkSync(temporary); } catch {} throw diskError(e); }
}
