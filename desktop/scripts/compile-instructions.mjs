// Compile only reviewed, instance-neutral passages. Never ship the full source
// dossiers. A change to a governing blob requires reviewing its ranges again.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const seed=JSON.parse(readFileSync(new URL('../content/project-guidance.seed.json',import.meta.url)));
const out=new URL('../src/compiled/',import.meta.url);
mkdirSync(out,{recursive:true});
const entries=[];
for(const [path,gitBlob,ranges] of [
 ['campaign/continuity/rules-dm-procedures.md','db690c3cfa61b3222a5e879b8c8a60f223ccc335',[
  ['offer',4],['combat',9],['shop',20,20,2],['attempt',36],['dialogue',37,38],
  ['politics',41,41,2],['politics',42],['recurring',175,181],['closure',202],['visual',62,62,2]
 ]],
 ['campaign/continuity/rules-quest-design.md','99bcf5baef4439dfa2440b1addf86c891f30f3b9',[
  ['plans',19,22],['exploration',31,34],['closure',36,37],['history',70,73],
  ['encounter',81,88],['travel',178],['travel',187],['opportunity',195],['hazard',196],['city',296,296,2]
 ]],
 ['campaign/continuity/rules-adjudication-integrity.md','a5f68ad29743c30f2e23dc9cf7912d640468a5fe',[
  ['dispute',18,20],['politics',29],['economy',30,30,3]
 ]],
 ['runtime/SCOPED_RULES_INDEX.md','9c03ef039ec7a0292b1d63314f8382e074843a47',[
  ['rules',23]
 ]]
]){
 const row=seed.sources.find(x=>x.path===path);
 const bytes=Buffer.from(row.text);
 assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),gitBlob);
 assert.equal(row.gitBlob,gitBlob);
 for(const [topic,startLine,endLine=startLine,sentences] of ranges){
   const original=row.text.split('\n').slice(startLine-1,endLine).join('\n').trim();
   const prefix=sentences?original.split(/(?<=\.)\s+/).slice(0,sentences).join(' '):original;
   assert.ok(prefix&&original.startsWith(prefix));
   const text=prefix.replace(/\bV['’]s\b/g,'the player character’s').replace(/\bV\b/g,'the player character');
   assert.doesNotMatch(text,/\b(?:V|Valenthia|Cirren|Fenar|Nightglass|Mara|Tessa|Soulknife|Reborn|Day\s*\d+|Blackthorn|openHot|commitTurnHot)\b/i);
   // Release 4 inserted the cultural memory section before the later
   // procedure ranges and one row in the routing index. Identical reviewed
   // passages retain their digest. The publication test checks their bytes.
   const newer=path.endsWith('rules-dm-procedures.md')?['530145146932c72df8a3b845c911201db9acf35b',startLine>=62?13:0]:
     path.endsWith('SCOPED_RULES_INDEX.md')?['d7af2f2b50cf3b2649fbd173615c796df1d0f014',1]:null;
   const editions=newer?[{gitBlob:newer[0],startLine:startLine+newer[1],endLine:endLine+newer[1]}]:[];
   entries.push({path,gitBlob,startLine,endLine,editions,topic,text,excerptSha256:createHash('sha256').update(prefix).digest('hex')});
 }
}
writeFileSync(new URL('instruction-routes.mjs',out),'// Generated from reviewed GitHub passages. See scripts/compile-instructions.mjs.\nexport default '+JSON.stringify(entries,null,2)+';\n');
