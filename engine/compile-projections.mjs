import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
const root=new URL("../",import.meta.url);
const read=p=>readFileSync(new URL(p,root),"utf8");
const load=p=>new Function("return "+read("engine/"+p))();
const K=load("ruleset-loader.js")(),selection=K.collect("campaigns/valenthia/ruleset.json",read),rules=selection.rules;
const R=load("runtime.js")(),A=load("legacy-adapter.js")(),M=load("mechanics.js")()(rules),D=load("domains.js")(R,A,M);
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",maxBuffer:32*1024*1024});
const head=git("rev-parse","HEAD").trim();
const tree=Object.fromEntries(git("ls-tree","-r","-z",head).split("\0").filter(Boolean).map(line=>{const i=line.indexOf("\t");return [line.slice(i+1),line.slice(0,i).split(" ")[2]]}));
const json=p=>JSON.parse(read(p));
const baseline=json("campaigns/valenthia/live/head.json");
const state=read("campaign/continuity/campaign-state.md");
const cp=state.match(/CURRENT EXACT PLAYED CHECKPOINT — (\S+); latest event (\S+)\./);
if(!cp)throw Error("Exact checkpoint missing");
const paths=["dashboard/dashboard.json","data/npcs/relationships.csv","prep/dm-only/npcs/relationships.csv","data/npcs/schemes.csv","prep/dm-only/npcs/schemes.csv","trackers/csv/magic-shops/stock.csv","prep/dm-only/quest-delivery/arcs.csv","prep/dm-only/quest-delivery/hooks.csv","campaign/continuity/quests.md","runtime/QUEST_DELIVERY.md"];
const pin=Object.fromEntries(paths.map(p=>[p,tree[p]]));
const sources=Object.fromEntries(paths.map(p=>[p,read(p)]));
const domain=D.compile(sources,pin,cp[1],head);
const base=json("campaigns/valenthia/state/domains.preview.json");
const currentPins=R.checkPins(base.source_pins,tree);
if(currentPins.ok&&base.checkpoint===cp[1]&&!R.equal(base.state,domain.state))throw Error("Published domain projection differs from exact source rebuild");
const indexPaths=["data/npcs/registry.csv","prep/dm-only/npcs/registry.csv","prep/dm-only/quest-delivery/arcs.csv","prep/dm-only/quest-delivery/hooks.csv","data/npcs/schemes.csv","prep/dm-only/npcs/schemes.csv"];
const index=A.buildIndex(tree,Object.fromEntries(indexPaths.map(p=>[p,read(p)])),head);
index.source_pins=Object.fromEntries(indexPaths.map(p=>[p,tree[p]]));
if(index.unresolved.length)throw Error("Unresolved source locators");
const atlas=json("content/atlas-index.json"),tsv=read("assets/atlas-locators.tsv"),hash=createHash("sha256").update(tsv).digest("hex");
if(hash!==atlas.master.exact_names_sha256)throw Error("Atlas extracted names differ from verified master");
const names=tsv.trimEnd().split("\n"),indexed=Object.values(atlas.entries).map(x=>x.region+"\t"+x.name);
if(names.length!==indexed.length||new Set(indexed).size!==indexed.length||names.some(x=>!indexed.includes(x)))throw Error("Atlas locator coverage mismatch");
const pol=json("content/polities-index.json");
if(tree[pol.source_path]===pol.source_blob){
 const source=read(pol.source_path);for(const e of pol.entries)if(!source.includes("**"+e.name+"**")||!source.includes(e.description))throw Error("Polity source mismatch "+e.id);
}
const baseFresh=baseline.checkpoint===cp[1]&&R.checkPins(baseline.source_pins,tree).ok;
const report={mode:"read_only_candidate",source_commit:head,checkpoint:cp[1],latest_event:cp[2],domain_pins_match:currentPins.ok,compiled_packet_current:baseFresh,domain_counts:{inventory:Object.keys(domain.state.inventory).length,relationships:Object.keys(domain.state.relationships).length,schemes:Object.keys(domain.state.schemes).length,market_lots:Object.keys(domain.state.market).length,estates:Object.keys(domain.state.estates).length,quest_arcs:Object.keys(domain.state.quest_catalog).length},index_count:Object.keys(index.entities).length,atlas_locators:names.length,atlas_names_hash:hash,polities:pol.entries.length,polity_source_current:tree[pol.source_path]===pol.source_blob,authority:"existing owners; candidate output never live state"};
console.log(JSON.stringify(report,null,2));
if(process.argv.includes("--write-candidates")){
 const out=new URL("reports/runtime-v2/",root);mkdirSync(out,{recursive:true});
 for(const [name,data] of [["domains.json",domain],["index.json",index],["report.json",report]])writeFileSync(new URL(name,out),JSON.stringify(data,null,2)+"\n");
}
if(process.argv.includes("--require-current")&&(!baseFresh||!currentPins.ok||!report.polity_source_current))process.exit(1);
