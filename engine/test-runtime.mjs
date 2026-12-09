import {readFileSync} from "node:fs";
const load=p=>new Function("return "+readFileSync(new URL(p,import.meta.url),"utf8"))();
const K=load("./ruleset-loader.js")(),rules=K.collect("campaigns/valenthia/ruleset.json",p=>readFileSync(new URL("../"+p,import.meta.url),"utf8")).rules;
const R=load("./runtime.js")(), A=load("./legacy-adapter.js")(), M=load("./mechanics.js")()(rules), D=load("./domains.js")(R,A,M), W=load("./world-clock.js")(R,A), C=load("./combined-runtime.js")(R,A,M,D,W), Q=load("./context.js")(R), S=load("./shards.js")(R);
const results={
 runtime:load("./test-cases.js")(R),adapter:load("./test-adapter.js")(A),
 mechanics:load("./test-mechanics.js")(M),domains:load("./test-domains.js")(R,A,M,D),
 world_clock:load("./test-world-clock.js")(R,A,W),combined:load("./test-combined.js")(R,A,M,D,C),
 context:load("./test-context.js")(R,Q),shards:load("./test-shards.js")(R,S)
};
console.log(JSON.stringify(results,null,2));
const summary=Object.values(results).reduce((a,x)=>({passed:a.passed+x.passed,failed:a.failed+x.failed}),{passed:0,failed:0});
console.log("RUNTIME_TEST_TOTAL "+JSON.stringify(summary));if(summary.failed)process.exit(1);
