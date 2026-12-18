import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url)),read=p=>readFileSync(resolve(root,p),"utf8"),git=(...a)=>execFileSync("git",a,{cwd:root,encoding:"utf8",maxBuffer:32*1024*1024}),ref=git("rev-parse","HEAD").trim(),tree=Object.fromEntries(git("ls-tree","-r","-z",ref).split("\0").filter(Boolean).map(x=>{const i=x.indexOf("\t");return [x.slice(i+1),x.slice(0,i).split(" ")[2]]})),hashBlob=s=>createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex"),load=p=>new Function("return "+read("engine/"+p))();
const [campaignId,output]=process.argv.slice(2);
if(!campaignId||!output||existsSync(output))throw Error("Usage: node application/export-player-view.mjs <registered-campaign-id> <new-output.json>");
if(git("status","--porcelain","--","engine","campaigns","rulesets","world","content","application").trim())throw Error("Use a clean exact trusted source checkout");
const registry=JSON.parse(read("campaigns/instance-registry.json")),route=registry.instances[campaignId];
if(!Object.hasOwn(registry.instances,campaignId)||!route)throw Error("Unregistered campaign");
const profile=JSON.parse(read(route.profile_path)),activation=JSON.parse(read(route.activation_path));
if(profile.campaign_id!==campaignId||activation.mode!=="active")throw Error("Wrong campaign identity");
const exact=p=>{const s=read(p);if(hashBlob(s)!==tree[p])throw Error("Source differs from exact commit: "+p);return s};
if(hashBlob(read(route.profile_path))!==tree[route.profile_path]||hashBlob(read(route.activation_path))!==tree[route.activation_path])throw Error("Profile or activation changed");
const K=load("ruleset-loader.js")(),selection=K.collect(profile.ruleset_path,exact),R=load("runtime.js")(),S=load("shards.js")(R),H=load("storage-layout.js")(R,S),A=load("legacy-adapter.js")(),W=load("world-clock.js")(R,A),F=load("information-network.js")(A),N=load("world-news.js")(R,A,W,F),M=load("mechanics.js")(selection.rules),Y=load("actions.js")(R,M,profile),P=load("production.js")(R,S,A,W,profile,N,selection.rules,Y),V=load("player-view.js")(R);
// A retired worker may export only the exact, owner-approved archive.
if(route.production_enabled!==true){
  const frozen="93cc728a85407c96ed2e9781b33f2cde1c2d4972";
  if(campaignId!=="valenthia" || route.production_enabled!==false ||
     activation.play_authority!=="desktop" || activation.new_event_writes_on_main!==false ||
     activation.archive_head_blob!==frozen || tree[P.headPath]!==frozen)throw Error("Unverified archive");
}
K.effectiveReceipt(profile,selection.rules,selection.files,activation,tree,hashBlob,P.hash);
const raw=JSON.parse(exact(P.headPath)),head=raw.history_storage?await H.hydrate(raw,p=>({sha:tree[p],content:exact(p)}),tree,profile,hashBlob):raw;
P.validateHead(head);P.validateHistory(JSON.parse(exact(P.historyPath)),head);
if(!R.equal(P.fingerprint(tree),head.recovery))throw Error("Recovery inventory mismatch");
if(activation.recovery_partition_index===true)H.verifyPartitions(tree,profile,hashBlob,R.json,head.recovery);
if(tree[profile.discovery_path]!==activation.discovery_seed_blob)throw Error("Unapproved discovery seed");
const view=V.project(head,profile,JSON.parse(exact(profile.discovery_path)));writeFileSync(output,R.json(view),{flag:"wx"});
console.log(JSON.stringify({campaign_id:campaignId,revision:head.revision,party:view.party.length,known_locations:view.atlas.length,read_only:true,output}));
