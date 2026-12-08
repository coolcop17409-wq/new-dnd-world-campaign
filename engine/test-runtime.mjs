import {readFileSync} from "node:fs";
const load=p=>new Function("return "+readFileSync(new URL(p,import.meta.url),"utf8"))();
const results=load("./test-cases.js")(load("./runtime.js")());
console.log(JSON.stringify(results,null,2));
if(results.failed)process.exit(1);
