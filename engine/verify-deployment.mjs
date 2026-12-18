import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";

export function verifyInitialSchemeSources({P,R,head,tree,baselineTree,reviewedSchemeTree,read,hashBlob}){
 const req=(x,m)=>{if(!x)throw Error(m)};
 req(head.revision===0&&R.checkPins(head.scheme_pins,baselineTree).ok,"Historical scheme snapshot pins changed");
 // The city-design expansion adds prospective schemes, not accepted outcomes.
 // Validate the exact reviewed source revision, retain every original row
 // unchanged, and exercise the same current-owner refresh as the live runtime.
 const scheme_tables = Object.fromEntries(P.profile.scheme_paths.map(p=>[p,{sha:tree[p],content:read(p)}]));
 for(const p of P.profile.scheme_paths) {
   req(tree[p]===head.scheme_pins[p] || tree[p]===reviewedSchemeTree[p],"Unreviewed prospective scheme source change: "+p);
   req(hashBlob(scheme_tables[p].content)===tree[p],"Scheme owner content mismatch: "+p);
 }
 const currentSchemes=P.schemeSnapshot(head,tree,{scheme_tables});
 for(const [id,row] of Object.entries(head.state.schemes)) req(R.equal(currentSchemes.schemes[id],row),"Baseline accepted scheme row changed: "+id);
 for(const [id,row] of Object.entries(currentSchemes.schemes)) if(!Object.hasOwn(head.state.schemes,id)){
   req(Object.hasOwn(tree,row.source),"Prospective scheme source missing: "+id);
   req(row.last_review==="opening"||/^CITY-CHAT-REVIEW-20261210-001-(KITHRING|EMBERCROWN)-80$/.test(row.last_review),"Prospective scheme has unreviewed history: "+id);
 }
 req(R.equal(currentSchemes.pins,Object.fromEntries(P.profile.scheme_paths.map(p=>[p,tree[p]]))),"Current scheme refresh pin mismatch");
 return {materialized_count:Object.keys(head.state.schemes).length,current_count:Object.keys(currentSchemes.schemes).length,reloaded:P.profile.scheme_paths.some(p=>head.scheme_pins[p]!==tree[p])};
}

export async function verifyDeployment(){
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),j=p=>JSON.parse(read(p)),load=p=>new Function("return "+read("engine/"+p))();
const K=load("ruleset-loader.js")(),selection=K.collect("campaigns/valenthia/ruleset.json",read),rules=selection.rules;
const R=load("runtime.js")(),S=load("shards.js")(R),A=load("legacy-adapter.js")(),W=load("world-clock.js")(R,A),F=load("information-network.js")(A),N=load("world-news.js")(R,A,W,F),H=load("storage-layout.js")(R,S),X=load("interfaces.js")(A,F),I=load("history-index.js")(R),C=load("turn-composer.js")(R),P=load("production.js")(R,S,A,W,j("campaigns/valenthia/profile.json"),N,rules);
const req=(x,m)=>{if(!x)throw Error(m)},git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",maxBuffer:32*1024*1024});
const treeAt=ref=>Object.fromEntries(git("ls-tree","-r","-z",ref).split("\0").filter(Boolean).map(x=>{const i=x.indexOf("\t");return [x.slice(i+1),x.slice(0,i).split(" ")[2]]}));
const act=j(P.activationPath),rawHead=j(P.headPath),history=j(P.historyPath),tree=treeAt("HEAD"),hashBlob=x=>createHash("sha1").update("blob "+Buffer.byteLength(x)+"\0").update(x).digest("hex"),head=rawHead.history_storage?await H.hydrate(rawHead,p=>({sha:tree[p],content:read(p)}),tree,P.profile,hashBlob):rawHead;
if(act.mode==="fixture"){console.log("DEPLOYMENT_FIXTURE_ISOLATED");process.exit(0)}
req(["shadow","active"].includes(act.mode),"Unexpected deployment mode");
const cfg=act.mode==="active"?act:act.production_candidate;
req(cfg.entrypoint===P.headPath&&cfg.history_blob===tree[P.historyPath],"Deployment/history identity mismatch");
if(cfg.profile_path)req(tree[cfg.profile_path]===cfg.profile_blob&&R.equal(j(cfg.profile_path),P.profile),"Campaign profile pin mismatch");
const bundle=git("show",cfg.connector_bundle_ref+":engine/connector-bundle.js");
const blob=createHash("sha1").update("blob "+Buffer.byteLength(bundle)+"\0").update(bundle).digest("hex");
req(blob===cfg.connector_bundle_blob&&tree["engine/connector-bundle.js"]===blob,"Trusted connector blob differs from deployed code");
K.verifyActivation(P.profile,rules,selection.files,act,tree,hashBlob);
req(tree[P.profile.discovery_path]===act.discovery_seed_blob,"Player discovery seed pin changed");
const effective=K.effectiveReceipt(P.profile,rules,selection.files,act,tree,hashBlob,P.hash);req(/^[a-f0-9]{64}$/.test(effective.effective_sha256),"Effective ruleset digest missing");
P.validateHead(head);P.validateHistory(history,head);
if(act.recovery_partition_index===true)H.verifyPartitions(tree,P.profile,hashBlob,P.json,head.recovery);
const owner=read("campaign/continuity/campaign-state.md").match(/CURRENT EXACT PLAYED CHECKPOINT — (\S+); latest event (\S+)\./);
req(owner,"Missing owner coverage checkpoint");
const route=P.route(head,tree,owner[1]);
const baselineTree=treeAt(head.baseline_commit);
const originals=Object.entries(baselineTree).filter(([p])=>/^automation\/recovery\/chunks\/.*\.json$/.test(p));
req(originals.length===history.recovery.count&&originals.every(([p,sha])=>tree[p]===sha),"Historical originals changed");
for(const t of head.turns){
 req(tree[t.path]===t.blob,"Live original blob mismatch");
 const e=j(t.path);
 req(e.runtime_v2?.fixture!==true&&P.hash(e)===t.digest&&e.request_id===t.request_id&&e.source_checkpoint===t.source_checkpoint&&e.destination_checkpoint===t.destination_checkpoint&&R.equal(e.events.map(x=>x.event_id),t.event_ids),"Live original/projection proof mismatch");
}
let schemeSources=null;
if(head.revision===0){
 req(owner[1]===head.checkpoint&&owner[2]===head.last_event_id&&route.pending_count===0,"Migration changed accepted pause");
 req(R.checkPins(head.baseline_sources,baselineTree).ok&&R.checkPins(head.scheme_pins,baselineTree).ok,"Migration historical baseline pins changed");
 schemeSources=verifyInitialSchemeSources({P,R,head,tree,baselineTree,reviewedSchemeTree:treeAt("9d998409861f32e51c95d42202b2980c16f8ba75"),read,hashBlob});
 const authorizedRuleUpdates={"campaign/continuity/rules-dm-procedures.md":"OOC-WORLD-NEWS-20261208-001","campaign/continuity/rules-quest-design.md":"OOC-WORLD-NEWS-20261208-001","campaign/continuity/rules.md":"OOC-DM-INDEPENDENCE-20261208-001","campaign/continuity/rules-combat-recovery.md":"OOC-RULESET-ISOLATION-20261208-001"};
 // The regional preparation review refreshed two derived caches at the same accepted pause.
 // Pin just those reviewed bytes. Gameplay owners and later unreviewed cache edits remain guarded.
 const cacheReviewCommit = "3b5c5c568bef3a3fd3cec5d95e898dfd725427b8";
 const reviewedCaches = new Set(["runtime/SCENE_CACHE.md", "runtime/REGION_PREP.md"]);
 for (const [path, baselineBlob] of Object.entries(head.baseline_sources)) {
   if (path === "runtime/PLAY_NOW.md" || P.profile.scheme_paths.includes(path) || tree[path] === baselineBlob) continue;
   if (reviewedCaches.has(path)) {
     const reviewedBlob = git("rev-parse", cacheReviewCommit + ":" + path).trim();
     req(tree[path] === reviewedBlob, "Unreviewed derived cache change: " + path);
     continue;
   }
   req(Object.hasOwn(authorizedRuleUpdates, path)
     && read(path).startsWith(git("show", head.baseline_commit + ":" + path).trimEnd() + "\n\n")
     && read(path).includes(authorizedRuleUpdates[path]), "Unapproved baseline source change: " + path);
 }
 if(tree["runtime/PLAY_NOW.md"]!==head.baseline_sources["runtime/PLAY_NOW.md"]){const prior=git("show",head.baseline_commit+":runtime/PLAY_NOW.md"),current=read("runtime/PLAY_NOW.md");const clean=x=>x.split("## Fast-play guardrails")[0].replace("## Verified owner-coverage checkpoint (verbatim; not active live state)","## Exact playable checkpoint (verbatim from owner)").replace("## Owner-coverage character counters (CSV baselines + posted event overlay)","## Current character counters (CSV baselines + posted event overlay)");req(clean(prior)===clean(current),"Owner coverage content changed in routing cleanup");}
 const dashboard=j("dashboard/dashboard.json");
 const ids={Valenthia:"v",Cirren:"cirren",Fenar:"fenar"};for(const row of dashboard.party){const a=head.state.actors[ids[row.name]];req(a.hp.current===Number(row.hp)&&a.hp.max===Number(row.max_hp)&&a.ac===Number(row.ac)&&a.purse_cp===row.purse_cp,"Party projection mismatch")}
 req(head.state.supplies.ration_days===12&&head.state.supplies.feed_days===16&&head.state.combat===null&&head.state.clock.day===462&&head.state.clock.minute===660,"Baseline tactical/time counters changed");
 req(j("automation/recovery/active.json").entries.length===0&&read("campaign/continuity/readme.md").includes("CAMPAIGN_WRITER | state=IDLE"),"Migration writer not idle");
}
for(const lane of ["atlas","estates","quests","shops","maintenance"]){const text=read("automation/jobs/definitions/"+lane+".md");req(text.includes("RUNTIME_V2_PROJECTION")&&text.includes("current.json")&&text.includes("Never overwrite"),"Missing job route "+lane)}
for(const p of ["README.md","AGENTS.md","campaign/continuity/readme.md","runtime/LIVE_DM_FAST_PATH.md","automation/recovery/CHUNKS.md","automation/handoffs/play-sync/README.md","migration/ONGOING_UPDATE_PROTOCOL.md"]){req(read(p).includes("engine/LIVE_RUNTIME.md"),"Missing active routing "+p)}
const jobs=j("automation/jobs/config.json");
req(act.play_authority==="desktop" && act.new_event_writes_on_main===false,"Repository writer must stay disabled");
req(act.archive_head_blob==="93cc728a85407c96ed2e9781b33f2cde1c2d4972" && tree[P.headPath]===act.archive_head_blob && hashBlob(read(P.headPath))===act.archive_head_blob,"Archived Silareth checkpoint changed");
req(jobs.production_enabled===false && j("campaigns/instance-registry.json").instances.valenthia.production_enabled===false,"Unexpected repository worker");
req(Object.keys(jobs.jobs).length===5 && Object.values(jobs.jobs).every(x=>x.enabled),"Historical job definitions changed");
req(act.mode==="active" && head.mode==="active" && act.deployment_gates && Object.values(act.deployment_gates).every(x=>x===true),"Archived deployment gate not satisfied");
console.log("PRODUCTION_DEPLOYMENT "+JSON.stringify({status:"PASS",play_authority:act.play_authority,repository_writes:false,mode:act.mode,checkpoint:head.checkpoint,revision:head.revision,owner_checkpoint:owner[1],pending:route.pending_count,historical_originals:originals.length,live_originals:head.turns.length,job_lanes:5,connector_blob:blob,scheme_sources:schemeSources,gameplay_advanced:false}));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await verifyDeployment();
