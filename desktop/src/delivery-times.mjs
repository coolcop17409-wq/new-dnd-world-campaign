// A report can be in transit for hours. Keep departure, receipt and disclosure
// distinct even when two of them happen in the same local turn.
const minute = value => {
  const s=value.toLowerCase().replace(/\s+/g,'');
  if(s==='noon'||s==='midday')return 720;
  if(s==='midnight')return 0;
  const m=s.match(/^(\d{1,2})(?::(\d{2}))?([ap]m)?$/);
  if (!m||Number(m[1])>23||Number(m[2])>59)return null;
  const hour=Number(m[1]);
  if(!m[3] && hour>0 && hour<13)return null; // ambiguous local phrasing
  return (m[3] ? hour%12+(m[3]==='pm'?12:0) : hour)*60+Number(m[2]||0);
};
const time=String.raw`\s+(?:at\s+)?(noon|midnight|midday|\d{1,2}(?::\d{2})?(?:\s*[ap]m)?)\b`;
const sent=new RegExp(String.raw`\b(?:sent|dispatched|posted) (?:me |us |her |him )?(?:the |a )?(?:word|news|report|message|dispatch|letter)`+time,'ig');
const received=new RegExp(String.raw`\b(?:(?:got|received|heard) (?:the |a )?(?:word|news|report|message|dispatch|letter)|(?:word|news|report|message|dispatch|letter) (?:reached (?:me|us|him|her)|came|arrived))`+time,'ig');
export function dispatchConflict(ctx,text,speakerId) {
  if (!ctx.trustVersion || !ctx.request?.requestId || !text) return null;
  const links=(ctx.state.world?.news||[]).filter(row=>row.disclosure?.eventId?.startsWith(ctx.request.requestId+':') &&
    (!speakerId||row.disclosure.speakerId===speakerId));
  if (links.length!==1)return null;
  const route=ctx.state.world.living?.owners?.find(row=>row.type==='dispatch' &&
    row.lastOutcome?.eventId===links[0].disclosure.source)?.lastOutcome?.route;
  if (!route)return null;
  const different=(pattern,key)=>{
    const when=route[key]?.split('T')[1];
    if(!when)return false;
    const [h,m]=when.split(':').map(Number);
    return [...text.matchAll(pattern)].some(([,s])=>minute(s)!=null&&minute(s)!==h*60+m);
  };
  if(different(sent,'departed_at')||different(received,'arrived_at'))
    return 'The report left at '+route.departed_at+' and arrived at '+route.arrived_at+'. Keep those times distinct from when the player heard it. Preserve the actual report and correct only the conflicting time.';
  return null;
}
