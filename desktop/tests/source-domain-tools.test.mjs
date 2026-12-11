import test from 'node:test';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {executeSourceDomainTool,sourceDomainsDue,SOURCE_DOMAIN_TOOLS} from '../src/source-domain-tools.mjs';
const sourceRef={repository:'example/repo',commit:'pinned',path:'source.csv',gitBlob:'blob',sha256:'hash'};
function context(){return {id:'save',ooc:false,changed:false,request:{requestId:'request-1',command:{kind:'chat'}},evidence:{rolls:[],operations:[],outcomes:[]},state:{clock:{day:462,minute:665},campaignDomains:{schemaVersion:1,revision:0,through:'D462T11:00',playerId:'v',receipts:{},sourceRefs:{'source.csv':sourceRef},sourceRecords:{'source.csv':[{basis:'The clerk has an actual task and means.'}]},companions:{},relationships:{},knowledge:{},disclosures:{},localFacts:{},markets:{},marketReviews:{},estates:{},schemes:{letter:{scheme_id:'letter',actor_id:'cirren',next_check:'D462T11:05',last_review:'original/1',wake_on:'letter-arrival'}}}}};}
function service(){const receipts=new Map();return {store:{receipt(campaign,request,id,spec,fn){const key=[campaign,request,id].join('/');if(receipts.has(key)){assert(isDeepStrictEqual(receipts.get(key).spec,spec),'Changed receipt spec');return structuredClone(receipts.get(key).result);}const result=fn();receipts.set(key,{spec:structuredClone(spec),result:structuredClone(result)});return result;}},receipts};}
const roll={operationId:'check-1',kind:'scheme',id:'letter',at:'D462T11:05',sides:20,modifier:2,dc:10,sourcePath:'source.csv',sourceQuote:'The clerk has an actual task and means.',basis:'The actual courier now reaches an uncertain checkpoint.'};
function operation(overrides={}){return {type:'scheme_review',schemeId:'letter',previous:'original/1',at:'D462T11:05',outcome:'blocked',nextCheck:'signal',basis:'Actual route is blocked.',sourceRefs:[sourceRef],authority:{kind:'dm_independent',evidence:'Cirren controls his own letter'},...overrides};}
function apply(ops,overrides={}){return {operationId:'apply-1',operationsJson:JSON.stringify(ops),signalsJson:'[]',basis:'Resolve the actual elapsed domain step.',...overrides};}

test('tools have strict schemas and inspect never changes time or private data',()=>{
 assert(SOURCE_DOMAIN_TOOLS.every(tool=>tool.strict&&tool.parameters.additionalProperties===false));
 const ctx=context(),before=structuredClone(ctx);const due=executeSourceDomainTool(service(),ctx,'inspect_source_domains',{kind:'due',id:null,through:null});assert.equal(due.reviews.length,1);assert.equal(due.privateToDM,true);assert.deepEqual(ctx,before);
 assert.equal(sourceDomainsDue(ctx.state).length,1);
});
test('actual RNG is durable across retry and renamed operations cannot reroll',()=>{
 const s=service(),ctx=context();const first=executeSourceDomainTool(s,ctx,'roll_source_domain',roll).roll;
 assert(first.face>=1&&first.face<=20);assert.equal(first.total,first.face+2);assert.equal(first.source,'node_crypto_randomInt');
 const retry=context(),again=executeSourceDomainTool(s,retry,'roll_source_domain',{...roll,operationId:'renamed'}).roll;assert.deepEqual(first,again);assert.equal(s.receipts.size,1);
 assert.throws(()=>executeSourceDomainTool(s,context(),'roll_source_domain',{...roll,dc:9}),/Changed receipt spec/);
 const later=context();later.state.clock.minute=666;assert.throws(()=>executeSourceDomainTool(s,later,'roll_source_domain',{...roll,at:'D462T11:06'}),/Changed receipt spec/);assert.equal(s.receipts.size,1);
});
test('OOC, future time, unknown source and early checks cannot draw',()=>{
 const s=service(),ctx=context();ctx.ooc=true;assert.throws(()=>executeSourceDomainTool(s,ctx,'roll_source_domain',roll),/OOC/);
 assert.throws(()=>executeSourceDomainTool(s,context(),'roll_source_domain',{...roll,at:'D462T11:06'}),/outside actual/);
 assert.throws(()=>executeSourceDomainTool(s,context(),'roll_source_domain',{...roll,at:'D462T11:04'}),/not due/);
 assert.throws(()=>executeSourceDomainTool(s,context(),'roll_source_domain',{...roll,sourceQuote:'invented basis'}),/exact quote/);assert.equal(s.receipts.size,0);
});
test('host binds transaction to exact pending request and keeps outcomes private',()=>{
 const ctx=context();executeSourceDomainTool(service(),ctx,'apply_source_domains',apply([operation()]));
 assert(ctx.changed);const receipt=ctx.state.campaignDomains.receipts['request-1/apply-1'];assert.equal(receipt.eventId,'request-1/apply-1');assert.equal(receipt.original.acceptedEvent.at,'D462T11:05');assert.equal(ctx.evidence.outcomes[0].privateToDM,true);assert.equal(ctx.state.clock.minute,665);
});
test('source pin substitution and fake supplied RNG are rejected before mutation',()=>{
 const ctx=context(),before=structuredClone(ctx);
 assert.throws(()=>executeSourceDomainTool(service(),ctx,'apply_source_domains',apply([operation({sourceRefs:[{...sourceRef,commit:'different'}]})])),/pinned import/);
 assert.deepEqual(ctx,before);
 assert.throws(()=>executeSourceDomainTool(service(),ctx,'apply_source_domains',apply([operation({rolls:[{face:20}]})])),/Never supply/);
 assert.throws(()=>executeSourceDomainTool(service(),ctx,'apply_source_domains',apply([operation({uncertain:true,rollIds:['invented'],checkSucceeded:true})])),/unpersisted/);
});
test('uncertain check outcome must match persisted actual roll',()=>{
 const s=service(),ctx=context(),r=executeSourceDomainTool(s,ctx,'roll_source_domain',roll).roll;
 assert.throws(()=>executeSourceDomainTool(s,ctx,'apply_source_domains',apply([operation({uncertain:true,rollIds:[r.id],checkSucceeded:!r.success})])),/contradicts/);
 assert.throws(()=>executeSourceDomainTool(s,ctx,'apply_source_domains',apply([operation()])),/relabeled deterministic/);
 const result=executeSourceDomainTool(s,ctx,'apply_source_domains',apply([operation({uncertain:true,rollIds:[r.id],checkSucceeded:r.success})]));assert.equal(result.ok,true);
});
test('model cannot grant V choices, invent standing mandate or disclose remote results',()=>{
 assert.throws(()=>executeSourceDomainTool(service(),context(),'apply_source_domains',apply([operation({playerSpend:true})])),/V choices/);
 assert.throws(()=>executeSourceDomainTool(service(),context(),'apply_source_domains',apply([operation({authority:{kind:'standing_delegation',evidence:'assumed'}})])),/exact source mandate/);
 assert.throws(()=>executeSourceDomainTool(service(),context(),'apply_source_domains',apply([operation(),{...operation(),type:'disclose',kind:'estate',id:'remote',statement:'Secret balance',disclosureRefs:[sourceRef]}])),/previously accepted player/);
});

test('intermediate reviews stage without advancing game time; next genuine cursor can draw',()=>{
 const s=service(),ctx=context();ctx.state.clock.minute=720;
 const first=executeSourceDomainTool(s,ctx,'roll_source_domain',roll).roll;
 executeSourceDomainTool(s,ctx,'apply_source_domains',apply([operation({nextCheck:'D462T11:30',uncertain:true,rollIds:[first.id],checkSucceeded:first.success})],{through:'D462T11:05'}));
 assert.equal(ctx.state.clock.minute,720);assert.equal(ctx.state.campaignDomains.through,'D462T11:05');assert.equal(sourceDomainsDue(ctx.state).length,1);
 const second=executeSourceDomainTool(s,ctx,'roll_source_domain',{...roll,operationId:'check-2',at:'D462T11:30'}).roll;assert.notEqual(first.id,second.id);assert.equal(s.receipts.size,2);
 executeSourceDomainTool(s,ctx,'apply_source_domains',apply([operation({previous:'request-1/apply-1/1',at:'D462T11:30',nextCheck:'signal',uncertain:true,rollIds:[second.id],checkSucceeded:second.success})],{operationId:'apply-2'}));
 assert.equal(sourceDomainsDue(ctx.state).length,0);assert.equal(ctx.state.campaignDomains.through,'D462T12:00');
});

test('signal-only uncertain draws stay pending until their actual result is applied',()=>{
 const s=service(),ctx=context();ctx.state.campaignDomains.schemes.letter.next_check='signal';
 assert.equal(sourceDomainsDue(ctx.state).length,0);
 const r=executeSourceDomainTool(s,ctx,'roll_source_domain',{...roll,signalsJson:'["letter-arrival"]'}).roll;
 assert.equal(sourceDomainsDue(ctx.state).length,1);assert.equal(sourceDomainsDue(ctx.state)[0].pendingCheck,true);
 executeSourceDomainTool(s,ctx,'apply_source_domains',apply([operation({uncertain:true,rollIds:[r.id],checkSucceeded:r.success})],{signalsJson:'["letter-arrival"]'}));
 assert.equal(sourceDomainsDue(ctx.state).length,0);
});
