import {readFileSync,writeFileSync,existsSync,mkdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),j=p=>JSON.parse(read(p)),load=p=>new Function("return "+read("engine/"+p))();
const K=load("ruleset-loader.js")(),selection=K.collect("campaigns/valenthia/ruleset.json",read),rules=selection.rules;
const R=load("runtime.js")(),S=load("shards.js")(R),A=load("legacy-adapter.js")(),W=load("world-clock.js")(R,A),F=load("information-network.js")(A),N=load("world-news.js")(R,A,W,F),H=load("storage-layout.js")(R,S),X=load("interfaces.js")(A,F),I=load("history-index.js")(R),C=load("turn-composer.js")(R),P=load("production.js")(R,S,A,W,j("campaigns/valenthia/profile.json"),N,rules),L=load("live-writer.js")(P,R,A,W,I,C,H,X,K,selection.files);
const res=load("test-production.js")(R,S,A,W,P);
if(res.failed){console.log(JSON.stringify(res));throw Error("Production unit regression")}
console.log("PRODUCTION_UNIT_TOTAL "+JSON.stringify({passed:res.passed,failed:res.failed}));
const dir=existsSync(new URL(P.headPath,root))?P.root:"reports/runtime-v2/production";
const rawBase=j(dir+"/current.json"),history=j(dir+"/history-index.json");
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",maxBuffer:32*1024*1024});
const sha=git("rev-parse","HEAD").trim();
const tree=Object.fromEntries(git("ls-tree","-r","-z",sha).split("\0").filter(Boolean).map(x=>{const i=x.indexOf("\t");return [x.slice(i+1),x.slice(0,i).split(" ")[2]]}));
const base=rawBase.history_storage?await H.hydrate(rawBase,p=>({sha:tree[p],content:read(p)}),tree,P.profile,x=>createHash("sha1").update("blob "+Buffer.byteLength(x)+"\0").update(x).digest("hex")):rawBase;
P.validateHead(base);P.validateHistory(history,base);
if(!R.equal(P.fingerprint(tree),base.recovery))throw Error("Live head does not represent recovery stream");
if(base.revision!==0){console.log("PRODUCTION_CURRENT "+JSON.stringify({revision:base.revision,checkpoint:base.checkpoint}));process.exit(0)}
const h=R.clone(base);h.mode="fixture";
const id="D462-V2-SYNTHETIC-COMPATIBILITY-001",char="data/characters/events.csv",cp="campaign/continuity/campaign-state.md",log="campaign/continuity/session-log.md",inv="campaign/continuity/inventory.md",auth={kind:"player",evidence:"SYNTHETIC ONLY: explicit test authorization"};
const entry={schema_version:1,mode:"accepted_play",request_id:"PLAY-REC-D462-V2-SYNTHETIC-COMPATIBILITY-001",base_commit:sha,source_checkpoint:h.checkpoint,destination_checkpoint:"D462-1100-V2-SYNTHETIC-COMPATIBILITY-001",source_evidence:"SYNTHETIC ONLY; regression fixture, never real accepted play",pending_action:h.state.scene.pending,depends_on:[h.baseline_request_id],rng_evidence:{status:"no_rolls",reason:"Synthetic arithmetic regression only"},quest_delivery:{ordinary:"Synthetic no narrative or quest effect",scenes:[]},events:[{event_id:id,accepted:true,before:"Synthetic purse 353901cp, 12 ration-days",after:"Synthetic purse 353801cp, 11 ration-days",evidence:"Synthetic only; not gameplay",owner_paths:[char,cp,log,inv]}],runtime_v2:{schema_version:1,fixture:true,expected_revision:0,predecessor:h.last_event_id,clock:h.state.clock,player_decision:{kind:"explicit",evidence:"Synthetic test only"},operations:[
{event_id:id,owner_path:char,source_pin:tree[char],path:["actors","v","purse_cp"],op:"set",before:353901,after:353801,delta:-100,basis:"Synthetic arithmetic",rule_source:"Fixture",authorization:auth,player_choice:true},
{event_id:id,owner_path:char,source_pin:tree[char],path:["supplies","ration_days"],op:"set",before:12,after:11,delta:-1,basis:"Synthetic arithmetic",rule_source:"Fixture",authorization:auth,player_choice:true},
{event_id:id,owner_path:inv,source_pin:tree[inv],path:["domain_facts","fixture-rations"],op:"add",before:null,after:{kind:"character_inventory",owner_path:inv,record_id:"fixture-rations",event_id:id,visibility:"mixed",basis:"Synthetic only",before:{quantity:12},value:{item:"Rations (1 day)",holder:"V",quantity:11,title:"V"}},basis:"Synthetic inventory mirror",rule_source:"Fixture",authorization:auth,player_choice:true}],dispositions:[],roll_uses:[],owner_dispositions:[{event_id:id,owner_path:cp,kind:"projection_from_head",reason:"Synthetic only"},{event_id:id,owner_path:log,kind:"narrative",reason:"Synthetic only"}]}};
const p=P.prepare(h,history,entry,sha,tree);
const blob=createHash("sha1").update("blob "+Buffer.byteLength(p.raw)+"\0").update(p.raw).digest("hex"),plan=P.finish(p,blob,tree);
if(plan.head.state.actors.v.purse_cp!==353801||plan.head.state.supplies.ration_days!==11||plan.tree_elements.length!==2)throw Error("Fixture state differs");
const b=P.boundary(plan.head,h.checkpoint,"PLAY-V2-SYNTHETIC-COMPATIBILITY-001","explicit_sync");
const out=new URL("reports/runtime-v2/production/",root);mkdirSync(out,{recursive:true});
for(const [name,value] of [["fixture-entry.json",entry],["fixture-head.json",plan.head],["fixture-boundary.json",b]])writeFileSync(new URL(name,out),R.json(value));
console.log("PRODUCTION_FIXTURE "+JSON.stringify({original_digest:p.digest,original_blob:blob,revision:plan.head.revision,files:plan.tree_elements.length,no_gameplay:true}));
