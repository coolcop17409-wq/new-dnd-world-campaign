// Adapt desktop-shaped evidence to the same pure factory used by the pinned writer.
// Never import the hosted writer, its transport, or an instance configuration.
import createMechanics,{mechanicsBlob} from './compiled/mechanics.mjs';
export {mechanicsBlob};
export const mechanicsFor=(parameters={},characters={},catalogue=null)=>
  createMechanics({edition:'2014',parameters,characters,catalogue});
export const {movementCost,check,attack,d20,resourceDelta,adjustDamage,damageRoll,
  turnBudget,spendBudget,nextTurn,initiative,actionSurge}=mechanicsFor();

export function freshBudget(speed){
  const {action,bonus,reaction,movement}=turnBudget(speed);
  return {action,bonus,reaction,movement,bonusSpell:false,actionSpellLevel:0};
}
export function rollTotal(faces,sides,mode,modifier) {
  const d20Roll=sides===20&&(mode!=='normal'||faces.length===1);
  return (d20Roll?d20(faces,mode):faces.reduce((sum,n)=>sum+n,0))+modifier;
}
