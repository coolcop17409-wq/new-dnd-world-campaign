import {questDirection} from './adventure-pacing.mjs';
import { createHash } from 'node:crypto';
import {actorIsPresent} from './local-interaction.mjs';

const text = x => typeof x === 'string' && x.trim().length > 0;
const list = x => Array.isArray(x) ? x : [];
const key = x => String(x).normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const fingerprint = x => createHash('sha256').update(x).digest('hex').slice(0,24);
const short = x => String(x).length > 380 ? String(x).slice(0,375)+'…' : String(x);
const safe = id => text(id) && id.length <= 160 && /^[a-z0-9][a-z0-9_.:-]*$/i.test(id) && !['constructor','prototype'].includes(id);
const relevant = (row,input) => key(row).split(/[^\p{L}0-9]+/u).some(w=>w.length>=4 && input.includes(w));

// Never propose a shared opening from an imported instance. The local quest
// and holder rows can change after import. Read those rows afresh every time.
export function importedFollowups(state,input='') {
  if (!state?.sourceImport) return;
  const dm = state.campaignDomains;
  if (!dm?.continuity) return;
  const query = key(input);
  const actors = [state.character,...list(state.party),...list(state.world?.actors)];
  const named = new Set(actors.filter(a=>a && relevant(a.name,query)).map(a=>a.id));
  const here = new Set(actors.filter(a=>actorIsPresent(state,a)).map(a=>a.id));
  const references = new Map();
  function remember(row) {
    for (const ref of list(row.sourceRefs || row.sourceReferences)) {
      if (text(ref?.path)) references.set(JSON.stringify([ref.path, ref.startLine ?? null]),ref);
    }
  }
  const quests = list(state.known?.quests);
  // A full name outranks a shared word (e.g. two jobs in one city).
  const match = q => text(q.title)&&query.includes(key(q.title)) ? 2 : Number(relevant(q.title,query));
  const compare = (a,b) => match(b)-match(a);
  const local = quests.filter(q=>match(q) || ['accepted','active','offered','deferred'].includes(q.status))
    .sort(compare).slice(0,4).map(q=>{
      remember(q);
      const record=q.description||q.terms||q.title;
      const separateTerms=q.terms&&q.terms!==record;
      // Omit an oversized record as a unit. A clipped sentence could invert
      // an agreement or strip the last restriction from a paid commission.
      const full=!q.lastEvidence&&record.length+(separateTerms?q.terms.length:0)<=1200;
      return {id:q.id,title:q.title,status:q.status,
        ...(full?{record,...(separateTerms?{terms:q.terms}:{}),pacing:questDirection(q)}:
          {readCurrent:true,read:{tool:'campaign_record_read',collection:'quest',id:q.id,start:0}})};
    });
  const refused = quests.filter(q=>q.status==='declined').sort(compare).slice(0,8).map(q=>({id:q.id,title:q.title}));
  const historicalRefusals = list(dm.continuity.historicalRefusals)
    .filter(r=>relevant(r.statement,query) || /refus|declin|another|work|job|quest/.test(query)).slice(0,3).map(row=>{
      remember(row);
      return {historicalOnly:true,record:short(row.statement)};
    });
  const knowledge = Object.values(dm.knowledge || {}).filter(k=>named.has(k.holder)||here.has(k.holder))
    .sort((a,b)=>Number(named.has(b.holder))-Number(named.has(a.holder)))
    .slice(0,5).map(k=>{
      remember(k);
      return {holder:k.holder,factId:k.factId,scope:k.visibility,basis:k.knowledgeBasis,statement:short(k.statement)};
    });
  const plans = Object.values(dm.schemes || {}).filter(s=>s.next_check!=='closed' && named.has(s.actor_id))
    .slice(0,3).map(s=>({id:s.scheme_id,actorId:s.actor_id,nextCheck:s.next_check,trigger:short(s.in_game_trigger || '')}));
  return {privateToDM:true,local,refused,historicalRefusals,knowledge,plans,
    sourceReferences:[...references.values()],
    instruction:'Imported owners only. Verify the named holder, time, access and any newer local evidence. A knowledge limit or private plan is not disclosure. Preserve refusals and unresolved promises. A historical mention never reopens an offer. Use campaign_record_read collection quest and exact id for readCurrent, following nextStart. Verify full current terms before payment, ownership, verdict or sequel. Recorded may include completed steps or unanswered offers. Pacing is optional advice only. Do not import another instance or advance time.'};
}

// Only accepted current owners can populate a local save. Source refs, raw
// holder statements, refusal evidence and any untyped material stay DM-only.
const questPath = 'campaign/continuity/quests.md';
const questHeader = '| Quest / stable accepted event | Actual status and next step |';
const questFooter = 'Only accepted progress is summarized here; no resources reposted. Public status does not reveal unrevealed preparation.';
const historyHeader = '## Historical accepted updates — source-date only, not live resume instructions';
const lineRef = (ref,i) => ({...ref,startLine:i+1,endLine:i+1});
const questId = title => 'source-quest-'+fingerprint(key(title));
const canonicalStatus = new Map([['introduced','introduced'],['accepted','accepted'],['progress','active'],
  ['declined','declined'],['deferred','deferred'],['resumed','active'],['closed','completed'],['adjudicated','recorded']]);
function tableStatus(description) {
  // A closed subtask, a paid invoice or an invitation does not close an arc.
  for(const [marker,status] of [['ACCEPTED','accepted'],['CLOSED','completed'],['DECLINED','declined'],['DEFERRED','deferred'],['OFFERED','offered']]){
    if(new RegExp('^'+marker+'\\b').test(description)) return status;
  }
  return 'recorded';
}
function ownerQuests(ctx,quests,dm) {
  const {profile,head,has,readText,reference}=ctx;
  if(!profile.context_paths.includes(questPath)||!has(questPath))return;
  const lines=readText(questPath).split(/\r?\n/);
  const header=lines.indexOf(questHeader);
  if(header<4||!lines[header-4].startsWith('# Current quest status')||
      !lines[header-2].startsWith('Through '+head.checkpoint+' · ')||
      lines[header+1]!=='|---|---|')return;
  const ref=reference(questPath);
  const rows=new Map();
  let i=header+2;
  for(; i<lines.length && lines[i].startsWith('|'); ++i) {
    const cells=lines[i].split('|');
    if(cells.length!==4||cells[0]||cells[3])return;
    const [title,...ids]=cells[1].trim().split(' — ');
    const description=cells[2].trim();
    if(!text(title)||!text(ids.join(''))||!text(description)||rows.has(questId(title)))return;
    if(/\b(?:DM[- ]only|private preparation|PRIVATE:|unrevealed preparation)\b/i.test(lines[i]))return;
    const id=questId(title);
    rows.set(id,{id,title,description,status:tableStatus(description),sourceQuest:true,sourceReferences:[lineRef(ref,i)]});
  }
  if(!rows.size||!lines[i+1]?.startsWith(questFooter))return;
  for(const [id,row]of rows)quests.set(id,row);
  dm.currentQuestOwner=true;
  dm.sourceRefs[questPath]=ref;

  // Only explicit historical decisions by the actual PC are indexed. Keep the
  // original line private, never assigning the refusal to a similar live job.
  if(lines[i+3]!==historyHeader)return;
  const player=[profile.player_id,head.state.actors[profile.player_id].name].filter(text)
    .map(x=>x.replace(/[.*+?^$}{()|[\]\\]/g,'\\$&')).join('|');
  const declines=new RegExp('(?:^|\\s)(?:'+player+') (?:declined|refused)\\b','i');
  for(i+=4;i<lines.length;++i) {
    const line=lines[i];
    if(/^##? /.test(line))break;
    if(!/^(?:PLAY-(?:REC-)?)?D\d+-[A-Z0-9-]+ — /.test(line)||!declines.test(line)
      ||/correction|superseded|retracted|invalidated|hypothetical|proposal only|if (?:\S+ )?(?:declined|refused)/i.test(line))continue;
    dm.historicalRefusals.push({historicalOnly:true,statement:line,sourceRefs:[lineRef(ref,i)]});
  }
}
function profileKnowledge(ctx,dm) {
  const {head,profile,has,readText,reference}=ctx;
  for(const holder of profile.required_actor_ids){
    if(!safe(holder)||holder===profile.player_id)continue;
    const path='data/npcs/profiles/'+holder+'.md';
    if(!has(path)||!head.baseline_sources?.[path])continue;
    const ref=reference(path);
    if(head.baseline_sources[path]!==ref.gitBlob)continue;
    const lines=readText(path).split(/\r?\n/);
    const prefix='**Knowledge and its limits.** ';
    const i=lines.findIndex(line=>line.startsWith(prefix));
    if(i<0||!text(lines[i].slice(prefix.length))||lines.some((line,index)=>index!==i&&line.startsWith(prefix)))continue;
    const factId='profile-knowledge-limits';
    dm.knowledge[JSON.stringify([holder,factId])]={holder,factId,visibility:'private',
      statement:lines[i].slice(prefix.length),knowledgeBasis:'source_profile_limits',sourceRefs:[lineRef(ref,i)]};
    dm.sourceRefs[path]=ref;
  }
}
function sceneLocation(scene,locations) {
  const explicit=scene.location_id??scene.locationId;
  if(explicit!=null)return locations.has(explicit)?explicit:null;
  if(locations.has(scene.id))return scene.id;
  if(!text(scene.location))return null;
  const label=key(scene.location);
  const rows=[...locations.values()];
  const exact=rows.filter(row=>key(row.name)===label);
  if(exact.length)return exact.length===1?exact[0].id:null;
  // A qualified scene can link to its uniquely named parent. This does not
  // supply a map pin, reveal an undiscovered place, or move the party.
  const parents=rows.filter(row=>[', ',' — '].some(delimiter=>label.startsWith(key(row.name)+delimiter)));
  return parents.length===1?parents[0].id:null;
}
export function deriveSourceContinuity(ctx) {
  const {head,knowledge,headPath,reference}=ctx;
  const quests=new Map(), locations=new Map(), typed=new Map();
  const dm={sourceRefs:{},knowledge:{},historicalRefusals:[],currentQuestOwner:false,conflictingQuests:false};
  for(const d of knowledge.discoveries){
    if(d.status==='known'&&safe(d.id)&&text(d.name))locations.set(d.id,{id:d.id,name:d.name,region:d.region});
  }
  ownerQuests(ctx,quests,dm);
  profileKnowledge(ctx,dm);
  const ref=reference(headPath);
  for(const [id,f] of Object.entries(head.state.domain_facts)){
    const v=f?.value;
    if(f?.kind==='npc_knowledge'&&safe(v?.holder)&&text(v.statement)&&text(v.learning_basis)){
      const factId=safe(id)?id:'source-fact-'+fingerprint(id);
      // Even a public disclosure can describe only part of a private fact.
      // Only the disclosure text goes through the existing public facts route.
      dm.knowledge[JSON.stringify([v.holder,factId])]={holder:v.holder,factId,visibility:'private',
        statement:v.statement,knowledgeBasis:v.learning_basis,sourceRefs:[ref],sourceEvent:f.event_id??null};
    }
    if(f?.visibility!=='player_known'||!text(f.disclosure))continue;
    if(f.kind==='world'&&v?.record_type==='atlas_discovery'&&safe(v.location_id)&&text(v.name)&&text(v.region)){
      locations.set(v.location_id,{id:v.location_id,name:v.name,region:v.region});
    }
    if(f.kind!=='quest'||!text(v?.arc)||!canonicalStatus.has(v.status))continue;
    const rowId=questId(v.arc), status=canonicalStatus.get(v.status);
    if(!typed.has(rowId))typed.set(rowId,[]);
    typed.get(rowId).push({status,description:f.disclosure});
  }
  for(const [id,rows]of typed){
    const owner=quests.get(id), last=rows[0];
    const conflict=rows.some(row=>row.status!==last.status)||
      (owner&&!['recorded',last.status].includes(owner.status));
    // Never order object keys as a timeline. Conflicting dispositions are
    // held for review, even when both statements were disclosed.
    if(conflict)dm.conflictingQuests=true;
    const description=rows.map(r=>r.description).join('\n');
    quests.set(id,{id,title:owner?.title??short(last.description),description:owner?owner.description+'\n'+description:description,
      status:conflict?'recorded':last.status,sourceQuest:true,sourceReferences:[...owner?.sourceReferences||[],ref]});
  }
  return {locations:[...locations.values()],locationId:sceneLocation(head.state.scene,locations),quests:[...quests.values()],dm};
}


// Read fresh domain projections at the same verified head. Only coarse
// coverage is returned. No private people, plans, dates or amounts in preview.
export function continuityCoverage({head,profile,continuity,domains,reviewed}) {
  const state=head.state, pc=state.actors[profile.player_id], report=[];
  const add=(domain,status,detail)=>report.push({domain,status,detail});
  const status=(rows,test)=>rows.length&&rows.every(test)?'verified':rows.some(test)?'partial':'unavailable';
  const party=profile.player_view_actor_ids.map(id=>state.actors[id]);
  const estates=Object.values(domains.estates);
  const q=continuity.quests, dm=continuity.dm;
  add('Pending decision',reviewed?'reviewed':'review required',reviewed?'The player text is bound to this exact head.':'The original pause remains private until a player version is reviewed.');
  add('Positions',status(state.scene.present,id=>!!state.positions[id]),'Only recorded coordinates can appear on a scene map. Visibility still applies.');
  add('Hit points',status(party,a=>!!a.hp),'Missing HP stays unknown.');
  add('Resources',status(party,a=>Object.keys(a.resources).length>0),'Recorded pools retain their current and maximum values.');
  add('Conditions',status(party,a=>Array.isArray(a.combat?.conditions??a.conditions)),'An absent condition list requires source review.');
  add('Effects and timers',status(party,a=>Array.isArray(a.combat?.effects??a.effects)),'Unstructured effects and durations remain in the source packet.');
  add('Concentration',status(party,a=>Object.hasOwn(a.combat??a,'concentration')),'Absent concentration data cannot confirm a free concentration slot.');
  add('Discoveries',continuity.locations.length?'verified':'unavailable','Only known entries and explicit player disclosures are indexed.');
  add('Scene in atlas',continuity.locationId?'linked':'unavailable','A unique match is required. No coordinates are estimated.');
  add('Commitments',!q.length?'unavailable':dm.conflictingQuests||q.some(row=>row.status==='recorded')?'partial':'indexed',
    q.length?q.length+' disclosed records. Check the source for any unclassified terms.':'No current public quest record could be verified.');
  add('Refusals',q.some(row=>row.status==='declined')||dm.historicalRefusals.length?'partial':'unavailable',
    'Only explicit decisions are indexed. A past refusal never creates an open offer.');
  add('Individual knowledge',Object.keys(dm.knowledge).length?'partial':'unavailable',
    'Knowledge is scoped to its holder. Other historical prose still requires source review.');
  const plans=domains.schemeCoverage;
  const complete=status(Object.values(domains.schemes),s=>text(s.last_review)&&text(s.next_check)&&(s.next_check!=='signal'||text(s.in_game_trigger)));
  add('Next triggers',plans?.status==='verified'?complete:plans?.status==='unavailable'?'unavailable':'partial',
    plans?.status==='partial'?'Plan sources or accepted reviews could not be fully reconciled. Check the original records before continuing.':
      plans?.changed.length?'Updated plan sources reconciled with the saved reviews. Import resolves no events.':
      'Recorded checks remain private. Import resolves no events.');
  add('Estate cutoffs',status(estates,row=>Number.isSafeInteger(row.coverage?.calendar_through)),
    'An unknown accounting cutoff requires review before time-based postings.');
  add('Estate balances',status(estates,row=>row.enabled===true&&[row.cashCp,row.liabilitiesCp,row.receivablesCp].every(Number.isSafeInteger)),
    'Unreconciled accounts remain held.');
  add('Purse',Number.isSafeInteger(pc.purse_cp)&&pc.purse_cp>=0?'verified':'unavailable',
    'Exact copper value displayed in gold, silver and copper. Missing funds remain unknown.');
  return report;
}
