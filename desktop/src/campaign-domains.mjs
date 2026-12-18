/** Local campaign domain continuation. Never writes the GitHub campaign or draws RNG.
 * All state in this module is PRIVATE. Only projectCampaignDomains is renderer-safe.
 */
import { createHash } from 'node:crypto';
import {activeResource} from './homebrew-rules.mjs';
import { postRoutine, postShift, routineLiability } from './estate-import.mjs';
import {reconcileBlackthorn,closeConfig} from './blackthorn-close.mjs';
import {marketOpen,unbound} from './market-access.mjs';
import {assetPath,openOperations,allocateService,laborAction,fleetAction,workDue,managedPay,openSite,siteAction} from './estate-work.mjs';
import {postCivic,civicDue,recordDistrictReceipt,unrestrictedCash} from './civic-tax.mjs';
import {indexOrders,scheduledOrders,ownsReference,postOrder,attachCivicCalendar,civicAgenda,economyPolicy,orderPath} from './estate-orders.mjs';
import {prepareMarket,tradeOperation,stockChange,turnover,shopPaths} from './market-life.mjs';

const copy = value => structuredClone(value);
const need = (value, message) => {
  if (!value) throw Object.assign(new Error(message), {code:'INVALID_ACTION'});
};
const text = value => typeof value === 'string' && value.trim().length > 0;
const own = (object, key) => Object.hasOwn(object, key);
const safeId = value => text(value) && !['__proto__', 'constructor', 'prototype'].includes(value);
const integer = value => Number.isSafeInteger(value);
const nonnegative = value => integer(value) && value >= 0;
const same = (a, b) => canonical(a) === canonical(b);
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value);
}
const digest = value => createHash('sha256').update(canonical(value)).digest('hex');
const refList = value => Array.isArray(value) && value.length > 0 && value.every(ref => typeof ref === 'string' ? text(ref) : ref && text(ref.path) && (text(ref.gitBlob) || text(ref.sha256) || text(ref.eventId)));

export function campaignMoment(value) {
  const match = /^D(\d{1,5})T([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  need(match, 'Exact campaign time D###Thh:mm required');
  return Number(match[1]) * 1440 + Number(match[2]) * 60 + Number(match[3]);
}
export function campaignStamp(clock) {
  need(clock && nonnegative(clock.day) && nonnegative(clock.minute) && clock.minute < 1440, 'Invalid campaign clock');
  return `D${clock.day}T${String(Math.floor(clock.minute / 60)).padStart(2, '0')}:${String(clock.minute % 60).padStart(2, '0')}`;
}
// Decimal arithmetic follows automation/blackthorn_rules.py money(): HALF_UP, no float money.
function decimalUnits(value) {
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(String(value === '' || value == null ? '0' : value).trim().replace(/^(-?)\./, '$10.'));
  need(match && (match[3] || '').length <= 8, 'Unsupported source monetary precision');
  return BigInt((match[1] || '') + match[2] + (match[3] || '').padEnd(8, '0'));
}
function unitsToCopper(units) {
  const sign = units < 0n ? -1n : 1n;
  const cp = sign * ((units * sign + 500000n) / 1000000n);
  need(cp <= BigInt(Number.MAX_SAFE_INTEGER) && cp >= BigInt(Number.MIN_SAFE_INTEGER), 'Money exceeds safe integer range');
  return Number(cp);
}
export const gpToCopper = value => unitsToCopper(decimalUnits(value));
export function copperToGp(value) {
  need(integer(value), 'Copper must be an integer');
  const n = BigInt(value), abs = n < 0n ? -n : n;
  return `${n < 0n ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
}
export function assessPositiveProfitCp(profitCp, basisPoints = 1000) {
  need(integer(profitCp) && nonnegative(basisPoints) && basisPoints <= 10000, 'Invalid tax inputs');
  return Number((BigInt(Math.max(0, profitCp)) * BigInt(basisPoints) + 5000n) / 10000n);
}
export function accrueDailyRatesCp(rates, { openingDay, startDay, throughDay, type } = {}) {
  need([openingDay, startDay, throughDay].every(nonnegative) && startDay <= throughDay, 'Invalid actual accrual interval');
  let total = 0n;
  for (const row of rates) {
    if (!['Payroll', 'Upkeep'].includes(row.type) || type && row.type !== type || row.unit?.toLowerCase() !== 'day') continue;
    const from = Number(row.from_day || 0), through = row.through_day === '' || row.through_day == null ? throughDay : Number(row.through_day);
    need(nonnegative(from) && nonnegative(through), 'Invalid rate interval');
    const days = Math.max(0, Math.min(throughDay, through) - Math.max(startDay, openingDay + 1, from) + 1);
    total += decimalUnits(row.rate_gp) * BigInt(days);
  }
  return unitsToCopper(total);
}
export function parseDomainCsv(input) {
  const rows = []; let row = [], field = '', quoted = false;
  input = input.replace(/^\uFEFF/, '');
  for (let i = 0; i <= input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else { need(c !== undefined, 'Unclosed source CSV field'); field += c; }
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',' || c === '\n' || c === undefined) {
      row.push(field.replace(/\r$/, '')); field = '';
      if (c !== ',') { if (row.some(value => value !== '')) rows.push(row); row = []; }
    } else field += c;
  }
  if (!rows.length) return [];
  const headers = rows.shift();
  need(new Set(headers).size === headers.length && headers.every(safeId), 'Invalid CSV headers');
  return rows.map(values => { need(values.length === headers.length, 'Source CSV column mismatch'); return Object.fromEntries(headers.map((key, i) => [key, values[i]])); });
}

export const parseCSV = parseDomainCsv;

const validCursor = row => {
  need(text(row.last_review) && text(row.wake_on), 'Missing plan review or wake signal');
  if (!['signal','closed'].includes(row.next_check)) campaignMoment(row.next_check);
};

// Rebuild only the private schedule. Tables can already include part of the
// accepted chain, so resume at the exact receipt, never at an inferred date.
export function reconcileSchemes({head, profile, readText, sourceReference = path => path}) {
  const packet = head.state.schemes || {};
  const paths = profile.scheme_paths ?? Object.keys(head.scheme_pins || {});
  const pins = {}, refs = {}, rows = {}, chains = new Map();
  const coverage = {pins, changed:[], status:'unavailable'};
  const fallback = reason => ({schemes:copy(packet), coverage:{...coverage,status:'partial',reason}, refs});
  for (const [id,row] of Object.entries(packet)) {
    need(safeId(id) && id === row.scheme_id && text(row.last_review), 'Invalid canonical scheme cursor');
    if (!['signal','closed'].includes(row.next_check)) campaignMoment(row.next_check);
  }
  if (!paths.length && !Object.keys(packet).length && !Object.keys(head.scheme_pins || {}).length)
    return {schemes:{},coverage,refs};
  try {
    need(paths.length && new Set(paths).size===paths.length &&
      Object.keys(head.scheme_pins || {}).every(p=>paths.includes(p)), 'Incomplete plan owner list');
    for (const path of paths) {
      need(safeId(path),'Invalid plan owner path');
      const body = readText(path), ref = sourceReference(path);
      need(text(body),'Missing plan owner');
      const blob = createHash('sha1').update('blob '+Buffer.byteLength(body)+'\0').update(body).digest('hex');
      need(typeof ref==='string' ? ref===path : ref?.path===path && ref.gitBlob===blob, 'Plan owner identity mismatch');
      pins[path] = blob;
      refs[path] = copy(ref);
      if (head.scheme_pins?.[path] !== blob) coverage.changed.push(path);
      const records = parseDomainCsv(body);
      const columns = records.length ? Object.keys(records[0]) : body.trim().split(',').map(k=>k.replace(/^"|"$/g,''));
      need(['scheme_id','actor_id','last_review','next_check','wake_on'].every(k=>columns.includes(k)), 'Incomplete plan table');
      for (const row of records) {
        need(safeId(row.scheme_id) && !own(rows,row.scheme_id) && text(row.actor_id), 'Duplicate or invalid plan owner');
        validCursor(row);
        rows[row.scheme_id] = {...row,owner_path:path};
      }
    }
    need(head.revision==null || (head.turns||[]).length===head.revision,'Incomplete accepted plan history');
    for (const turn of head.turns || []) {
      for (const [index,check] of (turn.npc_review?.checks || []).entries()) {
        need(own(rows,check.scheme) && text(turn.request_id),'Reviewed plan missing from owner');
        if (!chains.has(check.scheme)) chains.set(check.scheme,[]);
        const chain = chains.get(check.scheme);
        need(text(check.previous) && (!chain.length || chain.at(-1).id===check.previous && chain.at(-1).check.next_check!=='closed'),
          'Forked accepted plan history');
        need(check.outcome!=='ended' || check.next_check==='closed','An ended plan must stay closed');
        need(check.next_check!=='closed'||['ended','reused'].includes(check.outcome),'Invalid accepted plan closure');
        chain.push({id:turn.request_id+'/'+(index+1),check});
      }
    }
    for (const [id,chain] of chains) {
      const row = rows[id];
      const cursor = chain.findIndex(entry=>entry.id===row.last_review);
      if (cursor>=0) need(row.next_check===chain[cursor].check.next_check,'Conflicting accepted plan deadline');
      for (const {id:receipt,check} of chain.slice(cursor+1)) {
        need(row.last_review===check.previous && row.next_check!=='closed','Forked or stale plan history');
        row.last_review = receipt;
        row.next_check = check.next_check;
        if (check.wake_on) row.wake_on = check.wake_on.join(' ');
        if (['acted','ended'].includes(check.outcome)) row.last_verified_milestone = check.basis;
        validCursor(row);
      }
    }
    for (const [id,prior] of Object.entries(packet)) {
      const row = rows[id];
      need(row && (!prior.owner_path || prior.owner_path===row.owner_path) &&
        (!prior.actor_id || prior.actor_id===row.actor_id), 'Removed or reassigned plan');
      need(row.last_review===prior.last_review && row.next_check===prior.next_check &&
        (!prior.wake_on || prior.wake_on===row.wake_on) &&
        (!prior.last_verified_milestone || prior.last_verified_milestone===row.last_verified_milestone),
        'Conflicting plan history or closure');
    }
    if (!coverage.changed.length) need(Object.keys(packet).length===Object.keys(rows).length,
      'Plan inventory disagrees with unchanged owner pins');
    coverage.status = paths.every(p=>/^[a-f0-9]{40}$/.test(head.scheme_pins?.[p])) ? 'verified' : 'partial';
    if (coverage.status==='partial') coverage.reason='Original plan owner pins unavailable';
    return {schemes:coverage.changed.length ? rows : copy(packet),coverage,refs};
  } catch (error) {
    // Never publish a subset of one owner table or overwrite an accepted closure.
    return fallback(error.message);
  }
}

export function createCampaignDomains({ source, head, profile, readText, sourceReference = path => path }) {
  need(source && head?.state && profile && typeof readText === 'function', 'Verified imported source bundle required');
  const state = {
    schemaVersion: 1, revision: 0, through: campaignStamp(head.state.clock), playerId: profile.player_id || 'v',
    source: copy(source), transferMandates: {}, checkpoint: head.checkpoint, sourceHeadRevision: head.revision,
    companions: {}, relationships: {}, knowledge: {}, estates: {}, markets: {}, marketReviews: {},
    sourceRecords: {}, sourceRefs: {}, localFacts: copy(head.state.domain_facts || {}), receipts: {}, disclosures: {}, gaps: [],
    capabilities: ['exact-source-preservation', 'directed-relationships', 'holder-specific-knowledge', 'causal-scheme-review', 'market-review', 'integer-estate-postings', 'stock-deltas'],
  };
  function read(path, kind = 'csv') {
    try {
      const value = readText(path); need(typeof value === 'string', 'Source absent');
      const data = kind === 'json' ? JSON.parse(value) : kind === 'text' ? value : parseDomainCsv(value);
      state.sourceRefs[path] = copy(sourceReference(path)); return data;
    } catch (error) { state.gaps.push({ domain: path, reason: error.message }); return null; }
  }
  state.sourceRefs[profile.live_root ? `${profile.live_root}/current.json` : 'campaigns/valenthia/live/current.json'] = sourceReference(profile.live_root ? `${profile.live_root}/current.json` : 'campaigns/valenthia/live/current.json');
  const companionIds = (profile.player_view_actor_ids || profile.required_actor_ids || []).filter(id => id !== state.playerId);
  for (const id of companionIds) {
    need(safeId(id), 'Invalid companion identity');
    if (head.state.actors[id]) state.companions[id] = { id, sheet: copy(head.state.actors[id]), sourceCheckpoint: head.checkpoint };
  }
  for (const path of ['data/npcs/relationships.csv', 'prep/dm-only/npcs/relationships.csv']) {
    for (const row of read(path) || []) state.relationships[JSON.stringify([path, row.from_id, row.to_id])] = { ...row, ownerPath: path, visibility: 'private' };
  }
  const plans = reconcileSchemes({head,profile,readText,sourceReference});
  state.schemes = plans.schemes;
  state.schemeCoverage = plans.coverage;
  Object.assign(state.sourceRefs,plans.refs);
  if (plans.coverage.reason) state.gaps.push({domain:'schemes',reason:plans.coverage.reason});
  const report = read('reports/estate-ledger.json', 'json');
  const operations = read('reports/blackthorn-operations.json', 'json');
  const openingLiabilities = read('data/estate/opening-liabilities.csv') || [];
  const openingReceivables = read('data/estate/opening-receivables.csv') || [];
  const events = read('data/estate/events.csv') || [];
  const roster=read('data/estate/operational-checkpoint.csv'); read('data/estate/routine-accrual-meta.json', 'json');
  const blackthornRates=read('data/estate/blackthorn-rates.csv');
  const estatePolicy = read('data/estate/README.md', 'text') || '';
  if (estatePolicy.includes('D368-HESSA-SW-AS-SHARED-FUNDS-RULING-001')) state.transferMandates['D368-HESSA-SW-AS-SHARED-FUNDS-RULING-001'] = { accounts: ['Silverward Crossing', 'Silverward Ancestral Seat'], sourceRef: state.sourceRefs['data/estate/README.md'], basis: 'Owner accepted shared Hessa fund; site-specific obligations remain separate.' };
  if (report?.status === 'PASS' && report.event_ids_unique === true && operations?.status === 'PASS') {
    // The financial report remains a source-backed baseline, never a replacement owner.
    const legs = [...events, ...(operations.ledger_events || [])];
    const keys = new Set();
    need(legs.every(row => text(row.event_id) && !keys.has(row.event_id) && !!keys.add(row.event_id)), 'Duplicate imported estate leg');
    const balances = (opening, key, delta) => {
      const map = {};
      for (const row of opening) { need(safeId(row[key]) && !own(map, row[key]), 'Duplicate opening account'); map[row[key]] = { accountId: row.estate, units: decimalUnits(row.opening_amount_gp), sourceIds: [] }; }
      for (const row of legs) {
        if (['forecast', 'planned', 'scheduled', 'pending', 'unconfirmed', 'estimate'].includes((row.status || '').trim().toLowerCase())) continue;
        if (!row[key] || decimalUnits(row[delta]) === 0n) continue;
        need(safeId(row[key]), 'Invalid obligation identity');
        map[row[key]] ||= { accountId: row.estate, units: 0n, sourceIds: [] };
        need(map[row[key]].accountId === row.estate, 'Cross-estate obligation identity');
        map[row[key]].units += decimalUnits(row[delta]); map[row[key]].sourceIds.push(row.event_id);
      }
      return Object.fromEntries(Object.entries(map).map(([id, row]) => [id, { accountId: row.accountId, balanceCp: unitsToCopper(row.units), sourceIds: row.sourceIds }]));
    };
    try {
      const liabilities = balances(openingLiabilities, 'liability_id', 'liability_delta_gp');
      const receivables = balances(openingReceivables, 'receivable_id', 'receivable_delta_gp');
      for (const [id, row] of Object.entries(report.estates)) {
        need(safeId(id), 'Invalid estate ID');
        const account = { id, cashCp: gpToCopper(row.cash_gp), liabilitiesCp: gpToCopper(row.liabilities_gp), receivablesCp: gpToCopper(row.receivables_gp), incomeCp: 0, expenseCp: 0,
          coverage: copy(report.accounting_coverage?.[id] || null), obligations: Object.fromEntries(Object.entries(liabilities).filter(([, v]) => v.accountId === id)),
          receivables: Object.fromEntries(Object.entries(receivables).filter(([, v]) => v.accountId === id)), sourceRef: state.sourceRefs['reports/estate-ledger.json'], basis: 'pinned-PASS-report-and-original-journal', enabled: true };
        // Rounding each open bill can differ from the report's aggregate; do not invent a cent to repair it.
        if (Object.values(account.obligations).some(v => v.balanceCp < 0) || Object.values(account.receivables).some(v => v.balanceCp < 0) ||
            Object.values(account.obligations).reduce((n, v) => n + v.balanceCp, 0) !== account.liabilitiesCp ||
            Object.values(account.receivables).reduce((n, v) => n + v.balanceCp, 0) !== account.receivablesCp) {
          account.enabled = false; state.gaps.push({ domain: `estate:${id}`, reason: 'Detailed balances do not reconcile exactly to pinned report; postings held pending source reconciliation.' });
        }
        if (nonnegative(account.coverage?.calendar_through)) account.review = { previous: account.coverage.cutoff || head.checkpoint, nextCheck: `D${account.coverage.calendar_through + 2}T00:00`, closedThroughDay: account.coverage.calendar_through };
        state.estates[id] = account;
      }
      if(state.estates.Blackthorn){
        try{
          state.blackthornClose=reconcileBlackthorn(state.estates.Blackthorn,legs,blackthornRates,openingLiabilities,read(closeConfig,'json'));
          if(!state.blackthornClose.matched)state.gaps.push({domain:'Blackthorn',reason:'Tax or share balances differ from the owner. Check exact period legs before posting.'});
        }catch(error){state.gaps.push({domain:'Blackthorn',reason:error.message});}
      }
    } catch (error) { state.gaps.push({ domain: 'estates', reason: error.message }); }
  } else state.gaps.push({ domain: 'estates', reason: 'Verified estate and Blackthorn replay reports are required for financial continuation.' });
  indexOrders(state,roster,gpToCopper);
  if(Object.keys(state.estates).length){
    const policy=read(economyPolicy,'text');
    attachCivicCalendar(state,policy);
    openOperations(state,roster,read(assetPath),policy,gpToCopper);
  }
  for (const row of read('trackers/csv/magic-shops/stock.csv') || []) {
    const id = JSON.stringify([row.Settlement, row.Dealer, row.Lot]); const quantity = Number(row['Units on hand']);
    need(nonnegative(quantity), 'Invalid imported lot quantity');
    state.markets[id] = { id, settlement: row.Settlement, dealer: row.Dealer, name: row.Lot, quantity, priceGp: row['GP per unit'], status: row.Status, raw: row, sourceRef: state.sourceRefs['trackers/csv/magic-shops/stock.csv'] };
  }
  for (const row of read('trackers/csv/magic-shops/dealers.csv') || []) {
    const id = JSON.stringify([row.Settlement, row.Dealer]), next = row['Next due']?.trim();
    state.marketReviews[id] = { id, raw: row, previous: row['Last review / turnover'] || 'imported', nextDay: /^\d+$/.test(next) ? Number(next) : null };
    if (next && !/^\d+$/.test(next)) state.gaps.push({ domain: `market:${id}`, reason: 'Conditional review has no exact day; preserved for source adjudication.' });
  }
  read('trackers/csv/magic-shops/events.csv');
  read(shopPaths.templates);read(shopPaths.rules);
  state.gaps.push({domain:'estate-operations',reason:'Only registered capacities, actual work and verified filings can be posted. A historical close grants no authority for new profit-tax or Carrow payments. Verify the exact production carry and remaining cap first.'});
  state.gaps.push({ domain: 'knowledge', reason: 'Historical prose knowledge and relationship disclosure is preserved privately; only specifically evidenced disclosures enter player panels.' });
  return state;
}

// Never let a saved nextCheck silently waive completed operating days. A
// documented hold can defer a retry only until the next daily boundary.
function estateDeadline(review) {
  const day=review.closedThroughDay;
  if (!nonnegative(day)) return review.nextCheck;
  const limit=(review.blockedOnDay ?? (day+1))+1;
  return campaignMoment(review.nextCheck)>limit*1440 ? campaignStamp({day:limit,minute:0}) : review.nextCheck;
}
export const dueMinute = row => row.dueDay!=null ? row.dueDay*1440 : campaignMoment(row.due);

export function reviewDueDomains(state, { through = state.through, signals = [], legacyReplay=false } = {}) {
  const cutoff = campaignMoment(through);
  need(Array.isArray(signals) && signals.every(text), 'Invalid changed signals');
  const result = [];
  for (const [id, row] of Object.entries(state.schemes)) {
    if (row.next_check === 'closed') continue;
    const timed = row.next_check !== 'signal' && campaignMoment(row.next_check) <= cutoff;
    const matched = (row.wake_on || '').split(/\s+/).filter(signal => signals.includes(signal));
    const pending=state.pendingSignals?.[id];
    const reached=pending&&campaignMoment(pending.at)<=cutoff;
    if (reached&&!matched.includes(pending.signal))matched.push(pending.signal);
    const due=reached&&(!timed||campaignMoment(pending.at)<campaignMoment(row.next_check)) ? pending.at : timed ? row.next_check : through;
    if (timed || matched.length) result.push({ kind: 'scheme', id, due, duePrecision: 'minute', previous: row.last_review, signals: matched, source: copy(row) });
  }
  for (const [id, row] of Object.entries(state.marketReviews)) {
    if (!legacyReplay && (unbound(row) || row.lastOutcome==='ended')) continue;
    const timed=row.nextDay!==null && row.nextDay<=Math.floor(cutoff/1440);
    const pending=row.pendingSignal;
    const wake=!legacyReplay && row.wakeCondition && (signals.includes(row.wakeCondition) ||
      pending?.signal===row.wakeCondition && campaignMoment(pending.at)<=cutoff);
    if (timed || wake) result.push({ kind:'market',id,previous:row.previous,source:copy(row.raw),
      ...(timed && (!wake || !pending || row.nextDay*1440<=campaignMoment(pending.at)) ? {dueDay:row.nextDay,duePrecision:'day'} :
        {due:pending?.at||through,duePrecision:'minute',signals:[row.wakeCondition]}) });
  }
  if(!legacyReplay)for(const lot of Object.values(state.markets||{})){
    const t=lot.incoming;
    if(t&&t.arrivalDay*1440<=cutoff)result.push({kind:'supply',id:lot.id,dueDay:t.arrivalDay,
      duePrecision:'day',previous:t.previous,source:copy(t)});
  }
  for (const [id, row] of Object.entries(state.estates)) {
    if (!row.review) continue;
    const due=legacyReplay ? row.review.nextCheck : estateDeadline(row.review);
    if (campaignMoment(due) <= cutoff) result.push({ kind: 'estate', id, due, duePrecision: 'minute', previous: row.review.previous,
      ...(row.orders?{orders:scheduledOrders(row,row.review.closedThroughDay+1)}:{}),
      ...(row.civicSchedule?{civic:civicAgenda(row,row.review.closedThroughDay+1)??null}:{}),
      ...(row.district?.levy?{filings:civicDue(row,row.review.closedThroughDay+1)}:{}),
      ...(row.labor?{assignments:workDue(row,row.review.closedThroughDay+1)}:{}),
      source: { coverage: copy(row.coverage), review: copy(row.review) } });
  }
  return result.sort((a,b)=>dueMinute(a)-dueMinute(b)||a.id.localeCompare(b.id));
}

function authorize(op, player = false) {
  const auth = op.authority;
  need(auth && ['player', 'standing_delegation', 'dm_independent', 'rules_consequence'].includes(auth.kind) && text(auth.evidence), 'Actual domain authorization required');
  if (player) need(['player', 'standing_delegation'].includes(auth.kind), 'V choice or spending requires explicit player authority');
}
function operationEvidence(op) {
  need(text(op.basis) && refList(op.sourceRefs), 'Domain operation requires source references and actual evidence');
  authorize(op, op.playerChoice === true || op.playerSpend === true);
  if (op.uncertain === true) {
    need(Array.isArray(op.rolls) && op.rolls.length > 0, 'Uncertain outcome requires actual RNG receipts');
    for (const roll of op.rolls) need(roll && text(roll.id) && text(roll.source) && integer(roll.modifier), 'Invalid RNG receipt');
    for (const roll of op.rolls) need(integer(roll.sides) && roll.sides >= 2 && integer(roll.face) && roll.face >= 1 && roll.face <= roll.sides && integer(roll.total) && roll.total === roll.face + roll.modifier && integer(roll.dc), 'RNG face/modifier/DC mismatch');
  }
}
function accountPost(state, op, eventId) {
  const a = state.estates[op.accountId]; need(a?.enabled === true, 'Estate baseline is unavailable or unreconciled');
  need(integer(op.beforeCashCp) && op.beforeCashCp === a.cashCp && nonnegative(op.amountCp) && op.amountCp > 0, 'Stale estate cash or invalid amount');
  const amount = op.amountCp, ref = op.referenceId;
  need(!(a.routine && op.kind==='incur_expense' && (routineLiability(ref)||ref==='BT-NONLABOR')), 'Use the rate register for accrued routine liabilities.');
  const record = (kind, classification) => {
    need(safeId(ref), 'Stable bill/receivable identity required');
    const records = a[kind];
    if (!records[ref]) records[ref] = { accountId: a.id, balanceCp: 0, sourceIds: [], classification: classification || 'ordinary' };
    if (classification) need(records[ref].classification === classification, 'Obligation classification does not match actual posting');
    return records[ref];
  };
  switch (op.kind) {
    case 'incur_expense': { const r = record('obligations'); need(r.classification !== 'customer_advance', 'An advance cannot be used as an expense bill'); r.balanceCp += amount; r.sourceIds.push(eventId); a.liabilitiesCp += amount; a.expenseCp += amount; break; }
    case 'pay_liability': { const r = record('obligations'); need(r.balanceCp >= amount && unrestrictedCash(a) >= amount, 'Payment exceeds actual bill or cash available for routine spending'); r.balanceCp -= amount; a.liabilitiesCp -= amount; a.cashCp -= amount; break; }
    case 'earn_receivable': { need(refList(op.prerequisiteRefs), 'Actual service acceptance prerequisites required'); const r = record('receivables'); r.balanceCp += amount; r.sourceIds.push(eventId); a.receivablesCp += amount; a.incomeCp += amount; break; }
    case 'collect_receivable': { const r = record('receivables'); need(r.balanceCp >= amount, 'Collection exceeds actual receivable'); r.balanceCp -= amount; a.receivablesCp -= amount; a.cashCp += amount; break; }
    case 'customer_advance': { const r = record('obligations', 'customer_advance'); r.balanceCp += amount; r.sourceIds.push(eventId); a.liabilitiesCp += amount; a.cashCp += amount; break; }
    case 'earn_advance': { need(refList(op.prerequisiteRefs), 'Actual accepted service required'); const r = record('obligations', 'customer_advance'); need(r.balanceCp >= amount, 'Earned advance exceeds outstanding advance'); r.balanceCp -= amount; a.liabilitiesCp -= amount; a.incomeCp += amount; break; }
    default: throw new Error('Unsupported estate posting; use explicit obligation/receivable legs');
  }
  for (const key of ['cashCp', 'liabilitiesCp', 'receivablesCp', 'incomeCp', 'expenseCp']) need(nonnegative(a[key]), 'Invalid or overflowing estate balance');
  if(op.kind==='collect_receivable'||op.kind==='earn_advance')recordDistrictReceipt(a,amount,ref);
}

// Prior receipts are immutable. A supported adjustment is an additional
// current leg with all the usual source, balance and authority checks.
function checkCorrection(state,op,cutoff) {
  const ref=op.correctionOf;
  need(ref&&safeId(ref.transactionId)&&nonnegative(ref.index)&&text(ref.reason)&&
    (!op.at||op.at===cutoff),'Cite the original transaction, entry and reason at the current cutoff');
  const receipt=state.receipts[ref.transactionId];
  const original=receipt?.original?.operations?.[ref.index];
  need(original&&receipt.digest===digest(receipt.original)&&original.type===op.type&&
    (op.type==='estate_post'&&op.accountId===original.accountId&&op.referenceId===original.referenceId||
     op.type==='market_stock'&&op.lotId===original.lotId&&original.kind!=='player_purchase'),
    'A correction requires the exact prior estate bill or stock lot and its immutable receipt');
}

/** Returns new state only after the whole accepted transaction validates. */
export function applyDomainTransaction(state, tx, {readRates,readShift,legacyReplay=false,pairedPurchase,market,civicDraw}={}) {
  need(state?.schemaVersion === 1 && safeId(tx?.id), 'Invalid domain transaction');
  const hash = digest(tx), previous = state.receipts[tx.id];
  if (previous) { need(previous.digest === hash, 'Domain idempotency identity reused with different content'); return copy(state); }
  need(tx.expectedRevision === state.revision, 'Stale domain revision');
  const at = campaignMoment(tx.at), start = campaignMoment(state.through);
  need(at >= start, 'Domain cutoff cannot move backward');
  const event = tx.acceptedEvent;
  need(!Object.values(state.receipts).some(receipt => receipt.eventId === event?.id), 'Accepted event already applied under another transaction identity');
  need(event?.accepted === true && safeId(event.id) && event.at === tx.at && text(event.evidence), 'Accepted original event with exact cutoff required');
  need(Array.isArray(tx.operations) && Array.isArray(tx.signals || []) && (tx.signals || []).every(text), 'Invalid domain operation list');
  need(legacyReplay || tx.operations.length || at > start, 'An empty review at unchanged time cannot create an event');
  need(legacyReplay || at===start || state.schemeCoverage?.status!=='partial','Reconcile incomplete plan sources before advancing time');
  const next = copy(state), initialDue = reviewDueDomains(next, { through: tx.at, signals: tx.signals || [], legacyReplay });
  const developments=[];
  const checked = new Set(); let last = start;
  for (const [index, op] of tx.operations.entries()) {
    operationEvidence(op);
    if(!legacyReplay&&own(op,'correctionOf'))checkCorrection(state,op,tx.at);
    const opAt = campaignMoment(op.at || tx.at); need(opAt >= last && opAt <= at, 'Domain operations are outside interval or causal order'); last = opAt;
    if (!legacyReplay && opAt>start) {
      const first=reviewDueDomains(next,{through:op.at||tx.at})[0];
      need(!first || dueMinute(first)>=opAt,'Outstanding domain review before this operation');
    }
    const receipt = `${tx.id}/${index + 1}`;
    if (op.type === 'scheme_review') {
      const row = next.schemes[op.schemeId]; need(row && row.next_check !== 'closed' && op.previous === row.last_review, 'Stale or closed scheme');
      need(['acted', 'reused', 'blocked', 'choice', 'ended'].includes(op.outcome), 'Invalid scheme outcome');
      const triggered = next.pendingSignals?.[op.schemeId];
      const eligible = triggered&&campaignMoment(triggered.at)<=opAt || row.next_check !== 'signal' && campaignMoment(row.next_check) <= opAt || (row.wake_on || '').split(/\s+/).some(signal => (tx.signals || []).includes(signal));
      need(eligible, 'Scheme is not eligible at this actual time');
      need(legacyReplay||!op.trigger||op.trigger.eventId!==row.last_trigger?.eventId, 'A single event cannot wake the same scheme twice');
      need(op.nextCheck === 'closed' || op.nextCheck === 'signal' || campaignMoment(op.nextCheck) > opAt, 'Next review must follow this attempt');
      need(op.outcome !== 'ended' || op.nextCheck === 'closed', 'Ended scheme must close');
      need(op.nextCheck !== 'closed' || ['ended', 'reused'].includes(op.outcome), 'Only ended or previously resolved schemes may close');
      need(op.outcome !== 'choice' || opAt === at, 'Time cannot pass an actual V decision');
      need(legacyReplay || op.outcome !== 'choice' || index === tx.operations.length - 1, 'No operation can follow a player decision');
      if (op.outcome === 'reused') need(text(op.originalEvent) && op.sourceRefs.some(ref => typeof ref === 'string' ? ref.includes(op.originalEvent) : ref.eventId === op.originalEvent), 'Reuse requires exact original event');
      if (['acted', 'ended'].includes(op.outcome)) need(text(op.action), 'Actual independent action required');
      row.last_check = op.rolls ? { rolls: copy(op.rolls), succeeded: op.rolls.every(roll => roll.total >= roll.dc) } : null; row.last_disposition = op.outcome;
      row.last_review = receipt; row.next_check = op.nextCheck;
      if (!legacyReplay) row.last_review_basis = op.basis;
      if (legacyReplay || ['acted','ended'].includes(op.outcome)) {
        row.last_verified_milestone = op.basis;
        row.last_event = event.id;
      }
      if(op.trigger||triggered)row.last_trigger=copy(op.trigger||triggered);
      if(triggered)delete next.pendingSignals[op.schemeId];
      for(const [key,hint] of Object.entries(next.triggerHints||{}))
        if(hint.schemeId===op.schemeId&&campaignMoment(hint.at)<=opAt)delete next.triggerHints[key];
      if (op.wakeOn) { need(Array.isArray(op.wakeOn) && op.wakeOn.length && op.wakeOn.every(value => /^[a-z0-9-]+$/.test(value)), 'Invalid wake signals'); row.wake_on = op.wakeOn.join(' '); }
      checked.add(`scheme:${op.schemeId}`);
    } else if (op.type === 'market_prepare') {
      const prep=prepareMarket(next,op,{market,day:Math.floor(opAt/1440),receipt,eventId:event.id});
      developments.push({receipt,settlement:prep.settlement,contacts:prep.contacts.length});
    } else if (['market_listing','market_supply','trade_delay'].includes(op.type)) {
      tradeOperation(next,op,{day:Math.floor(opAt/1440),eventId:event.id,receipt,gpToCopper,checked});
    } else if (op.type === 'market_review') {
      const row = next.marketReviews[op.dealerId];
      const due=reviewDueDomains(next,{through:op.at||tx.at,signals:tx.signals||[],legacyReplay});
      need(row && row.previous===op.previous && due.some(r=>r.kind==='market' && r.id===op.dealerId), 'Market review is stale or not due');
      need(op.nextDay === null || nonnegative(op.nextDay) && op.nextDay > Math.floor(opAt / 1440), 'Market next review must follow this day');
      need(['acted', 'blocked', 'ended'].includes(op.outcome), 'Market disposition required');
      need(op.nextDay !== null || op.outcome==='ended' || op.outcome==='blocked' && text(op.wakeCondition), 'Conditional market needs an evidenced wake condition');
      if (!legacyReplay) {
        need(!checked.has('market:'+op.dealerId) || row.nextDay!==null && row.nextDay<=Math.floor(opAt/1440),
          'A single signal cannot wake the same dealer twice');
        need(op.outcome!=='ended'||op.nextDay===null,'An ended market cannot have a timed review');
        need(!op.wakeCondition || op.outcome!=='acted' && text(op.wakeCondition),'An active dealer needs a timed review');
        if(op.turnover){
          turnover(next,op,{market,gpToCopper,eventId:event.id});
          developments.push({receipt,...copy(row.lastTurnover)});
        }
        row.lastOutcome=op.outcome;
        if (row.pendingSignal) { row.lastTrigger=row.pendingSignal; delete row.pendingSignal; }
      }
      row.previous = receipt; row.nextDay = op.nextDay; row.lastEvent = event.id; row.lastBasis = op.basis; row.wakeCondition = op.wakeCondition || null; checked.add(`market:${op.dealerId}`);
    } else if(op.type==='estate_site'&&op.action==='open'){
      need(refList(op.mandateRefs)&&refList(op.prerequisiteRefs),'Cite title and operating mandate.');
      developments.push({receipt,accountId:op.accountId,...openSite(next,op,receipt,opAt)});
    } else if (['civic_tax','estate_labor','estate_fleet','estate_site'].includes(op.type)){
      const a=next.estates[op.accountId],day=op.day,today=Math.floor(opAt/1440);
      need(a?.enabled&&a.review&&nonnegative(day)&&day===a.review.closedThroughDay+1&&
        (day===today||day+1===today&&opAt%1440===0)&&op.beforeCashCp===a.cashCp&&refList(op.prerequisiteRefs)&&
        [orderPath,economyPolicy].every(path=>op.sourceRefs.some(r=>r.path===path)),
        'Verify the current open day, estate, policy, operational checkpoint, prerequisites and cash.');
      if((op.type==='estate_labor'&&op.action==='plan'||op.type==='estate_fleet'&&op.action==='book')&&op.firstDay===day){
        const manual=(x,cutoff)=>x.type==='estate_post'&&x.kind==='incur_expense'&&x.accountId===a.id&&
          managedPay(x.referenceId)&&campaignMoment(x.at||cutoff)>=day*1440;
        need(!tx.operations.slice(0,index).some(x=>manual(x,tx.at))&&!Object.values(next.receipts).some(({original})=>
          original.operations.some(x=>manual(x,original.at))),'Manual payroll already posted. Start managed work on a later day.');
      }
      const step={...op,previous:/^@[1-9]\d*$/.test(op.previous)?tx.id+'/'+op.previous.slice(1):op.previous};
      const context={day,at:opAt,receipt,eventId:event.id,
        post:(kind,referenceId,amountCp)=>accountPost(next,{...op,kind,referenceId,amountCp},event.id)};
      const result=op.type==='estate_site'?siteAction(next,a,step,context):
        op.type==='civic_tax'?postCivic(next,step,{...context,post:accountPost,draw:civicDraw}):
        op.type==='estate_labor'?laborAction(next,a,step,context):fleetAction(next,a,step,context);
      developments.push({receipt,accountId:a.id,...result});
    } else if (op.type === 'estate_review') {
      const row = next.estates[op.accountId]; need(row?.review && row.review.previous === op.previous && campaignMoment(legacyReplay?row.review.nextCheck:estateDeadline(row.review)) <= opAt, 'Estate review is stale or not due');
      need(['closed', 'blocked'].includes(op.outcome) && text(op.action), 'Actual estate disposition required');
      need(campaignMoment(op.nextCheck) > opAt, 'Estate next review must follow actual cutoff');
      if (op.outcome === 'closed') { need(nonnegative(op.closedThroughDay) && op.closedThroughDay === row.review.closedThroughDay + 1 && op.closedThroughDay < Math.floor(opAt / 1440) && refList(op.prerequisiteRefs), 'Only the next completed source-verified day can close'); row.review.closedThroughDay = op.closedThroughDay; }
      if (!legacyReplay&&op.outcome==='closed') need(!scheduledOrders(row,op.closedThroughDay).length,
        'Outstanding order. Record actual work, acceptance, collection, loss or a dated obstruction before closing.');
      if(!legacyReplay){
        const day=op.outcome==='closed'?op.closedThroughDay:row.review.closedThroughDay+1;
        need(!workDue(row,day).length,'Resolve every scheduled shift and voyage before closing.');
        need(!civicDue(row,day).length,'Resolve the actual civic filing, collection or dated obstacle before closing.');
      }
      if(!legacyReplay&&op.outcome==='closed'&&row.civicSchedule){
        const agenda=civicAgenda(row,op.closedThroughDay);
        if(agenda){
          need(op.sourceRefs.some(r=>r.path===agenda.source)&&text(op.civicReview?.staffing)&&text(op.civicReview?.services)&&
            (!agenda.quarterClose||text(op.civicReview.filings))&&(!agenda.yearClose||text(op.civicReview.reconciliation)),
            'Review actual civic work and services at cycle close, filings at quarter close and reconciliation at year end.');
          (row.civicCloses??=[]).push({day:agenda.day,cycle:agenda.cycle,eventId:event.id,receipt});
        }
      }
      if (op.routine) postRoutine(row,op,event.id,next.receipts,tx.operations,readRates);
      if (own(op,'repeatShiftDay')) {
        need(op.routine==='from-register'&&typeof readShift==='function','Only verified registered shifts can enter inventory.');
        postShift(row,op,readShift(),event.id);
      }
      row.review.previous = receipt; row.review.nextCheck = op.nextCheck; row.review.lastBasis = op.basis; row.review.lastEvent = event.id; checked.add(`estate:${op.accountId}`);
      if (!legacyReplay) {
        if (op.outcome==='blocked') row.review.blockedOnDay=Math.floor(opAt/1440);
        else delete row.review.blockedOnDay;
        row.review.nextCheck=estateDeadline(row.review);
      }
    } else if (op.type === 'estate_order') {
      need(refList(op.prerequisiteRefs),'Actual order prerequisites required');
      const previous=/^@[1-9]\d*$/.test(op.previous)?tx.id+'/'+op.previous.slice(1):op.previous;
      postOrder(next,{...op,previous},{receipt,eventId:event.id,at:opAt,post:accountPost,readShift,allocateService});
    } else if (op.type === 'estate_post') {
      need(legacyReplay||!ownsReference(next,op.referenceId),'Use estate_order for the indexed order or invoice.');
      need(legacyReplay||!/^(WT-LOCAL-|WT-MAJOR-REPAIR-|VOYAGE-|SITE-ORDER-)/.test(op.referenceId),'Use the owning civic or voyage invoice.');
      const site=next.estates[op.accountId];
      if(!legacyReplay&&site?.district?.levy&&/^WT-TAX-/.test(op.referenceId))
        need(op.kind==='collect_receivable'&&state.estates[op.accountId].receivables[op.referenceId]?.balanceCp>0,
          'Use the district filing register for new taxes.');
      if(!legacyReplay&&site?.labor&&op.kind==='incur_expense'&&managedPay(op.referenceId)){
        need(!Object.keys(site.labor.plans).length&&!Object.keys(site.fleet?.trips||{}).length,
          'Use actual roster and voyage shifts for managed payroll.');
      }
      accountPost(next, op, event.id);
    }
    else if (op.type === 'estate_transfer') {
      const a = next.estates[op.from], b = next.estates[op.to];
      need(a?.enabled && b?.enabled && a !== b && a.cashCp === op.beforeFromCp && b.cashCp === op.beforeToCp, 'Invalid transfer accounts or before balances');
      need(nonnegative(op.amountCp) && op.amountCp > 0 && a.cashCp >= op.amountCp && refList(op.mandateRefs), 'Actual available funds and shared mandate required');
      // No implied cross-estate mandate; all obligations remain attributed to their site.
      const mandate = next.transferMandates?.[op.mandateId];
      need(mandate && mandate.accounts.includes(op.from) && mandate.accounts.includes(op.to), 'No imported mandate authorizes these exact accounts');
      need(unrestrictedCash(a) - a.liabilitiesCp >= op.amountCp, 'Transfer cannot consume funds for actual obligations or restricted repairs');
      a.cashCp -= op.amountCp; b.cashCp += op.amountCp; need(nonnegative(b.cashCp), 'Transfer overflow');
    } else if (op.type === 'market_stock') {
      const row = next.markets[op.lotId]; need(row && row.quantity === op.before && integer(op.delta) && op.delta !== 0 && nonnegative(op.before + op.delta), 'Invalid stock delta');
      need(legacyReplay || marketOpen(next,row),'An unbound or closed dealer cannot transact stock');
      need(['actual_delivery', 'independent_sale', 'withdrawal', 'return', 'player_purchase'].includes(op.kind) && text(op.titleBasis) && text(op.custodyBasis), 'Stock requires actual title/custody evidence');
      if (op.kind === 'player_purchase') need(op===pairedPurchase&&op.playerSpend===true&&op.payment?.buyerId===state.playerId&&
        safeId(op.itemId)&&op.payment.amountCp===-op.delta*gpToCopper(row.priceGp)&&
        op.payment.buyerAfter===op.payment.buyerBefore-op.payment.amountCp&&op.payment.sellerAfter===op.payment.sellerBefore+op.payment.amountCp,
        'Player purchase requires paired character purse/inventory transaction; domain-only posting is prohibited');
      if (op.kind === 'actual_delivery' || op.kind === 'return') need(op.delta > 0, 'Delivery/return must add actual stock'); else need(op.delta < 0, 'Sale/withdrawal must remove stock');
      if(!legacyReplay)stockChange(next,row,op,gpToCopper,event.id);
      row.quantity += op.delta; row.lastEvent = event.id;
    } else if (op.type === 'knowledge') {
      need(safeId(op.holder) && safeId(op.factId) && text(op.statement) && ['observation', 'delivered', 'inference', 'explicit_correction'].includes(op.knowledgeBasis), 'Invalid holder-specific knowledge');
      const key = JSON.stringify([op.holder, op.factId]); need(same(next.knowledge[key] || null, op.before ?? null), 'Stale knowledge');
      need(['private', 'player_known'].includes(op.visibility), 'Invalid knowledge visibility');
      if (op.visibility === 'player_known') need(op.holder === next.playerId && refList(op.disclosureRefs), 'Player knowledge requires actual disclosure');
      if (op.knowledgeBasis === 'delivered') { const sender = next.knowledge[JSON.stringify([op.sender, op.factId])]; need(sender?.statement === op.statement && refList(op.deliveryRefs), 'Sender knowledge and actual delivered contact required'); }
      next.knowledge[key] = { holder: op.holder, factId: op.factId, statement: op.statement, visibility: op.visibility, knowledgeBasis: op.knowledgeBasis, sourceRefs: copy(op.sourceRefs), sourceEvent: event.id };
    } else if (op.type === 'relationship') {
      need(safeId(op.from) && safeId(op.to) && op.from !== op.to && text(op.ownerPath), 'Directed relationship endpoints required');
      if (op.from === next.playerId) authorize(op, true);
      const key = JSON.stringify([op.ownerPath, op.from, op.to]); need(same(next.relationships[key] || null, op.before ?? null), 'Stale directed relationship');
      need(op.after && typeof op.after === 'object' && !Array.isArray(op.after), 'Relationship result required');
      next.relationships[key] = { ...copy(op.after), from_id: op.from, to_id: op.to, ownerPath: op.ownerPath, visibility: 'private', sourceEvent: event.id, sourceRefs: copy(op.sourceRefs) };
    } else if (op.type === 'disclose') {
      // Disclosure writes a narrow, authored public statement; never a whole private record.
      need(['companion', 'estate', 'market', 'relationship'].includes(op.kind) && safeId(op.id) && text(op.statement) && refList(op.disclosureRefs), 'Explicit actual disclosure required');
      const target = { companion: next.companions, estate: next.estates, market: next.markets, relationship: next.relationships }[op.kind];
      need(own(target, op.id), 'Unknown disclosure target');
      next.disclosures[JSON.stringify([op.kind, op.id])] = { kind: op.kind, id: op.id, statement: op.statement, asOf: op.at || tx.at, sourceEvent: event.id, sourceRefs: copy(op.disclosureRefs) };
    } else throw new Error(`Unsupported domain operation: ${op.type}`);
  }
  const missed = initialDue.filter(row => !checked.has(`${row.kind}:${row.id}`));
  const outstanding = reviewDueDomains(next, { through: tx.at, legacyReplay });
  need(!missed.length && !outstanding.length, 'Outstanding domain review before requested cutoff');
  next.revision++; next.through = tx.at;
  next.receipts[tx.id] = { digest: hash, eventId: event.id, at: tx.at, original: copy(tx), revision: next.revision };
  if(developments.length)next.receipts[tx.id].developments=developments;
  return next;
}

/** Deliberately excludes sourceRecords, private relationships, schemes, due counts and source gaps. */
export function projectCampaignDomains(state, currentActors) {
  if (!state) return null;
  const companions = Object.values(state.companions).map(row => {
    const sheet = currentActors?.[row.id] || row.sheet;
    // Earlier backups retain retired pools in both the imported sheet and
    // the current actor. Apply the party sheet rule without editing either.
    const resources = Array.isArray(sheet.resources)
      ? sheet.resources.filter(activeResource)
      : Object.fromEntries(Object.entries(sheet.resources ?? {})
          .filter(([id, pool]) => activeResource({ id, name: id }) && activeResource(pool)));
    return { id: row.id, name: sheet.name, controller: sheet.controller, level: sheet.level ?? null, ac: sheet.ac ?? null, hp: copy(sheet.hp ?? null),
      speed: sheet.speed ?? null, resources: copy(resources), statuses: copy(sheet.statuses || {}), healthNote: sheet.health_note || null };
  });
  return { companions, knownFacts: Object.values(state.knowledge).filter(row => row.holder === state.playerId && row.visibility === 'player_known').map(row => ({ factId: row.factId, statement: row.statement, sourceEvent: row.sourceEvent })),
    disclosedRecords: Object.values(state.disclosures).map(row => ({ kind: row.kind, id: 'disclosure-'+digest([row.kind,row.id]).slice(0,24), statement: row.statement, asOf: row.asOf, sourceEvent: row.sourceEvent })) };
}
