import React, { useState } from "react";

interface Lookup {
  route: string;
  web?: {status:string; indexed:number; loaded:number; approved:number};
  review:string;
}
interface Turn { searches: Lookup[]; attached: number; webAttached: number }
const reason:Record<string,string>={
  disabled:"Web search was not configured.",
  denied:"The account or workspace declined this search.",
  unsupported:"This connection did not support the search request.",
  empty:"The web search found no candidates.",
  blocked:"The search was withheld for privacy.",
  usage_limit:"The connection reported a usage limit.",
  timeout:"The web search timed out.",
  unavailable:"The web search was unavailable.",
  no_results_field:"The model returned no usable web result list.",
  limit:"This turn reached its web search limit."
};
const local:Record<string,string>={
  private:"Local search only to protect campaign details.",
  canonical:"An approved likeness is required.",
  reuse:"A matching saved picture was available.",
  bundled:"An included scene reference was available.",
  atlas:"The atlas uses approved map artwork.",
  local:"Only local sources were checked."
};
function explain({route,web,review}:Lookup){
  if(!web)return local[route]||"This older search has no web diagnostics.";
  if(web.status!=="results")return reason[web.status]||"Web search status is unknown.";
  const counts=web.indexed+(web.indexed===1?" web candidate · ":" web candidates · ")+web.loaded+" loaded · "+web.approved+" approved.";
  if(web.approved)return counts;
  if(!web.loaded)return counts+" No usable picture could be downloaded.";
  if(review==="reviewed")return counts+" No new web picture was retained after review.";
  return counts+" Visual review "+(review==="timeout"?"timed out.":review==="unsupported"?"was unsupported.":"did not complete.");
}

export function ImageSearchStatus({load}:{load:()=>Promise<Turn[]>}){
 const [turns,setTurns]=useState<Turn[]|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 return <div>
  <button type="button" className="secondary" disabled={busy} onClick={async()=>{
    setBusy(true);setError(false);
    try{setTurns(await load())}catch{setError(true)}finally{setBusy(false)}
  }}>{busy?"Reading searches…":"Check recent image searches"}</button>
  <div aria-live="polite">
  {error?<p>Could not read image search history.</p>:turns?.length===0?<p>No image searches were recorded in the last 12 turns.</p>:
   turns?.map((t,i)=><div key={i}>
     <p><strong>{i===0?"Latest turn with searches":"Earlier turn"}</strong> · {t.attached} attached · {t.webAttached} from web search</p>
     <ul>{t.searches.map((lookup,j)=><li key={j}>{explain(lookup)}</li>)}</ul>
   </div>)}
  </div>
 </div>;
}
