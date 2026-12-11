// Deterministic provider fixture for UI wiring tests. Excluded from every package.
export function installUIProviderFixture(Provider) {
 let rounds=0;
 const message=text=>({id:'ui-fixture-response',text,toolCalls:[],output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]});
 Provider.prototype.respond=async function({instructions}) {
  if(instructions.includes('You are the narrator'))return message('TEST FIXTURE: You catch your breath. Second Wind has been used. What do you do next?');
  if(rounds++===0){
   const calls=[{id:'use',namespace:'game',name:'perform_action',arguments:{operationId:'use',actionId:'second-wind',targetId:null,itemId:null,spellId:null,attackId:null,locationId:null,skillId:null,dc:null,basis:'Explicit player input uses Second Wind.'}},
   {id:'finish',namespace:'game',name:'finish_turn',arguments:{pendingDecision:'What do you do next?',changed:true}}];
   return {id:'ui-fixture-tools',text:'',toolCalls:calls,output:calls.map(c=>({type:'function_call',call_id:c.id,namespace:c.namespace,name:c.name,arguments:JSON.stringify(c.arguments)}))};
  }
  return message('TEST FIXTURE: Adjudication completed.');
 };
}
