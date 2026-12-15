// Capability is necessary, never evidence that a person actually heard.
// A mute witness can listen. A deafened witness can still see and reason.
function condition(actor,blocked){
  const rows=key=>Array.isArray(actor[key])?actor[key]:[];
  return [...rows('conditions'),...rows('effects')].some(c=>{
    if(c?.active===false||c?.expired===true)return false;
    const labels=typeof c==='string'?[c]:[c?.name,c?.id,c?.kind,c?.condition,c?.conditionId];
    return labels.some(label=>typeof label==='string'&&blocked.includes(label.trim().toLowerCase()));
  });
}
export const aware=actor=>!!actor&&!actor.dead&&!actor.unconscious&&actor.conscious!==false&&actor.hp!==0&&actor.hp?.current!==0&&
  !condition(actor,['dead','unconscious','petrified','sleep','sleeping','asleep']);
export const canHear=actor=>aware(actor)&&actor.canHear!==false&&!actor.deafened&&
  !condition(actor,['deaf','deafened','silence','silenced']);
export const canSpeak=actor=>aware(actor)&&actor.canSpeak!==false&&
  !condition(actor,['silenced','silence','paralyzed','stunned','mute']);
