import {revisedPremise} from './opening-premises.mjs';
// Shared player-facing logic. Prose is data. No extraction can approve a fact.
export const fields = ['idea','home','work','goal','bond','reason','destination','history','promise','opinion','belief','talent','misunderstood','debt','future','visit','person'];
export const uses = ['Use my words','Fill in small details','Surprise me within these limits','Ask me first','Keep offstage'];
export const interests = ['Exploring','Dangerous fights','Making friends','Mysteries','Rival groups','Running a business','Humor'];
export const limits = ['Slavery','Harm to loved ones','Romance','War','Animal danger','Caves'];
export const connections = [
  {id:'carrier',region:'orath',label:'I carried messages between Allhaven and Dunwall. I want deliveries moving again.',
    opportunity:'A woman at the stalls gives the call boat crews use to find work. You recognize it. You could ask which dock still takes goods from Allhaven.',
    voice:'“That man the soldiers are looking for knows what happened to the last group that tried to cross the river. If you want to get the deliveries going again, you might want to hear his side.”'},
  {id:'veteran',region:'orath',label:'I served in the Veyran army. I want to lead soldiers who protect people.',
    opportunity:'You know how the army usually takes prisoners. You could ask the officer to take charge in front of witnesses. You have no command here.',
    voice:'“That captain from Allhaven wants to give himself up to the officer in the market. He says one of our own soldiers will kill him if he gets the chance.”'},
  {id:'hunter',region:'arden',label:'I study dangerous animals. I want to follow the wolf.',
    opportunity:'The rider whistles twice, then waits. You could compare the calls from the safety of the wall and follow the wolf’s tracks later.'},
  {id:'farmer',region:'arden',label:'I raised sheep. I want a farm of my own.',
    opportunity:'You recognize the split brass tags on one family’s sheep. You could ask the shepherd to call her lead ewe into the field.'},
  {id:'baker',region:'namarra',label:'I bake in Selwick. Miren sells me flour. I want my own shop.',
    opportunity:'Miren has a driver who knows the old road. If he guides the rescue, tomorrow’s flour may come late.',
    voice:'Miren sets a torn bag on the back of a cart. A little flour spills out.\n\n“The road gave way under the first wagon,” she says. “That’s where the rest of your flour is. If the old road past the quarry is still open, I can get you another load by morning.”\n\nA woman covered in white dust runs through the gate.\n\n“Miren! We heard them. There are people alive down there.”'},
  {id:'traveler',region:'namarra',label:'I traveled underground. I want to find a way between the towns.',
    opportunity:'You could ask the rescue leader to repeat the call or draw what she heard. Traders who speak Undercommon sometimes work by the gate.'}
];
export const defaultPreferences=()=>({exclude:[],interests:[],companions:'Ask first',offPage:'',never:'',additions:uses[3],retired:[]});
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'INVALID_ACTION'});};
function object(row,keys){
  check(row && typeof row==='object'&&!Array.isArray(row)&&[null,Object.prototype].includes(Object.getPrototypeOf(row))
    &&Object.keys(row).every(k=>keys.includes(k)),'Check the fields in this introduction.');
}
const words=(v,n=1200)=>typeof v==='string'&&v.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
function distinct(list,possible){
  check(Array.isArray(list)&&list.length<=possible.length&&new Set(list).size===list.length&&list.every(s=>possible.includes(s)),'Choose distinct options from this campaign.');
}
export function preferencesFor(p,ids=[]){
  object(p,Object.keys(defaultPreferences()));
  distinct(p.exclude,limits);distinct(p.interests,interests);distinct(p.retired,ids);
  check(words(p.offPage,500)&&words(p.never,500)&&['Ask first','Welcome','Solo'].includes(p.companions)&&uses.includes(p.additions),'Check the limits for future play.');
  return structuredClone(p);
}
const regions=['arden','orath','namarra'];
export function validateFacts(facts){
  check(Array.isArray(facts)&&facts.length<=32&&JSON.stringify(facts).length<=50000,'Keep up to 32 notes and 50,000 characters.');
  const ids=new Set();
  for(const f of facts){
    object(f,['id','field','words','meaning','source','knows','use','open','want','last','relation','region']);
    check(fields.includes(f.field)&&typeof f.id==='string'&&f.id.startsWith(f.field+'-')&&/^[a-z]+-[a-z0-9-]{1,40}$/.test(f.id)&&!ids.has(f.id),'Each note needs a unique identity for this character.');
    ids.add(f.id);
    check(['interview','biography','example','sheet','history'].includes(f.source)&&uses.includes(f.use)&&
      words(f.words,f.field==='idea'?16000:2000)&&words(f.meaning,2000)&&words(f.knows,300)&&words(f.open,500)&&
      ['want','last','relation'].every(k=>f[k]===undefined||f.field==='person'&&words(f[k],500))&&
      (f.region===undefined||f.region===''||regions.includes(f.region)),'Review the source, use and length of each answer.');
  }
  return structuredClone(facts);
}
export const permitted=f=>!uses.slice(3).includes(f.use)&&!!f.meaning.trim();
export function validateInterview(input){
  object(input,['edition','token','facts','preferences','hook','premise','confirmed','reader']);
  check(input.edition===3&&input.confirmed===true&&typeof input.token==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(input.token)
    &&words(input.premise,8000)&&(!input.hook?input.hook==='':connections.some(c=>c.id===input.hook)),'Review and approve this opening first.');
  const facts=validateFacts(input.facts);
  preferencesFor(input.preferences,facts.map(f=>f.id));
  if(input.reader!==undefined)validateReader(input.reader);
  return input;
}
export function validateReader(r){
  object(r,['page','read','story','asked','map','focus']);
  distinct(r.read,Array.from({length:14},(_,i)=>i+1));distinct(r.asked,[0,1,2,3,4,5,6,7]);
  check(Number.isInteger(r.page)&&r.page>=0&&r.page<7&&Number.isInteger(r.story)&&r.story>=0&&r.story<=14&&typeof r.map==='boolean'&&[...regions,'world','selwick','lastlight','vathrune'].includes(r.focus),'Choose a page in this reader.');
  return r;
}
export function eligible(id,p){
  const blocked={arden:['War','Animal danger'],orath:['War'],namarra:['Caves']}[id];
  return !!blocked&&!blocked.some(k=>p.exclude.includes(k));
}
export function rankStarts(starts,{facts=[],preferences=defaultPreferences(),hook='',pick}={},backgroundId){
  const connection=connections.find(c=>c.id===hook);
  const ranked=starts.filter(p=>eligible(p.id,preferences)).map(p=>{
    const scores=[];
    if(connection?.region===p.id)scores.push([9,connection.label]);
    for(const f of facts.filter(f=>permitted(f)&&f.region===p.id&&!preferences.retired.includes(f.id))){
      const strength=({visit:12,destination:10,goal:8,promise:7,person:7,bond:6,reason:5,work:3,home:2})[f.field]||1;
      scores.push([strength,'It fits the place you marked for your '+({person:'connection',destination:'journey',visit:'first visit'}[f.field]||f.field)+'.']);
    }
    const tie=({arden:['outlander-phb','folk-hero-phb'],orath:['city-watch-scag','courtier-scag'],namarra:['guild-artisan-phb','sage-phb']})[p.id].includes(backgroundId);
    return {start:p,score:scores.reduce((n,[v])=>n+v,0)+(scores.length&&tie?0.5:0),
      reason:scores.sort(([a],[b])=>b-a)[0]?.[1]||p.hook};
  }).sort((a,b)=>b.score-a.score);
  const best=ranked[0],matched=!!best?.score&&best.score!==ranked[1]?.score;
  const selected=pick??(matched?best.start.id:undefined);
  return {selected,start:ranked.find(r=>r.start.id===selected)?.start,ranked,suggested:{matched,id:matched?best.start.id:undefined,
    reason:matched?best.reason:'Choose any beginning that interests you.'}};
}
export function propose(start,hook='',languages=['Common']){
  const c=connections.find(row=>row.region===start.id&&row.id===hook);
  check(!hook||c,'Review this connection in the selected region.');
  if(start.storyRevision===2)return revisedPremise(start,hook,languages);
  const common=languages.some(l=>String(l).toLowerCase()==='common');
  const under=languages.some(l=>String(l).toLowerCase()==='undercommon');
  const gloss=start.id==='namarra'?'Undercommon is a language many people use to trade underground.':'';
  if(!common)return [start.local,{
    orath:'An officer raises a purse and a portrait. The bleeding man beside you matches the picture. He points past an approaching sergeant to the officer. You can signal her, duck behind the stalls or look for an interpreter.',
    arden:'A shepherd slips on the wall beside you. Two uniformed riders are driving sheep out of the lower gate. A huge wolf turns a stray back at a whistle. You can reach the shepherd, a walkway and a side gate.',
    namarra:'A dusty woman points toward a broken wagon drawn in the dirt. She taps four times, then eleven, and holds up a rope. You can signal for a guide or ask for an interpreter.'
  }[start.id]].join('\n\n');
  const scene=c?.id==='baker'?start.scene.replace(/The woman leading the rescue hurries.*?dust\. /,'The woman is leading the rescue. '):start.scene;
  return [start.local,c?.id==='baker'?c.voice:'',scene,gloss,
    c?.id==='traveler'&&under?'The rescue leader repeats the call. You recognize one word in Undercommon. It means “water.”':'',
    c?.id!=='baker'&&c?.voice?'From the stall behind you, a voice says, '+c.voice:'',c?.opportunity].filter(Boolean).join('\n\n');
}

// Offline suggestions are never facts until the player approves the whole link.
export function candidates(facts,p){
  const cues={carrier:/\b(courier|messenger|deliveries|carry messages)\b/i,veteran:/\b(army|veteran|served)\b/i,
    baker:/\b(bakery|baker|flour)\b/i,traveler:/\b(underground|undercommon|caves)\b/i,
    hunter:/\b(wolves|wolf|hunter|hunt monsters)\b/i,farmer:/\b(farm|sheep|shepherd)\b/i};
  const text=facts.filter(f=>['idea','work','goal','reason'].includes(f.field)&&f.use!=='Keep offstage').map(f=>f.meaning).join(' ');
  if(/\b(no|never|not|don’t|avoid)\b/i.test(text))return [];
  return connections.filter(c=>eligible(c.region,p)&&cues[c.id].test(text));
}
