import { execFileSync } from 'node:child_process';
import { encodeGitFiles } from './git-blob-batch.mjs';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname, relative, basename } from 'node:path';
import { encodeSourceFile, gitObjectHash, sealSourceArchive, sourceDigest, approvedWorldMap } from '../src/campaign-import.mjs';

const args=Object.fromEntries(process.argv.slice(2).reduce((rows,value,index,all)=>index%2===0?[...rows,[value.replace(/^--/,''),all[index+1]]]:rows,[]));
if(!args.repo||!/^[a-f0-9]{40}$/.test(args.ref||'')||!args.output)throw Error('Usage: node desktop/scripts/export-source-campaign.mjs --repo <checkout> --ref <exact commit> --output <new outside-repository file> [--connected-packet <json>] [--player-scene <reviewed json>]');
const root=resolve(args.repo),output=resolve(args.output),within=relative(root,output);
if(within&&!within.startsWith('..')||output===root||existsSync(output))throw Error('Output must be a new file outside the Git repository. Campaign exports are personal local data.');
const git=(...a)=>execFileSync('git',a,{cwd:root,maxBuffer:150*1024*1024});
const commit=args.ref, commitObject=git('cat-file','commit',commit), tree=commitObject.toString('utf8').match(/^tree ([a-f0-9]{40})/)[1];
const entries=git('ls-tree','-r','-z',commit).toString('utf8').split('\0').filter(Boolean).map(row=>{const i=row.indexOf('\t'),[mode,type,gitBlob]=row.slice(0,i).split(' ');if(type!=='blob')throw Error('Git submodules are not source campaign owners');return {path:row.slice(i+1),mode,gitBlob};});
const paths=new Map(entries.map(row=>[row.path,row]));
const bytesAt=path=>{if(!paths.has(path))throw Error(`Missing exact source: ${path}`);return git('cat-file','blob',paths.get(path).gitBlob);};
const profilePath=args.profile||'campaigns/valenthia/profile.json', profile=JSON.parse(bytesAt(profilePath)),activationPath=profile.activation_path,activation=JSON.parse(bytesAt(activationPath));
const repository=profile.repository,headPath=activation.entrypoint,head=JSON.parse(bytesAt(headPath));
const bundle=git('show',`${activation.connector_bundle_ref}:engine/connector-bundle.js`);
if(gitObjectHash(bundle)!==activation.connector_bundle_blob)throw Error('Activation-pinned connector integrity failure');
// The explicit trusted repository commit is the only executable input. Archived
// files are never executed by the desktop importer. Every transport method is
// read-only; any attempted mutation has no implementation.
const readonlyTools={
  mcp__GitHub__fetch:async({url})=>{
    const prefix=`https://api.github.com/repos/${repository}/`;
    if(!url.startsWith(prefix))throw Error('Unexpected repository transport');
    const route=url.slice(prefix.length);let result;
    if(route==='git/ref/heads/main')result={object:{sha:commit}};
    else if(route===`git/commits/${commit}`)result={tree:{sha:tree}};
    else if(route===`git/trees/${tree}?recursive=1`)result={sha:tree,truncated:false,tree:entries.map(e=>({path:e.path,type:'blob',mode:e.mode,sha:e.gitBlob}))};
    else throw Error(`Unsupported read-only route ${route}`);
    return {result:{content:JSON.stringify(result)}};
  },
  mcp__GitHub__fetch_file:async({repository_full_name,path,ref})=>{
    if(repository_full_name!==repository||ref!==commit)throw Error('Unpinned read attempted');
    const bytes=bytesAt(path),content=bytes.toString('utf8');if(!Buffer.from(content).equals(bytes))throw Error('Runtime requested nontext source');
    return {result:{content,sha:paths.get(path).gitBlob}};
  }
};
const runtime=new Function('return '+bundle.toString('utf8'))()(readonlyTools,repository);
const packet=await runtime.openHot('main');
let connected=null;
if(args['connected-packet']){
  connected=JSON.parse(readFileSync(args['connected-packet'],'utf8'));
  if(sourceDigest(connected)!==sourceDigest(packet))throw Error('Connected read-only packet differs from pinned local openHot');
}
const selected=JSON.parse(bytesAt(profile.ruleset_path));
const mandatory=new Set([profilePath,activationPath,headPath,...Object.keys(head.baseline_sources),...profile.context_paths,...profile.effective_rule_sources,profile.owner_checkpoint,profile.ruleset_path,profile.discovery_path,profile.experience_path,profile.instance_manifest_path,selected.base,selected.setting,selected.character_overrides,...selected.modules,'README.md','AGENTS.md','reports/estate-ledger.json','reports/blackthorn-operations.json','dashboard/dashboard.json','content/index.json','content/atlas-index.json']);
const prefixes=[...profile.owner_prefixes,profile.live_root+'/',profile.recovery_root+'/',profile.recovery_partition_root+'/',profile.boundary_root+'/',profile.timeline_root+'/', 'automation/recovery/','rulesets/','runtime/','world/','archive/continuity/','content/assets/'];
const selectedPaths=entries.filter(e=>mandatory.has(e.path)||prefixes.some(p=>e.path.startsWith(p))).filter(e=>e.mode!=='120000');
for(const path of mandatory)if(path&&!paths.has(path))throw Error(`Required owner is missing: ${path}`);
const files=encodeGitFiles(root,selectedPaths);
const baselineFiles=encodeGitFiles(root,Object.entries(head.baseline_sources)
  .filter(([path,blob])=>paths.get(path)?.gitBlob!==blob).map(([path,gitBlob])=>({path,gitBlob})));
const archive=sealSourceArchive({source:{repository,campaignId:profile.campaign_id,commit,tree,activationPath,profilePath,headPath},commitObject:commitObject.toString('base64'),treeEntries:entries,files,baselineFiles,verification:{method:'activation-pinned-openHot',connectorBlob:activation.connector_bundle_blob,connectorRef:activation.connector_bundle_ref,connectorSource:encodeSourceFile('engine/connector-bundle.js',bundle,activation.connector_bundle_blob),packet,connectedReadback:connected?{samePacket:true,packetSha256:sourceDigest(connected)}:null},...(args['player-scene']?{playerScene:JSON.parse(readFileSync(args['player-scene'],'utf8'))}:{}),...(args['approved-world-map']?{approvedAssets:[approvedWorldMap(readFileSync(args['approved-world-map']),{sourceFileId:args['approved-world-map-file-id'],uploadedName:args['approved-world-map-name']||basename(args['approved-world-map'])})]}:{})});
mkdirSync(dirname(output),{recursive:true,mode:0o700});writeFileSync(output,JSON.stringify(archive),{flag:'wx',mode:0o600});
console.log(JSON.stringify({output,sourceCommit:commit,checkpoint:head.checkpoint,revision:head.revision,sourceFiles:files.length,originals:head.recovery.count,bytes:readFileSync(output).length,archiveDigest:archive.manifestSha256,readOnly:true,connectedReadback:!!connected}));
