import {validateMediaRaster} from './store.mjs';

export function portraitAsset(state,subjectId,data,mediaType){
  const actor=[state.character,...state.party,...(state.known?.actors||[])].find(a=>a.id===subjectId);
  if(!actor?.name)throw Error('Choose an introduced character with a public name.');
  const facts=validateMediaRaster(data,mediaType);
  return {data,asset:{...facts,id:'portrait:'+facts.sha256,kind:'person',canonicalSubjectId:actor.id,
    name:actor.name,subject:actor.name,provider:'approved-local',sourceCommit:facts.sha256,
    sourceUrl:'local-portrait:'+facts.sha256,sourcePath:'owner-selected',referenceOnly:false,
    attribution:'Approved local portrait'}};
}
