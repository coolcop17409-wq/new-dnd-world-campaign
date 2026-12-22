import {moutherTerrain} from './mouther-turn.mjs';
import {guarding,auraDamage} from './combat-magic.mjs';
import {conditionName,incapacitated,consumeBudget,requireBudget} from './combat-integrity.mjs';
import {mechanismHazardDue} from './mechanism.mjs';
const need=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{code:'UNSUPPORTED_ACTION'});};
const gap=(a,b,scale)=>Math.max(Math.abs(a.x-b.x)*scale,Math.abs(a.y-b.y)*scale,Math.abs((a.z||0)-(b.z||0)));
const same=(a,b)=>a.x===b.x&&a.y===b.y;
const blocked=(scene,p)=>scene.blockedCells?.some(q=>same(q,p))||
  scene.solidAreas?.some(q=>p.x>=q.x&&p.x<=q.x+q.width&&p.y>=q.y&&p.y<=q.y+q.height);

// The tactical menu and per-square validation use the same bounds. Never
// export map notes as player-facing evidence, or apply this to another map.
const silk={left:920,right:1080,top:440,bottom:520};
const crossing=map=>map.id==='silareth-final-approach';
export function walkingGuide(map){
  if(map.approximate!==false||!(map.gridSize>0))return '';
  const feet=map.gridSize*(map.coordinateScale||map.feetPerCell);
  if(!(feet>0&&Number.isFinite(feet)))return '';
  const info=' Each straight or diagonal step costs '+feet+' feet before difficult terrain.';
  if(!crossing(map))return info;
  return info+' Silk occupies x='+silk.left+'..'+silk.right+' AND y='+silk.top+'..'+silk.bottom+
    ' inclusive. For non-spiders keep every waypoint and intervening square outside that rectangle. The first clear grid row above the silk is y='+
    (silk.top-map.gridSize)+'. Still check occupants and reach. Use the listed route information without a separate map read unless another fact is missing.';
}

// Weighted search never rolls or commits a movement. Recheck the winning
// polyline through the same edge validator as a DM-specified route.
export function findRoute(start,goal,step,budget,edge){
  const key=p=>p.x+','+p.y;
  const frontier=[{p:start,spent:0,via:[]}],best=new Map([[key(start),0]]);
  for(let n=0;n<4096&&frontier.length;n++){
    frontier.sort((a,b)=>b.spent-a.spent||b.via.length-a.via.length);
    const node=frontier.pop();
    if(best.get(key(node.p))!==node.spent)continue;
    if(goal(node.p))return node.via;
    if(node.spent>=budget)continue;
    for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,-1],[1,-1],[-1,1]]){
      const q={x:node.p.x+dx*step,y:node.p.y+dy*step};
      if(best.get(key(q))<=node.spent)continue;
      let spent;
      try{spent=node.spent+edge(node.p,q,dx,dy);}
      catch(e){if(e.code==='UNSUPPORTED_ACTION')continue;throw e;}
      if(spent>budget||spent>= (best.get(key(q))??Infinity))continue;
      const via=node.via.slice();
      if(dx===node.dx&&dy===node.dy)via.pop();
      via.push(q);
      if(via.length>8)continue;
      best.set(key(q),spent);frontier.push({p:q,spent,via,dx,dy});
    }
  }
  return null;
}

export function walkNPC(service,ctx,args,h){
  const s=ctx.state,c=s.combat,map=s.scene,{actorId,targetId,action,operationId,basis}=args;
  const actor=h.actorById(s,actorId),budget=c.budgets[actorId];
  const mode=ctx.tactics&&/^(fly|swim|climb):/.exec(action)?.[1];
  const match=/^walk:([0-9,; -]+)(?:>([a-z0-9:+-]+))?$/.exec(mode?'walk:'+action.slice(mode.length+1):action);
  const auto=ctx.tactics&&/^(?:approach|chase):([1-9][0-9]{0,2})>([a-z0-9:+-]+)$/.exec(action);
  need((auto||match)&&actor&&budget&&actorId!==s.character.id&&actor.hp?.current>0&&!actor.defeated&&
    !incapacitated(actor)&&h.knownActor(s,actorId)&&actor.visible!==false&&
    !actor.conditions.some(x=>['restrained','grappled','prone','frightened','blinded','petrified'].includes(conditionName(x)))&&
    !actor.grappledBy&&!actor.mounted&&!actor.effects?.some(e=>/grapple|speed|slow|mounted/i.test(e.name||e.id)),
    'Check the walker, restraint, movement effects or special movement first.');
  let next=(auto||match)[2];
  need(next?!/^(walk|approach|chase|fly|climb|swim):/.test(next)&&(auto||next!=='attack'&&next!=='multiattack'):targetId==null,
    'Specify one local action after the walk or use a null target for movement alone.');
  const start=service.position(s,actorId),step=map.gridSize,scale=map.coordinateScale||map.feetPerCell;
  let moveAction=ctx.tactics&&['dash','disengage'].includes(next);
  if(moveAction)requireBudget(s,actorId,'action');
  const descent=ctx.tacticalVersion>=6&&crossing(map)&&auto&&start.z===10&&start.x===1080&&start.y===600&&
    h.spider(s,actor)&&actor.features?.some(f=>f.name==='Spider Climb')&&parseInt(actor.speeds?.climb,10)>=10&&
    (actor.position?.z??10)===10?10:0;
  const height=descent?0:start.z||0;
  const speed=mode?parseInt(actor.speeds?.[mode],10):actor.speed;
  if(mode)need(Number.isInteger(speed)&&speed>0&&budget.movement===actor.speed&&
     (mode==='fly'?height>0&&map.id!=='silareth-final-approach':map[mode+'Cells']?.some(q=>same(q,start))),
     'Check the movement speed, terrain, height and any earlier movement first.');
  let available=(mode?speed:budget.movement)+(moveAction&&next==='dash'?speed:0);
  need(map.approximate===false&&step>0&&scale>0&&Number.isFinite(scale*step)&&
    start.visible!==false&&(mode==='fly'?height===(actor.position?.z??height):!!descent||!(start.z||actor.position?.z))&&(!actor.position||same(start,actor.position))&&
    !mechanismHazardDue(s)&&!map.hazards?.length&&!c.hazards?.length,
    'Use a verified ground map and resolve any special movement or hazards first.');
  let via=auto?[]:match[1].split(';').map(pair=>{
    const coords=pair.trim().split(',').map(v=>v.trim());
    need(coords.length===2&&coords.every(v=>/^-?\d+$/.test(v)),'Use x,y map coordinates separated by semicolons.');
    return {x:Number(coords[0]),y:Number(coords[1])};
  });
  need(via.length<=8,'Use at most eight waypoints.');
  let p={x:start.x,y:start.y,...(height?{z:height}:{})},cost=0;
  const others=c.order.filter(row=>row.id!==actorId).map(row=>[h.actorById(s,row.id),map.markers.find(m=>m.id===row.id)])
    .filter(([a])=>!a?.defeated&&!a?.dead&&a?.hp?.current!==0);
  const ground=moutherTerrain(ctx,s);
  function edge(p,q,x,y){
      need(q.x>=0&&q.y>=0&&q.x<map.gridWidth&&q.y<map.gridHeight,'Stay on the verified map.');
      if(mode==='swim'||mode==='climb')need(map[mode+'Cells']?.some(cell=>same(cell,q)),'Stay on the verified surface.');
      if(!mode&&ctx.tactics)need(!map.swimCells?.some(cell=>same(cell,q))&&!map.climbCells?.some(cell=>same(cell,q)),'Confirm this special movement first.');
      need(!blocked(map,q)&&(!x||!y||!blocked(map,{x:p.x,y:q.y})&&!blocked(map,{x:q.x,y:p.y}))&&
        service.clearLine(s,p,q,ctx),'Blocked terrain requires a different route.');
      if(crossing(map)&&!h.spider(s,actor)){
        need(step===40&&scale===0.125&&!(q.x>=silk.left&&q.x<=silk.right&&q.y>=silk.top&&q.y<=silk.bottom),
          'Check the silk crossing before moving into the webbed trail.');
      }
      for(const [other,marker] of others){
        need(other&&marker&&marker.visible!==false&&h.knownActor(s,other.id)&&!(same(q,marker)&&(marker.z||0)===height),
          'Verify occupancy and the intervening route.');
        if(moveAction&&next==='disengage')continue;
        if(!h.opposedActors(s,actorId,other.id)||incapacitated(other)||c.budgets[other.id]?.reaction===0)continue;
        const reach=Math.max(5,...(other.attacks||[]).filter(a=>!a.ranged).map(a=>a.reach||5));
        need(!(gap(marker,p,scale)<=reach&&gap(marker,q,scale)>reach),'Resolve a possible opportunity attack first.');
      }
      return step*scale*(mode!=='fly'&&(ground(q)||map.difficultCells?.some(cell=>same(cell,q)))?2:1);
  }
  if(auto){
    const target=h.actorById(s,targetId),reach=Number(auto[1]);
    need(target?.hp?.current>0&&target.visible!==false&&h.knownActor(s,targetId),'Choose a visible destination.');
    const targetPos=service.position(s,targetId);
    need(targetPos.visible!==false,'Confirm the target position.');
    const goal=point=>gap(point,targetPos,scale)<=reach&&service.clearLine(s,point,targetPos,ctx);
    if(descent){
      need(!blocked(map,p)&&others.every(([a,m])=>a&&m&&m.visible!==false&&h.knownActor(s,a.id)&&
        !same(p,m)&&(!h.opposedActors(s,actorId,a.id)||gap(m,p,scale)>=gap(m,start,scale)||gap(m,p,scale)>=5)),
        'Verify a clear descent without leaving any enemy reach.');
      cost=descent;
    }
    if(!descent&&goal(p))return service.npcTurn(ctx,{...args,action:next});
    via=cost<=available&&findRoute(p,goal,step,available-cost,edge);
    if(!via&&action.startsWith('chase:')){
      requireBudget(s,actorId,'action');
      moveAction=true;next='dash';available+=speed;
      via=cost<=available&&findRoute(p,goal,step,available-cost,edge);
    }
    need(via,'No checked route within movement. Reconsider tactics without spending movement.');
  }
  let enters=false;
  for(const dest of via){
    const x=(dest.x-p.x)/step,y=(dest.y-p.y)/step,n=Math.max(Math.abs(x),Math.abs(y));
    need(Number.isInteger(x)&&Number.isInteger(y)&&n>=1&&n<=100&&(!x||!y||Math.abs(x)===Math.abs(y))&&
      dest.x>=0&&dest.y>=0&&dest.x<map.gridWidth&&dest.y<map.gridHeight,
      'Use an on-grid, straight or diagonal segment per waypoint.');
    for(let i=0;i<n;i++){
      const q={x:p.x+Math.sign(x)*step,y:p.y+Math.sign(y)*step,...(height?{z:height}:{})};
      cost+=edge(p,q,x,y);
      if(ctx.tactics){
        const inside=guarding(s,actor,q),before=guarding(s,actor,p);
        if(before.length)need(cost<=budget.movement-Math.ceil(actor.speed/2),'Half speed inside the aura. Choose another route.');
        if(inside.some(e=>!before.includes(e))){
          need(same(q,via.at(-1))&&dest===via.at(-1),'Stop at the first aura entry and resolve damage.');
          enters=true;
        }
      }
      need(cost<=available,'The remaining movement cannot cover this route.');
      p=q;
    }
  }
  const before={x:start.x,y:start.y},old=actor.position,remaining=budget.movement;
  if(descent){before.z=descent;p.z=0;}
  const movement={actorId,from:before,via,position:{...p},feet:cost,remaining:remaining-cost};
  if(descent)movement.climbed=descent;
  if(mode||moveAction)Object.assign(movement,{mode:mode||'walk',remaining:available-cost});
  actor.position={...p};Object.assign(start,p);budget.movement=available-cost;
  if(moveAction)consumeBudget(s,actorId,'action');
  try{
    if(enters){
      auraDamage(service,ctx,actor,p);
      if(!actor.hp.current){service.nextTurn(s,ctx);service.maybeEndCombat(s,ctx);}
      ctx.evidence.outcomes.push({action:'walk',operationId,basis,...movement});
      return {action:'walk',movement,stopForDecision:true,actorId,interruptedBefore:next||null};
    }
    if(moveAction){
      const r={action:next,movement,actorId,basis};
      ctx.evidence.outcomes.push(structuredClone(r));
      service.nextTurn(s,ctx);
      return {...r,nextActorId:c.order[c.index]?.id};
    }
    const outcome=next?service.npcTurn(ctx,{...args,action:next}):{actorId,action:'walk',nextActorId:actorId,continueTurn:true};
    ctx.evidence.outcomes.push({action:'walk',operationId,basis,...movement});
    return {...outcome,movement};
  }catch(error){
    actor.position=old;Object.assign(start,before);budget.movement=remaining;if(moveAction)budget.action++;throw error;
  }
}
