// Synthetic state for the Windows review. Inputs and outcomes stay in disposable profiles.
import {randomUUID} from 'node:crypto';
import {executeDMAdjudication} from '../../src/dm-adjudication.mjs';
import {startLocalEncounter} from '../../src/local-combat.mjs';
import {materializeRegional} from '../../src/regional-creatures.mjs';

export const decline='No, I decline the red barge escort. Please do not ask me again.';
export const refusal={kind:'quest',id:'escort',status:'declined',expectedStatus:'offered'};
export async function makeExercise(game,battle=false){
  const {store}=game;
  const {id}=game.createCampaign({name:battle?'Battle map review':'Red barge review',starterId:'fighter',characterName:'Tarin',delegateDice:true});
  const state=store.load(id),pc=state.character;
  const requestId=randomUUID(),input=battle?'Begin the isolated encounter and roll initiative.':'I ask who needs an escort.';
  const request=store.beginRequest(id,{requestId,input,expectedRevision:0,command:{kind:'chat',conversationVersion:1}});
  const ctx={id,state,base:structuredClone(state),request,content:game.contentFor(state),openDM:true,modern:true,
    evidence:{operations:[],outcomes:[],sources:[],rolls:[]}};
  if(battle){
    const regional={roster:{mechanicsPending:true,roster:[{ref:'Brown Bear|MM',cr:'1',count:1}]}};
    materializeRegional(state,{id:'training',days:[{}],incident:{regional}});
    const bear=state.world.actors.at(-1);bear.visible=true;
    state.known.actors.push({id:bear.id,name:bear.name,certainty:'observed'});
    await startLocalEncounter(game,ctx,{operationId:'initiative',encounterId:'test-bear',name:'Battle map review',
      triggerKind:'npc',triggerActorId:bear.id,participants:[{actorId:pc.id,side:'ally',x:2,y:2},{actorId:bear.id,side:'hostile',x:3,y:2}],
      gridWidth:6,gridHeight:6,feetPerCell:5,blockedCells:[],difficultCells:[],cover:[],basis:'The bear is visible on the practice board and begins the encounter.',sourceRefs:[]});
    // Explicit post-initiative test position, no die result is replaced.
    state.combat.index=state.combat.order.findIndex(x=>x.id===pc.id);
    state.combat.budgets[pc.id].bonus=0;
    pc.hp.current=Math.min(pc.hp.max,19);
    state.pendingDecision='Which action will you take?';
  }else{
    const terms='Watch the red cargo barge on its next crossing. No payment or deadline.';
    for(const event of [
      {kind:'actor',id:'warden',name:'Port warden',locationId:state.scene.locationId||state.scene.id,description:'A worker at the landing.',localFiction:true,visible:true},
      {kind:'dialogue',speakerId:'warden',statement:terms,audienceIds:[pc.id]},
      {kind:'quest',id:'escort',title:'Barge escort',description:terms,terms,offererId:'warden',status:'offered'}]){
      await executeDMAdjudication(game,ctx,'record_fiction',{operationId:randomUUID(),eventJson:JSON.stringify(event),basis:'Disclosed terms of the synthetic offer.',sourceRefs:[]});
    }
    state.pendingDecision='Do you want to escort the red barge?';
  }
  state.revision++;
  store.commit(id,{requestId,expectedRevision:0,state,evidence:ctx.evidence,assistant:state.pendingDecision});
  return id;
}
