import {reviseOpening} from './opening-chapters.mjs';
import {createHash} from 'node:crypto';
import {history,questions,tales,starts} from './opening-reader.mjs';
import {connections,eligible,permitted,propose,validateInterview,validateFacts} from './opening-choice-v3.mjs';
import {verifySites} from './opening-sites.mjs';
import {dunwall} from './opening-dunwall.mjs';

import {frontier} from './opening-frontier.mjs';
import {selwick} from './opening-selwick.mjs';
const packages={orath:dunwall,arden:frontier,namarra:selwick};
const reader={history,questions,tales};
const canonical=(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v;
export const fingerprint=value=>createHash('sha256').update(JSON.stringify(value,canonical)).digest('hex');
function valid(ok,message,code='INVALID_ACTION'){if(!ok)throw Object.assign(Error(message),{code});}

// The interview format stays at 3. The story revision is part of the hashed
// definition. Missing revision means the original, including on interrupted turns.
export function definition(id,revision=2){
  const entry=starts.find(p=>p.id===id);
  valid(entry&&packages[id],'Choose a supported mainland or continental start.');
  const original={edition:3,public:entry,...packages[id],connections:connections.filter(c=>c.region===id)};
  valid(revision===1||revision===2,'Restore the saved opening revision.','CONTENT_INVALID');
  return revision===1?original:reviseOpening(original);
}
export function pinnedDefinition(pin){
  const revision=Object.hasOwn(pin,'storyRevision')?pin.storyRevision:1;
  valid(revision===1||revision===2,'Unknown starting adventure revision.','CONTENT_INVALID');
  return definition(pin.id,revision);
}
export function publicGuide(locations){
  const stories=starts.map(p=>definition(p.id));
  for(const story of stories)verifySites(locations,story,true);
  return structuredClone({edition:3,...reader,starts:stories.map(s=>s.public)});
}
function hash(story,inputs){return fingerprint({story,reader,inputs});}
export function openThird(story,actor,locations,input){
  validateInterview(input);
  const p=story.public;
  valid(actor.level===1,'Choose a level 1 character for this opening.');
  valid(eligible(p.id,input.preferences),'This opening includes an excluded subject. Choose another region.');
  verifySites(locations,story);
  const premise=propose(p,input.hook,actor.languages);
  valid(premise===input.premise,'The connection or character changed. Review the scene again.');
  const facts=input.facts.filter(permitted).map(({words,...approved})=>approved);
  const inputs={facts,hook:input.hook,premise,locationId:p.locationId,languages:[...(actor.languages??['Common'])]};
  const pin={edition:3,id:p.id,inputs,sha256:hash(story,inputs),
    ...(story.storyRevision?{storyRevision:story.storyRevision}:{})};
  return {pin,scene:{id:p.locationId,locationId:p.locationId,name:p.place+' · '+p.city,description:premise,
    pendingDecision:p.decision,positionsVerified:false,scaleFeet:5,light:'daylight',mapId:null,
    markers:[],safeShortRest:false,safeLongRest:false,safeRest:false,clock:{day:1,minute:660}}};
}
export function recoverThird(pin){
  const story=pinnedDefinition(pin),input=pin.inputs;
  valid(input&&pin.sha256===hash(story,input)&&input.locationId===story.public.locationId&&
    input.premise===propose(story.public,input.hook,input.languages),'Restore the original opening, character choices and approved premise.','CONTENT_INVALID');
  validateFacts(input.facts.map(f=>({...f,words:''})));
  return story;
}
export function journalThird(story,pin){
  return structuredClone({...reader,...story.public,scene:pin.inputs.premise,hookId:pin.inputs.hook,
    threads:pin.inputs.facts.map(({id,field,meaning,use})=>({id,field,meaning,use}))});
}
