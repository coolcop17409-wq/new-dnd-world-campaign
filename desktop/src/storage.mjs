// Only recorded custody is shown. Legacy starter packs name their backpack "pack"
// and even mark the pack itself as inside it. Resolve that alias without writing a save.
export function storageIndex(character) {
  const rows = value => Array.isArray(value) ? value.filter(Boolean) :
    Object.entries(value || {}).map(([id,v]) => typeof v==='object'?{id,...v}:{id,name:v});
  const goods = rows(character.inventory).filter(i=>i.quantity!==0);
  const refs = new Map(rows(character.containers).map(i=>[i.id,i]));
  const bags = new Map(refs);
  for(const item of goods) {
    if(item.id && (refs.has(item.id)||item.isContainer||item.capacityLb!=null||item.capacityWeight!=null||
      /^(container|mount)$/i.test(item.kind)||/\b(backpack|sack|pouch|chest|satchel|saddlebags?|bag|quiver|case|barrel|basket|cart|wagon|riding horse)\b/i.test(item.name)))
      bags.set(item.id,{...refs.get(item.id),...item});
  }
  const pack=bags.get('backpack');
  const legacy=!!pack&&!bags.has('pack')&&goods.some(i=>i.container==='pack');
  const parent=i=>{
    if(i.equipped)return null;
    const raw=i.containerId??i.container??i.storageId??i.storage;
    const id=raw?.id??raw?.name??raw;
    if(!id||typeof id!=='string'||id===i.id)return null;
    if(legacy&&id==='pack')return i.id===pack.id?null:pack.id;
    return id;
  };
  // Preserve arbitrary referenced containers, even when they have no current catalogue entry.
  for(const i of goods) {
    const key=parent(i);
    if(!key||bags.has(key))continue;
    const record=goods.find(g=>g.id===key);
    bags.set(key,record||{id:key,name:i.container?.name||i.storage?.name,referenceOnly:true});
  }
  const children=new Map();
  for(const item of goods){
    const key=parent(item);
    if(!children.has(key))children.set(key,[]);
    children.get(key).push(item);
  }
  function weight(items,nested=true,seen=new Set()){
    let total=0;
    for(const i of items){
      if(!Number.isFinite(i.weight)||i.weight<0||i.quantity===null||!Number.isInteger(i.quantity??1)||seen.has(i))return null;
      seen.add(i);
      total+=i.weight*(i.quantity??1);
      const contents=children.get(i.id);
      if(nested&&contents&&i.id){
        const inner=weight(contents,true,seen);
        if(inner==null)return null;
        total+=inner;
      }
    }
    return Math.round(total*1e6)/1e6;
  }
  return {goods,bags,parent,weight,children};
}
export function limitOf(row){
  const n=row?.capacityLb??row?.capacityWeight??row?.capacity?.weight??row?.weightCapacity;
  return Number.isFinite(n)&&n>=0?n:null;
}
export function clearStorage(item){
  for(const k of ['container','containerId','storage','storageId'])delete item[k];
  return item;
}
