// Source joins from hierarchy-v1 77e068b740351f65db0e88729307a9104d352360.
// City plates supply membership, never distances. Timings below are local fiction.
import {monster2014} from './srd-2014.mjs';
const fail=what=>{throw Object.assign(Error('Cannot verify '+what+'. Restore the matching desktop atlas and opening edition before starting.'),{code:'CONTENT_INVALID'});};
export function verifySites(locations,story,extend=false){
  const map=new Map();
  for(const l of locations){
    if(map.has(l.id))fail('duplicate location '+l.id);
    map.set(l.id,l);
  }
  for(const [id,name,kind,parentId,ownerId] of story.nodes){
    const item=map.get(id);
    if(!item&&extend&&kind!=='city'&&kind!=='state'&&kind!=='continent'){
      map.set(id,{id,name,kind,parentId,...(ownerId?{ownerId}:{}),...(story.visible.includes(id)?{initiallyKnown:true}:{})});
    }else if(!item||item.name!==name||item.kind!==kind||item.parentId!==parentId||item.ownerId!==ownerId||
      (kind==='site'||kind==='district')&&(item.x!=null||item.y!=null))fail(name+' and its parent');
  }
  const {locationId,id,cityId}=story.public;
  for(const start of [locationId,cityId,...Object.values(story.sites)]){
    const path=new Set();
    for(let k=start;k;){
      if(path.has(k)||!map.has(k))fail('a missing or cyclic parent for '+start);
      path.add(k);k=map.get(k).parentId;
    }
    if(!path.has('world.continent.'+id)||start===locationId&&!path.has(cityId))fail('the region of '+start);
  }
  return [...map.values()];
}
export function materialize(content,story){
  const locations=verifySites(content.atlas.locations,story,true);
  const sites=Object.values(story.sites).map(id=>locations.find(l=>l.id===id));
  const routes=story.edges.map(([a,b,minutes,basis])=>{
    const from=story.sites[a],to=story.sites[b];
    if(!from||!to||from===to||!Number.isSafeInteger(minutes)||minutes<1)fail('the route '+a+' to '+b);
    return {id:'v3-'+a+'-'+b,from,to,minutes,basis,bidirectional:true,unobstructed:true};
  });
  const actors=story.people.map(([id,name,site,language='Common'])=>{
    const locationId=story.sites[site];
    if(!locationId)fail(name);
    // Conversation participants. Combat requires a sourced local profile before contact.
    return {id,name,locationId,languages:language.split(', '),localFiction:true,statsComplete:false,hp:null,ac:null,speed:null,abilities:{},features:[],knowledge:[],concentration:null,
      visible:false,deathSaves:{successes:0,failures:0},sourceReferences:[],
      inventory:[],spells:[],resources:[],skills:[],saves:[],attacks:[],conditions:[],effects:[],
      currency:{gp:story.fund.id===id?story.fund.gp:0,sp:0,cp:0}};
  });
  if(!actors.some(a=>a.id===story.fund.id&&a.currency.gp>0))fail('reward custody');
  const encounters=story.contacts.map(([site,roster])=>({id:'v3-'+site,locationId:story.sites[site],roster,
    requiresLocalPreparation:true}));
  for(const encounter of encounters)if(!encounter.locationId)fail('the scene for '+encounter.id);
  const monsters=Object.entries(story.profiles).map(([name,cr])=>{
    const profile=monster2014(name+'|MM',cr);
    if(!profile)fail('2014 profile '+name);
    return {id:name,...profile};
  });
  return {...content,atlas:{...content.atlas,locations},adventure:{id:'opening-v3-'+story.public.id,sites,routes,actors,
    encounters,monsters,chapters:story.chapters,schemes:[],quests:[],facts:[]}};
}
