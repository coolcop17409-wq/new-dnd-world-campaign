import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8");
const load=p=>new Function("return "+read("engine/"+p))();
const R=load("runtime.js")(),S=load("shards.js")(R);
const manifest=JSON.parse(read("campaigns/valenthia/state/manifest.json")),files=Object.fromEntries(manifest.records.map(r=>[r.path,read(r.path)]));
for(const r of manifest.records){const sha=createHash("sha256").update(files[r.path]).digest("hex");if(sha!==r.sha256||S.sha256(files[r.path])!==sha)throw Error("Exact shard hash mismatch "+r.path)}
const projected=JSON.parse(read("campaigns/valenthia/state/domains.preview.json"));
if(!R.equal(S.join(manifest,files),projected))throw Error("Full domain roundtrip differs");
console.log("SHARD_PARITY "+JSON.stringify({status:"PASS",count:manifest.records.length,checkpoint:manifest.checkpoint,source_equal:true}));
