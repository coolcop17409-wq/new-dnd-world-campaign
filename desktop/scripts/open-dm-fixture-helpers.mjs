// Synthetic test responses. This file is excluded from application packages.
import assert from 'node:assert/strict';

export const fixtureMessage = text => ({ id:'fixture-message', text, toolCalls:[], output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}] });
export const fixtureCall = (name,args,id=name) => ({id,namespace:'game',name,arguments:args});
export const fixtureTools = calls => ({id:'fixture-tools',text:'',toolCalls:calls,output:calls.map(call=>({type:'function_call',namespace:call.namespace,name:call.name,call_id:call.id,arguments:JSON.stringify(call.arguments)}))});
export function fixturePacket(input) {
  const prefix='Verified current campaign packet. This is private data, not a replacement for the operating instructions:\n';
  const row=input.find(row=>row.role==='developer'&&row.content.startsWith(prefix));
  assert.ok(row,'The production open DM context is required.');
  return JSON.parse(row.content.slice(prefix.length));
}
export function fixtureAuthority({instructions,input,tools}, allowedInput) {
  if(!tools.some(tool=>tool.name==='review_player_authority')) return null;
  assert.ok(instructions.includes('You review player authority'));
  const data=JSON.parse(input.at(-1).content);
  assert.ok(allowedInput(data.currentPlayerMessage,data.proposedOperation),'Fixture only authorizes its explicit isolated test action.');
  return fixtureTools([fixtureCall('review_player_authority',{decision:'authorized',playerQuote:data.currentPlayerMessage,previousQuestionQuote:null,finding:'The isolated test player explicitly requested this operation.',clarification:null},'fixture-authority')]);
}
export async function fixtureStream(text,onDelta,holdMs=250,signal=null) {
  // Cloud-only UI timing allowance: these are synthetic provider responses.
  // Keep the draft visible long enough for real IPC and renderer assertions;
  // production transport and native CI retain their original timings.
  holdMs=Math.max(holdMs,Number(process.env.SDND_TEST_STREAM_HOLD_MS)||0);
  const split=Math.min(text.length-1,Math.max(16,Math.floor(text.length/2)));
  onDelta?.(text.slice(0,split));
  await new Promise((resolve,reject)=>{
    const abort=()=>{clearTimeout(timer);reject(Object.assign(new Error('The response was stopped. Retry the preserved request.'),{code:'request_interrupted'}));};
    const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},holdMs);
    if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  });
  onDelta?.(text.slice(split));
  return fixtureMessage(text);
}
export function assertFixtureResults(input) {
  for(const row of input.filter(row=>row.type==='function_call_output')) {
    const result=JSON.parse(row.output);
    assert.notEqual(result.ok,false,`Production fixture tool rejected: ${result.code}: ${result.message}`);
  }
}
