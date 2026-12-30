// Read the selected shared edition only. Keep verbatim excerpts and their
// UTF-16 ranges separate. No synthetic text may be cited as source evidence.
import {readCityPlan} from './city-adventures.mjs';
import {localSceneNote} from './adventure-local-scenes.mjs';
import {adventureGuide,chapterGuide,operationGuide,FIELD_GUIDE_RULE} from './adventure-fieldbook.mjs';
import {patternFor} from './adventure-pacing.mjs';

const cityRoot='content/adventure-templates/city-v1/';
const atHead=/^#+ /;
const clean=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const cityStarts={
  allhaven:/^## Discoveries and eligible entry/,
  bellhaven:/^\*\*Opening choices/,
  embercrown:/^### A\. The metal/,
  harrowdelve:/^## Activation and arrival/,
  hearthwick:/^## Opening and progress/,
  ilarath:/^### The missing answer|^## Before trouble/,
  kithring:/^## 2\. Arrival/,
  merovar:/^## The city before the adventure/,
  sevenarches:/^## Independent openings/,
  southwatch:/^### S1 /,
  talaris:/^\*\*Arrival sources/,
  thornveil:/^### A\. Catch the first shadow/,
  veyport:/^### 1\. The offer/
};
function startOf(t,lines,first){
  const pattern=patternFor(t.id);
  if(pattern)return lines.findIndex(line=>line.startsWith('| '+pattern[0]+' |'));
  const region=t.scope==='regional';
  const city=t.scope==='city';
  const cityKey=t.id.slice(5,-3);
  const specific=city&&Object.hasOwn(cityStarts,cityKey)&&cityStarts[cityKey];
  const goal=city?/^##+ (Arrival|Opening|First contact|Independent doors)/i:
    region?/^(?:\*\*(?:Entry|Opening|Situation|Regional situation|Premise|Independent [A-Z] )|##+ (?:Informed opening|Opening[ ,]|Prepared opening))/i:
    /^\*\*(?:Conqueror|Malevolent|Schemer|Creature)\b|^#+ (?:Autonomous plan|Independent|Antagonist design)/i;
  const level=lines[first].split(' ')[0].length;
  let fallback=-1;
  for(let i=first+1;i<lines.length;i++){
    const line=lines[i];
    if(atHead.test(line)&&line.split(' ')[0].length<=level)break;
    if(specific&&specific.test(line))return i;
    if(goal.test(line)){
      if(!specific)return i;
      if(fallback<0)fallback=i;
    }
  }
  return fallback;
}

export function selectPreview(t,lines){
  const anchor=clean(t.source.anchor||t.title);
  const first=lines.findIndex(l=>atHead.test(l)&&anchor&&clean(l).includes(anchor));
  if(first<0)return;
  // For a rebuilt premise keep only the exact owner heading as a locator.
  // The retired hook cannot appear beside the new opening in fresh prep.
  if(adventureGuide(t)?.replacement)return {start:first,excerpt:lines[first].trimEnd()};
  const start=startOf(t,lines,first);
  if(start<0)return;
  let end=start;
  // Pattern rows share a table. Never include the neighboring row.
  if(!patternFor(t.id)){
    while(end+1<lines.length&&end<start+11&&lines.slice(start,end+1).join('\n').length<470&&!atHead.test(lines[end+1]))end++;
  }
  const raw=lines.slice(start,end+1).join('\n').trimEnd();
  const excerpt=raw.length>650?raw.slice(0,650).replace(/\s+\S*$/u,''):raw;
  return {start,excerpt};
}

// A city may contain independent chapters in a single owner file. Keep the
// principal pair distinct from each named side adventure. Never search across
// a sibling heading to find the other half of a pair.
export function decisionSections(path,lines){
  if(!path.startsWith(cityRoot)||!path.endsWith('.md'))return [];
  const root=!path.slice(cityRoot.length).includes('/');
  const sections=[];
  let heading=-1;
  for(let i=0;i<lines.length;i++){
    if(atHead.test(lines[i]))heading=i;
    if(heading<0||!lines[i].startsWith('**If the party gets ahead.** ')||
       lines[i+1]?.trim()!==''||!lines[i+2]?.startsWith('**If the party walks away.** '))continue;
    const principal=root&&sections.length===0&&
      (heading===0||/^### (Give the dead their ending|The last share|F\. Second launching|When the cadets break ranks|E\. The common mile)/.test(lines[heading]));
    const titleAt=principal?0:heading;
    const level=lines[titleAt].split(' ')[0].length;
    let end=i+3;
    while(end<lines.length){
      if(atHead.test(lines[end])&&lines[end].split(' ')[0].length<=level)break;
      if(principal&&/^## (?:Other adventures|Further independent|Life between adventures|Independent second|Further major|Provenance)/i.test(lines[end]))break;
      end++;
    }
    sections.push({principal,heading:titleAt+1,title:lines[titleAt].replace(/^#+ /,''),startLine:i+1,endLine:i+3,through:end});
  }
  return sections;
}
export async function readDecision(snapshot,path,section){
  if(!section)return;
  const {startLine,endLine,title}=section;
  const r=await snapshot.read(path,{sharedOnly:true,startLine,endLine,maxChars:2400});
  if(r.truncated||!r.text.includes('**If the party walks away.** '))return;
  return {title,startLine,excerpt:r.text,source:r.source};
}

// For an explicit private read, supply exactly the notes belonging to its
// starting section. A portfolio overview gets a small navigation index.
export async function withDecisionNotes(snapshot,result){
  const path=result.source?.path;
  if(!/^content\/adventure-templates\/(city|continental|regional)-v1\/.*\.md$/.test(path))return result;
  const entry=snapshot.index.entries.find(e=>e.path===path);
  if(!entry)return result;
  const doc=await snapshot.document(entry,true);
  const lines=doc.text.split('\n');
  const line=result.source.startLine;
  if(!path.startsWith(cityRoot)){
    const guide=operationGuide(path,entry.gitBlob,lines,line);
    return guide?{...result,privateDraft:guide,draftRule:FIELD_GUIDE_RULE}:result;
  }
  const sections=decisionSections(path,lines);
  // The offline edition may predate the decision pairs. Require the exact
  // reviewed file and nearest heading, never infer a match from a title.
  let i=line-1, scene;
  while(i>=0 && i<lines.length && !atHead.test(lines[i])){
    // Sarazir also has individually headed bold paragraphs in one section.
    const title=/^\*\*([^*]+)\*\*/.exec(lines[i])?.[1];
    if(title && /\(SA-I\d+\)/.test(title)){
      scene=localSceneNote(path,entry.gitBlob,title);
      break;
    }
    i--;
  }
  const cue=scene??localSceneNote(path,entry.gitBlob,lines[i]);
  const city=result.privateToDM===true&&line===1&&(result.source.startChar??0)===0&&readCityPlan(path,entry.gitBlob);
  const guide=city||(cue?{cue}:chapterGuide(path,entry.gitBlob,lines[i]));
  if(guide)result={...result,privateDraft:guide,draftRule:FIELD_GUIDE_RULE};
  if(!sections.length||guide?.replacement||cue?.startsWith('New premise for an unplayed visit.'))return result;
  // A sibling can finish before the end of the containing book. Never
  // fall back to the principal's ending after entering a sibling.
  const nearest=sections.findLast(s=>s.heading<=line);
  const section=nearest&&line<=nearest.through?nearest:undefined;
  const pair=await readDecision(snapshot,path,section);
  const index=sections.filter(s=>!s.principal).map(({title,startLine,endLine})=>({title,startLine,endLine}));
  return {...result,...(index.length?{decisionIndex:index}:{}),
    ...(pair?{decisionNotes:{title:pair.title,startLine:pair.startLine,excerpt:pair.excerpt},
      sourceReferences:[...(result.sourceReferences||[]),pair.source]}:{})};
}
