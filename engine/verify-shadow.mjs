import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const root=new URL("../",import.meta.url);
const read=p=>readFileSync(new URL(p,root),"utf8");
const load=p=>new Function("return "+read(p))();
const R=load("engine/runtime.js")(), A=load("engine/legacy-adapter.js")(), P=load("engine/preflight.js")(R);
const packet=JSON.parse(read("campaigns/valenthia/live/head.json"));
const index=JSON.parse(read("content/index.json"));
const queue=JSON.parse(read("campaigns/valenthia/state/world-queue.preview.json"));
function tree(ref){const raw=execFileSync("git",["ls-tree","-r","-z",ref],{cwd:root,encoding:"utf8",maxBuffer:20*1024*1024});return Object.fromEntries(raw.split("\0").filter(Boolean).map(line=>{const tab=line.indexOf("\t"),meta=line.slice(0,tab).split(" ");return [line.slice(tab+1),meta[2]]}))}
const current=tree("HEAD"),baseline=tree(packet.source_commit);
const report=P.verify(packet,index,queue,current,baseline);
console.log(JSON.stringify(report,null,2));
if(report.status==="fresh_read_only"){
  const d=JSON.parse(read("dashboard/dashboard.json")), actors=A.party(d);
  for(const [id,a] of Object.entries(actors))if(!R.equal(a,packet.state.actors[id]))throw Error("Party projection mismatch: "+id);
  const source=read("campaign/continuity/campaign-state.md");
  if(!source.includes(packet.checkpoint)||!source.includes(packet.last_event_id))throw Error("Checkpoint mismatch");
  const tables=Object.fromEntries(["data/npcs/schemes.csv","prep/dm-only/npcs/schemes.csv"].map(p=>[p,read(p)]));
  const derived=A.due(A.parseSchemes(tables),"D"+packet.state.clock.day+"T"+String(Math.floor(packet.state.clock.minute/60)).padStart(2,"0")+":"+String(packet.state.clock.minute%60).padStart(2,"0"));
  if(!R.equal(derived,queue.due_at_baseline))throw Error("World queue preview mismatch");
  const modified={...current,"automation/recovery/chunks/D999/SYNTHETIC-TEST.json":"fake"};
  if(P.verify(packet,index,queue,modified,baseline).status!=="stale_use_legacy")throw Error("New recovery must invalidate snapshot");
}
if(process.argv.includes("--require-fresh")&&report.status!=="fresh_read_only")process.exit(1);
