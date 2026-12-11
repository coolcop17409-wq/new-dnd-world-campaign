import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {verifyInitialSchemeSources} from "./verify-deployment.mjs";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),load=p=>new Function("return "+read("engine/"+p))();
const R=load("runtime.js")(),S=load("shards.js")(R),A=load("legacy-adapter.js")(),W=load("world-clock.js")(R,A),F=load("information-network.js")(A),N=load("world-news.js")(R,A,W,F),K=load("ruleset-loader.js")(),profile=JSON.parse(read("campaigns/valenthia/profile.json")),selection=K.collect(profile.ruleset_path,read),P=load("production.js")(R,S,A,W,profile,N,selection.rules);
const hashBlob=s=>createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex"),[publicPath,privatePath]=P.profile.scheme_paths,header="scheme_id,actor_id,next_check,wake_on,last_review,source\n",legacy="legacy,actor,signal,actual-trigger,opening,fixture/source.md\n",prospective="new,unseen,signal,new-trigger,opening,fixture/source.md\n",results=[];
function fixture(){
 const baseFiles={[publicPath]:header+legacy,[privatePath]:header},files={...baseFiles,[privatePath]:header+prospective},baselineTree=Object.fromEntries(Object.entries(baseFiles).map(([p,s])=>[p,hashBlob(s)]));
 const head={revision:0,scheme_pins:{...baselineTree},state:{schemes:A.parseSchemes(baseFiles)},turns:[]},tree={...Object.fromEntries(Object.entries(files).map(([p,s])=>[p,hashBlob(s)])),"fixture/source.md":"a".repeat(40)};
 return {P,R,head,tree,baselineTree,reviewedSchemeTree:{...tree},files,read:p=>files[p],hashBlob};
}
function reviewedEdit(f,path,content){f.files[path]=content;f.tree[path]=hashBlob(content);f.reviewedSchemeTree[path]=f.tree[path]}
function test(name,fn){fn();results.push(name)}
test("reviewed prospective expansion reloads without changing accepted snapshot",()=>{
 const f=fixture(),before=JSON.stringify(f.head),result=verifyInitialSchemeSources(f);
 assert.deepEqual(result,{materialized_count:1,current_count:2,reloaded:true});assert.equal(JSON.stringify(f.head),before);
});
test("historical snapshot pins remain immutable",()=>{
 const f=fixture();f.head.scheme_pins[privatePath]="0".repeat(40);
 assert.throws(()=>verifyInitialSchemeSources(f),/Historical scheme snapshot pins changed/);
});
test("unreviewed expansion and unchecked working bytes are rejected",()=>{
 const f=fixture();f.files[privatePath]+="\n";f.tree[privatePath]=hashBlob(f.files[privatePath]);
 assert.throws(()=>verifyInitialSchemeSources(f),/Unreviewed prospective scheme/);
 const g=fixture();g.files[privatePath]+="\n";
 assert.throws(()=>verifyInitialSchemeSources(g),/content mismatch/);
});
test("reviewed source cannot rewrite a baseline accepted cursor",()=>{
 const f=fixture();reviewedEdit(f,publicPath,header+legacy.replace(",signal,",",D20T00:00,"));
 assert.throws(()=>verifyInitialSchemeSources(f),/Baseline accepted scheme row changed/);
});
test("prospective scheme needs an existing owner and no invented review history",()=>{
 const f=fixture();delete f.tree["fixture/source.md"];
 assert.throws(()=>verifyInitialSchemeSources(f),/Prospective scheme source missing/);
 const g=fixture();reviewedEdit(g,privatePath,header+prospective.replace(",opening,",",PLAY-INVENTED,"));
 assert.throws(()=>verifyInitialSchemeSources(g),/unreviewed history/);
});
test("runtime reload rejects deleted or duplicate existing identities",()=>{
 const f=fixture();reviewedEdit(f,publicPath,header);
 assert.throws(()=>verifyInitialSchemeSources(f),/Existing scheme removed/);
 const g=fixture();reviewedEdit(g,privatePath,header+legacy+prospective);
 assert.throws(()=>verifyInitialSchemeSources(g),/Duplicate scheme/);
});
test("reviewed editorial opening markers remain prospective",()=>{
 const f=fixture();reviewedEdit(f,privatePath,header+prospective.replace(",opening,",",CITY-CHAT-REVIEW-20261210-001-KITHRING-80,"));
 assert.equal(verifyInitialSchemeSources(f).current_count,2);
});
console.log("DEPLOYMENT_SCHEME_TESTS "+JSON.stringify({passed:results.length,tests:results,actual_gameplay_advanced:false}));
