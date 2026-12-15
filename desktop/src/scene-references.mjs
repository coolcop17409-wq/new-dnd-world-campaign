// Reviewed, unmodified historical references. Never a map, canonical art,
// discovery, proof of who is present, or a source of encounter geometry.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {validatedMediaAsset} from './store.mjs';

const references = new Map([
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
// A bundled illustration is approved only for the exact site and label.
export function sceneReferenceFits(asset,subject){
  const entry=[...references].find(([,row])=>row.asset.id===asset?.id);
  return !entry || (subject?.kind==='scene'&&subject.id===entry[0]&&subject.label===entry[1].label&&
    asset.sha256===entry[1].asset.sha256);
}
const verified=new Map();
export function sceneReference(subject){
  if(subject?.kind!=='scene')return null;
  const row=references.get(subject.id);
  if(!row||row.label!==subject.label)return null;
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
  if(!store.hasMissingScene(id,scene,record.label))return null;
  return sceneReference({kind:'scene',id:scene,label:record.label});
}
