import {arena,hero,service,report} from './arena.mjs';
import {rows,rules} from './fixtures.mjs';
import {enemy} from './scene.mjs';
import assert from 'node:assert/strict';

const run=report('creatures'),player=hero('Fighter',8);
const types='acid bludgeoning cold fire force lightning necrotic piercing poison psychic radiant slashing thunder'.split(' ');
const monsters=new Map(rules.monsters.rows.map(r=>[r.name,r]));
for(const [id,name,type,cr,depth] of rows('Bestiary'))await run.test(id,()=>{
 const row=monsters.get(name),b=enemy(name,'yard'),ctx=arena(player,[b]),a=ctx.state.character;
 assert.equal(b.type,type);assert.equal(b.hp.max,row.hit_points);
 assert.equal(b.ac,row.armor_class[0].value);assert.equal(b.initiative,Math.floor(row.dexterity/2)-5);
 assert.deepEqual(b.conditionImmunities,row.condition_immunities.map(x=>x.index));
 assert.deepEqual(b.speeds,row.speed);
 for(const {id,modifier} of b.saves){
  const ability=Object.keys(row).find(k=>k.startsWith(id)&&typeof row[k]==='number');
  assert.equal(modifier,row.proficiencies.find(x=>x.proficiency.index==='saving-throw-'+id)?.value??Math.floor(row[ability]/2)-5);
 }
 const moves=['special_abilities','actions','reactions','legendary_actions'].flatMap(k=>row[k]||[]);
 assert.deepEqual(b.features.map(f=>[f.name,f.description]),moves.map(m=>[m.name,m.desc]));
 assert.ok(b.features.every(f=>f.name&&f.description?.length));
 let conditional=0,ordinary=0;
 for(const kind of types){
  const victim=structuredClone(b);victim.hp.temp=2;
  const {damage_immunities:i,damage_resistances:r,damage_vulnerabilities:v}=row;
  const hurt=()=>service.damage(ctx,'damage',victim,7,kind);
  if([...i,...r,...v].some(x=>x!==kind&&x.includes(kind))){
   assert.throws(hurt,{code:'UNSUPPORTED_ACTION'});assert.equal(victim.hp.current,b.hp.max);conditional++;
   const includes=(list)=>list.some(x=>x.includes(kind)&&x.includes('from nonmagical weapons'));
   if(includes(i)||includes(r)){
    const hero=ctx.state.character;
    const weapon={piercing:'rapier',slashing:'longsword',bludgeoning:'mace'}[kind];
    const item={id:weapon+'-phb',catalogueId:weapon+'-phb',name:weapon[0].toUpperCase()+weapon.slice(1),quantity:1,equipped:true};
    const original=hero.inventory;hero.inventory=[item];
    const attack={id:item.id,itemId:item.id,ranged:false};
    const verified=service.ordinaryWeapon(ctx,hero,attack,kind);
    assert.equal(verified,true);
    const damage=service.damage(ctx,'mundane',victim,7,kind,false,verified);
    const expected=includes(i)?0:3;assert.equal(damage.damage,expected);
    assert.equal(victim.hp.current,Math.max(0,b.hp.max-Math.max(0,expected-2)));
    item.silvered=true;assert.equal(service.ordinaryWeapon(ctx,hero,attack,kind),false);
    hero.inventory=original;ordinary++;
   }
   continue;
  }
  const expected=(i.includes(kind)?0:r.includes(kind)?3:7)*(v.includes(kind)?2:1);
  const got=hurt();assert.equal(got.damage,expected);
  assert.equal(victim.hp.current,Math.max(0,b.hp.max-Math.max(0,expected-2)));assert.equal(victim.hp.temp,Math.max(0,2-expected));
 }
 for(const attack of b.attacks){
  const src=row.actions.find(m=>m.name===attack.name);
  assert.equal(attack.attackBonus,src.attack_bonus);
  assert.equal(attack.damage.dice,src.damage[0].damage_dice);
  assert.equal(attack.damage.type,src.damage[0].damage_type.index);
  const edge=attack.longRange||attack.range;
  ctx.state.scene.markers[1].x=2+edge/5;
  const strike=()=>service.attackRoll(ctx,'strike',b,a,attack);
  for(const face of [1,20]){
   ctx.face=face;a.hp.current=a.hp.max;a.conditions=[];
   const hit=strike();assert.equal(hit.hit,face===20);assert.equal(hit.critical,face===20);
   assert.equal(hit.total,face+src.attack_bonus);
   ctx.face=1;
   const result=service.applyAttack(ctx,'strike',hit);
   if(face===1)assert.equal(a.hp.current,a.hp.max);
   else{
    const [,n,,bonus]=attack.damage.dice.match(/^(\d+)d(\d+)([+-]\d+)?$/);
    assert.equal(result.damageRoll.total,Number(n)*2+Number(bonus||0));
    assert.equal(a.hp.current,Math.max(0,a.hp.max-result.damage));
   }
  }
  ctx.state.scene.markers[1].x++;
  assert.throws(strike,/beyond/);
 }
 if(b.multiattack)assert.ok(b.multiattack.every(k=>b.attacks.filter(x=>x.id===k).length===1));
 return {depth,moves:moves.length,attacks:b.attacks.length,conditional,ordinary,types:types.length};
});
for(const [id,cls,name] of rows('Class matchups'))await run.test(id,()=>{
 const ctx=arena(hero(cls,8),[enemy(name,'yard')]),a=ctx.state.character,b=ctx.state.world.actors[0];
 let pick=a.attacks.find(x=>x.id==='unarmed');
 const strike=()=>service.attackRoll(ctx,id,a,b,pick,{player:true});
 const reaction=['Black Pudding','Fire Elemental'].includes(name)&&a.spells.some(sp=>sp.id==='absorb-elements'&&sp.prepared!==false);
 if(reaction){
  const before=structuredClone(ctx.state);assert.throws(strike,/Absorb Elements/);
  assert.deepEqual(ctx.state,before);assert.equal(ctx.evidence.rolls.length,0);
  // Second fixture condition: a reaction has already been spent in this round.
  ctx.state.combat.budgets[a.id].reaction=0;
 }
 const guarded=[...b.resistances,...b.immunities].some(rule=>rule.includes('bludgeoning')&&rule!=='bludgeoning');
 if(guarded){
  // A source-free blow must stop. Check the real unarmed profile too,
  // then probe AC with an ordinary equipped weapon.
  const real=pick;
  pick={...pick,id:'unknown',unarmed:false,damage:'1d4',damageDice:undefined};
  assert.throws(strike,{code:'UNSUPPORTED_ACTION'});assert.equal(ctx.evidence.rolls.length,0);
  pick=real;
  const unarmed=strike();assert.equal(unarmed.spec.physicalSource,cls==='Monk'?'ki':true);
  const item={id:'mace-phb',catalogueId:'mace-phb',name:'Mace',quantity:1,equipped:true};
  a.inventory=[item];pick={id:item.id,itemId:item.id,range:5,reach:5,ranged:false,damage:'1d6',damageType:'B',attackBonus:1};
  a.attacks.push(pick);
 }
 const baseline=strike();assert.equal(baseline.ac,b.ac);
 ctx.state.scene.cover[b.id]=5;assert.equal(strike().ac,b.ac+5);
 ctx.face=1;assert.equal(strike().hit,false);
 ctx.face=20;assert.ok(strike().critical);
 ctx.state.scene.markers[1].x=4;assert.throws(strike,/beyond/);
 return {level:8,target:b.type,guarded,reaction};
});
run.finish();
console.log('Totals',Object.fromEntries(['moves','attacks','types','conditional','ordinary'].map(k=>[k,run.cases.reduce((n,x)=>n+(x[k]||0),0)])));
