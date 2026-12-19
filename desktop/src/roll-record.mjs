// Only data explicitly marked public may reach the chat renderer. Private
// schemes, raw call arguments, actor identities and source notes stay local.
import { rollTotal } from './mechanics-v5.mjs';

const validInt = Number.isSafeInteger;
const label = roll => {
  const value = roll.originalPurpose || roll.purpose;
  if (typeof value!=='string' || /^(?:purpose|roll)-[0-9a-f]{32}$/i.test(value)) return 'Roll';
  return value.slice(0,240).replace(/^check-/, 'Check · ').replace(/[-_]/g,' ').trim() || 'Roll';
};

export function publicRollRecord(rolls,outcomes) {
  if (!Array.isArray(rolls)) return [];
  const visible = [];
  for (const roll of rolls) {
    if (roll?.visibility !== 'public' || roll.privateToDM === true ||
        [roll.purpose,roll.originalPurpose].some(s=>typeof s==='string'&&s.startsWith('scheme-'))) continue;
    const {sides,count,modifier,faces,total,dc,mode='normal',source} = roll;
    if (!['node_crypto_randomInt','player_reported'].includes(source) ||
        ![sides,count,modifier,total].every(validInt) || sides<2 || sides>1000 ||
        count<1 || count>20 || !Array.isArray(faces) || faces.length!==count ||
        faces.some(n=>!validInt(n)||n<1||n>sides) || (dc!=null&&!validInt(dc)) ||
        !(mode==='normal'||(['advantage','disadvantage'].includes(mode)&&sides===20&&count===2)) ||
        rollTotal(faces,sides,mode,modifier)!==total) continue;
    const matches=o=>o?.privateToDM!==true&&o?.visibility!=='dm'&&o?.attack?.id===roll.id&&typeof o.hit==='boolean';
    let attack;
    if(Array.isArray(outcomes)&&roll.id)for(const row of outcomes){
      if(!row||row.privateToDM===true||row.visibility==='dm')continue;
      attack=matches(row)?row:Array.isArray(row.strikes)&&row.strikes.find(matches);
      if(attack)break;
    }
    const result = attack ? attack.hit ? (attack.critical ? 'Critical hit' : 'Hit') : 'Miss'
      : typeof roll.success==='boolean' ? (roll.success?'Success':'Failure') : null;
    visible.push({purpose:label(roll),count,sides,modifier,mode,faces:[...faces],total,dc:dc??null,result,source});
  }
  return visible;
}

// Only player-facing statistics from the two verified character snapshots.
// Do not retain raw actor data, roll arguments, prose or private effects.
export function playerSheetChanges(before,after) {
  const changes=[];
  if (!before || !after || before.id!==after.id) return changes;
  function change(name,prior,next) {
    if (name && next!=null && next!==prior) changes.push({name,before:prior,after:next});
  }
  const amount=value=>validInt(value)?String(value):null;
  const pool=row=>validInt(row?.current)&&validInt(row?.max)?row.current+'/'+row.max:null;
  change('Level',amount(before.level),amount(after.level));
  change('HP',pool(before.hp),pool(after.hp));
  change('Temporary HP',amount(before.hp?.temp??0),amount(after.hp?.temp??0));
  const resources=new Map((before.resources||[]).map(item=>[item.id,item]));
  for(const item of after.resources||[]) {
    if(item?.privateToDM===true || item?.visibility==='dm')continue;
    const name=typeof item?.name==='string'&&item.name.trim()?item.name.slice(0,100):'Resource';
    change(name,pool(resources.get(item.id)),pool(item));
  }
  const priorSpells=new Set((before.spells||[]).map(item=>item?.id));
  for(const spell of after.spells||[]) {
    if(spell?.id && !priorSpells.has(spell.id) && !spell.privateToDM && spell.visibility!=='dm' &&
        typeof spell.name==='string' && spell.name.trim()) change('Added spell',null,spell.name.slice(0,100));
  }
  return changes;
}

export function publicSheetRecord(changes) {
  const label=value=>typeof value==='string' && value.length>0 && value.length<=100;
  return Array.isArray(changes)?changes.flatMap(item=>
    label(item?.name) && (item.before===null || label(item.before)) && label(item.after)
      ? [{name:item.name,before:item.before,after:item.after}] : []):[];
}
