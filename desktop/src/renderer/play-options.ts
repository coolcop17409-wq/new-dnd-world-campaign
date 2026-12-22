type Row=Record<string,any>;
const list=(items:any):Row[]=>Array.isArray(items)?items:[];
export function journalGroups(quests:Row[]){
  const buckets=["Open commitments","Offers to decide","Waiting or deferred","History","Recorded without a clear outcome"]
    .map(title=>({title,items:[] as Row[]}));
  for(const quest of quests){
    const s=String(quest.status).toLowerCase();
    const group=["accepted","active","in-progress"].includes(s)?0:s==="offered"?1:
      ["deferred","waiting","on-hold"].includes(s)?2:
      ["closed","resolved","completed","failed","declined","abandoned","expired"].includes(s)?3:4;
    buckets[group].items.push(quest);
  }
  return buckets.filter(group=>group.items.length);
}
export function lastChange(view:Row){
  const last=list(view.transcript).findLast(m=>m.role==="assistant"&&m.sheetChanges?.length);
  const change=last?.sheetChanges.at(-1);
  if(change)return [change.name,change.before,"→",change.after].filter(v=>v!=null).join(" ");
  return "";
}
export function combatOptions(view:Row){
  const c=view.combat,b=c?.playerBudget||{},hero=view.character?.id;
  const turn=c?.currentActorId===hero;
  const markers=list(view.scene?.markers);
  const targets=markers.filter(m=>m.id!==hero&&m.visible!==false&&m.name&&
    list(c?.order).some(a=>a.id===m.id)).map((m):Row=>({...m,ambiguous:markers.some(other=>other.name===m.name&&other.id!==m.id)}));
  const actions=list(view.actions).filter(a=>{
    if(a.status==="Unavailable"||!a.command)return false;
    if(c?.pendingReaction)return a.id==="decline-reaction"||(c.pendingReaction.kind==="absorb-elements"?
      a.id.startsWith("cast-absorb-elements-"):a.id==="cast-shield");
    if(!turn||a.id==="cast-shield"||a.id==="decline-reaction"||a.id.startsWith("cast-absorb-elements"))return false;
    if(a.actionType==="Movement"&&(b.movement===0||b.movement<parseInt(a.cost,10)))return false;
    if(/^bonus/i.test(a.actionType)&&b.bonus===0)return false;
    if(/^action$|^1 action$/i.test(a.actionType)&&b.action===0&&!(a.command.actionId==="attack"&&b.attacksRemaining>0))return false;
    return a.command.kind==="action";
  });
  return {turn,b,targets,actions};
}
export const sideInvitations=["I look for a friendly game at a tavern.","I look for a craftsperson who might welcome help.","I look for a local trail worth exploring."];
export const playPrompts={
  Exploration:["What can I see from here without moving?","Which routes do I already know about?"],
  Conversation:["Who is here and able to speak?","What have my companions already told me about this place?"],
  Investigation:["Which details did I witness myself, and which are hearsay?","What could I examine from here?"],
  Downtime:["Where could I spend a quiet evening with a companion?","Could I fish, make something or join a local game here?","Are there festivals, competitions or interesting shops nearby?"],
  Estates:["What changed at my properties since my last report?","What can staff handle, and which decisions need me?"]
};
export function draftAction(action:Row,target?:Row){
  const id=action.command?.actionId;
  if(id==="dodge")return "I take the Dodge action.";
  if(id==="end-turn")return "I end my turn.";
  if(id==="decline-reaction")return action.name==="Decline Absorb Elements"?"I decline Absorb Elements.":"I decline Shield.";
  if(id==="move")return "I move one square toward ";
  const verb=id==="cast"?"cast":"use";
  return "I "+verb+" "+action.name+(target?" on "+target.name+(target.ambiguous?" at ("+target.x+", "+target.y+")":""):id==="attack"?" on ":"");
}
