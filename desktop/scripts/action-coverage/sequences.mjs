import {arena,service,hero,report} from './arena.mjs';
import {rows} from './fixtures.mjs';
import {consumeBudget} from '../../src/combat-integrity.mjs';
import {movementCost,rollTotal,freshBudget} from '../../src/mechanics-v5.mjs';
import {enemy,team} from './scene.mjs';
import {startLocalEncounter} from '../../src/local-combat.mjs';
import assert from 'node:assert/strict';

const run=report('sequences'),grid=rows('Level grid');
for(let i=0;i<1000;i++){
 const [key,c,l]=grid[i%grid.length],seed=370000+i;
 await run.test(key+'.seed'+seed,()=>{
  let x=seed;
  const pick=n=>((x=Math.imul(x,1664525)+1013904223>>>0)>>>8)%n;
  const ctx=arena(hero(c,l)),s=ctx.state,a=s.character,t=s.world.actors[0],budget=s.combat.budgets;
  const start=structuredClone(a.inventory),n=20+pick(81);
  const record=[];
  for(let j=0;j<n;j++){
   const k=pick(9);record.push(k);
   try{
    if(k<=2){
     const id=pick(3)===0?t.id:a.id,kind=['action','bonus','reaction'][k],b=budget[id],prior=structuredClone(b);
     const ok=b[kind]>0&&(id===a.id||k===2);
     if(ok){consumeBudget(s,id,kind);assert.equal(b[kind],prior[kind]-1)}
     else{assert.throws(()=>consumeBudget(s,id,kind));assert.deepEqual(b,prior)}
    }else if(k===3){
     budget[a.id]=freshBudget(a.speed);budget[t.id]=freshBudget(t.speed);s.combat.round++;
    }else if(k===4){
     const face=1+pick(20),other=1+pick(20),adv=pick(2)===0;
     assert.equal(rollTotal([face,other],20,adv?'advantage':'disadvantage',a.initiative),(adv?Math.max(face,other):Math.min(face,other))+a.initiative);
    }else if(k===5){
     const difficult=!!pick(2),crawl=!!pick(2),feet=pick(12)*5;
     assert.equal(movementCost({feet,difficult,crawl}),feet*(1+Number(crawl)+Number(difficult)));
    }else if(k===6){
     const pool=a.resources[pick(a.resources.length||1)];
     if(pool){
      const n=pool.current;
      if(n>0){service.spend(a,pool.id,1,s);assert.equal(pool.current,n-1)}
      else{assert.throws(()=>service.spend(a,pool.id,1,s));assert.equal(pool.current,0)}
     }
    }else if(k===7){
     const hp=a.hp.current,temp=a.hp.temp=pick(5),amount=pick(6);
     if(hp>amount){service.damage(ctx,'injury'+j,a,amount,'force');assert.equal(a.hp.current,hp-Math.max(0,amount-temp))}
    }else{
     s.combat.pendingReaction={targetId:t.id};
     assert.throws(()=>consumeBudget(s,a.id,'action'));assert.throws(()=>consumeBudget(s,a.id,'reaction',{resolvingReaction:true}));s.combat.pendingReaction=null;
    }
    assert.deepEqual(s.clock,ctx.base.clock);assert.ok(a.resources.every(r=>r.current>=0&&r.current<=r.max));
    assert.deepEqual(a.inventory,start);
   }catch(e){throw Error('Seed '+seed+' first failing prefix '+record.join('')+' '+e.message)}
  }
  return {operations:n,seed};
 });
}
const mixed=[
 ['Goblin','Wolf'],['Animated Armor','Mimic'],['Harpy'],['Bandit Captain','Scout','Scout'],
 ['Skeleton','Zombie','Gelatinous Cube'],['Giant Spider','Giant Spider','Giant Spider'],['Mage','Flesh Golem'],['Adult Red Dragon','Aboleth','Guard']
];
const scenario=async(names,num,regional)=>{
 const actors=names.map((m,i)=>enemy(m,'yard',i));
 const h=hero('fighter',8),ctx=arena(h,actors),s=ctx.state;
 s.combat=null;s.world.encounters=[];s.scene.approximate=true;
 s.party=team(h,num,'yard');s.known.actors.push(...s.party.map(x=>({id:x.id,name:x.name})));
 const ids=actors.map(x=>x.id);
 if(regional)s.world.journey={incident:{severity:1,regional:{requiresRoster:true,binding:{status:'ready',actorIds:ids},roster:{mechanicsPending:false}}}};
 const participants=[h,...actors,...s.party].map((p,i)=>({actorId:p.id,side:ids.includes(p.id)?'hostile':'ally',x:i%7,y:Math.floor(i/7)}));
 ctx.base=structuredClone(s);ctx.openDMOperationId='begin';
 const t=performance.now();
 const begin=()=>startLocalEncounter(service,ctx,{operationId:'begin',encounterId:'sample',name:'Synthetic rescue',triggerKind:'npc',triggerActorId:ids[0],participants,gridWidth:10,gridHeight:8,feetPerCell:5,blockedCells:[],difficultCells:[],cover:[],basis:'A visible opponent initiates combat on a clear square.',sourceRefs:[]});
 if(!regional&&participants.length>9){await assert.rejects(begin,/tactical limit/);assert.equal(ctx.evidence.rolls.length,0);return {refusal:true}}
 await begin();
 assert.equal(s.combat.order.length,participants.length);assert.equal(new Set(s.combat.order.map(x=>x.id)).size,participants.length);
 assert.deepEqual(s.combat.hostileIds.sort(),ids.sort());
 for(const {actorId}of participants)assert.equal(s.combat.budgets[actorId].reaction,1);
 return {actors:participants.length,ms:performance.now()-t,rolls:ctx.evidence.rolls.length};
};
for(const [i,list] of mixed.entries())await run.test('mixed.'+i,()=>scenario(list,i%3,false));
for(const n of [1,3,6,12,24])for(const allies of [0,1,2])for(const reg of [true,false])await run.test('encounter.'+[n,allies,reg].join('.'),()=>scenario(Array(n).fill('Goblin'),allies,reg));
run.finish();console.log('Operations',run.cases.reduce((n,x)=>n+(x.operations||0),0));
