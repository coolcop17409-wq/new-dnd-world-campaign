// Only consume the public player projection. Keep attributed reports distinct from facts.
type Row=Record<string,any>;
const rows=(input:any):Row[]=>Array.isArray(input)?input:[];
export function discoveries(view:Row){
  const people=rows(view.known?.actors), seen=new Set<string>();
  const facts:Row[]=[];
  for(const record of [...rows(view.known?.facts),...rows(view.domains?.knownFacts),...rows(view.domains?.disclosedRecords)]){
    const text=record.statement||record.text;
    if(typeof text!=="string"||!text.trim())continue;
    const speaker=record.speakerName||people.find(p=>p.id&&p.id===record.speakerId)?.name;
    const key=JSON.stringify([speaker,record.certainty,text.trim(),record.asOf,record.sourceEvent]);
    if(seen.has(key))continue;
    seen.add(key);
    facts.push({...record,text,speaker});
  }
  return facts;
}
export function related(fact:Row,entity:Row){
  if(entity.id&&[fact.speakerId,fact.locationId,fact.questId].includes(entity.id))return true;
  const name=String(entity.name||entity.title||"").trim().toLowerCase();
  if(name.length<3)return false;
  const full=" "+fact.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ")+" ";
  return full.includes(" "+name.replace(/[^\p{L}\p{N}]+/gu," ").trim()+" ");
}
