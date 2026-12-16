// Reviewed, unmodified historical references. Never a map, canonical art,
// discovery, proof of who is present, or a source of encounter geometry.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {validatedMediaAsset} from './store.mjs';
import {riversideArt} from './scene-artwork.mjs';
import {portraitArt} from './portrait-artwork.mjs';

const references = new Map([
  ...riversideArt,
  ['desktop.glasshouse.yard', {
    label:'Abandoned glasshouse yard',
    caption:'Glassworks ruins · architectural reference',
    file:'PitkinRuinsManchesterCT.png',
    asset:{
      id:'commons:29606358:e92d6e4c73ac75904ceb990bf0ad73b96c25712e',
      sourceCommit:'e92d6e4c73ac75904ceb990bf0ad73b96c25712e',
      originalSha1:'e92d6e4c73ac75904ceb990bf0ad73b96c25712e',
      sha256:'a94e2f21cf520ce30eae216e08d660201a208f498deac83a5fe0e92515a056d0',
      name:'Ruins of the Pitkin Glass Works',kind:'scene',subject:'glassworks ruins',
      attribution:'Pitkin Glass Works, Manchester, Connecticut · Unknown photographer · Wikimedia Commons',
      provider:'wikimedia-commons',license:'Public domain',referenceOnly:true,
      mediaType:'image/png',bytes:394473,width:857,height:517,
      sourcePath:'File:PitkinRuinsManchesterCT.png',timestamp:'2013-11-13T19:29:05Z',
      sourceUrl:'https://commons.wikimedia.org/wiki/File:PitkinRuinsManchesterCT.png'
    }
  }]
]);
// Only match a visual brief *after* checking the exact site and label.
const sceneTerms = new Map([
  ['skyline.jpg', /\b(?:overlook|hill(?:top|side)?|skyline|panorama|harbou?r|rooftops?)\b/i],
  ['shipyard.jpg', /\b(?:shipyard|boat(?:yard|s)?|slip(?:way)?|docks?|quay|waterfront)\b/i],
  ['quay.jpg', /\b(?:quay|docks?|harbou?r|wharf|waterfront|landing|port|riverside)\b/i],
  ['riverbank.jpg', /\b(?:river(?:bank|side)?|willows?|bend|reeds?|ferry)\b/i],
  ['glazier.jpg', /\b(?:glass\w*|glazier|workshop)\b/i],
  ['PitkinRuinsManchesterCT.png', /\b(?:glassworks?|glasshouse|kilns?|glass[- ]?blow\w*)\b/i]
]);
export function sceneForQuery(subject,query){
  const row=references.get(subject.id);
  if(!row || (query.toLowerCase()!==subject.label?.toLowerCase() && !sceneTerms.get(row.file)?.test(query)))return null;
  return sceneReference(subject);
}
const matchesLabel=(row,label)=>row.label===label||row.aliases?.includes(label)===true;
// A bundled illustration is approved only for the exact site and label.
export function sceneReferenceFits(asset,subject){
  const entry=[...references].find(([,row])=>row.asset.id===asset?.id);
  return !entry || (subject?.kind==='scene'&&subject.id===entry[0]&&matchesLabel(entry[1],subject.label)&&
    asset.sha256===entry[1].asset.sha256);
}
const verified=new Map();
export function sceneReference(subject){
  if(subject?.kind!=='scene')return null;
  const row=references.get(subject.id);
  if(!row||!matchesLabel(row,subject.label))return null;
  return verifiedReference(row);
}

// These are candidates, never automatic character assignments. Selection,
// visibility and the campaign's saved portrait binding are checked separately.
const portraits=new Map(portraitArt);
export function portraitForQuery(query){
  if(/\b(?:young|child|elf|dwarf|orc|halfling|tiefling|dragonborn|gnome)\b/i.test(query))return null;
  if(/\b(?:woman|female|lady)\b/i.test(query)){
    return /\b(?:older|elderly|aged|old|gr[ae]y[- ]?hair\w*)\b/i.test(query)&&/\b(?:weathered|gr[ae]y|elderly|old)\b/i.test(query)
      ? verifiedReference(portraits.get('older-artisan')) : null;
  }
  if(/\b(?:clerk|merchant|bookkeeper|scribe)\b/i.test(query)&&/\b(?:ledger|account\w*|paper\w*|document\w*|beard\w*)\b/i.test(query))
    return verifiedReference(portraits.get('clerk'));
  return null;
}
export function portraitReference(assetId){
  const row=portraitArt.find(([,entry])=>entry.asset.id===assetId)?.[1];
  return row?verifiedReference(row):null;
}
function verifiedReference(row){
  if(row.asset.streamUrl)return {data:null,asset:row.asset,caption:row.caption};
  if(!verified.has(row.file)){
    try{
      const data=readFileSync(new URL('./scene-art/'+row.file,import.meta.url));
      if(createHash('sha1').update(data).digest('hex')!==row.asset.originalSha1)return null;
      const asset=validatedMediaAsset(row.asset,data);
      verified.set(row.file,{data,asset,caption:row.caption});
    }catch{return null;}
  }
  return verified.get(row.file);
}

// Already accepted turns are immutable. Re-open the source only for a
// historical notice actually associated with this campaign and exact scene.
export function historicalSceneMedia(store,id,digest){
  const entry=[...references.entries()].find(([,r])=>r.asset.sha256===digest);
  if(!entry)return null;
  const [scene,record]=entry;
  const label=[record.label,...record.aliases||[]].find(name=>store.hasMissingScene(id,scene,name));
  return label?sceneReference({kind:'scene',id:scene,label}):null;
}
