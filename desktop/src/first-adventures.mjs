// Versioned starting situations. No instance history or character defaults here.
// Only the allowlisted public records cross the renderer boundary.
import {createHash,randomUUID} from 'node:crypto';

import * as legacy from './first-adventures-v1.mjs';
import {history,stories} from './first-adventures-v2.mjs';
import {motives,openingScene} from './opening-choice.mjs';

import {defaultPreferences,propose} from './opening-choice-v3.mjs';
import {definition,publicGuide,openThird,recoverThird,journalThird} from './first-adventures-v3.mjs';
import {materialize} from './opening-sites.mjs';
import {loadBundledContent} from './content.mjs';

export function publicIntroduction(edition=3,locations) {
  if(edition===3)return publicGuide(locations??loadBundledContent().atlas.locations);
  if(edition===1)return structuredClone({history:legacy.history,starts:legacy.stories.map(s=>s.public)});
  if(edition===2)return structuredClone({history,starts:stories.map(s=>s.public)});
  throw Object.assign(Error('Choose a published introduction edition.'),{code:'CONTENT_INVALID'});
}

export function firstAdventure(id,edition=3) {
  if(edition===3)return definition(id);
  const story=(edition===1?legacy.stories:edition===2?stories:[]).find(s=>s.public.id===id);
  if(!story)throw Object.assign(new Error('Choose a published starting continent.'),{code:'INVALID_ACTION'});
  return story;
}

function answersFor(raw={},code='INVALID_ACTION') {
  if(!raw || typeof raw!=='object' || Array.isArray(raw) ||
    Object.keys(raw).some(k=>!['home','motive'].includes(k)) ||
    (raw.home!==undefined&&!stories.some(s=>s.public.id===raw.home)) ||
    (raw.motive!==undefined&&!motives.some(m=>m.id===raw.motive)))
    throw Object.assign(new Error('Choose valid answers for the opening.'),{code});
  return {...(raw.home?{home:raw.home}:{}),...(raw.motive?{motive:raw.motive}:{})};
}

const digest = data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
export function openingFor(id,actor,locations,raw) {
  if(raw===undefined){
    const start=definition(id).public;
    raw={edition:3,token:randomUUID(),facts:[],preferences:defaultPreferences(),hook:'',confirmed:true,premise:propose(start,'',actor.languages)};
  }
  if(raw?.edition===3)return openThird(definition(id),actor,locations,raw);
  const story=firstAdventure(id,2), p=story.public, answers=answersFor(raw);
  const city=locations.find(l=>l.id===p.cityId);
  const region=locations.find(l=>l.id===city?.parentId);
  if(actor.level!==1 || city?.name!==p.city || region?.parentId!=='world.continent.'+id || !locations.some(l=>l.id===p.locationId))
    throw Object.assign(new Error('These adventures require a level 1 character and the matching city in the atlas.'),{code:'INVALID_ACTION'});
  return {pin:{edition:2,id,answers,sha256:digest({history,story,answers})},scene:{
    id:p.locationId,locationId:p.locationId,name:p.place+' · '+p.city,description:openingScene(p,answers.motive),
    pendingDecision:p.decision,positionsVerified:false,scaleFeet:5,light:'daylight',mapId:null,
    markers:[],safeShortRest:false,safeLongRest:false,safeRest:false,clock:{day:1,minute:660}
  }};
}

export function campaignOpening(state) {
  const pin=state.initialization?.firstAdventure;
  if(!pin||state.sourceImport)return;
  if(pin.edition===3)return recoverThird(pin);
  if(pin.edition===1 && pin.answers===undefined) {
    const story=legacy.stories.find(s=>s.public.id===pin.id);
    if(story&&pin.sha256===digest({history:legacy.history,story}))return story;
  } else if(pin.edition===2 && pin.answers) {
    const story=stories.find(s=>s.public.id===pin.id),answers=answersFor(pin.answers,'CONTENT_INVALID');
    if(story&&pin.sha256===digest({history,story,answers}))return story;
  }
  throw Object.assign(new Error('This save needs its original starting adventure edition.'),{code:'CONTENT_INVALID'});
}

// The journal reopens this campaign's own edition. No DM notes, other possible
// entry clues or replacement introductions from a more recent build.
export function savedIntroduction(state) {
  const story=campaignOpening(state);
  if(!story)return;
  const {edition,answers}=state.initialization.firstAdventure;
  if(edition===3)return journalThird(story,state.initialization.firstAdventure);
  const {leads,...entry}=story.public;
  return {...entry,scene:openingScene(story.public,answers?.motive),
    history:edition===1?legacy.history:history,...(answers?{answers}:{})};
}

// A preset uses the same compiler and advancement history as the full creator.
// All gear comes from the package. No starting wealth dice are assumed.
export function wayfarer(name) {
  return {
    name,speciesId:'human-phb',backgroundId:'soldier-phb',classes:[{classId:'fighter',level:1}],
    abilityMethod:'standard-array',abilities:{str:15,dex:14,con:13,int:10,wis:12,cha:8},
    hpMethod:'fixed',equipmentMethod:'package',spells:{},
    equipment:['chain-mail-phb','shield-phb','longsword-phb'].map(itemId=>({itemId,quantity:1,equipped:true})),
    choices:{
      'species.language':['Elvish'],'background.tool.0':['dice set'],'class.fighter.skills':['perception','survival'],
      'class:fighter:fighting-style':['defense-phb'],'equipment.class.0.choice':['a'],
      'equipment.class.1.choice':['a'],'equipment.class.1.choice.a.0.item.0':['longsword-phb'],
      'equipment.class.2.choice':['a'],'equipment.class.3.choice':['b'],'equipment.background.1.choice':['a']
    }
  };
}

export function localContent(content,story) {
  if(!story)return content;
  if(story.edition===3)return materialize(content,story);
  const p=story.public;
  const additions=p.districtId?[
    {id:p.districtId,name:p.district,kind:'district',parentId:p.cityId,initiallyKnown:true},
    {id:p.locationId,name:p.city==='Thalanor'?'Return Hall':p.place,kind:'site',parentId:p.districtId,description:p.siteDescription}
  ].filter(l=>!content.atlas.locations.some(existing=>existing.id===l.id)):[];
  // Keep the original, hashed atlas package intact. Its separate Glass scenario
  // has no actors, deadlines, mechanisms or route gates in these three saves.
  return {...content,atlas:{...content.atlas,locations:[...content.atlas.locations,...additions]},
    adventure:{id:'opening-'+story.public.id,actors:[],sites:[],routes:[],
    schemes:[],encounters:[],monsters:[],quests:[],chapters:[],facts:[]}};
}
