import {webAssetValid} from './web-images.mjs';
import {galleryLeads,loadGallery} from './gallery-references.mjs';
import { createHash } from 'node:crypto';
import { json, museumSourceURL } from './store.mjs';
import { REFERENCE_SOURCES } from './reference-images.mjs';
import { reviewReferences } from './visual-review.mjs';
import { allowedNotice, assetVisible, mapAsset, sameSubject, subjectFits } from './visual-policy.mjs';
import { sceneReference, sceneReferenceFits, sceneForQuery, portraitForQuery, portraitReference } from './scene-references.mjs';
import { narrativeIntroductions } from './visual-introductions.mjs';

const copy=value=>structuredClone(value);
const list=value=>Array.isArray(value)?value:[];
const text=(value,max=600)=>typeof value==='string'&&value.trim().length>0&&value.length<=max&&!value.includes('\0');
const fail=(message,code='VISUAL_INVALID')=>{throw Object.assign(new Error(message),{code});};
const need=(value,message,code)=>{if(!value)fail(message,code);};
const field=(type,description,extra={})=>({type,description,...extra});
const schema=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const subjectSchema=schema({kind:field('string','The actually introduced subject type.',{enum:['scene','person','creature','object','reference']}),id:field('string','Exact current scene, known actor/object or reference asset ID.'),label:field('string','The player-known name, never a hidden identity.')});
const subjectsField=field('array','One image may cover several subjects actually visible in it. Do not claim a map depicts a person or a picture establishes canon.',{items:subjectSchema,minItems:1,maxItems:12});

export const VISUAL_DM_TOOLS=[
 {type:'function',name:'search_visuals',description:'Search verified approved GitHub atlas assets and existing licensed internet reference images. Results are private candidates, not delivered pictures or discovered facts. Search only player-known visual subjects. Canonical companion and player likenesses cannot be replaced with web lookalikes. Call show_visual to attach a selected verified image to the actual saved reply.',strict:true,parameters:schema({query:field('string','A concise visual search phrase, at most 200 characters.'),kind:field(['string','null'],'scene, person, creature, object, reference, world-map, city-map, or null.')})},
 {type:'function',name:'show_visual',description:'Attach an existing verified raster image to this reply. Uses only a retrieved asset identity; arbitrary URLs, markup and generated artwork are forbidden. Subjects must already be player-known or actually introduced in this staged turn. References illustrate appearance without establishing facts, equipment, relationships, actions or secrets. Persisted bytes survive restart and portable export.',strict:true,parameters:schema({assetId:field('string','Exact catalogue ID from search_visuals, or an approved atlas ID.'),subjects:subjectsField,caption:field('string','Brief accurate image caption. Reference art must not be described as a literal photograph or new canon.')})},
 {type:'function',name:'visual_unavailable',description:'Record a brief visible notice for a required image that could not be delivered after checking existing sources, or an approved canonical gallery unavailable to this app. For an OOC reference search with no suitable result, use the returned reference subject. This preserves play and the original likeness; it does not authorize fabrication or generation.',strict:true,parameters:schema({subjects:subjectsField,reason:field('string','Brief honest player-facing reason, at most 600 characters; omit internal diagnostics and private preparation.')})}
];
export const VISUAL_DM_GUIDE=`Stage movement and visible discoveries BEFORE any image lookup. For a new scene search once with a concise generic description of the visible setting. The app automatically attaches a verified bundled match at completion. For other scenes and each newly visible person, creature or object use search_visuals and show_visual. The image itself is attached beside your narration after a verified local save. One appropriate picture may cover multiple actually visible subjects; a map does not portray an NPC. Keep canonical player and companion likenesses, reuse unchanged scenes, and never generate art. Search previews and Markdown image URLs are not delivery. If the approved likeness or a fitting existing image cannot be retrieved, use visual_unavailable with the affected known subject and continue the actual play. All reference art is illustrative, not a source of in-game discoveries, items, actions or secrets. A VISUAL_REVIEW_REQUIRED response contains the exact public missing subject records; satisfy them with a real attachment or an honest unavailable notice. Search the open web for immersive fantasy illustration, environment concept art or character art. Describe the actual scale, setting, job, activity and distinctive visible appearance. Never send private names, plot details, player text or URLs. License and public-domain status are not selection criteria. Prefer a reviewed web match over a loosely related historical portrait or photograph. Use one concise visual query per subject. If no match fits, group missing subjects into one visual_unavailable call. A person described before being named needs one portrait only. Use one image with multiple subjects when appropriate. Use actual thumbnail matches when available. If only local pixel characteristics and metadata are available, do not claim to have inspected the subject. Skip guesses. Check discoveries actually visible during dialogue and combat. Hearing a voice, learning a name or hearing about something is not seeing it. Never search, illustrate or announce an unavailable image for a merely reported or unseen subject. Wait for its first visible appearance. Use a supplied scene reference only for its exact scene and caption it as illustration. An illustration: ID refers only to an exact phrase in your proposed reply. Use that ID for a picture or unavailable notice, keep the phrase if true and never create a game record just to illustrate prose. This is presentation only and never creates a gameplay event.`;

const sceneId=state=>state.scene?.locationId||state.scene?.id;
const subjectKey=subject=>`${['person','creature'].includes(subject.kind)?'actor':subject.kind}:${subject.id}`;
const allActors=state=>[state.character,...list(state.party),...list(state.world?.actors)].filter(Boolean);
const knownActors=state=>new Set([state.character?.id,...list(state.party).map(a=>a.id),...list(state.known?.actors).map(a=>typeof a==='string'?a:a.id)].filter(Boolean));
function publicActor(state,id){
 const member=[state.character,...list(state.party)].find(a=>a?.id===id);if(member)return member;
 const known=list(state.known?.actors).find(a=>a?.id===id);if(known&&text(known.name,300))return known;
 const actor=allActors(state).find(a=>a.id===id);return text(actor?.publicName,300)?{id,name:actor.publicName,kind:actor.publicKind}:null;
}
function subjectRecord(state,subject,asset,ctx) {
 need(subject&&Object.keys(subject).every(k=>['kind','id','label'].includes(k))&&['scene','person','creature','object','reference'].includes(subject.kind)&&text(subject.id,180)&&text(subject.label,300),'Choose an exact player-known visual subject.');
 if(subject.id.startsWith('illustration:')){
  need(list(ctx.proseSubjects).some(row=>json(row)===json(subject)),'Only an exact phrase identified in the staged narration can be illustrated.','VISUAL_SUBJECT_PRIVATE');
  return copy(subject);
 }
 let record;
 if(subject.kind==='scene') {
  need(subject.id===sceneId(state)||subject.id===state.scene?.id,'Scene art must refer to the current accepted or staged scene.');record=state.scene;
 } else if(subject.kind==='person'||subject.kind==='creature') {
  need(knownActors(state).has(subject.id),'The pictured actor has not been introduced to this player.','VISUAL_SUBJECT_PRIVATE');
  const hidden=list(state.world?.actors).some(a=>a.id===subject.id&&a.visible===false);
  need(ctx.ooc||!hidden||list(state.scene?.markers).some(m=>m.id===subject.id&&m.visible===true),
    'Wait for a visible introduction.','VISUAL_SUBJECT_PRIVATE');
  record=publicActor(state,subject.id);
 } else if(subject.kind==='object') {
  record=list(state.world?.objects).find(item=>item.id===subject.id&&item.discovered===true)||allActors(state).filter(a=>a.id===state.character?.id||list(state.party).some(p=>p.id===a.id)).flatMap(a=>list(a.inventory)).find(item=>item.id===subject.id);
  need(record,'The pictured object has not been revealed to this player.','VISUAL_SUBJECT_PRIVATE');
 } else {
  need(asset&&subject.id===asset.id,'Reference subjects must use the actual image catalogue identity.');
  need(assetVisible(state,asset),'Only player-known references are available.','VISUAL_SUBJECT_PRIVATE');
  need(ctx.ooc||asset.kind==='world-map'||asset.kind==='city-map','Unintroduced subjects are references only during an explicit out-of-character request.');
  record={name:asset.locationName||asset.name};
 }
 need(record,'The visual subject is absent from this campaign.');
 const allowed=[record.name,record.publicName,record.title,record.label,...(subject.kind==='reference'?[asset.name,asset.subject]:[])].filter(v=>text(v,1000));
 need(allowed.some(value=>value.trim().toLocaleLowerCase()===subject.label.trim().toLocaleLowerCase()),'Use the subject’s established player-known name, not a hidden identity.','VISUAL_SUBJECT_PRIVATE');
 if(subject.kind==='scene')return {kind:'scene',id:sceneId(state),label:state.scene.name};
 return copy(subject);
}
function canonicalSubject(state,subject) {
 if(!['person','creature'].includes(subject.kind))return false;
 const actor=allActors(state).find(a=>a.id===subject.id);
 return subject.id===state.character?.id||list(state.party).some(a=>a.id===subject.id)||!!(actor?.approvedPortrait||actor?.approvedPortraitId||actor?.canonicalVisual||actor?.visualAssetId);
}
// Old caches predate the subject binding. Reuse only the original subject
// and verified bytes of a committed illustration. Never trust a cache hit
// or a search term alone as a licence to change what the picture depicts.
function binding(asset,history){
 if(asset.depicts)return asset.depicts;
 if(mapAsset(asset)||asset.provider==='approved-local')return null;
 const previous=history.find(item=>item.asset?.sha256===asset.sha256&&delivered(item)&&
   item.asset.id===asset.id&&item.subjects?.every(s=>subjectFits(asset,s)));
 return previous?.subjects||[];
}
function fitsBinding(asset,subject,history){
 if(!subjectFits(asset,subject))return false;
 if(subject.kind==='reference'||mapAsset(asset)||asset.provider==='approved-local')return true;
 return binding(asset,history).some(s=>sameSubject(s,subject))||sceneReference(subject)?.asset.id===asset.id;
}
function atlasAsset(ctx,id){if(!String(id).startsWith('atlas:'))return null;try{return ctx.visualSnapshot.get(id);}catch(error){if(error?.code==='VISUAL_ASSET_NOT_FOUND')return null;throw error;}}
function candidateRecord(ctx,id){return [...list(ctx.evidence.sources)].reverse().find(s=>s?.kind==='visual-candidate'&&s.asset?.id===id);}
function candidate(ctx,id){return candidateRecord(ctx,id)?.asset;}
function appendSource(ctx,value){ctx.evidence.sources.push(copy(value));}
function checkedSubjects(ctx,subjects,asset) {need(Array.isArray(subjects)&&subjects.length>0&&subjects.length<=12,'Choose between one and twelve visual subjects.');const result=subjects.map(s=>subjectRecord(ctx.state,s,asset,ctx));need(new Set(result.map(subjectKey)).size===result.length,'A visual subject must not be repeated.');return result;}
function metadataOnly(asset){return Object.fromEntries(Object.entries(asset).filter(([key])=>!['data','base64','bytesBase64','downloadUrl','description'].includes(key)));}

// One alternate catalogue phrase for a visible setting. Only fixed public
// terms can be emitted here. Never infer or forward names from the scene.
const settingTerms=[
  [/\b(?:glassworks?|glasshouses?|glass[- ]?(?:blowing|furnaces?))\b/i,'glassworks ruins'],
  [/\b(?:kilns?|limekilns?)\b/i,'lime kiln painting'],
  [/\b(?:quay|quayside|wharf|docks?|waterfront|harbou?r)\b/i,'harbour painting'],
  [/\b(?:riverbank|riverside|river|willows?|ferry)\b/i,'river landscape painting'],
  [/\b(?:smithy|forge|blacksmith)\b/i,'blacksmith workshop painting'],
  [/\b(?:markets?|marketplace|bazaar)\b/i,'market square painting'],
  [/\b(?:tavern|alehouse|inn)\b/i,'tavern interior painting'],
  [/\b(?:catacombs?|crypts?|underground vault)\b/i,'stone crypt'],
  [/\b(?:castle|fortress|battlements|keep)\b/i,'medieval castle engraving'],
  [/\b(?:ruins?|ruined|abandoned)\b/i,'architectural ruins painting'],
  [/\b(?:cave|cavern|grotto)\b/i,'cave interior'],
  [/\b(?:city|town|village)\b/i,'medieval town engraving']
];
const portraitTerms=[
  [/\b(?:scribe|clerk|bookkeeper)\b/i,'scribe writing painting'],
  [/\b(?:glazier|glassworker)\b/i,'glazier engraving'],
  [/\b(?:shipwright|boatwright|carpenter)\b/i,'shipwright portrait']
];
function alternateQuery(kind,query){
 const terms=kind==='scene'?settingTerms:kind==='person'?portraitTerms:[];
 const match=terms.find(([pattern])=>pattern.test(query));
 return match&&match[1]!==query.toLowerCase()?match[1]:null;
}

async function webReferences(service,ctx,query,kind) {
  const provider=service.provider,images=service.referenceImages;
  if(!provider?.searchReferenceImages||!provider.reviewImages||!images?.webCandidates||!images.pinReviewedWeb)return {status:'disabled',items:[]};
  if(ctx.evidence.sources.filter(r=>r.kind==='visual-search'&&r.web&&!['disabled','blocked','limit'].includes(r.web.status)).length>=3)return {status:'limit',items:[]};
  const signal=AbortSignal.any([AbortSignal.timeout(ctx.ooc?26000:12000),...(service.abortSignal?[service.abortSignal]:[])]);
  const timeout=new Promise(resolve=>signal.addEventListener('abort',()=>resolve({status:'timeout',items:[]}),{once:true}));
  const search=async()=>{
    const leads=galleryLeads(query,kind);
    if(leads.length){
      const items=await loadGallery(images,leads,query,kind,signal).catch(()=>[]);
      if(items.length)return {status:'results',indexed:leads.length,items};
    }
    const found=await provider.searchReferenceImages({model:ctx.requestModel,query,signal});
    const rows=list(found?.results);
    if(signal.aborted||!rows.length)return {status:found?.status||'empty',items:[]};
    const items=await images.webCandidates(rows,query,kind,signal);
    return {status:found.status,indexed:rows.length,items};
  };
  return Promise.race([search().catch(()=>({status:'unavailable',items:[]})),timeout]);
}

export async function executeVisualTool(service,ctx,name,args) {
 need(ctx.visualSnapshot,'Verified image sources are not configured.','VISUAL_SOURCE_UNAVAILABLE');
 if(name==='search_visuals') {
  need(text(args.query,200)&&[null,undefined,'scene','person','creature','object','reference','world-map','city-map'].includes(args.kind),'Choose a bounded image search and supported subject type.');
  const kind=args.kind??null,query=args.query.trim();
  const local=ctx.visualSnapshot.search(query,{...(kind==='world-map'||kind==='city-map'?{kind}:{}),limit:10});
  const shared=copy(Array.isArray(local)?local:local?.results||[]);
  const current={kind:'scene',id:sceneId(ctx.state),label:ctx.state.scene?.name};
  const words=query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const known=service.store.listMedia(ctx.id);
  const history=recentVisuals(service,ctx);
  const normalize=v=>String(v||'').toLocaleLowerCase().trim();
  const matchingHistory=new Set(history.filter(item=>item.kind==='visual'&&list(item.subjects).some(s=>normalize(s.label)===normalize(query))).map(item=>item.asset?.sha256));
  const tokenized=value=>' '+normalize(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
  const phrase=tokenized(query);
  const mentions=value=>text(value,300)&&phrase.includes(tokenized(value));
  const matchingActors=[...knownActors(ctx.state)].filter(id=>{
    const actor=publicActor(ctx.state,id);
    return [actor?.name,actor?.publicReference,...list(actor?.aliases)].some(mentions);
  });
  // Avoid querying public collections with literal hidden NPC names,
  // unrevealed items or URLs. Only generic descriptions should leave the app.
  const hiddenMap=(ctx.visualSnapshot.catalogue?.()||shared)
    .some(a=>mapAsset(a)&&mentions(a.locationName||a.subject)&&!assetVisible(ctx.state,a));
  const withheld=hiddenMap||matchingActors.length>0||allActors(ctx.state).some(a=>mentions(a.name)&&normalize(publicActor(ctx.state,a.id)?.name)!==normalize(a.name))||
    list(ctx.state.world?.objects).some(o=>o.discovered!==true&&mentions(o.name))||
    /(?:[a-z][a-z0-9+.-]*:\/\/|[\r\n@]|\bwww\.|\b(?:token|secret|password)=)/i.test(query);
  const matches=asset=>words.every(word=>normalize([asset.name,asset.subject,asset.locationName].join(' ')).includes(word));
  const approvedPortraits=new Set(known.filter(a=>a.provider==='approved-local').map(a=>a.canonicalSubjectId));
  const searchable=asset=>{
    if(!assetVisible(ctx.state,asset))return false;
    if(kind&&kind!=='reference'&&asset.kind!==kind&&!(kind==='creature'&&asset.provider==='approved-local'))return false;
    if(mapAsset(asset))return atlasAsset(ctx,asset.id)?.sha256===asset.sha256;
    if(!sceneReferenceFits(asset,current))return false;
    const saved=known.find(a=>a.id===asset.id||a.sha256&&a.sha256===asset.sha256);
    if(!saved)return true;
    if(saved.id!==asset.id||saved.kind!==asset.kind)return false;
    if(saved.provider==='approved-local')return !matchingActors.length||matchingActors.includes(saved.canonicalSubjectId);
    if(saved.kind==='scene')return fitsBinding(saved,current,history);
    const subjects=binding(saved,history);
    if(['person','creature'].includes(saved.kind)){
      if(subjects.some(s=>approvedPortraits.has(s.id)||canonicalSubject(ctx.state,s)))return false;
      if(matchingActors.length)return subjects.some(s=>matchingActors.includes(s.id));
    }
    return subjects.length>0;
  };
  const canonical=known.filter(a=>a.provider==='approved-local'&&searchable(a)&&(matchingActors.includes(a.canonicalSubjectId)||matches(a)));
  const cached=known.filter(a=>a.provider!=='approved-local'&&searchable(a)&&
    (matchingHistory.has(a.sha256)||matches(a)||a.depicts?.some(s=>matchingActors.includes(s.id)||normalize(s.label)===normalize(query))));
  const results=[...canonical,...cached,...shared.filter(searchable)];
  const map=['city-map','world-map'].includes(kind);
  const gallery=ctx.ooc&&/\b(?:pinterest|artstation|deviantart)\b/i.test(ctx.request?.input||'');
  const localMatch=gallery?null:kind==='scene'?sceneForQuery(current,query):kind==='person'&&!cached.length?portraitForQuery(query):null;
  const bundled=localMatch&&!withheld&&!matchingActors.length&&!canonical.length&&searchable(localMatch.asset)&&
    !(kind==='person'&&known.some(a=>a.sha256===localMatch.asset.sha256))?localMatch:null;
  if(bundled&&!results.some(a=>a.id===bundled.asset.id))results.splice(canonical.length+cached.length,0,bundled.asset);
  const fixed=canonical.length>0||matchingActors.some(id=>canonicalSubject(ctx.state,{kind:'person',id}));
  const reused=results.some(a=>!['world-map','city-map'].includes(a.kind)&&
    (matchingHistory.has(a.sha256)||normalize(a.subject)===normalize(query)||normalize(a.name)===normalize(query)));
  let notice=null,review=null,web=null;
  const attempts=[];
  if(withheld)notice='Local matches only. Search by a generic visible description without personal or hidden details.';
  if(!withheld&&!fixed&&(!reused||gallery)&&!bundled&&service.referenceImages&&!map){
   try{
    async function lookup(phrase){
      const response=await service.referenceImages.search(phrase,{limit:8,kind:kind||'reference',providers:REFERENCE_SOURCES});
      attempts.push({count:list(response?.results).length,collections:response?.collections||null});
      return response;
    }
    const collection=async()=>{
      // A detailed visual brief rarely matches a catalogue title. Keep it for
      // the web and thumbnail review, use a short subject query for the index.
      const short=alternateQuery(kind,query);
      const primary=words.length>7&&short?short:query;
      let found=await lookup(primary);
      const alternate=primary===query&&!list(found?.results).length&&short;
      const offline=REFERENCE_SOURCES.every(provider=>found?.collections?.[provider]==='unavailable');
      if(alternate&&!offline&&!service.abortSignal?.aborted)found=await lookup(alternate);
      return found;
    };
    const [found,external]=await Promise.all([
      collection().catch(()=>{attempts.push({count:0,unavailable:true});return {results:[],notice:'The reference collections are unavailable.'};}),
      webReferences(service,ctx,query,kind)
    ]);
    const fresh=list(found?.results).filter(asset=>asset.provider!=='openai-web');
    const staged=new Map(external.items.map(row=>[row.asset.id,row]));
    // Give each real web result a chance at visual review. Fill spare
    // slots with the best remaining public collection candidates.
    const choices=[...external.items.map(row=>row.asset),...fresh];
    review=await reviewReferences(service,ctx,query,kind,choices,service.referencePreview,staged).catch(()=>null);
    // Unreviewed third-party results are never presented or cached.
    let approved=0;
    if(review?.status==='reviewed')for(const id of review.matches){
      const row=staged.get(id);
      if(row&&row.asset.sha256===review.checked.find(c=>c.id===id)?.sha256){
        const same=known.find(a=>a.sha256===row.asset.sha256);
        if(same){
          if(same.referenceOnly&&!same.canonicalSubjectId)fresh.push(same);
          continue;
        }
        try{service.referenceImages.pinReviewedWeb(row);fresh.push(row.asset);approved++;}catch{/* optional cache */}
      }
    }
    web={status:external.status,indexed:external.indexed||0,loaded:staged.size,approved};
    const rank=a=>review?.matches?.includes(a.id)?review.matches.indexOf(a.id):100;
    const ordered=fresh.sort((a,b)=>rank(a)-rank(b));
    // An opaque web ID used to lose out to verbose catalogue metadata.
    // Offer verified matches before any fallback, never known mismatches.
    const fits=ordered.filter(a=>review?.matches?.includes(a.id));
    if(fits.length){
      const webFirst=fits.sort((a,b)=>Number(b.provider==='openai-web')-Number(a.provider==='openai-web'));
      results.push(...webFirst);
    }else{
      results.push(...ordered.filter(a=>review?.status!=='reviewed'||!review.checked.some(c=>c.id===a.id)));
    }
    notice=approved?null:found?.notice||null;
   }catch{attempts.push({count:0,unavailable:true});notice='Internet image search is unavailable. Verified local images remain available.';}
  }
  const seen=new Set();
  const unique=results.filter(asset=>searchable(asset)&&!seen.has(asset.id)&&seen.add(asset.id)).slice(0,18);
  for(const asset of unique)appendSource(ctx,{kind:'visual-candidate',asset,...(asset.kind==='scene'?{site:current}:{})});
  const reference={kind:'reference',id:'visual-search:'+createHash('sha256').update(json({query,kind})).digest('hex').slice(0,24),label:query};
  appendSource(ctx,{kind:'visual-search',query,subjectKind:kind,reference,hiddenMap,attempts,web,route:withheld?'private':fixed?'canonical':reused?'reuse':bundled?'bundled':map?'atlas':attempts.length?'public':'local',resultIds:unique.map(a=>a.id),notice,...(review?{review}:{})});
  // During play a search query is never a public subject. Return the exact
  // staged identities, including objects, so the DM can attach or explain
  // missing artwork without inventing a discovery or exposing a private name.
  const subjects=ctx.ooc ? {reference,requiredSubjects:visualRequirements(service,{...ctx,ooc:false}).filter(s=>!kind||s.kind===kind).slice(0,12)} :
    {requiredSubjects:visualRequirements(service,ctx).slice(0,12)};
  return {privateToDM:true,results:unique.map(a=>a.provider==='openai-web'?{id:a.id,provider:a.provider,kind:a.kind,name:a.name,subject:a.subject,reviewed:true,referenceOnly:true}:metadataOnly(a)),...subjects,notice,delivered:false,
   review:review?{...review,matches:review.matches.filter(id=>unique.some(a=>a.id===id)),checked:review.checked.filter(c=>unique.some(a=>a.id===c.id))}:{status:'no visual check'},priority:'Use approved likenesses, suitable verified campaign images, then shared art. For an unillustrated subject select the reviewed openai-web match first when it fits. The web result has been inspected against the brief. Avoid generic stock substitutes. Never use a rejected or unrelated image. Metadata alone cannot prove a match.',
   instruction:bundled&&kind==='person'?'Optional historical appearance reference. Check the description against the actual visible person before using show_visual. Never replace a saved likeness or infer details from reference art.'
    : bundled&&!ctx.ooc?'The app will attach the verified local illustration of this scene at completion. Continue play without further searches for this scene.'
    : ctx.ooc ? 'Use the matching requiredSubjects entry to retry missed artwork. For other requests use show_visual or the returned reference for a failed OOC search.'
    : 'Use the exact matching requiredSubjects entry with show_visual or visual_unavailable. A newly seen local item needs its actual item and discovery records first. Never reveal, move or grant an object just to illustrate a mention.'};
 }
 if(name==='show_visual') {
  need(text(args.assetId,180)&&text(args.caption,600),'Choose a retrieved image identity and concise caption.');
  const known=service.store.listMedia(ctx.id),record=candidateRecord(ctx,args.assetId);
  const fromAtlas=atlasAsset(ctx,args.assetId),pinned=fromAtlas||record?.asset||known.find(asset=>asset.id===args.assetId);
  need(pinned,'Search for this exact image before displaying it.','VISUAL_SOURCE_UNAVAILABLE');
  need((!mapAsset(pinned)||fromAtlas)&&assetVisible(ctx.state,pinned),'Only player-known images are available.','VISUAL_SUBJECT_PRIVATE');
  const subjects=checkedSubjects(ctx,args.subjects,pinned);
  if(record?.site)need(sameSubject(record.site,{kind:'scene',id:sceneId(ctx.state),label:ctx.state.scene?.name}),
    'Search for this scene at its current location.','VISUAL_UNAVAILABLE');
  const check=[...ctx.evidence.sources].reverse().find(row=>row.review?.checked?.some(a=>a.id===pinned.id))?.review;
  if(check?.status==='reviewed')need(check.matches.includes(pinned.id),'The selected thumbnail did not fit this search. Choose a suitable match or try a different query.','VISUAL_UNAVAILABLE');
  for(const subject of subjects){
   if(pinned.provider==='approved-local')need(['person','creature'].includes(subject.kind)&&subject.id===pinned.canonicalSubjectId,'A local portrait belongs only to its approved character.','VISUAL_CANONICAL_REQUIRED');
   if(canonicalSubject(ctx.state,subject)||known.some(a=>a.provider==='approved-local'&&a.canonicalSubjectId===subject.id))need(pinned.canonicalSubjectId===subject.id&&pinned.referenceOnly!==true,'This character needs its approved likeness; an internet lookalike cannot replace it. Use an honest unavailable notice while the approved gallery is unavailable.','VISUAL_CANONICAL_REQUIRED');
   need(subjectFits(pinned,subject),'Use a matching illustration for this exact subject. Maps are navigation references only.',
     mapAsset(pinned)?'VISUAL_INVALID':'VISUAL_UNAVAILABLE');
  }
  const offline=sceneReference({kind:'scene',id:sceneId(ctx.state),label:ctx.state.scene?.name});
  const prior=known.find(asset=>asset.id===pinned.id&&asset.sourceCommit===pinned.sourceCommit);
  if(!prior&&pinned.provider==='openai-web')need(check?.status==='reviewed'&&check.matches.includes(pinned.id),
    'Use a verified web match for this subject.','VISUAL_UNAVAILABLE');
  let loaded=prior?service.store.getMedia(ctx.id,prior.sha256):null;
  if(!loaded&&offline?.asset.id===pinned.id)loaded=offline;
  if(!loaded&&record&&pinned.kind==='person')loaded=portraitReference(pinned.id);
  if(!loaded){
   try{loaded=fromAtlas?await ctx.visualSnapshot.load(args.assetId):await service.referenceImages?.load(args.assetId,pinned);}
   catch(error){
    // Fail closed for this candidate. An unavailable optional cache file
    // cannot veto the turn or silently downgrade a corrupted campaign save.
    if(['VISUAL_CACHE_UNSAFE','VISUAL_CACHE_CORRUPT','ENOENT','EACCES'].includes(error.code))
      fail('This reference could not be verified. Use another existing image or an unavailable notice.','VISUAL_UNAVAILABLE');
    throw error;
   }
  }
  need(loaded?.asset&&(loaded.data||prior||loaded.asset.streamUrl),'The verified image could not be loaded.','VISUAL_SOURCE_UNAVAILABLE');
  if(check)need(check.checked.find(a=>a.id===pinned.id).sha256===loaded.asset.sha256,'The displayed image no longer matches its inspected thumbnail.','VISUAL_SOURCE_INVALID');
  need(loaded.asset.id===pinned.id&&loaded.asset.sourceCommit===pinned.sourceCommit&&loaded.asset.kind===pinned.kind&&
    (!pinned.sha256||pinned.sha256===loaded.asset.sha256)&&subjects.every(s=>subjectFits(loaded.asset,s)),
    'The verified image differs from the selected candidate.','VISUAL_SOURCE_INVALID');
  const existingBytes=known.find(a=>a.sha256===loaded.asset.sha256);
  if(existingBytes)need(existingBytes.id===loaded.asset.id&&subjects.every(s=>fitsBinding(existingBytes,s,recentVisuals(service,ctx))),
    'This saved image belongs to a different subject.','VISUAL_UNAVAILABLE');
  const bound=!existingBytes&&loaded.asset.referenceOnly&&!mapAsset(loaded.asset)?
    {...loaded.asset,depicts:copy(subjects)}:loaded.asset;
  const stored=existingBytes||service.store.putMedia(ctx.id,{asset:bound,data:loaded.data}),asset=metadataOnly(stored);
  const result={kind:'visual',status:'delivered',schemaVersion:1,asset,subjects,caption:args.caption.trim(),referenceOnly:asset.referenceOnly===true};
  const existing=ctx.evidence.outcomes.find(item=>item.kind==='visual'&&item.asset?.sha256===asset.sha256&&json(item.subjects)===json(subjects));
  if(!existing)ctx.evidence.outcomes.push(result);
  return {ok:true,attached:true,assetId:asset.id,sha256:asset.sha256,subjects,caption:result.caption,referenceOnly:result.referenceOnly,changesCampaignState:false};
 }
 if(name==='visual_unavailable') {
  need(text(args.reason,600),'State a brief honest reason the image cannot be shown.');
  // References need their exact catalogue descriptor; ordinary subjects use only
  // accepted/staged player-known records.
  const subjects=list(args.subjects).map(subject=>{
   const search=ctx.evidence.sources.find(source=>source.kind==='visual-search'&&source.reference?.id===subject.id);
   need(!search?.hiddenMap,'Only player-known references may be announced.','VISUAL_SUBJECT_PRIVATE');
   const reference=subject.kind==='reference'?(atlasAsset(ctx,subject.id)||candidate(ctx,subject.id)||service.store.listMedia(ctx.id).find(asset=>asset.id===subject.id)||(search?{id:subject.id,name:search.query,subject:search.query}:null)):null;
   return subjectRecord(ctx.state,subject,reference,ctx);
  });
  need(subjects.length>0&&subjects.length<=12&&new Set(subjects.map(subjectKey)).size===subjects.length,'Choose distinct affected visual subjects.');
  const canonical=subjects.every(subject=>canonicalSubject(ctx.state,subject));
  if(!ctx.reviewAttempt?.replay||ctx.reviewAttempt.failureCode==='VISUAL_SEARCH_REQUIRED')need(subjects.every(subject=>canonicalSubject(ctx.state,subject)||
    ctx.evidence.sources.some(source=>source.kind==='visual-search'&&(!source.subjectKind||source.subjectKind===subject.kind||
     source.subjectKind==='reference'||subject.kind==='reference'||
     ['person','creature'].includes(subject.kind)&&['person','creature'].includes(source.subjectKind)||
     // One scene search may be used to illustrate a group in that scene.
     source.subjectKind==='scene'&&subjects.some(s=>s.kind==='scene')))),
    'Search for the uncovered subject or a scene showing the subjects together.','VISUAL_SEARCH_REQUIRED');
  need(canonical||ctx.evidence.sources.some(source=>source.kind==='visual-search'),'Check the existing image sources before claiming imagery is unavailable.','VISUAL_SEARCH_REQUIRED');
  const result={kind:'visual-unavailable',status:'missing',schemaVersion:1,site:sceneId(ctx.state)||null,subjects,reason:args.reason.trim()};
  if(!ctx.evidence.outcomes.some(item=>item.kind==='visual-unavailable'&&json(item.subjects)===json(subjects)))ctx.evidence.outcomes.push(result);
  return {ok:true,notice:result,changesCampaignState:false};
 }
 fail('Unknown visual presentation tool.');
}

function safeSourceURL(value){if(museumSourceURL(value))return true;try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['github.com','raw.githubusercontent.com','commons.wikimedia.org','creativecommons.org','www.gnu.org','gnu.org','artlibre.org','www.wikidata.org'].includes(u.hostname);}catch{return false;}}
function publicSubjects(value){return Array.isArray(value)&&value.length>0&&value.length<=12&&value.every(s=>s&&['scene','person','creature','object','reference'].includes(s.kind)&&text(s.id,180)&&text(s.label,300));}
function publicImage(item){const a=item?.asset;return item?.kind==='visual'&&item.schemaVersion===1&&publicSubjects(item.subjects)&&text(item.caption,600)&&/^[a-f0-9]{64}$/.test(a?.sha256||'')&&text(a.id,180)&&['image/png','image/jpeg','image/webp'].includes(a.mediaType)&&Number.isSafeInteger(a.width)&&a.width>0&&Number.isSafeInteger(a.height)&&a.height>0&&(a.provider==='openai-web'?webAssetValid(a):safeSourceURL(a.sourceUrl)||(a.provider==='approved-local'&&a.sourceUrl==='local-portrait:'+a.sha256&&item.subjects.every(s=>s.id===a.canonicalSubjectId)));}

function delivered(item,view){
 return publicImage(item)&&item.subjects.every(s=>subjectFits(item.asset,s))&&(!view||assetVisible(view,item.asset));
}
export function publicVisualAttachments(evidence,view=null) {
 return list(evidence?.outcomes).filter(item=>delivered(item,view)).map(item=>({assetId:item.asset.id,sha256:item.asset.sha256,caption:item.caption,alt:item.subjects.map(s=>s.label).join(', '),subjects:copy(item.subjects),mediaType:item.asset.mediaType,width:item.asset.width,height:item.asset.height,...(item.asset.provider==='approved-local'?{localPortrait:true}:{sourceUrl:item.asset.sourceUrl}),...(text(item.asset.attribution,5000)?{attribution:item.asset.attribution}:{}),...(text(item.asset.license,5000)?{license:item.asset.license}:{}),...(safeSourceURL(item.asset.licenseUrl)?{licenseUrl:item.asset.licenseUrl}:{}),referenceOnly:item.referenceOnly===true}));
}
// Old presentation notices sometimes explicitly identify their subjects as
// only heard or reported. Keep the evidence, suppress just those false prompts.
function reportOnlyNotice(row) {
 return list(row.subjects).every(s=>['person','creature','object'].includes(s.kind)&&String(s.id).startsWith('illustration:'))&&
   /\b(?:unseen (?:speaker|man|woman|voice)|heard only|only heard|only described|never seen|not (?:yet )?visible|only mentioned|second[- ]hand)\b/i.test(row.reason);
}
export function visualNotes(evidence,view=null) {
 const attached=list(evidence?.outcomes).filter(item=>delivered(item,view)).flatMap(item=>item.subjects);
 return list(evidence?.outcomes).filter(item=>item?.kind==='visual-unavailable'&&item.schemaVersion===1&&publicSubjects(item.subjects)&&text(item.reason,600)&&!reportOnlyNotice(item)&&(!view||item.subjects.every(s=>allowedNotice(view,s))))
   .map(item=>{
     const subjects=item.subjects.filter(s=>!attached.some(art=>sameSubject(art,s)));
     return subjects.length===item.subjects.length?item:{subjects,reason:'No verified reference was attached for these subjects.'};
   }).filter(item=>item.subjects.length).map(item=>({subjects:copy(item.subjects),reason:item.reason,text:`Image unavailable for ${item.subjects.map(s=>s.label).join(', ')}: ${item.reason}`}));
}

function recentVisuals(service,ctx){
 // One bounded history query for a single in-memory turn. Never share across
 // requests, saves, or a restarted operation.
 const requestId=ctx.request?.requestId;
 if(!requestId)return service.store.visualHistory?.(ctx.id,400)||[];
 if(ctx.priorVisuals?.id!==ctx.id||ctx.priorVisuals?.requestId!==requestId)
   ctx.priorVisuals={id:ctx.id,requestId,rows:service.store.visualHistory?.(ctx.id,400)||[]};
 return ctx.priorVisuals.rows;
}
// Give the first request the same public scene identifier that final
// coverage will check. A previously deferred search stays quiet here.
export function initialSceneArt(service,ctx){
  const scene=visualRequirements(service,ctx).find(r=>r.kind==='scene');
  if(!scene||sceneReference(scene)||recentVisuals(service,ctx).some(r=>
    r.kind==='visual-unavailable'&&list(r.subjects).some(s=>sameSubject(s,scene))))return '';
  return ' If the scene stays here, include the first scene illustration in record_scene.illustrations with kind scene and id '+JSON.stringify(scene.id)+'. Describe the visible landscape generically. Keep private details and proper names out of the search.';
}
export function visualRequirements(service,ctx) {
 if(ctx.ooc)return [];
 const previous=recentVisuals(service,ctx);
 const handled=new Set(previous.filter(item=>ctx.legacyVisualIntegrity||delivered(item,ctx.state))
   .flatMap(item=>list(item.subjects).filter(s=>ctx.legacyVisualIntegrity||s.kind!=='scene'||
     sameSubject(s,{kind:'scene',id:sceneId(ctx.state),label:ctx.state.scene?.name})).map(subjectKey)));
 const required=[],state=ctx.state,base=ctx.base ?? state;
 const currentScene=sceneId(state),moved=currentScene!==sceneId(base)||
   state.scene?.id!==base.scene?.id||state.scene?.name!==base.scene?.name||state.scene?.mapId!==base.scene?.mapId;
 if(currentScene&&text(state.scene?.name,300)&&(moved||!handled.has(`scene:${currentScene}`)))required.push({kind:'scene',id:currentScene,label:state.scene.name});
 const deferred=new Set(ctx.legacyVisualIntegrity?[]:previous.filter(item=>item.kind==='visual-unavailable'&&item.site===currentScene)
   .flatMap(item=>list(item.subjects).map(subjectKey)).filter(id=>!handled.has(id)));
 const before=knownActors(base);
 for(const record of list(state.known?.actors)){
  const id=typeof record==='string'?record:record.id;
  const nowVisible=!ctx.legacyVisualReview&&list(base.world?.actors).some(a=>a.id===id&&a.visible===false)&&
    list(state.world?.actors).some(a=>a.id===id&&a.visible===true);
  if(before.has(id)&&!nowVisible&&!deferred.has('actor:'+id))continue;
  const actor=publicActor(state,id);
  const actual=list(state.world?.actors).find(row=>row.id===id);
  if(deferred.has('actor:'+id)&&actual?.locationId&&actual.locationId!==currentScene)continue;
  if(!ctx.legacyVisualReview&&actual?.visible===false&&!list(state.scene?.markers).some(m=>m.id===id&&m.visible===true))continue;
  if(text(actor?.name,300))required.push({kind:actor.kind==='creature'?'creature':'person',id,label:actor.name});
 }
 const visibleInventory=s=>[s.character,...list(s.party)].filter(Boolean).flatMap(a=>list(a.inventory));
 const oldObjects=new Set([...list(base.world?.objects).filter(o=>o.discovered===true),...visibleInventory(base)].map(o=>o.id));
 for(const item of [...list(state.world?.objects).filter(o=>o.discovered===true),...visibleInventory(state)]){
  const retry=deferred.has('object:'+item.id)&&(!item.locationId||item.locationId===currentScene);
  if((!oldObjects.has(item.id)||retry)&&text(item.name,300))required.push({kind:'object',id:item.id,label:item.name});
 }
 for(const phrase of list(ctx.proseSubjects))required.push(phrase);
 return [...new Map(required.map(s=>[subjectKey(s),s])).values()];
}
// Match only a disclosed scene, never a character, an unseen location or a
// private name. The normal thumbnail review must also approve this rendering.
export async function prepareVisualCoverage(service,ctx,draft,attempts){
 const scene=!ctx.ooc&&!ctx.legacyVisualReview&&visualRequirements(service,ctx).find(s=>s.kind==='scene');
 const query=scene?.id==='willow-elbow'&&scene.label==='Willow Elbow'
   ?'Tree-lined country river bend, grassy bank, daylight, rural medieval countryside'
   :scene?.label;
 const leads=query?galleryLeads(query,'scene'):[];
 let art;
 if(leads.length===1&&service.referenceImages?.webCandidates&&
    service.provider?.reviewImages&&!ctx.evidence.outcomes.some(o=>delivered(o,ctx.state)&&o.subjects.some(s=>sameSubject(s,scene)))){
   const known=service.store.listMedia(ctx.id).find(a=>a.sha256===leads[0]?.sha256);
   try{
     const caption=scene.label;
     if(known&&fitsBinding(known,scene,recentVisuals(service,ctx))){
       art={asset:known,caption};
     }else if(!known){
       const signal=AbortSignal.any([AbortSignal.timeout(7000),...(service.abortSignal?[service.abortSignal]:[])]);
       const [row]=await loadGallery(service.referenceImages,leads,query,'scene',signal);
       if(row&&webAssetValid(row.asset)){
         const {asset}=row;
         const review=await reviewReferences(service,ctx,query,'scene',[asset],service.referencePreview,new Map([[asset.id,row]]),signal);
         if(review?.status==='reviewed'&&review.matches.includes(asset.id)&&
           review.checked.some(c=>c.id===asset.id&&c.sha256===asset.sha256)){
           art={...row,asset:{...asset,depicts:[scene]},caption};
         }
       }
     }
   }catch{service.abortSignal?.throwIfAborted();}
 }
 return assertVisualCoverage(service,ctx,draft,attempts,art);
}
export function assertVisualCoverage(service,ctx,draft='',attempts=0,art=null) {
 if(ctx.ooc)return {complete:true};
 const state=ctx.state;
 ctx.proseSubjects=[];
 if(draft){
  const prior=recentVisuals(service,ctx);
  // A draft-only reference cannot become a way to bypass canonical portraits
  // or to reveal an existing hidden identity. Exclusions never leave this check.
  const exclusions=[state.scene?.name,...allActors(state).flatMap(a=>[a.name,a.publicName,...list(a.inventory).map(i=>i.name)]),
    ...list(state.known?.actors).map(a=>a.name),...list(state.world?.objects).map(a=>a.name)];
  const namedPeople=ctx.preserveVisualAliases?[]:[...knownActors(state)].map(id=>publicActor(state,id)?.name).filter(Boolean);
  if(!ctx.preserveVisualAliases)for(const actor of list(state.known?.actors)){
    exclusions.push(actor?.publicReference,...list(actor?.aliases));
  }
  ctx.proseSubjects=narrativeIntroductions(draft,{combatOptions:ctx.tacticalVersion>=8,combatAttacks:ctx.tacticalVersion>=7?list(state.character?.attacks).map(a=>a.name):[],spellBell:ctx.tacticalVersion>=6&&ctx.evidence.outcomes.some(o=>o.action==='toll-the-dead'),namedPeople,location:sceneId(state),excluded:exclusions,legacy:ctx.legacyVisualReview,
    seen:new Set(prior.filter(row=>ctx.legacyVisualIntegrity?(ctx.legacyVisualReview||row.kind!=='visual-unavailable'||!reportOnlyNotice(row)):delivered(row,state)).flatMap(row=>list(row.subjects).map(s=>s.id)))});
 }
 const phrases=new Set(ctx.proseSubjects.map(s=>s.id));
 if(draft&&!ctx.preserveVisualAliases){
   ctx.evidence.outcomes=ctx.evidence.outcomes.flatMap(row=>{
     if(!['visual','visual-unavailable'].includes(row.kind))return [row];
     const subjects=row.subjects.filter(s=>!s.id.startsWith('illustration:')||phrases.has(s.id));
     return subjects.length?[{...row,subjects}]:[];
   });
 }
 const relevant=row=>!draft||!['visual','visual-unavailable'].includes(row.kind)||
   !list(row.subjects).some(s=>s.id.startsWith('illustration:')&&!phrases.has(s.id));
 const handled=new Set(list(ctx.evidence.outcomes).filter(item=>relevant(item)&&item.schemaVersion===1&&
   (item.kind==='visual-unavailable'||(ctx.legacyVisualIntegrity?item.kind==='visual':delivered(item,state))))
   .flatMap(item=>list(item.subjects).map(subjectKey)));
 const required=visualRequirements(service,ctx);
 if(!ctx.legacyVisualReview){
   const scene=required.find(s=>s.kind==='scene'),ref=art||sceneReference(scene);
   if(ref&&!ctx.evidence.outcomes.some(r=>delivered(r,state)&&r.subjects.some(s=>sameSubject(s,scene)))){
     // A reviewed illustration can be linked before the UI requests it.
     // Persist only presentation data. Never alter an existing receipt.
     try{
       const previous=service.store.listMedia(ctx.id).find(a=>a.sha256===ref.asset.sha256);
       if(previous&&(previous.id!==ref.asset.id||!subjectFits(previous,scene)))
         fail('These bytes are already assigned to another subject.','VISUAL_UNAVAILABLE');
       if(!previous)service.store.putMedia(ctx.id,ref);
       ctx.evidence.outcomes=ctx.evidence.outcomes.flatMap(r=>{
         if(r.kind!=='visual-unavailable'||!r.subjects.some(s=>subjectKey(s)===subjectKey(scene)))return [r];
         const subjects=r.subjects.filter(s=>subjectKey(s)!==subjectKey(scene));
         return subjects.length?[{...r,subjects,reason:'No verified reference was attached for these subjects.'}]:[];
       });
       ctx.evidence.outcomes.push({kind:'visual',status:'delivered',schemaVersion:1,asset:copy(ref.asset),subjects:[scene],caption:ref.caption,referenceOnly:true});
       handled.add(subjectKey(scene));
     }catch(error){if(!['MEDIA_TOO_LARGE','VISUAL_UNAVAILABLE'].includes(error?.code))throw error;}
   }
 }
 // Missing and deferred subjects remain discoverable by search_visuals.
 // Repeated dialogue at an unchanged site must not solicit the same notice.
 const deferred=ctx.legacyVisualIntegrity?[]:recentVisuals(service,ctx)
   .filter(row=>row.kind==='visual-unavailable'&&!reportOnlyNotice(row)).flatMap(row=>list(row.subjects));
 const missing=required.filter(subject=>!handled.has(subjectKey(subject))&&!deferred.some(s=>sameSubject(s,subject)));
 if(missing.length&&attempts<2)fail(`Visual delivery is required for these player-known subjects. Attach an existing appropriate image with show_visual, or check the sources and use visual_unavailable without delaying play. Missing subjects: ${JSON.stringify(missing.slice(0,4))}`,'VISUAL_REVIEW_REQUIRED');
 // A completed, lawful reply must not be trapped in an image retry loop.
 // Record the absence of delivery without claiming a provider searched.
 for(let offset=0;offset<missing.length;offset+=12){
  ctx.evidence.outcomes.push({kind:'visual-unavailable',status:'deferred',schemaVersion:1,site:sceneId(state)||null,subjects:missing.slice(offset,offset+12),
    reason:'No verified illustration was attached to this reply.'});
 }
 if(draft)ctx.evidence.outcomes=ctx.evidence.outcomes.filter(relevant);
 return {complete:true};
}
