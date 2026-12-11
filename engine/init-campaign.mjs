import {readFileSync,writeFileSync,mkdirSync,existsSync,realpathSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {resolve,dirname,relative,isAbsolute} from "node:path";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url)),git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",maxBuffer:32*1024*1024}),ref=git("rev-parse","HEAD").trim(),tree=Object.fromEntries(git("ls-tree","-r","-z",ref).split("\0").filter(Boolean).map(x=>{const i=x.indexOf("\t");return [x.slice(i+1),x.slice(0,i).split(" ")[2]]})),read=p=>readFileSync(resolve(root,p),"utf8"),load=p=>new Function("return "+read("engine/"+p))(),R=load("runtime.js")(),S=load("shards.js")(R),K=load("ruleset-loader.js")(),H=load("storage-layout.js")(R,S),U=load("instances.js")(R,K,H),A=load("legacy-adapter.js")(),W=load("world-clock.js")(R,A),F=load("information-network.js")(A),N=load("world-news.js")(R,A,W,F);
const hashBlob=s=>createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex"),hash=x=>S.sha256(R.canon(x));
const [input,target]=process.argv.slice(2);
if(!input||!target)throw Error("Usage: node engine/init-campaign.mjs <explicit-seed.json> <new-output-directory-outside-repository>");
const out=resolve(target);if(existsSync(out))throw Error("Output must be a new directory");
const parent=realpathSync(dirname(out)),actual=resolve(parent,out.split(/[\\/]/).at(-1)),rel=relative(realpathSync(root),actual);
if(rel===""||!rel.startsWith("..")&&!isAbsolute(rel))throw Error("Export outside the working repository; no automatic activation");
if(git("status","--porcelain","--","world","rulesets","content","engine").trim())throw Error("Use a clean exact source checkout");
const inputDoc=JSON.parse(readFileSync(input,"utf8")),prepared=inputDoc.kind==="campaign_preparation"?inputDoc:null,spec=prepared?prepared.seed:inputDoc;
if(spec.mode==="staged"&&!prepared)throw Error("Staged initialization requires a verified campaign preparation record; run python3 -m automation.campaign_preparation <seed.json>");
if(prepared){const verified=JSON.parse(execFileSync("python3",["-m","automation.campaign_preparation",resolve(input),"--verify"],{cwd:root,encoding:"utf8",maxBuffer:32*1024*1024}));if(verified.status!=="verified"||verified.campaign_id!==spec.campaign_id)throw Error("Preparation verification failed")}
const registry=JSON.parse(read("campaigns/instance-registry.json")),repository=JSON.parse(read(registry.instances[registry.default_campaign].profile_path)).repository;
const init=U.init(spec,{read,tree,hashBlob,hash,baseCommit:ref,repository}),M=load("mechanics.js")(init.rules),Y=load("actions.js")(R,M,init.profile),P=load("production.js")(R,S,A,W,init.profile,N,init.rules,Y);P.validateHead(init.head);P.validateHistory(init.history,init.head);
if(prepared)init.files["campaigns/"+init.profile.campaign_id+"/prep/preparation.json"]=JSON.stringify(prepared,null,2)+"\n";
mkdirSync(actual);for(const [p,content] of Object.entries(init.files)){const path=resolve(actual,p);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,content,{flag:"wx"})}
console.log(JSON.stringify({campaign_id:init.profile.campaign_id,files:Object.keys(init.files).length,mode:init.activation.mode,actual_gameplay_advanced:false,output:actual,activation:"not enabled on main"}));
