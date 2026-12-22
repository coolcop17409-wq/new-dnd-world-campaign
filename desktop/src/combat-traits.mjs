import {aware} from './knowledge-boundaries.mjs';
import {conditionName,incapacitated} from './combat-integrity.mjs';
import {monster2014} from './srd-2014.mjs';

const distance=(s,a,b)=>{
 const p=s.scene.markers?.find(m=>m.id===a.id),q=s.scene.markers?.find(m=>m.id===b.id);
 const scale=s.scene.coordinateScale||s.scene.feetPerCell;
 if(!p||!q||!scale||s.scene.approximate!==false)return Infinity;
 return Math.max(Math.abs(q.x-p.x)*scale,Math.abs(q.y-p.y)*scale,Math.abs((p.z||0)-(q.z||0)));
};

// The local 2014 compiler stores base saves without the situational aura.
// Restrict this adjustment to local saving throw calculators, never a
// hand-specified DM modifier, an imported sheet or a former replay.
export function protectionBonus(ctx,actor){
 const s=ctx?.state,c=s?.combat;
 if(!ctx?.turnTraits||!c||s.sourceImport||!actor||!c.order.some(x=>x.id===actor.id))return 0;
 const party=[s.character,...s.party];
 if(!party.some(x=>x.id===actor.id)||c.hostileIds?.includes(actor.id))return 0;
 let best=0;
 for(const ally of party){
  if(!(ally.classLevels?.paladin>=6)||!ally.features?.some(f=>f.id==='aura-of-protection-phb')||
    !Number.isInteger(ally.abilities?.cha)||!aware(ally)||!c.order.some(x=>x.id===ally.id)||c.hostileIds?.includes(ally.id))continue;
  if(ally.id===actor.id||distance(s,actor,ally)<=(ally.classLevels.paladin>=18?30:10))
   best=Math.max(best,1,Math.floor((ally.abilities.cha-10)/2));
 }
 return best;
}

const lacksSight=a=>!aware(a)||a.visible===false||a.canSee===false||a.conditions?.some(x=>['blinded','invisible'].includes(conditionName(x)));
// A rejected draft must not hide the actual choice the DM just returned.
// Present only the pinned risks, never infer a gaze or apply a saving throw.
export function pendingGazeText(service,ctx){
 const q=ctx.replyDecision||'',a=ctx.state.character;
 if(!ctx.creatureStrikes||!ctx.finished||ctx.changed||ctx.performed||ctx.evidence.rolls.length||
    !/\bavert\b[^?]{0,60}\bor\b[^?]{0,60}\b(?:face|meet|look)\b[^?]{0,60}\bgaze\b[^?]{0,24}\?\s*$/i.test(q)||
    !/\bbasilisk\b/i.test(q)||/\b(?:already|withholds?|declined|instead|not|cannot)\b/i.test(q)||
    a.surprised||a.conditions?.some(x=>conditionName(x)==='surprised'))return;
 const rule=gazeReminder(service,ctx);
 if(!rule.includes('DC 12 Constitution')||!rule.includes('end of its next turn'))return;
 return 'The basilisk tries to catch your eye. **Do you avert your eyes or face its gaze?**\n\n'+
  'Averting your eyes avoids the save. You cannot see the basilisk until the start of your next turn unless you look back, which triggers the save immediately.\n\n'+
  'If you face the gaze, you must make a DC 12 Constitution save. If you fail, you become restrained as you start turning to stone. Repeat the save at the end of your next turn. If you succeed, the effect ends. If you fail again, you turn to stone.';
}
// A basilisk can withhold its gaze. Tell the DM when to make that
// tactical decision. Never assume the player looks or averts their eyes.
export function gazeReminder(service,ctx){
 const s=ctx.state,c=s.combat,a=s.character;
 if(!ctx.turnTraits||ctx.ooc||!c||s.sourceImport||c.order[c.index]?.id!==a.id||lacksSight(a)||c.pendingReaction)return '';
 const foe=s.world.actors.find(x=>x.regionalRef==='Basilisk|MM'&&!x.defeated&&!incapacitated(x)&&!lacksSight(x)&&
    c.order.some(o=>o.id===x.id)&&s.known.actors.some(k=>k.id===x.id)&&distance(s,a,x)<=30);
 if(!foe)return '';
 const ref=monster2014(foe.regionalRef,3),ability=ref?.row.special_abilities.find(f=>f.name==='Petrifying Gaze');
 const p=s.scene.markers.find(m=>m.id===a.id),q=s.scene.markers.find(m=>m.id===foe.id);
 if(!ability||!foe.sourceReferences?.some(r=>r.key===ref.reference.key&&r.sha256===ref.reference.sha256)||
   !foe.features?.some(f=>f.name===ability.name&&f.description===ability.desc)||
   p.visible===false||q.visible===false||!service.clearLine(s,p,q,ctx))return '';
 return 'Before any action including posture and Dodge, check whether this is the start of the player turn and mutual sight is possible. Never reapply a resolved gaze or infer a start from later movement. Decide independently whether this basilisk uses Petrifying Gaze. If it uses the gaze and the player can avert their eyes but has not chosen, stop before ANY player effects, attack or save. Use finish_turn to ask whether to avert their eyes or face the gaze, with the risks. Never assume a choice from a declared attack or Dodge. If the basilisk withholds its gaze, make that clear. Apply the following verified trait to the actual situation. '+ability.desc;
}
