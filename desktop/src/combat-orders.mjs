import {walkingGuide} from './npc-walk.mjs';
// Each order expands into ordinary, independently receipted operations. The
// player step is limited to end-turn and still requires the authority review.
export const ordersTool={
  name:'combat_orders',type:'function',strict:true,
  description:'Preferred in combat. Submit one group of independent tactics in initiative order. Every action resolves separately. Stop before a decision that depends on a roll. No player movement or resource choices.',
  parameters:{type:'object',additionalProperties:false,required:['operationId','basis','endTurn','orders'],properties:{
    operationId:{type:'string',maxLength:95,minLength:1},
    basis:{type:'string',maxLength:1500,minLength:1,description:'Tactical reasons for these choices and explicit authority for ending the player turn if applicable.'},
    endTurn:{type:'boolean',description:'True ONLY for an explicitly requested end of the active player turn. No other player action.'},
    orders:{type:'array',minItems:1,maxItems:8,items:{type:'object',additionalProperties:false,
      required:['actorId','targetId','action','via'],properties:{
        actorId:{type:'string',minLength:1,maxLength:120},targetId:{type:['string','null'],maxLength:120},
        action:{type:'string',minLength:1,maxLength:115,description:'A listed npc_turn action, or walk for movement alone.'},
        via:{type:['string','null'],maxLength:160,description:'Null for no movement. Otherwise give exact ground waypoint map coordinates before acting, e.g. 240,320;280,320. Only clear paths.'}
      }}}
  }}
};

export function orderSteps(parent,prefix){
  const {basis,operationId,endTurn,orders}=parent.arguments;
  const steps=[];
  function add(name,args){
    const n=steps.length;
    steps.push({id:'orders-'+prefix+'-'+n,namespace:'game',name,arguments:{operationId:operationId+'-'+n,basis,...args}});
  }
  if(endTurn)add('resolve_action',{commandJson:JSON.stringify({kind:'action',actionId:'end-turn'}),dc:null});
  for(const {actorId,targetId,action,via} of orders)
    add('npc_turn',{actorId,targetId,action:via?'walk:'+via+(action==='walk'?'':'>'+action):action});
  return steps;
}
export function orderGuide(s,version=4){
  const c=s.combat;
  if(!c)return '';
  const order=c.order.slice(c.index).concat(c.order.slice(0,c.index)).map(x=>x.id);
  const cells=order.map(id=>s.scene.markers.find(m=>m.id===id&&m.visible!==false)).filter(m=>m&&
    (m.id===s.character.id||s.party.some(a=>a.id===m.id)||s.known.actors.some(a=>a.id===m.id)))
    .map(m=>[m.id,m.x,m.y,m.z??0]);
  return '\nCOMBAT. Prefer combat_orders over separate npc_turn calls. If the player explicitly ends their turn, set endTurn true AND include independent enemy tactics in that same call. Otherwise use false. Choose all tactics yourself. You may specify independent orders across a round boundary in this tool only. Reassess after a changed situation. Do not assume any outcome. The app stops at an interruption, target defeat, reaction or player turn. Submit the next necessary group only after seeing the actual result. Never repeat completed actions. The via field walks on a clear ground path before an attack, including entering reach. Use straight or diagonal segments in exact x,y map units. No silk, obstacles, leaving threat range, hidden terrain or special movement. Use null to stay still. Step '+s.scene.gridSize+' map units. Visible positions [id,x,y,height in feet] from active actor forward '+JSON.stringify(cells)+
    (version>=4?walkingGuide(s.scene)+' The listed companion Rage and walking orders are fully local. For any unlisted variation use full adjudication.':'')+
    '. When done call finish_turn once WITH narration, a short lived account of what changed, damage and next choice. The app shows the exact public rolls separately. No arithmetic tables or unneeded lookups. Do not finish until the actual player decision.';
}

const core=new Set(['combat_orders','npc_turn','resolve_action','finish_turn','more_tools','campaign_record_read',
  'campaign_source_read','campaign_source_search','reference_2014','search_visuals','show_visual','visual_unavailable']);
export const combatMenu=tools=>tools.filter(t=>core.has(t.name));

export function conciseGuide(s){
  const weapons=s.character.attacks.filter(a=>a.ranged&&Number.isFinite(a.range?.normal??a.range))
    .map(a=>[a.name,a.range?.normal??a.range,a.range?.long??a.longRange??a.range?.normal??a.range]).slice(0,16);
  return '\nCurrent player attack ranges [name, normal feet, maximum feet] '+JSON.stringify(weapons)+
    '. Keep the fight in two or three calls when tactics permit. First combine the authorized end-turn and ALL independent enemy orders. Then combine allied orders where the second is independent. A lethal hit stops the group. The engine checks each action. Choose short IDs and give one brief tactical reason for the group. No generic checks or separate reads for a verified local action. A disallowed route or new danger requires a fresh decision. Use more_tools before full adjudication, special effects, detailed reads or any action outside the local list. The full rules and tools remain available. Final reply in finish_turn.narration, about 70 words, one concrete moment then consequences and the next real choice. Never spend a player resource without their authorization.';
}
