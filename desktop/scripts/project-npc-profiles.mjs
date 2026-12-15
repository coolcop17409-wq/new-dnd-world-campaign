// Offline review tool. Never runs on an update or edits the original reference
// release. Rebuilds only the pinned supplement for known, reviewed Git objects.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {digestText,personal,sharedText} from '../src/shared-projection.mjs';
const read=file=>readFileSync(new URL('../content/'+file,import.meta.url));
const seed=JSON.parse(read('world-repository.seed.json'));
const profiles=seed.index.entries.filter(e=>e.scope==='mixed-npc-reference'&&e.path.endsWith('.md'));
const entries=new Map(profiles.map(e=>[e.gitBlob,e.path]));
const field=/^(?:- )?\*\*(?:Focus|Identity and voice|Beliefs, desires and vulnerabilities|Finite resources and authority|Knowledge and boundaries|Want and motive|Voice|Means, authority and constraints|Knowledge|Boundary and response|Voice and aim|Actual means, knowledge and boundaries|Voice \/ everyday life|Wants, knowledge and boundaries|Voice, objective and knowledge|Focus and ambition|Means and ties|Knowledge, concessions and limits|Identity and ambition|Knowledge and limits|Concessions and boundaries|Means, ties and knowledge limits)[.:]\*\*/;
const privateText=/\b(?:D\d{3,5}|V|accepted|played|player|history|campaign|editorial|registry|reviewer|private relationship|independent next move)\b|city-chat-review|campaigns\/|trackers\/|^<!--|\.csv\b/i;
function project(path,source){
  const cast=path.endsWith('-cast.md'),thalanor=path.includes('/thalanor-');
  let member=false,profile=false,end=false;
  return source.split('\n').map((line,i)=>{
    if(i===0)return line;
    if(!line.trim()||end)return '';
    if(cast){
      if(/^#{2,3} [a-z-]+ — /.test(line)){member=true;return line;}
      if(!member)return '';
      member=false;
      line=line.replace(/\*\*Evidence owner:\*\* [^.]+?\]\([^)]+\)\. /,'');
    }else if(thalanor){
      if(line.startsWith('**State:** unplayed preparation')){profile=true;return '';}
      if(!profile||line.startsWith('**Owning details'))return '';
    }else{
      if(/^(?:## |\*\*Accepted )/.test(line))end=true;
      if(!field.test(line)&&!(path.endsWith('/caereth-piers-whalley.md')&&line.startsWith('Whistles to mounts;')))return '';
    }
    // Preserve exact safe lines or the continuous prefix before a private
    // sentence. Blank lines retain the original page's line numbering.
    let clean='';
    for(const sentence of line.split(/(?<=[.!?])(?=\s)/)){
      if(privateText.test(sentence)||personal.test(sentence))break;
      clean+=sentence;
    }
    return clean;
  }).join('\n');
}
const data={};
for(const chunk of seed.chunks){
  if(!chunk.blobs.some(id=>entries.has(id)))continue;
  const bytes=read(chunk.file);
  assert.equal(digestText(bytes),chunk.sha256);
  for(const {gitBlob,text} of JSON.parse(gunzipSync(bytes))){
    const path=entries.get(gitBlob);
    if(!path)continue;
    assert.equal(createHash('sha1').update('blob '+Buffer.byteLength(text)+'\0').update(text).digest('hex'),gitBlob);
    const scoped=project(path,text);
    assert.ok(scoped.length>100,path);
    assert.doesNotMatch(scoped,privateText,path);
    assert.doesNotMatch(scoped,personal,path);
    if(scoped!==sharedText(path,text))data[gitBlob]=[path,digestText(text),scoped];
  }
}
const body=JSON.stringify(data);
const code='// Generated with scripts/project-npc-profiles.mjs from reviewed, unplayed characterizations.\nexport default '+body.replaceAll('],"','],\n"')+';\n';
const target=new URL('../src/npc-reviewed.mjs',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(target,code);
else assert.equal(digestText(readFileSync(target)),digestText(code),'The reviewed character supplement differs from the pinned source.');
console.log('Supplement',Object.keys(data).length,Buffer.byteLength(code),digestText(body));
