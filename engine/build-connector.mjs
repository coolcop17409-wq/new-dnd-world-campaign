import {readFileSync,writeFileSync} from "node:fs";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),load=p=>new Function("return "+read("engine/"+p))();
const args=process.argv.slice(2).filter(x=>x!=="--check"),profilePath=args[0]||"campaigns/valenthia/profile.json",target=args[1]||"engine/connector-bundle.js";
const profile=JSON.parse(read(profilePath)),K=load("ruleset-loader.js")(),s=K.collect(profile.ruleset_path,read);K.profileCheck(profile,s.rules);
const B=load("bundle-builder.js")(),factory=B.factory(read),built=B.bundle(profile,s.files,factory);
if(process.argv.includes("--check")){if(factory!==read("engine/connector-factory.js")||built!==read(target))throw Error("Connector generated files do not match exact selected sources");console.log("CONNECTOR_BUILD_PARITY PASS")}else {writeFileSync(new URL("engine/connector-factory.js",root),factory);writeFileSync(new URL(target,root),built)}
