// Disposable index over immutable messages and accepted operation receipts.
// No credentials, external embeddings, generated recaps or revision writes.
import {createHash} from 'node:crypto';
const digest = t=>createHash('sha256').update(t).digest('hex');
const stores=new WeakMap();
const normalize=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const stop = new Set('a an the i me you we it are did do what who when before after was were my his her our is he she him them and for of in on about someone that this please at old had with would how does can to any now here there as at from i ve if have ooc remember they ask into still back has out by where their your'.split(' '));
const terms=s=>new Set(normalize(s).split(' ').filter(x=>x.length>=3&&!stop.has(x)));
const classes={
 promise:'promise promises promised swore sworn oath vow vowed pledged word undertaking commitment agreed agreement obligation owes owe owed owing debt debts repay repayment favor favour',
 return:'return returns returned returning deliver delivered bring restore give hand repay',
 clue:'clue lead evidence trail hint trace witness sign mark',
 relationship:'relationship trust trusts distrust loyalty friend ally rival enemy anger angry forgave forgive',
 ruling:'ruling ruled rulings correction corrected retcon override homebrew',
 knowledge:'knows knew learn learned told heard rumor rumour claims claimed suspects thinks believed',
 quest:'quest mission assignment job work offer offered contract accepted refused declined failed completed',
 location:'location town district city village village quay dock docks harbor harbour wharf pier waterfront port',
 consequence:'consequence consequences aftermath repercussions outcome result news',
 object:'object item inventory artifact relic equipment belongings possession',
 scene:'scene pause waiting decision next interrupted position',
 person:'person people woman man stranger npc contact',
 debt:'debt debts borrowing borrowed lent loan money paid payment owes owe owed repay repayment',
 ledger:'payment currency cost copper coins receipt payment paid transaction purchase sale sold bought wages payroll tax taxes stock revenue profit',
 estate:'estate mill workshop property holding enterprise',
 custody:'storage stored pack packed unpack transferred transfer holder custody equipment equipped inventory container',
 plan:'scheme dispatch dispatches courier rumor faction undertaking plan milestone settlement',
};
const clusters=[...Object.values(classes),'scarf neckcloth muffler shawl','golden amber honey yellow gold','blue azure cobalt navy','ferryman ferry boatman boatwoman boatmen boatworker boat boatwright sailor','smith blacksmith armorer armourer forge metalworker','inn tavern publican barkeep innkeeper innkeep landlord','healer doctor physician medic apothecary','guard watch watchman sentry patrol','child kid youngster boy girl','stolen stole thief theft missing vanished disappeared lost','ring band signet seal stamp','letter note message missive correspondence','horse mount steed mare stallion','bridge crossing ford','fare price charge fee cost','shop merchant trader seller vendor','enemy hostile foe adversary','sailor seaman mariner deckhand','sister sibling brother siblings','library librarian archive archivist','shut sealed barred locked closed','road path route way trail'];
const concepts=new Map();
clusters.forEach((s,i)=>{for(const w of s.split(' ')){if(!concepts.has(w))concepts.set(w,[]);concepts.get(w).push(i);}});
function vector(words){return new Set([...words].flatMap(w=>concepts.get(w)||[]));}
function categories(words,kind) {
 const types=Object.entries(classes).filter(([,v])=>v.split(' ').some(w=>words.has(w))).map(([k])=>k);
 const explicit=({dialogue:'knowledge',actor:'person',relationship:'relationship',travel:'location',scheme:'consequence',quest:'quest',item:'object',location:'location',news:'consequence',discovery:'clue',observation:'clue'})[kind];
 return [...new Set([...(explicit?[explicit]:[]),...types,...(!types.length&&!explicit?['scene']:[])])];
}
function insert(index,record,body) {
 if(typeof body!=='string'||!body.trim())return;
 const words=terms(body), topics=vector(words);
 index.rows.push({record:{...record,types:categories(words,record.kind)},body,words,topics,normalized:' '+normalize(body)+' '});
 for(const word of words)index.freq.set(word,(index.freq.get(word)||0)+1);
}
// Legacy saves may have a clock only on the immutable event ledger. A
// verified journey bounds the local operations on either side. A turn's
// final snapshot cannot establish when or where an earlier statement arose.
function operationAnchors(operations,ledger,requestId,clock){
 const evidence=new Map(ledger.map(e=>[e.id,e]));
 const anchors=[];
 let departure=null,arrival=null;
 for(let i=operations.length-1;i>=0;i--){
  const op=operations[i],out=op?.result;
  if((op?.kind||out?.kind)==='travel')departure=out?.fromId??null;
  anchors[i]={departure};
 }
 return operations.map((op,n)=>{
  const out=op?.result,kind=op?.kind||out?.kind;
  const event=op?.id&&evidence.get(requestId+':'+op.id);
  const {departure}=anchors[n];
  if(kind==='travel')arrival=out?.locationId??null;
  const local=['dialogue','relationship','attempt','briefing','discovery','quest','mechanical-resolution'].includes(kind);
  const adjacent=arrival&&departure&&arrival!==departure?null:arrival||departure;
  const locationId=Object.hasOwn(op||{},'locationId')?op.locationId:
    event?.locationId??out?.locationId??(kind==='travel'?arrival:local?adjacent:null);
  // With exactly one accepted operation the snapshot clock is also its
  // completion time. The final location is never used as a historical guess.
  const at=op?.at??event?.at??out?.at??(operations.length===1?clock:null);
  return {at,locationId:locationId??null};
 });
}
function loadIndex(store,id) {
 let campaigns=stores.get(store);
 if(!campaigns)stores.set(store,campaigns=new Map());
 let index=campaigns.get(id);
 if(!index){
  if(campaigns.size>=4)campaigns.delete(campaigns.keys().next().value);
  campaigns.set(id,index={last:0,rows:[],freq:new Map()});
 }
 // Restrict recovery to events for this request. New receipts already have
 // their own anchors, so ordinary indexing never copies a growing world log.
 const sql=store.db.prepare(`SELECT t.sequence,t.request_id,t.role,t.revision,t.content_json,e.event_hash,
   CASE WHEN t.role='assistant' AND coalesce(json_array_length(e.evidence_json,'$.operations'),0)<=1
     THEN json_extract(e.state_json,'$.clock') END clock,
   CASE WHEN t.role='assistant' AND coalesce(json_array_length(e.evidence_json,'$.operations'),0)<=1
     THEN json_extract(e.evidence_json,'$.operations[0].locationId') END place,
   CASE WHEN t.role='assistant' THEN json_extract(e.evidence_json,'$.operations') END ops,
   CASE WHEN t.role='assistant' AND EXISTS(
       SELECT 1 FROM json_each(e.evidence_json,'$.operations') o
       WHERE o.type='object' AND (json_type(o.value,'$.at') IS NULL OR json_type(o.value,'$.locationId') IS NULL)
   ) THEN (SELECT json_group_array(json_object('id',v.value->>'$.id','at',v.value->'$.at','locationId',v.value->>'$.locationId'))
       FROM json_each(e.state_json,'$.world.events') v
       WHERE v.type='object' AND substr(v.value->>'$.id',1,length(t.request_id)+1)=t.request_id||':')
   END ledger
   FROM ${store.historyForDM?'transcript_context':'transcript'} t
   LEFT JOIN accepted_events e ON e.campaign_id=t.campaign_id AND e.request_id=t.request_id
   WHERE t.campaign_id=? AND t.sequence>? ORDER BY t.sequence`);
 for(const r of sql.iterate(id,index.last)) {
  const text=JSON.parse(r.content_json), sequence=String(r.sequence);
  const anchor={sequence,requestId:r.request_id,revision:r.revision,at:r.clock?JSON.parse(r.clock):null,locationId:r.place??null};
  const ref={campaignId:id,requestId:r.request_id,sequence,revision:r.revision};
  const question=r.role==='user',uncertain=/\b(?:rumou?r|possibly|alleged|claims?|might|perhaps|suspect|thinks?|if)\b/i.test(text);
  insert(index,{...anchor,id:r.request_id+':'+r.role,kind:r.role,visibility:'conversation',certainty:!r.event_hash?'reference-only':question?'player-input':uncertain?'reported-or-uncertain':'narration',sourceReference:{...ref,kind:'local-transcript',sha256:digest(text)}},text);
  const parsed=JSON.parse(r.ops||'[]'),operations=Array.isArray(parsed)?parsed:[];
  const anchors=operationAnchors(operations,JSON.parse(r.ledger||'[]'),r.request_id,anchor.at);
  for(const [n,op] of operations.entries()){
   if(!op||op.preparationOnly)continue;
   const out=op.result||{}, body=[out.statement,out.description,out.summary,out.disposition,out.terms,out.title,out.text,out.status].filter(v=>typeof v==='string').join(' ');
   const people=[out.actorId,out.speakerId,out.offererId,out.fromId,out.toId,...(Array.isArray(out.audienceIds)?out.audienceIds:[])].filter(x=>typeof x==='string');
   insert(index,{...anchor,...anchors[n],id:r.request_id+':op:'+n,kind:op.kind||out.kind||'event',visibility:op.privateToDM||out.privateToDM?'dm-only':'event-check-disclosure',participants:people,certainty:out.certainty||(out.statement?'reported':'recorded-effect'),sourceReference:{...ref,kind:'accepted-operation',eventHash:r.event_hash,operationIndex:n,operationId:op.id??null}},body);
   // A generic narration such as "Settled." must not hide the actual transaction.
   // Include only typed scalar evidence and a pointer into the immutable operation.
   // No text from private notes, unexecuted proposals, quoted sources or full actor objects.
   const effects=Array.isArray(out.effects)?out.effects:[out];
   for(const [k,e] of effects.entries()){
     const kind=e?.kind||op.kind;
     if(!['currency','transfer','storage','equipment','pickup','sale','dispatch','review','resource','quest','undertaking'].includes(kind))continue;
     const parties=[e.actorId,e.fromId,e.toId,e.buyerId,e.recipientId].filter(id=>typeof id==='string');
     const ids=['id','itemId','containerId','resourceId','questId','newsId','locationId','objectId','ownerId'].map(key=>e[key]).filter(x=>typeof x==='string');
     const amounts=['amountCp','costCp','priceCp','taxCp','payrollCp','profitCp','quantity','before','after','delta','progress'].filter(key=>Number.isSafeInteger(e[key])).map(key=>key+' '+e[key]+(key.endsWith('Cp')?' copper':''));
     if(!parties.length&&!ids.length&&!amounts.length)continue;
     const row=[kind,...parties,...ids,...amounts].join(' ');
     insert(index,{...anchor,...anchors[n],id:r.request_id+':op:'+n+':effect:'+k,kind,visibility:'dm-only',participants:parties,entityKeys:ids,
       certainty:'recorded-effect',sourceReference:{...ref,kind:'accepted-operation',eventHash:r.event_hash,operationIndex:n,operationId:op.id??null,...(Array.isArray(out.effects)?{effectIndex:k}:{})}},row);
   }
  }
  index.last=r.sequence;
 }
 return index;
}
export function clearMemoryIndex(store){stores.delete(store);}
export function recall(store,state,query,{limit=8,offset=0,actorId=null,exclude=new Set()}={}) {
 const idx=loadIndex(store,state.id), q=terms(query), topics=vector(q), phrases=' '+normalize(query)+' ';
 const actors=[state.character,...(state.party||[]),...(state.world?.actors||[])].filter(Boolean);
 const entities=[...actors,...(state.known?.locations||[]),...(state.known?.quests||[]),...(state.world?.objects||[]),...(state.world?.living?.owners||[]),...actors.flatMap(a=>Array.isArray(a.inventory)?a.inventory:[])];
 const identity=entities.map(e=>({id:e.id,names:[e.name,e.title,e.id,...(Array.isArray(e.aliases)?e.aliases:[])].filter(v=>typeof v==='string'&&v.length>=3).map(normalize).filter(Boolean)}));
 const focus=identity.filter(e=>actorId?e.id===actorId:e.names.some(n=>phrases.includes(' '+n+' ')||n.split(' ').some(t=>t.length>=4&&q.has(t))));
 const place=state.scene?.locationId||state.scene?.id;
 const links=Object.values(state.world?.directedRelationships||{}).filter(r=>focus.some(f=>[r.fromId,r.toId].includes(f.id))).flatMap(r=>[r.fromId,r.toId]);
 const related=identity.filter(f=>links.includes(f.id));
 const hit=(e,row)=>row.record.participants?.includes(e.id)||row.record.entityKeys?.includes(e.id)||e.names.some(n=>row.normalized.includes(' '+n+' '));
 const rows=[];
 for(const row of idx.rows){
  const {record,words,normalized}=row;
  if(exclude.has(record.sequence)&&record.sourceReference.kind==='local-transcript')continue;
  // A holder-specific query never grants NPC knowledge of a transcript or
  // another holder's thoughts. Only actual speech/hearing receipts qualify.
  if(actorId&&!(record.kind==='dialogue'&&record.participants?.includes(actorId)))continue;
  const direct=focus.filter(e=>hit(e,row));
  const exact=[...q].filter(w=>words.has(w));
  const semantic=[...topics].filter(i=>row.topics.has(i));
  if(!direct.length&&!exact.length&&!semantic.length)continue;
  let score=direct.length*9+exact.reduce((n,w)=>n+2+Math.min(5,Math.log((idx.rows.length+1)/(idx.freq.get(w)||1))),0)+semantic.length*2.6;
  if(q.size&&normalized.includes(phrases))score+=10;
  if(record.locationId&&record.locationId===place)score+=1;
  if(record.kind==='dialogue'&&record.sourceReference.kind==='accepted-operation')score+=1;
  if(related.some(e=>hit(e,row)))score+=1;
  if(record.certainty==='reference-only')score*=0.84;
  if(record.types.includes('ruling')||record.types.includes('promise'))score+=0.8;
  rows.push({row,score,exact,ids:direct.map(e=>e.id)});
 }
 rows.sort((a,b)=>b.score-a.score||Number(b.row.record.sequence)-Number(a.row.record.sequence));
 const results=rows.slice(offset,offset+limit).map(({row,exact,ids})=>{
  const at=exact.length?row.body.toLowerCase().indexOf(exact[0]):0;
  const start=Math.max(0,at-220),end=Math.min(row.body.length,start+800);
  return {...row.record,entityIds:ids,text:row.body.slice(start,end),start,end,complete:start===0&&end===row.body.length};
 });
 return {privateToDM:true,revision:state.revision,candidates:focus.map(f=>f.id).slice(0,16),total:rows.length,results,nextOffset:offset+results.length<rows.length?offset+results.length:null,
  instruction:'Search leads, never automatic truth. Distinguish proposals, questions, reports and accepted effects. A reference-only note is not played history. Verify exact originals and later corrections via campaign_history_read or campaign_record_read accepted-evidence by requestId. Check current owners before relying on a superseded fact. Never share a private record or give an NPC another person’s memories.'};
}
