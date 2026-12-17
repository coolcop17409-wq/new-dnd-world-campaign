// Only structured image results or search sources from the separate hosted
// search can enter this adapter. No model-written links or renderer requests.
import {createHash} from 'node:crypto';
import {BlockList,isIP} from 'node:net';
import {lookup} from 'node:dns/promises';
import {get} from 'node:https';

const excluded=new BlockList();
for(const [network,bits] of [
  ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],
  ['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],
  ['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],
  ['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4],['168.63.129.16',32]
])excluded.addSubnet(network,bits);
export const publicIPv4=ip=>isIP(ip)===4&&!excluded.check(ip);
export function publicImageURL(value){
  if(typeof value!=='string'||value.length>1000||!/^[hH]ttps:\/\//.test(value)||/[\s\\\0]|%00/i.test(value))return null;
  try{
    const u=new URL(value),host=u.hostname;
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||isIP(host)||
      !/^(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}$/.test(host)||
      /(?:^|\.)(?:localhost|local|lan|test|internal|onion|home|arpa|invalid)$/.test(host))return null;
    if([...u.searchParams.keys()].some(k=>/token|secret|credential|password|key|auth|signature|session|^sig$|^x-amz-|^x-goog-/i.test(k)))return null;
    return u.href.length<=1000?u.href:null;
  }catch{return null;}
}

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const fingerprint=a=>digest(JSON.stringify([a.sourceUrl,a.sourcePath,a.sha256]));
const credit=source=>'Web reference · '+new URL(source).hostname;
const rights='Reuse rights unverified';
export function webAssetValid(a){
  return a?.provider==='openai-web'&&a.referenceOnly===true&&typeof a.sourceUrl==='string'&&
    typeof a.sourcePath==='string'&&publicImageURL(a.sourceUrl)===a.sourceUrl&&publicImageURL(a.sourcePath)===a.sourcePath&&
    /^[0-9a-f]{64}$/.test(a.sha256)&&a.sourceCommit===fingerprint(a)&&a.id==='web:'+a.sourceCommit&&
    a.attribution===credit(a.sourceUrl)&&a.license===rights&&!a.canonicalSubjectId&&!a.licenseUrl;
}

// Resolve only public IPv4 addresses and pin the TLS connection to that
// answer. Use a fresh connection with no redirects, cookies or credentials.
const maximum=3*1024*1024,headLimit=128*1024;
async function download(address,signal,allowHead=false,previewQuery=''){
  const url=publicImageURL(address);
  if(!url)throw Error('Invalid reference address');
  const host=new URL(url).hostname;
  signal.throwIfAborted();
  const entries=await lookup(host,{family:4,all:true});
  if(!entries.length||entries.some(row=>!publicIPv4(row.address)))throw Error('Reference address is not public');
  const ip=entries[0].address;
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const request=get(url+previewQuery,{signal,agent:false,family:4,autoSelectFamily:false,
      lookup:(_hostname,_options,cb)=>cb(null,ip,4),servername:host,
      headers:{Accept:'image/jpeg,image/png,image/webp'+(allowHead?',text/html;q=0.8':''),'Accept-Encoding':'identity','User-Agent':'SoloDnDWorld/0.7 (image reference)'}},
      res=>{
        const type=String(res.headers['content-type']||'').split(';')[0].trim().toLowerCase();
        const head=allowHead&&type==='text/html';
        const stop=()=>{res.destroy();reject(Error('Unavailable raster'));};
        res.on('error',reject);
        if(res.socket.remoteAddress!==ip||res.statusCode!==200||
           (!head&&!['image/jpeg','image/png','image/webp'].includes(type))||
           (res.headers['content-encoding']||'identity')!=='identity'||
           (!head&&Number(res.headers['content-length'])>maximum))return stop();
        const chunks=[];let bytes=0;
        res.on('data',chunk=>{
          if(head&&bytes+chunk.length>=headLimit){
            chunks.push(chunk.subarray(0,headLimit-bytes));
            resolve({data:Buffer.concat(chunks),mediaType:type});
            res.destroy();return;
          }
          bytes+=chunk.length;
          if(bytes>maximum)return stop();
          chunks.push(chunk);
        });
        res.on('aborted',()=>reject(Error('Incomplete raster')));
        res.on('end',()=>res.complete?resolve({data:Buffer.concat(chunks),mediaType:type}):reject(Error('Incomplete raster')));
      });
    request.on('error',reject);
  });
}

// A plain web search may return a portfolio page instead of a direct image.
// Bound parsing to a static page header. Never render it or follow scripts,
// arbitrary links, redirects, a <base> tag or second-level HTML documents.
function pageImage(data,source){
  const header=data.subarray(0,headLimit).toString('utf8')
    .replace(/<!--[\s\S]*?(?:-->|$)|<(script|style|title|noscript|template)\b[\s\S]*?(?:<\/\1\s*>|$)/gi,'')
    .split(/<\/head\b|<body\b/i,1)[0];
  for(const [tag] of header.matchAll(/<meta\s+[^<>]{1,2500}>/gi)){
    const attrs=new Map();
    for(const [,key,,quoted,plain] of tag.matchAll(/\s([a-z:-]{1,30})\s*=\s*(?:(["'])(.*?)\2|([^\s>"']+))/gi))
      attrs.set(key.toLowerCase(),quoted??plain);
    const type=attrs.get('property')||attrs.get('name');
    if(!/^(?:og:image(?::(?:url|secure_url))?|twitter:image(?::src)?)$/i.test(type))continue;
    const content=attrs.get('content')?.trim().replace(/&amp;|&#38;/gi,'&');
    if(!content||content.length>1000||/[\s\\\0]/.test(content))continue;
    try{
      const target=new URL(content,source);
      const url=publicImageURL(target.href);
      if(url&&url!==source&&!excludedImage.test(url))return {url};
      // DeviantArt publishes expiring social previews for individual public
      // works. Only the page's own static preview may supply the query, never
      // the caller. Pass it once to the named CDN and never cache or log it.
      if(/^https:\/\/www\.deviantart\.com\/[\w-]+\/art\/[\w-]+-\d+$/i.test(source)&&
        /^images-wixmp-[a-z0-9]+\.wixmp\.com$/.test(target.hostname)&&
        /^\/f\/[\w-]+\/[\w.-]+\/v1\/fill\/[\w,.-]+\/[\w.-]+-pre\.(?:jpg|png|webp)$/i.test(target.pathname)&&
        /^\?token=[\w-]+\.[\w-]+\.[\w-]+$/.test(target.search)){
        const query=target.search;
        target.search='';
        const base=publicImageURL(target.href);
        if(base&&!excludedImage.test(base))return {url:base,query};
      }
    }catch{/* Ignore a malformed metadata tag. */}
  }
  return null;
}

const excludedImage=/midjourney|generative[-_ ]?ai|stable[-_ ]?diffusion|dall[-_ ]?e\b|ai[-_ ]?(?:art|generated)|nsfw|pornographic/i;

// DNS lookup can outlive the network request's signal. Bound it as well so a
// single slow host cannot cause the other already loaded images to be lost.
async function fetchBounded(fetchImage,sourcePath,signal,head,previewQuery){
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(3500)]);
  deadline.throwIfAborted();
  let abort;
  const expired=new Promise((_,reject)=>{
    abort=()=>reject(deadline.reason);
    deadline.addEventListener('abort',abort,{once:true});
  });
  try{return await Promise.race([fetchImage(sourcePath,deadline,head,previewQuery),expired]);}
  finally{deadline.removeEventListener('abort',abort);}
}

// Index captions can be misleading or contain third-party instructions.
// Never send captions, host HTML, source URLs or arbitrary metadata to the DM.
export async function collectWebImages(rows,query,kind,signal,inspect,fetchImage=download){
  const seen=new Set(),picks=[];
  for(const row of rows.slice(0,6)){
    if(!['web_source','image_result'].includes(row?.type))continue;
    const sourceUrl=publicImageURL(row.source_website_url);
    const page=row.type==='web_source';
    const original=page?sourceUrl:publicImageURL(row.image_url);
    const thumb=page?null:publicImageURL(row.thumbnail_url);
    if(!sourceUrl||(!original&&!thumb)||seen.has(original||thumb)||
       excludedImage.test([sourceUrl,original,thumb,String(row.caption||'').slice(0,500)].join(' ')))continue;
    seen.add(original||thumb);
    const large=Number(row.image_width)*Number(row.image_height)>4000000;
    picks.push({sourceUrl,page,urls:[...new Set((large?[thumb,original]:[original,thumb]).filter(Boolean))]});
  }
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(7500)]);
  const accepted=new Map();
  // Ordered groups avoid starting extra downloads when early results are
  // suitable. Backfill failed hosts or repeated bytes with lower-ranked hits.
  while(picks.length&&accepted.size<3&&!deadline.aborted){
    const group=picks.splice(0,3-accepted.size);
    const images=await Promise.all(group.map(async ({sourceUrl,urls,page})=>{
      for(let sourcePath of urls){
        if(deadline.aborted)break;
        try{
          let {data,mediaType}=await fetchBounded(fetchImage,sourcePath,deadline,page);
          if(page&&mediaType==='text/html'){
            const preview=pageImage(data,sourceUrl);
            if(!preview)continue;
            sourcePath=preview.query?sourceUrl:preview.url;
            ({data,mediaType}=await fetchBounded(fetchImage,preview.url,deadline,false,preview.query));
          }
          if(data.length>maximum||!['image/jpeg','image/png','image/webp'].includes(mediaType))continue;
          const {width,height}=inspect(data,mediaType);
          if(Math.min(width,height)<96||width*height>16000000)continue;
          const asset={provider:'openai-web',kind:kind||'reference',referenceOnly:true,
            name:'Web image reference',subject:query,sourceUrl,sourcePath,sha256:digest(data),
            mediaType,width,height,bytes:data.length,attribution:credit(sourceUrl),license:rights};
          asset.sourceCommit=fingerprint(asset);asset.id='web:'+asset.sourceCommit;
          return {asset,data};
        }catch{/* A bad host cannot interrupt a turn. */}
      }
      return null;
    }));
    for(const row of images)if(row&&!accepted.has(row.asset.sha256))accepted.set(row.asset.sha256,row);
  }
  return [...accepted.values()];
}
