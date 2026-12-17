// Private map annotations live with display preferences, never in turn evidence.
export function saveMapNote(store,id,note){
  const state=store.load(id),prefs=store.preferences(id);
  const {mapId,x,y,text,remove}=note;
  if(!mapId||mapId!==state.scene?.mapId||typeof mapId!=='string'||mapId.length>180||
    mapId.startsWith('atlas-')||![x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))
    throw Error('Reopen this battle map and choose a point on it.');
  const all=Array.isArray(prefs.battleNotes)?prefs.battleNotes:[];
  const next=all.filter(n=>n.mapId!==mapId||n.x!==x||n.y!==y);
  if(remove!==true){
    if(typeof text!=='string'||!text.trim()||text.length>160||text.includes('\0'))throw Error('Enter a map note of up to 160 characters.');
    if(next.filter(n=>n.mapId===mapId).length>=24)throw Error('Remove a note before adding another on this map.');
    next.push({mapId,x,y,text:text.trim()});
  }
  return store.savePreferences(id,{...prefs,battleNotes:next});
}
