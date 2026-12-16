import {allowedNotice,assetVisible,knownAtlasAssets,knownDiagram,normalize,subjectFits,mapAsset} from './visual-policy.mjs';
export {knownAtlasAssets};
import {webAssetValid} from './web-images.mjs';
// Player projection only. Shared artwork never grants discovery or changes a save.
import { historicalSceneMedia, sceneReference } from './scene-references.mjs';
import { museumSourceURL, validatedMediaAsset } from './store.mjs';
import {isStreamedReference} from './reference-images.mjs';
import { publicVisualAttachments, visualNotes } from './visual-delivery.mjs';

const hashPattern=/^[a-f0-9]{64}$/;
export const mediaURL=sha256=>hashPattern.test(sha256||'')?`sdnd://app/media/${sha256}`:null;

// A description and a named actor can legitimately have separate evidence.
// Group identical bytes within this reply, preferring the identified subject.
export function uniquePictures(pictures){
  const result=new Map();
  const identified=pic=>pic.subjects?.some(s=>s.id&&!s.id.startsWith('illustration:')&&s.kind!=='reference');
  for(const pic of pictures){
    const key=pic.sha256||pic.assetId||pic;
    const current=result.get(key);
    if(!current||(!identified(current)&&identified(pic)))result.set(key,pic);
  }
  return [...result.values()];
}

function currentIllustration(store,id,scene,transcript,cached){
  const place=scene?.locationId||scene?.id;
  if(!place||!scene.name)return;
  const qualifies=s=>s.kind==='scene'&&s.id===place&&normalize(s.label)===normalize(scene.name);
  const suitable=pic=>pic.url&&!pic.assetId?.startsWith('atlas:')&&pic.subjects?.some(qualifies);
  for(let i=transcript.length-1;i>=0;i--){
    const row=transcript[i];
    if(row.role!=='assistant')continue;
    const pic=row.visuals?.find(suitable);
    if(pic)return pic;
  }
  // Earlier references can still be resolved beyond the current transcript page.
  if(transcript.length<1000||!cached.size||!store.scenePicture)return;
  const evidence=store.scenePicture(id,place,scene.name);
  if(evidence){
    const [pic]=publicVisualAttachments({outcomes:[evidence]});
    if(pic&&cached.has(pic.sha256)){
      const ready={...pic,url:mediaURL(pic.sha256)};
      if(suitable(ready))return ready;
    }
  }
}

export function projectVisualRows(store,id,rows,cached=null,view=null,metadata=null){
  metadata??=new Map(store.listMedia(id).map(asset=>[asset.sha256,asset]));
  cached??=new Set(metadata.keys());
  const viewer=()=>view??=store.load(id);
  const visible=pic=>{
    const asset=metadata.get(pic.sha256);
    if(!asset)return false;
    if(asset.id!==pic.assetId||!pic.subjects?.every(s=>subjectFits(asset,s)))return false;
    return !(mapAsset(asset)||asset.provider==='approved-local')||assetVisible(viewer(),asset);
  };
  const missing=rows.filter(row=>row.role==='assistant'&&!Array.isArray(row.visuals));
  const records=missing.length?store.visualEvidence(id,missing.map(row=>row.requestId)):new Map();
  return rows.map(row=>{
    if(row.role!=='assistant')return row;
    const evidence=records.get(row.requestId);
    const visuals=uniquePictures(Array.isArray(row.visuals)?row.visuals:publicVisualAttachments(evidence)).filter(visible).map(asset=>({
      ...asset,url:cached.has(asset.sha256)?mediaURL(asset.sha256):null,
      alt:asset.alt||asset.caption||asset.name||'Visual reference'
    }));
    const notices=[];
    for(const notice of Array.isArray(row.visualNotices)?row.visualNotices:visualNotes(evidence)){
      if(notice.subjects.some(subject=>subject.id.startsWith('atlas:')&&!allowedNotice(viewer(),subject)))continue;
      const subjects=[];
      for(const subject of notice.subjects){
        const ref=sceneReference(subject);
        if(!ref){subjects.push(subject);continue;}
        // Restore presentation for a previously missed scene without altering
        // the accepted message, recorded failure or campaign database.
        if(!visuals.some(item=>item.subjects?.some(s=>s.kind==='scene'&&s.id===subject.id))){
          const [item]=publicVisualAttachments({outcomes:[{kind:'visual',schemaVersion:1,asset:ref.asset,subjects:[subject],
            caption:ref.caption,referenceOnly:true}]});
          visuals.push({...item,url:mediaURL(item.sha256)});
        }
      }
      if(subjects.length)notices.push(subjects.length===notice.subjects.length?notice:
        {subjects,reason:'No verified reference was attached for these subjects.'});
    }
    const projected=visuals.length||notices.length||row.visualNotices?.length||row.visuals?.length?
      {...row,visuals,visualNotices:notices}:row;
    const changes=!row.sheetChanges?.length && evidence?.sheetChanges;
    const rolls=!row.publicRolls?.length && evidence?.publicRolls;
    return changes?.length || rolls?.length?
      {...projected,...(changes?.length?{sheetChanges:changes}:{}),...(rolls?.length?{publicRolls:rolls}:{})}:projected;
  });
}

export function projectAtlasImages(store,id,view,snapshot){
  const available=knownAtlasAssets(view,snapshot);
  const metadata=new Map(store.listMedia(id).map(asset=>[asset.sha256,asset]));
  const cached=new Set([...metadata.values()].filter(asset=>assetVisible(view,asset)).map(asset=>asset.sha256));
  const images=available.map(asset=>({
    id:`github-${asset.id.replace(/:/g,'-')}`,assetId:asset.id,name:asset.name,
    width:asset.width,height:asset.height,asset:cached.has(asset.sha256)?mediaURL(asset.sha256):null,
    referenceOnly:true,overview:asset.kind==='world-map',public:asset.kind==='world-map',
    description:'Approved map reference. Browsing it does not add discoveries or change the campaign.',
    sourceUrl:asset.sourceUrl,sourceCommit:asset.sourceCommit,sha256:asset.sha256,
    provenance:{kind:'github-atlas',commit:asset.sourceCommit,path:asset.sourcePath,sha256:asset.sha256},
    locationName:asset.locationName||asset.subject
  }));
  // The renderer uses the non-atlas entries only for scene-local geometry.
  images.sort((a,b)=>Number(a.overview)-Number(b.overview));
  const transcript=projectVisualRows(store,id,view.transcript||[],cached,view,metadata);
  const illustration=currentIllustration(store,id,view.scene,transcript,cached);
  return {...view,...(illustration?{scene:{...view.scene,illustration}}:{}),transcript,atlas:{...view.atlas,maps:[...images,...(view.atlas?.maps||[]).filter(map=>knownDiagram(view,map))],imageRevision:snapshot?.pin?.commit||null}};
}

export function safeVisualSource(asset,store=null,id=null){
  if(store&&mapAsset(asset)&&!assetVisible(store.load(id),asset))return null;
  if(asset?.provider==='openai-web')return webAssetValid(asset)?asset.sourceUrl:null;
  if(asset?.provider==='cleveland-art'&&museumSourceURL(asset.sourceUrl))return asset.sourceUrl;
  let url;try{url=new URL(asset?.sourceUrl);}catch{return null;}
  if(url.protocol!=='https:'||url.username||url.password||url.port)return null;
  if(url.hostname==='commons.wikimedia.org'&&url.pathname.startsWith('/wiki/File:'))return url.href;
  if(url.hostname==='github.com'&&url.pathname.startsWith('/coolcop17409-wq/new-dnd-world-campaign/blob/')&&!url.search)return url.href;
  return null;
}

export function mediaResponse(store,campaignId,request,images=null,stillActive=()=>true){
  if(!campaignId||!['GET','HEAD'].includes(request.method))return new Response('Not found',{status:404});
  const url=new URL(request.url),match=/^\/media\/([a-f0-9]{64})$/.exec(url.pathname);
  if(url.protocol!=='sdnd:'||url.hostname!=='app'||url.search||!match)return new Response('Not found',{status:404});
  try{
    const media=store.getMedia(campaignId,match[1])||historicalSceneMedia(store,campaignId,match[1]);
    if(!media||((mapAsset(media.asset)||media.asset.provider==='approved-local')&&!assetVisible(store.load(campaignId),media.asset)))
      return new Response('Not found',{status:404});
    const send=data=>new Response(request.method==='HEAD'?null:new Uint8Array(data),{headers:{
      'Content-Type':media.asset.mediaType,'Content-Length':String(media.asset.bytes),
      'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",
      // Two campaigns can address identical bytes. Check the active campaign
      // at each read, including after switching saves within a single window.
      'Cache-Control':'private, no-store'
    }});
    if(request.method==='HEAD')return send(null);
    if(!isStreamedReference(media.asset))return send(media.data);
    const unavailable=()=>new Response('Image unavailable',{status:404,headers:{'Cache-Control':'no-store'}});
    if(!images||request.signal?.aborted)return unavailable();
    return images.load(media.asset.id,media.asset).then(({data})=>{
      if(!stillActive()||request.signal?.aborted)return unavailable();
      validatedMediaAsset(media.asset,data);
      return send(data);
    }).catch(unavailable);
  }catch{return new Response('Not found',{status:404});}
}
