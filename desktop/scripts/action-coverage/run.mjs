// Deliberately no authentication, paths to existing data, or signed-in mode.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir,platform,release,arch} from 'node:os';
import {dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {plan} from './fixtures.mjs';
const cwd=dirname(fileURLToPath(import.meta.url)),desktop=resolve(cwd,'../..');
const file=p=>readFileSync(join(desktop,p));
const root=mkdtempSync(join(tmpdir(),'sdnd-coverage-'));
const options=process.argv.slice(2),groups={
 single:['sheets','single'],multi:['sheets','multi'],advance:['advance'],registers:['registers'],creatures:['creatures'],pillars:['pillars'],actions:['actions'],sequences:['sequences'],scale:['scale'],stories:['stories'],options:['options'],variants:['variants'],
 interactions:['interactions'],grants:['grants'],opposition:['opposition'],saveScale:['save-scale'],storage:['soak'],endurance:['endurance'],soak:['soak','--eight-hours']
};
const selected=options.length?options:Object.keys(groups).filter(k=>!['storage','endurance','soak','saveScale'].includes(k));
if(selected.some(key=>!Object.hasOwn(groups,key)))throw Error('Select offline groups from '+Object.keys(groups).join(', '));
const meta={version:JSON.parse(file('package.json')).version,platform:platform()+' '+release()+' '+arch(),node:process.version,edition:'2014',catalog:plan.catalog,srd:plan.srd,plan:createHash('sha256').update(file('docs/action-coverage/Plan.html')).digest('hex'),provider:'offline',started:new Date(),results:[]};
console.log(root);
for(const key of selected){
 const [name,...args]=groups[key],script=join(cwd,name+'.mjs'),t=Date.now();
 const dir=mkdtempSync(join(root,key+'-'));
 const child=spawnSync(process.execPath,[script,...args],{cwd:desktop,encoding:'utf8',windowsHide:true,env:{...process.env,TMPDIR:dir,TEMP:dir,TMP:dir,SDND_TEST_USER_DATA:join(dir,'profile'),COVERAGE_PROFILE:''}});
 const log=(child.stdout||'')+(child.stderr||'')+(child.error?.message||'');
 writeFileSync(join(dir,'run.log'),log);
 const result={key,status:child.status,ms:Date.now()-t,path:relative(root,dir),script:createHash('sha256').update(readFileSync(script)).digest('hex')};
 if(child.status!==0)process.exitCode=1;
 meta.results.push(result);writeFileSync(join(root,'index.json'),JSON.stringify(meta,null,2));
 console.log(key,result.status,result.ms+'ms',log.trim().split('\n').at(-1)?.slice(0,220));
}
