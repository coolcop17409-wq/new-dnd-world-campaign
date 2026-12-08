(function createShards(R){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(x,k)=>Object.hasOwn(x,k),clone=R.clone;
  // Portable SHA-256 of UTF-8, verified against Node crypto in CI. No network or randomness.
  function utf8(s){const a=[];for(const ch of s){const n=ch.codePointAt(0);if(n<128)a.push(n);else if(n<2048)a.push(192|n>>>6,128|n&63);else if(n<65536){const x=n>=0xd800&&n<=0xdfff?0xfffd:n;a.push(224|x>>>12,128|x>>>6&63,128|x&63)}else a.push(240|n>>>18,128|n>>>12&63,128|n>>>6&63,128|n&63)}return a}
  function sha256(s){
    const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const a=utf8(s),len=a.length*8,hi=Math.floor(len/4294967296),lo=len>>>0;a.push(128);while(a.length%64!==56)a.push(0);for(const v of [hi,lo])for(let i=3;i>=0;i--)a.push(v>>>8*i&255);
    const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],rr=(x,n)=>x>>>n|x<<32-n;
    for(let o=0;o<a.length;o+=64){const w=new Uint32Array(64);for(let j=0;j<16;j++)w[j]=(a[o+j*4]<<24|a[o+j*4+1]<<16|a[o+j*4+2]<<8|a[o+j*4+3])>>>0;for(let j=16;j<64;j++){const x=w[j-15],y=w[j-2];w[j]=(w[j-16]+(rr(x,7)^rr(x,18)^x>>>3)+w[j-7]+(rr(y,17)^rr(y,19)^y>>>10))>>>0}let [A,B,C,D,E,F,G,I]=H;for(let j=0;j<64;j++){const t1=(I+(rr(E,6)^rr(E,11)^rr(E,25))+((E&F)^(~E&G))+K[j]+w[j])>>>0,t2=((rr(A,2)^rr(A,13)^rr(A,22))+((A&B)^(A&C)^(B&C)))>>>0;I=G;G=F;F=E;E=(D+t1)>>>0;D=C;C=B;B=A;A=(t1+t2)>>>0}for(const [j,v] of [A,B,C,D,E,F,G,I].entries())H[j]=(H[j]+v)>>>0}
    return H.map(x=>x.toString(16).padStart(8,"0")).join("");
  }
  const key=s=>String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60)+"-"+sha256(String(s)).slice(0,12);
  function split(domain,root){
    req(["campaigns/valenthia","campaigns/_runtime-smoke"].includes(root),"Unapproved state root");
    req(domain.mode==="shadow_domain_projection"&&domain.state&&typeof domain.checkpoint==="string","Invalid domain snapshot");
    const records=[],files={};
    const group={inventory:r=>r.owner,market:r=>r.settlement,relationships:r=>r.from_id,estates:(r,k)=>k};
    for(const [field,value] of Object.entries(domain.state)){
      if(own(group,field)){
        const buckets=Object.create(null);
        for(const [k,row] of Object.entries(value)){const bucket=group[field](row,k);req(typeof bucket==="string"&&bucket.length,"Missing shard identity");if(!own(buckets,bucket))buckets[bucket]=Object.create(null);buckets[bucket][k]=row}
        for(const [bucket,data] of Object.entries(buckets)){const path=root+"/state/shards/"+field+"/"+key(bucket)+".json",content=R.json(R.clone({field,bucket,data}));files[path]=content;records.push({field,bucket,path,sha256:sha256(content),count:Object.keys(data).length})}
        if(!Object.keys(buckets).length){const path=root+"/state/shards/"+field+"/empty.json",content=R.json(R.clone({field,bucket:null,data:{}}));files[path]=content;records.push({field,bucket:null,path,sha256:sha256(content),count:0})}
      }else{
        const path=root+"/state/shards/"+field+".json",content=R.json(R.clone({field,bucket:null,data:value}));files[path]=content;records.push({field,bucket:null,path,sha256:sha256(content),count:Array.isArray(value)?value.length:typeof value==="object"&&value!==null?Object.keys(value).length:1})
      }
    }
    records.sort((a,b)=>a.path.localeCompare(b.path));
    const meta=clone(domain);delete meta.state;
    const manifest={schema_version:1,mode:"shadow_sharded_projection",checkpoint:domain.checkpoint,meta,records};
    return {manifest,files};
  }
  function join(manifest,files){
    req(manifest.mode==="shadow_sharded_projection"&&manifest.checkpoint===manifest.meta.checkpoint&&Array.isArray(manifest.records),"Invalid manifest");
    const state=Object.create(null),seen=new Set(),grouped=new Set(["inventory","market","relationships","estates"]);
    for(const r of manifest.records){
      req(!seen.has(r.path)&&own(files,r.path)&&sha256(files[r.path])===r.sha256,"Missing, duplicate or altered shard");
      seen.add(r.path);const d=JSON.parse(files[r.path]);req(d.field===r.field&&d.bucket===r.bucket,"Shard identity differs");
      req(!["__proto__","constructor","prototype"].includes(r.field),"Unsafe field");
      if(grouped.has(r.field)){if(!own(state,r.field))state[r.field]=Object.create(null);for(const [k,v] of Object.entries(d.data)){req(!own(state[r.field],k),"Duplicate shard record");state[r.field][k]=v}}
      else{req(!own(state,r.field),"Repeated whole-field shard");state[r.field]=d.data}
    }
    return {...clone(manifest.meta),state};
  }
  function changed(oldManifest,next,root){
    const prior=new Map(oldManifest.records.map(r=>[r.path,r.sha256])),files=Object.entries(next.files).filter(([p,raw])=>prior.get(p)!==sha256(raw)).map(([path,content])=>({path,mode:"100644",type:"blob",content}));
    // A shard that leaves the manifest remains immutable historical bytes; it is no longer read.
    return [{path:root+"/state/manifest.json",mode:"100644",type:"blob",content:R.json(next.manifest)},...files];
  }
  return {sha256,split,join,changed};
})
