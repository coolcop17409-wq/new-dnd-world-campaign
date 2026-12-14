// Only structured image_result items from a separate hosted search can reach
// this adapter. No general URL tool or renderer network access is exposed.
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
const maximum=3*1024*1024;
async function download(address,signal){
  const url=publicImageURL(address);
  if(!url)throw Error('Invalid reference address');
  const host=new URL(url).hostname;
  const entries=await lookup(host,{family:4,all:true});
  if(!entries.length||entries.some(row=>!publicIPv4(row.address)))throw Error('Reference address is not public');
  const ip=entries[0].address;
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const request=get(url,{signal,agent:false,family:4,autoSelectFamily:false,
      lookup:(_hostname,_options,cb)=>cb(null,ip,4),servername:host,
      headers:{Accept:'image/jpeg,image/png,image/webp','Accept-Encoding':'identity','User-Agent':'SoloDnDWorld/0.7 (image reference)'}},
      res=>{
        const type=String(res.headers['content-type']||'').split(';')[0].trim().toLowerCase();
        const stop=()=>{res.destroy();reject(Error('Unavailable raster'));};
        res.on('error',reject);
        if(res.socket.remoteAddress!==ip||res.statusCode!==200||
           !['image/jpeg','image/png','image/webp'].includes(type)||
           (res.headers['content-encoding']||'identity')!=='identity'||
           Number(res.headers['content-length'])>maximum)return stop();
        const chunks=[];let bytes=0;
        res.on('data',chunk=>{bytes+=chunk.length;if(bytes>maximum)return stop();chunks.push(chunk);});
        res.on('aborted',()=>reject(Error('Incomplete raster')));
        res.on('end',()=>res.complete?resolve({data:Buffer.concat(chunks),mediaType:type}):reject(Error('Incomplete raster')));
      });
    request.on('error',reject);
  });
}

// Index captions can be misleading or contain third-party instructions.
// Never send the caption, host HTML, source URL or arbitrary metadata to a DM.
export async function collectWebImages(rows,query,kind,signal,inspect,fetchImage=download){
  const seen=new Set(),picks=[];
  for(const row of rows.slice(0,6)){
    if(row?.type!=='image_result')continue;
    const sourceUrl=publicImageURL(row.source_website_url),original=publicImageURL(row.image_url);
    if(!sourceUrl||!original||seen.has(original)||
       /midjourney|generative[-_ ]?ai|stable[-_ ]?diffusion|dall[-_ ]?e\b|ai[-_ ]?(?:art|generated)|nsfw|pornographic/i.test([sourceUrl,original,String(row.caption||'').slice(0,500)].join(' ')))continue;
    seen.add(original);
    const thumb=publicImageURL(row.thumbnail_url);
    const large=Number(row.image_width)*Number(row.image_height)>4000000;
    picks.push({sourceUrl,urls:[...new Set((large?[thumb,original]:[original,thumb]).filter(Boolean))]});
    if(picks.length===3)break;
  }
  const images=await Promise.all(picks.map(async ({sourceUrl,urls})=>{
    for(const sourcePath of urls){
      if(signal.aborted)break;
      try{
        const {data,mediaType}=await fetchImage(sourcePath,signal);
        if(data.length>maximum)continue;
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
  const accepted=new Map();
  for(const row of images)if(row&&!accepted.has(row.asset.sha256))accepted.set(row.asset.sha256,row);
  return [...accepted.values()];
}
