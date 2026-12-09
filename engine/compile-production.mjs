import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),j=p=>JSON.parse(read(p)),load=p=>new Function("return "+read("engine/"+p))();
const K=load("ruleset-loader.js")(),selection=K.collect("campaigns/valenthia/ruleset.json",read),rules=selection.rules;
const R=load("runtime.js")(),S=load("shards.js")(R),A=load("legacy-adapter.js")(),W=load("world-clock.js")(R,A),F=load("information-network.js")(A),N=load("world-news.js")(R,A,W,F),H=load("storage-layout.js")(R,S),X=load("interfaces.js")(A,F),I=load("history-index.js")(R),C=load("turn-composer.js")(R),P=load("production.js")(R,S,A,W,j("campaigns/valenthia/profile.json"),N,rules);
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",maxBuffer:32*1024*1024});
const sha=git("rev-parse","HEAD").trim();
const tree=Object.fromEntries(git("ls-tree","-r","-z",sha).split("\0").filter(Boolean).map(x=>{const i=x.indexOf("\t");return [x.slice(i+1),x.slice(0,i).split(" ")[2]]}));
const req=(x,m)=>{if(!x)throw Error(m)};
const shadow=j("campaigns/valenthia/live/head.json"),archive=j("archive/continuity/accepted-d325-d462/index.json"),verified=j("archive/continuity/accepted-d325-d462/verification.json"),stateOwner=read("campaign/continuity/campaign-state.md");
const cp=stateOwner.match(/CURRENT EXACT PLAYED CHECKPOINT — (\S+); latest event (\S+)\./);
req(cp&&shadow.checkpoint===cp[1]&&shadow.last_event_id===cp[2]&&verified.checkpoint===cp[1]&&verified.status==="PASS","Only exact synchronized cutoff eligible");
req(R.checkPins(shadow.source_pins,tree).ok,"Shadow baseline no longer matches sources");
req(j("automation/recovery/active.json").entries.length===0&&read("campaign/continuity/readme.md").includes("CAMPAIGN_WRITER | state=IDLE"),"Pending owner journal or writer lease");
const recovery=P.fingerprint(tree);req(recovery.count===681,"Original count changed; re-evaluate migration");
const originalPath=archive.records.at(-1).source,original=j(originalPath);req(original.destination_checkpoint===cp[1]&&original.events.at(-1).event_id===cp[2],"Original mismatch");
const requests=new Set(),events=new Set(),batches=new Set();
function scan(x){if(!x||typeof x!=="object")return;for(const [k,v] of Object.entries(x)){if(k==="batch_id"&&typeof v==="string"&&/^[a-f0-9]{32}$/.test(v))batches.add(v);if(k==="batch_ids"&&Array.isArray(v))for(const b of v)if(typeof b==="string"&&/^[a-f0-9]{32}$/.test(b))batches.add(b);scan(v)}}
for(const p of Object.keys(tree).filter(x=>/^automation\/recovery\/chunks\/.*\.json$/.test(x))){
 const e=j(p);req(typeof e.request_id==="string"&&Array.isArray(e.events),"Malformed immutable original identity");
 requests.add(e.request_id);for(const x of e.events)if(x.event_id)events.add(x.event_id);scan(e.rng_evidence||{});
}
for(const p of ["automation/recovery/historical-dice-transcripts.json"])scan(j(p));
for(const r of archive.records)req(events.has(r.event_id)&&requests.has(j(r.source).request_id),"Archive identity not reserved");
const history={schema_version:1,checkpoint:cp[1],source_commit:sha,recovery,events:[...events].sort(),requests:[...requests].sort(),rng_batches:[...batches].sort(),accepted_interval_paths:[...new Set(archive.records.map(x=>x.source))].sort(),note:"Reserve IDs from all preserved originals, including voided evidence; reservation is not gameplay adoption. Earlier interval sources limited to verified accepted D325–462 chain."};
const schemesPaths=["data/npcs/schemes.csv","prep/dm-only/npcs/schemes.csv"],schemes=A.parseSchemes(Object.fromEntries(schemesPaths.map(p=>[p,read(p)])));
const s=R.clone(shadow.state);delete s.queue;
s.combat=null;
s.scene.pending=stateOwner.split("EXACT PENDING ACTION:\n")[1].split("\n\nPARTY COUNTERS:")[0].trim();
s.scene.description=s.scene.pending;
s.rest=Object.fromEntries(["v","cirren","fenar","mara"].map(k=>[k,{progress:4,last_full_day:458}]));
s.travel={mounted:true,healthy_horses:4,occurrence_day_count:8,occurrence_window:14,occurrence_streak:1,daily_debit_pending:true,rest_pending:true,skip_night_occurrence:true,source:originalPath};
s.item_state={
 "sending-v-tamsin":{current:1,max:1,custody:"one V, one Tamsin, shared pair",source:"campaign/continuity/rules-combat-recovery.md; Day462 checkpoint"},
 "sending-v-meret":{current:1,max:1,custody:"one V, one Meret, shared pair",source:"campaign/continuity/rules-combat-recovery.md; Day462 checkpoint"},
 "helm-teleportation":{current:3,max:3,custody:"Cirren, attuned; V title, party use",source:"Day462 checkpoint and inventory owner"},
 "cloak-protection":{custody:"Valenthia, attuned",source:"Day462 checkpoint"},
 "luckstone":{custody:"Valenthia, attuned",source:"Day462 checkpoint"}
};
s.context={tactical:read("runtime/SCENE_CACHE.md").split("**Positions in feet.**")[1].split("**Resources at the pause.**")[0],active_npcs:read("runtime/NPC_ACTIVE.md"),quest_delivery:read("runtime/QUEST_DELIVERY.md"),continuity:stateOwner.split("CONTINUITY:\n")[1].split("\n\nSource:")[0].trim(),delegation:"Dice remain delegated; no wider player agency delegated by this fact.",source_notes:"Baseline source pointers are immutable; fresh source reads for new mechanics, actor facts and scene changes. Mara numeric HP unspecified; do not invent. No home arrival or combat yet."};
s.domain_facts={};s.schemes=schemes;
const head={schema_version:2,mode:"active",campaign_id:"valenthia",revision:0,checkpoint:cp[1],last_event_id:cp[2],baseline_commit:sha,baseline_checkpoint:cp[1],baseline_request_id:original.request_id,baseline_original:originalPath,baseline_sources:shadow.source_pins,scheme_pins:Object.fromEntries(schemesPaths.map(p=>[p,tree[p]])),turns:[],new_event_ids:[],new_rng_batch_ids:[],recovery,state:s};
P.validateHead(head);P.validateHistory(history,head);req(P.route(head,tree,cp[1]).pending_count===0,"Baseline pending data");
const dir=new URL("reports/runtime-v2/production/",root);mkdirSync(dir,{recursive:true});
for(const [name,value] of [["current.json",head],["history-index.json",history]]){
 const raw=R.json(value);writeFileSync(new URL(name,dir),raw);const encoded=Buffer.from(raw).toString("base64");const pieces=encoded.match(/.{1,12000}/g);for(const [i,part] of pieces.entries())console.log("PROD_CANDIDATE "+name+" "+i+" "+pieces.length+" "+part);
}
console.log("PROD_BASELINE "+JSON.stringify({checkpoint:cp[1],source_commit:sha,originals:recovery.count,events_reserved:events.size,requests_reserved:requests.size,rng_batches_reserved:batches.size,head_sha256:createHash("sha256").update(R.json(head)).digest("hex"),history_sha256:createHash("sha256").update(R.json(history)).digest("hex"),no_gameplay:true}));
