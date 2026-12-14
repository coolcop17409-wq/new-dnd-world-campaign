import {webAssetValid} from './web-images.mjs';
// Player projection only. Shared artwork never grants discovery or changes a save.
import { historicalSceneMedia, sceneReference } from './scene-references.mjs';
import { museumSourceURL } from './store.mjs';
import { publicVisualAttachments, visualNotes } from './visual-delivery.mjs';

const hashPattern=/^[a-f0-9]{64}$/;
const normalize=value=>String(value||'').normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const mediaURL=sha256=>hashPattern.test(sha256||'')?`sdnd://app/media/${sha256}`:null;

export function knownAtlasAssets(view,snapshot){
  if(!snapshot)return [];
  const known=[...(view.known?.locations||[]),view.scene||{}];
  const names=new Set(known.flatMap(row=>[row.name,row.city,row.cityName]).filter(value=>typeof value==='string').map(normalize));
  const currentNames=new Set(),seen=new Set();let current=known.find(row=>row.id===(view.scene?.locationId||view.scene?.id))||view.scene;
  while(current&&!seen.has(current.id)){
    seen.add(current.id);for(const name of [current.name,current.city,current.cityName])if(typeof name==='string')currentNames.add(normalize(name));
    current=known.find(row=>row.id===current.parentId);
  }
  const priority=asset=>asset.kind==='city-map'&&currentNames.has(normalize(asset.locationName||asset.subject))?0:asset.kind==='world-map'?1:2;
  return snapshot.catalogue().filter(asset=>asset.kind==='world-map'||asset.kind==='city-map'&&(
    names.has(normalize(asset.locationName||asset.subject))||known.some(row=>typeof row.id==='string'&&row.id.split(/[.:/]/).some(part=>normalize(part)===normalize(asset.id.split(':').at(-1))))
  )).sort((a,b)=>priority(a)-priority(b));
}

function cachedImages(store,id){
  return new Set(store.listMedia(id).map(asset=>asset.sha256));
}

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
  // Images earlier than the current transcript page are still available offline.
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

export function projectVisualRows(store,id,rows,cached=cachedImages(store,id)){
  const missing=rows.filter(row=>row.role==='assistant'&&!Array.isArray(row.visuals));
  const records=missing.length?store.visualEvidence(id,missing.map(row=>row.requestId)):new Map();
  return rows.map(row=>{
    if(row.role!=='assistant')return row;
    const evidence=records.get(row.requestId);
    const visuals=uniquePictures(Array.isArray(row.visuals)?row.visuals:publicVisualAttachments(evidence)).map(asset=>({
      ...asset,url:cached.has(asset.sha256)?mediaURL(asset.sha256):null,
      alt:asset.alt||asset.caption||asset.name||'Visual reference'
    }));
    const notices=[];
    for(const notice of Array.isArray(row.visualNotices)?row.visualNotices:visualNotes(evidence)){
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
    return visuals.length||notices.length||row.visualNotices?.length?{...row,visuals,visualNotices:notices}:row;
  });
}

export function projectAtlasImages(store,id,view,snapshot){
  const available=knownAtlasAssets(view,snapshot);
  const cached=cachedImages(store,id);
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
  const transcript=projectVisualRows(store,id,view.transcript||[],cached);
  const illustration=currentIllustration(store,id,view.scene,transcript,cached);
  return {...view,...(illustration?{scene:{...view.scene,illustration}}:{}),transcript,atlas:{...view.atlas,maps:[...images,...(view.atlas?.maps||[])],imageRevision:snapshot?.pin?.commit||null}};
}

export function safeVisualSource(asset){
  if(asset?.provider==='openai-web')return webAssetValid(asset)?asset.sourceUrl:null;
  if(asset?.provider==='cleveland-art'&&museumSourceURL(asset.sourceUrl))return asset.sourceUrl;
  let url;try{url=new URL(asset?.sourceUrl);}catch{return null;}
  if(url.protocol!=='https:'||url.username||url.password||url.port)return null;
  if(url.hostname==='commons.wikimedia.org'&&url.pathname.startsWith('/wiki/File:'))return url.href;
  if(url.hostname==='github.com'&&url.pathname.startsWith('/coolcop17409-wq/new-dnd-world-campaign/blob/')&&!url.search)return url.href;
  return null;
}

export function mediaResponse(store,campaignId,request){
  if(!campaignId||!['GET','HEAD'].includes(request.method))return new Response('Not found',{status:404});
  const url=new URL(request.url),match=/^\/media\/([a-f0-9]{64})$/.exec(url.pathname);
  if(url.protocol!=='sdnd:'||url.hostname!=='app'||url.search||!match)return new Response('Not found',{status:404});
  try{
    const media=store.getMedia(campaignId,match[1])||historicalSceneMedia(store,campaignId,match[1]);
    if(!media)return new Response('Not found',{status:404});
    return new Response(request.method==='HEAD'?null:new Uint8Array(media.data),{headers:{
      'Content-Type':media.asset.mediaType,'Content-Length':String(media.data.length),
      'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",
      'Cache-Control':'private, max-age=31536000, immutable'
    }});
  }catch{return new Response('Not found',{status:404});}
}
