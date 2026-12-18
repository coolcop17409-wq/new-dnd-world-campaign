import {storageIndex,limitOf} from "../storage.mjs";
// Derived, player-visible references only. No commands are submitted from the sheet.
export type Row = Record<string, any>;
export function list(value:any): Row[] {
  if (Array.isArray(value)) return value.filter(x=>x && typeof x==="object");
  return value && typeof value==="object" ? Object.entries(value).map(([id,v])=>
    v && typeof v==="object" ? {id,...v} : {id,name:id,value:v}) : [];
}
const compare=new Intl.Collator("en",{sensitivity:"base",numeric:true}).compare;
export const title=(s:any)=>String(s||"").replace(/[-_]/g," ").replace(/\b\w/g,x=>x.toUpperCase());
export const match=(q:string,...values:any[])=>values.join(" ").toLowerCase().includes(q.trim().toLowerCase());
export const signed=(v:any)=>typeof v==="number"?(v>=0?"+":"")+v:"—";
export function amount(value:any):string {
  if (value==null) return "";
  if (typeof value!=="object") return String(value);
  const bonus=value.modifier??value.bonus;
  return value.count && value.sides ? value.count+"d"+value.sides+(bonus?signed(bonus):"") : String(bonus??value.name??"");
}
export function groups(rows:Row[],key:(r:Row)=>string,order:string[]=[]){
  const buckets=new Map<string,Row[]>();
  for(const row of rows){
    const name=key(row);
    if(!buckets.has(name))buckets.set(name,[]);
    buckets.get(name)!.push(row);
  }
  const rank=(key:string)=>order.includes(key)?order.indexOf(key):order.length;
  return [...buckets].sort(([a],[b])=>rank(a)-rank(b)||compare(a,b))
    .map(([name,entries])=>({name,entries:entries.sort((a,b)=>compare(a.name,b.name))}));
}
export function spellLevel(s:Row){
  const n=Number(s.level);
  return s.level!=null&&String(s.level).trim()&&Number.isInteger(n)&&n>=0&&n<=9?n:-1;
}
export const levelName=(level:number)=>level===0?"Cantrips":level<0?"Level unrecorded":level+(["th","st","nd","rd"][level]||"th")+" level";
export const slotLevel=(r:Row)=>Number(r.slotLevel??/^spellSlots?(\d+)$/i.exec(r.id)?.[1]??(/slot/i.test(r.name)?r.level:0))||0;
export function spellGroups(c:Row){
  const levels=new Set(list(c.spells).map(spellLevel));
  for(const pool of list(c.resources))if(slotLevel(pool)>0)levels.add(slotLevel(pool));
  return [...levels].sort((a,b)=>(a<0?99:a)-(b<0?99:b)).map(level=>({
    level,name:levelName(level),entries:list(c.spells).filter(s=>spellLevel(s)===level).sort((a,b)=>compare(a.name,b.name)),
    pools:list(c.resources).filter(r=>slotLevel(r)>0&&slotLevel(r)===level)
  }));
}
export function custodyNotice(item:Row){
  if(item.custodyUncertain)return "Check custody";
  if(item.transferable!==false)return "";
  if(item.sharedPairId && item.sharedPairId===item.resourceId && item.localQuantity===1 &&
      item.quantity===1 && item.custody==="carried"){
    const other=item.sharedPairId==="sending-v-tamsin"?"Tamsin":item.sharedPairId==="sending-v-meret"?"Meret":null;
    if(other && item.sourceCustody==="one V, one "+other+", shared pair")
      return "V carries one stone. "+other+" holds its match. They share one charge.";
  }
  return "Transfer unavailable";
}

export function inventoryGroups(c:Row){
  const {goods,bags,parent,weight,children}=storageIndex(c);
  const result:{key:string;name:string;entries:Row[];weight:number|null;capacity:number|null;inside:string}[]=[];
  const label=(id:string)=>bags.get(id)?.name||title(id);
  const add=(key:string,name:string,entries:Row[],bag?:Row)=>{
    const outer=bag&&parent(bag);
    result.push({key,name,entries:[...entries].sort((a,b)=>Number(!!b.equipped)-Number(!!a.equipped)||compare(a.name,b.name)),
      weight:weight(entries,!!bag),capacity:limitOf(bag),inside:outer?label(outer):""});
  };
  const uncontained=goods.filter(i=>!parent(i));
  const gear=(i:Row)=>i.equipped||bags.has(i.id)||i.kind==="weapon"||i.kind==="armor"||i.weaponCategory||i.armorCategory;
  const equipment=uncontained.filter(gear);
  if(equipment.length)add("@equipped","Equipment",equipment);
  const assigned=[...bags].sort(([a],[b])=>compare(label(a),label(b)));
  const serial=new Map<string,number>();
  for(const [key,bag] of assigned){
    const base=label(key),n=(serial.get(base)||0)+1;
    serial.set(base,n);
    let name=["Equipment","Other possessions","All","Attuned","In Actions"].includes(base)?base+" (storage)":base;
    if(n>1)name+=" · "+n;
    add("bag:"+key,name,children.get(key)||[],bag);
  }
  const loose=uncontained.filter(i=>!gear(i));
  if(loose.length)add("@loose","Other possessions",loose);
  return result;
}
export function featureGroups(c:Row,catalog:Row={}){
  const classes=list(c.classes);
  const bg=list(catalog.backgrounds).find(b=>b.id===c.backgroundId);
  const feats=list(catalog.feats);
  function origin(f:Row) {
    const o=f.origin||{},id=String(f.id||""),cls=f.classId||o.classId,sub=f.subclassId||o.subclassId;
    const owner=classes.find(r=>sub?r.subclassId===sub:r.id===cls);
    if(f.featId||o.kind==="feat")return "Feats";
    if(sub){
      const name=owner?.subclassName||list(catalog.subclasses).find(s=>s.id===sub)?.name||title(sub);
      return [owner?.name||title(cls),name].filter(Boolean).join(" · ");
    }
    if(cls)return owner?.name||title(cls);
    if(o.kind==="species"||f.speciesId||id.startsWith("species-"))return (c.ancestry||"Species")+" traits";
    if(o.kind==="background"||f.backgroundId||list(bg?.features).some(x=>x.id===id))return "Background · "+(c.background||bg?.name||"Other");
    if(o.kind==="item"||f.itemId)return "Equipment";
    if(o.kind==="homebrew")return "Homebrew";
    if(feats.some(x=>id===x.id||id.startsWith(x.id+"-")||list(x.features).some(y=>y.id===id)))return "Feats";
    // Older preset and imported sheets predate origin metadata.
    if(["second-wind","action-surge","dueling"].includes(id))return "Fighter";
    if(id==="improved-critical"&&c.class==="Fighter")return "Fighter · Champion";
    if(["arcane-recovery","ritual-casting"].includes(id)&&c.class==="Wizard")return "Wizard";
    if(["sculpt-spells","evocation-savant"].includes(id))return "Wizard · School of Evocation";
    if(id==="source-sneak-attack")return "Rogue";
    return f.sourceName||o.name||f.source?.name||(typeof f.source==="string"?f.source:"Other features");
  }
  const features=list(c.features);
  for(const [key,kind] of [["traits","species"],["feats","feat"]]){
    for(const row of list(c[key]))if(!features.some(x=>(x.id&&x.id===row.id)||x.name===row.name))features.push({...row,origin:{kind}});
  }
  // Never mutate the owner's array when adding separately stored traits.
  return groups(features,origin,classes.flatMap(r=>[r.name,r.name+" · "+r.subclassName]));
}
export type Selection={items:string[];spells:string[]};
export function selection(value:any):Selection{
  const ids=(v:any)=>Array.isArray(v)?[...new Set<string>(v.filter(x=>typeof x==="string"))]:[];
  return {items:ids(value?.items),spells:ids(value?.spells)};
}
export function timing(raw:any){
  const s=String(raw??"").toLowerCase();
  if(/\bbonus\b/.test(s))return "Bonus actions";
  if(/\breaction\b/.test(s))return "Reactions";
  if(/\baction\b/.test(s))return "Actions";
  return "Other";
}
// The 2014 creator stores some granted features as references without an
// activation field. These labels only apply to features already on the sheet.
const activeTiming=new Map<string,string>();
for(const [timing,names] of [
  ["Action",["Lay on Hands","Divine Sense","Turn Undead","Wild Shape","Stillness of Mind","Empty Body","Countercharm","Wholeness of Body","Breath Weapon","Fey Presence","Divine Intervention","Primeval Awareness","Hide in Plain Sight","Cleansing Touch"]],
  ["Bonus action",["Rage","Bardic Inspiration","Cunning Action","Second Wind","Flurry of Blows","Patient Defense","Step of the Wind","Font of Magic: Flexible Casting","Fast Hands","Healing Light","Fighting Spirit","Shadow Step","Manifest Echo","Nimble Escape","Hidden Step","Fey Step","Relentless Hex"]],
  ["Reaction",["Uncanny Dodge","Deflect Missiles","Slow Fall","Cutting Words","Warding Flare","Bend Luck","Protection","Sentinel at Death’s Door","Misty Escape"]],
  ["Special",["Action Surge","Divine Smite","Sneak Attack","Stunning Strike","Reckless Attack","Channel Divinity","Metamagic","Martial Arts","Combat Inspiration"]]
] as const)for(const name of names)activeTiming.set(name.toLowerCase(),timing);
const core=[
  ["Attack","Make a qualifying attack against a target in reach or range."],
  ["Dash","Gain extra movement equal to your current speed for this turn."],
  ["Disengage","Your movement does not provoke opportunity attacks for the rest of this turn."],
  ["Dodge","Until your next turn, visible attackers have disadvantage and you have advantage on Dexterity saves. Ends if incapacitated or your speed drops to zero."],
  ["Grapple","Replace an attack to attempt to grab a creature within reach."],
  ["Help","Assist an eligible ability check or distract a nearby enemy for an ally’s attack."],
  ["Hide","Attempt to become hidden when circumstances permit."],
  ["Improvise","Describe an action outside the usual options. The DM determines what is possible and whether a roll is needed."],
  ["Use an Object","Use an object that requires an action, or interact with a second object on your turn."],
  ["Ready","Specify a perceivable trigger and a response. Responding uses your reaction."],
  ["Search","Look for something in the scene."],
  ["Shove","Replace an attack to try to push a creature away or knock it prone."],
  ["Unarmed strike","Make an unarmed attack within reach."],
  ["Opportunity attack","Use your reaction when a visible hostile creature leaves your reach and provokes.","Reaction"]
];
export function actionGroups(view:Row){
  const c=view.character,selected=selection(view.preferences?.actionList),items=list(c.inventory),attacks=list(c.attacks);
  const result:Row[]=[],linked=new Set<string>();
  function add(row:Row,from:string){
    const name=String(row.name||"").trim();
    if(!name||/\brest\b/i.test(row.actionType||"")||/^(short|long|overnight) rest$/i.test(name))return;
    if(!from&&result.some(x=>!x.from&&x.name.toLowerCase()===name.toLowerCase()))return;
    result.push({...row,name,from,bucket:timing(row.actionType)});
  }
  function itemAction(item:Row,action:Row,attack?:Row){
    linked.add(item.id);
    if(!selected.items.includes(item.id))return;
    const blocked=item.custodyUncertain||item.quantity===0||attack&&item.equipped===false;
    add({...item,...action,...attack,actionType:attack?.actionType||action.actionType||item.actionType||(attack?"Action":"Unspecified"),
      ...(blocked?{status:"Check requirements",reason:attack&&item.equipped===false?"Not equipped.": "Check quantity and custody in Inventory."}:{})},"Item · "+item.name);
  }
  for(const a of list(view.actions)){
    const cmd=a.command||{},id=cmd.actionId||a.id;
    if(["travel","mechanism","revival-attempt","end-turn","death-save","decline-reaction","cast","equip","transfer"].includes(id)||/rest$/.test(id)||cmd.spellId||a.spellId)continue;
    const attack=attacks.find(x=>x.id===cmd.attackId);
    const itemId=cmd.itemId||a.itemId||attack?.itemId||(!attack?.unarmed&&items.find(i=>i.id===attack?.id)?.id);
    const item=items.find(i=>i.id===itemId);
    if(item){itemAction(item,a,attack);continue;}
    if(itemId||id==="use-item"||cmd.attackId&&!attack)continue;
    if(["second-wind","action-surge","escape-grapple","stand-up","move","attack"].includes(id)||cmd.featureId||a.featureId)
      add({...a,...attack},"");
  }
  for(const item of items){
    if(linked.has(item.id)||!selected.items.includes(item.id))continue;
    const matches=attacks.filter(a=>!a.unarmed&&(a.itemId||a.id)===item.id);
    if(matches.length)for(const a of matches)itemAction(item,{},a);
    else if(list(item.actions).length)for(const action of list(item.actions))itemAction(item,action);
    else itemAction(item,{status:"Reference"});
  }
  for(const spell of list(c.spells)){
    if(!selected.spells.includes(spell.id))continue;
    const card=list(view.actions).find(a=>(a.command?.spellId||a.spellId)===spell.id);
    add({...spell,...card,actionType:spell.castingTime||spell.actionType||card?.actionType},"Spell · "+levelName(spellLevel(spell)));
  }
  for(const f of list(c.features)){
    if(f.itemId||f.spellId||["item","spell"].includes(f.origin?.kind))continue;
    const actionType=f.actionType||activeTiming.get(String(f.name).toLowerCase());
    if(timing(actionType)!=="Other"||["free","special"].includes(String(actionType).toLowerCase()))add({...f,actionType},"");
  }
  for(const [name,description,actionType="Action"] of core){
    const standard=actionType==="Action"&&name!=="Unarmed strike";
    add({name,description,actionType,standard,status:"Reference"},"");
  }
  return groups(result,r=>r.bucket,["Actions","Bonus actions","Reactions","Other"]);
}


export function actionSections(entries:Row[]){
  const order=["Actions in combat","Attacks","Class & character","Items","Spells"];
  return groups(entries,a=>a.standard?order[0]:
    a.from?.startsWith("Spell ·")?order[4]:
    a.command?.attackId||a.unarmed||a.name==="Unarmed strike"||a.attackBonus!=null&&a.from?.startsWith("Item ·")?order[1]:
    a.from?.startsWith("Item ·")?order[3]:order[2],order);
}
