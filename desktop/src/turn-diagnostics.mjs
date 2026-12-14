// No file is produced unless the owner chooses Export. Do not serialize a
// provider object, campaign record, error detail, argument, id or quoted text.
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const efforts = new Set(['minimal','none','low','medium','high','xhigh','max']);
const failures = new Set(['account_ineligible','usage_limit','model_unavailable','unsupported_reasoning_effort','unsupported_tool','response_incomplete','invalid_stream','TURN_CANCELLED','TURN_TOOL_LIMIT','REPLAY_MISMATCH','SAVE_UNVERIFIED','INVALID_ACTION','INVALID_ADJUDICATION','ACTION_AUTHORITY_REQUIRED','CONTEXT_CURRENT_STATE_TOO_LARGE','CONTEXT_TOOL_LIMIT','VISUAL_REVIEW_REQUIRED','VISUAL_UNAVAILABLE','VISUAL_SEARCH_REQUIRED','VISUAL_CANONICAL_REQUIRED','VISUAL_SUBJECT_PRIVATE','VISUAL_SOURCE_UNAVAILABLE','VISUAL_NETWORK','VISUAL_INVALID','VISUAL_SOURCE_INVALID','MEDIA_TOO_LARGE','SCHEME_REVIEW_REQUIRED','INVALID_TOOL_ARGUMENTS','AUTHORITY_REVIEW_REQUIRED','WORLD_OFFLINE']);
const code = raw => failures.has(raw) ? raw : 'other';
export function measureRequest({input, instructions, tools}) {
  const bytes = Buffer.byteLength(JSON.stringify({input,instructions,tools}));
  return {bytes, estimatedTokens:Math.ceil(bytes/3), toolCount:tools.length};
}
export function roundMetrics(sent, start, response) {
  const u=response.usage;
  return {...sent, ms:Math.round(performance.now()-start), inputTokens:count(u?.input_tokens),outputTokens:count(u?.output_tokens),cachedTokens:count(u?.input_tokens_details?.cached_tokens),reasoningTokens:count(u?.output_tokens_details?.reasoning_tokens)};
}
function safeRound(m) {
  return Object.fromEntries(['bytes','estimatedTokens','toolCount','ms','inputTokens','outputTokens','cachedTokens','reasoningTokens'].map(k=>[k,count(m?.[k])]));
}
// Export differences only. No timestamps, source IDs or scene contents.
function elapsed(db,id,key,status){
  const row=db.prepare(`WITH pair AS (
    SELECT a.state_json AS after,coalesce(b.state_json,c.initial_json) AS prior
    FROM accepted_events a JOIN campaigns c ON c.id=a.campaign_id
    LEFT JOIN accepted_events b ON b.campaign_id=a.campaign_id AND b.revision=a.revision-1
    WHERE a.campaign_id=? AND a.request_id=?
  ) SELECT (json_extract(after,'$.clock.day')-json_extract(prior,'$.clock.day'))*1440
    + json_extract(after,'$.clock.minute')-json_extract(prior,'$.clock.minute') AS minutes,
    coalesce(json_extract(after,'$.world.combatRounds'),0)-coalesce(json_extract(prior,'$.world.combatRounds'),0) AS cycles
    FROM pair`).get(id,key);
  if(!row)return {gameplayEvent:false,fictionalMinutes:status==='committed'?0:null,completedCombatRounds:status==='committed'?0:null};
  return {gameplayEvent:true,fictionalMinutes:count(row.minutes),completedCombatRounds:count(row.cycles)};
}
// Only allowlisted categories and counts. Never copy a title, URL, search
// phrase, subject, model text, raw exception, media identity or image.
const category=(value,allowed)=>allowed.includes(value)?value:'unknown';
function visualDiagnostics(tools,request){
  const searches=tools.filter(t=>t.spec?.name==='search_visuals').map(t=>{
    const source=t.result?.readEvidence?.sources?.find(s=>s?.kind==='visual-search');
    const review=source?.review;
    return {
      route:category(source?.route,['local','private','canonical','reuse','bundled','atlas','public']),
      web:source?.web?{
        status:category(source.web.status,['disabled','limit','timeout','empty','results','unsupported','unavailable','blocked','denied','usage_limit','no_results_field']),
        indexed:count(source.web.indexed),loaded:count(source.web.loaded),approved:count(source.web.approved)
      }:null,
      candidates:source?.resultIds?.length??null,
      attempts:(source?.attempts||[]).map(a=>({
        candidates:count(a.count),commons:category(a.collections?.['wikimedia-commons'],['candidates','empty','unavailable']),
        museum:category(a.collections?.['cleveland-art'],['candidates','empty','unavailable']),failed:a.unavailable===true
      })),
      review:review?category(review.status,['reviewed','inconclusive','unsupported','timeout','unavailable']):'none',
      inspected:review?.checked?.length??0,matched:review?.matches?.length??0,reviewMs:count(review?.elapsedMs)
    };
  });
  const outcomes=request.result?.evidence?.outcomes||[];
  const attached=outcomes.filter(o=>o?.kind==='visual');
  const unique=items=>new Set(items.map(o=>o.asset?.sha256||o.asset?.id).filter(Boolean)).size;
  return {searches,attached:unique(attached),webAttached:unique(attached.filter(o=>o.asset?.provider==='openai-web')),
    unavailable:outcomes.filter(o=>o?.kind==='visual-unavailable').length,
    corrections:(request.result?.evidence?.completionFeedback||[]).filter(f=>f.reason==='VISUAL_REVIEW_REQUIRED').length};
}

export function redactedDiagnostics(store,id,version) {
  store.load(id);
  const rows=store.db.prepare("SELECT id FROM requests WHERE campaign_id=? AND json_extract(command_json,'$.conversationVersion')=1 ORDER BY rowid DESC LIMIT 12").all(id);
  return {schema:2,version,platform:process.platform,arch:process.arch,scope:'Latest 12 open conversations in the selected local save. No conversation, identifiers, sources or tool arguments. Model call timings are processing time. Fictional minutes measure the change in the saved minute clock. Completed combat rounds count initiative cycles.',turns:rows.map(({id:key})=>{
    const r=store.request(id,key), receipts=store.receipts(id,key);
    const single=name=>receipts.find(x=>x.operationId===name)?.result;
    const config=single('provider:open-dm:configuration'), c=single('provider:open-dm:context')?.coverage;
    const tools=receipts.filter(x=>x.operationId.startsWith('tool:open-dm:'));
    const rounds=receipts.filter(x=>x.operationId.startsWith('provider:open-dm:round:')).sort((a,b)=>Number(a.operationId.split(':').at(-1))-Number(b.operationId.split(':').at(-1)));
    const m=config?.model;
    return {status:r.status,error:r.error?code(r.error.code):null,model:typeof m==='string'&&/^gpt-[0-9][a-z0-9.-]{0,60}$/.test(m)?m:null,effort:efforts.has(config?.reasoningEffort)?config.reasoningEffort:null,
      visuals:visualDiagnostics(tools,r),
      context:{recent:count(c?.recentMessagesIncluded),history:count(c?.totalTranscriptMessages),memory:count(c?.retrievedMemoryMessages),linked:count(c?.linkedMemories),clipped:c?.currentStateClipped===false?false:null},
      modelCalls:rounds.map(x=>safeRound(x.result?.metrics)), authorityChecks:receipts.filter(x=>x.operationId.startsWith('authority:')).length,
      toolCalls:tools.length, retrievalCalls:tools.filter(x=>x.result.readOnly).length,errors:tools.filter(x=>x.result.failed).map(x=>code(x.result.result?.code)),
      ...elapsed(store.db,id,key,r.status),
      transcriptMessages:store.db.prepare('SELECT count(*) AS n FROM transcript WHERE campaign_id=? AND request_id=?').get(id,key).n};
  })};
}
