import {readFileSync} from "node:fs";
const load=p=>new Function("return "+readFileSync(new URL(p,import.meta.url),"utf8"))();
const runtime=load("./test-cases.js")(load("./runtime.js")());
const adapter=load("./test-adapter.js")(load("./legacy-adapter.js")());
console.log(JSON.stringify({runtime,adapter},null,2));
if(runtime.failed||adapter.failed)process.exit(1);
