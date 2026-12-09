(function createGitTransport(tools,repo){
  "use strict";
  const api="https://api.github.com/repos/"+repo;
  const get=async url=>JSON.parse((await tools.mcp__GitHub__fetch({url})).result.content);
  function hashBlob(s){
    const bytes=[];for(const x of s){let n=x.codePointAt(0);if(n>=0xd800&&n<=0xdfff)n=0xfffd;if(n<128)bytes.push(n);else if(n<2048)bytes.push(192|n>>>6,128|n&63);else if(n<65536)bytes.push(224|n>>>12,128|n>>>6&63,128|n&63);else bytes.push(240|n>>>18,128|n>>>12&63,128|n>>>6&63,128|n&63)}
    const a=[...("blob "+bytes.length+"\0")].map(c=>c.charCodeAt(0)).concat(bytes),len=a.length*8;a.push(128);while(a.length%64!==56)a.push(0);for(const n of [Math.floor(len/4294967296),len>>>0])for(let i=3;i>=0;i--)a.push(n>>>8*i&255);
    let H=[0x67452301,0xefcdab89,0x98badcfe,0x10325476,0xc3d2e1f0];const rol=(x,n)=>x<<n|x>>>32-n;
    for(let o=0;o<a.length;o+=64){const w=new Uint32Array(80);for(let j=0;j<16;j++)w[j]=(a[o+j*4]<<24|a[o+j*4+1]<<16|a[o+j*4+2]<<8|a[o+j*4+3])>>>0;for(let j=16;j<80;j++)w[j]=rol(w[j-3]^w[j-8]^w[j-14]^w[j-16],1);let [A,B,C,D,E]=H;for(let j=0;j<80;j++){let f,k;if(j<20){f=(B&C)|(~B&D);k=0x5a827999}else if(j<40){f=B^C^D;k=0x6ed9eba1}else if(j<60){f=(B&C)|(B&D)|(C&D);k=0x8f1bbcdc}else{f=B^C^D;k=0xca62c1d6}const t=(rol(A,5)+f+E+k+w[j])>>>0;E=D;D=C;C=rol(B,30);B=A;A=t}H=H.map((h,i)=>(h+[A,B,C,D,E][i])>>>0)}
    return H.map(h=>h.toString(16).padStart(8,"0")).join("");
  }
  // Cache immutable objects only, never a moving branch ref. Failed requests are
  // evicted. A fresh process safely falls back to the full authoritative reads.
  const trees=new Map(),files=new Map();
  function memo(cache,key,limit,read){
    if(cache.has(key))return cache.get(key);
    const pending=Promise.resolve().then(read);cache.set(key,pending);
    pending.catch(()=>{if(cache.get(key)===pending)cache.delete(key)});
    while(cache.size>limit)cache.delete(cache.keys().next().value);
    return pending;
  }
  return {
    hashBlob,
    readRef:async b=>(await get(api+"/git/ref/heads/"+b)).object.sha,
    readTree:async commit=>{if(!/^[a-f0-9]{40}$/.test(commit))throw Error("Exact commit required");const x=await memo(trees,commit,4,async()=>{const c=await get(api+"/git/commits/"+commit),t=await get(api+"/git/trees/"+c.tree.sha+"?recursive=1");if(t.truncated)throw Error("Incomplete tree");return {sha:c.tree.sha,files:Object.fromEntries(t.tree.filter(x=>x.type==="blob").map(x=>[x.path,x.sha]))}});return {sha:x.sha,files:{...x.files}}},
    readFile:async (path,ref)=>{const load=async()=>(await tools.mcp__GitHub__fetch_file({repository_full_name:repo,path,ref})).result;if(!/^[a-f0-9]{40}$/.test(ref))return load();const f=await memo(files,ref+"\u0000"+path,48,load);return {...f}},
    createTree:async (base,els)=>(await tools.mcp__GitHub__create_tree({repository_full_name:repo,base_tree_sha:base,tree_elements:els})).result.sha,
    createCommit:async (parent,tree,message)=>(await tools.mcp__GitHub__create_commit({repository_full_name:repo,parent_sha:parent,tree_sha:tree,message})).result.sha,
    updateRef:async (b,base,sha)=>(await tools.mcp__GitHub__update_ref({repository_full_name:repo,branch_name:b,sha,expected_sha:base,force:false})).result.success
  }
})
