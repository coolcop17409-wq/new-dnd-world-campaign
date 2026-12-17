// Deterministic provider fixture for UI wiring tests. Excluded from every package.
import {fixtureAuthority,fixtureCall,fixtureTools,fixturePacket,fixtureStream,assertFixtureResults} from './open-dm-fixture-helpers.mjs';
export function installUIProviderFixture(Provider) {
 let activeStream=null,streamAttempts=0;
 const cancel=Provider.prototype.cancel;
 Provider.prototype.cancel=function(){activeStream?.abort();return cancel.call(this);};
 Provider.prototype.respond=async function(options) {
  const authority=fixtureAuthority(options,input=>input==='I use Second Wind'); if(authority)return authority;
  fixturePacket(options.input);
  if(!options.input.some(row=>row.type==='function_call_output')) return fixtureTools([
   fixtureCall('resolve_action',{operationId:'use',commandJson:JSON.stringify({kind:'action',actionId:'second-wind'}),dc:null,basis:'Explicit player input uses Second Wind.'},'use'),
   fixtureCall('record_fiction',{operationId:'quay-message',eventJson:JSON.stringify({kind:'dialogue',speakerId:'tammel-vane',audienceIds:['quay-guard'],statement:'The brass latch needs replacing.'}),basis:'A quiet exchange between two NPCs present at the quay.',sourceRefs:[]},'quay-message'),
   fixtureCall('finish_turn',{pendingDecision:'What do you do next?',changed:true},'finish')]);
  assertFixtureResults(options.input);
  activeStream=new AbortController();
  // Leave the first draft open for the Stop click, including on busy CI hosts.
  try{return await fixtureStream('TEST FIXTURE: You catch your breath. Second Wind has been used. What do you do next?',options.onDelta,streamAttempts++===0?60000:500,activeStream.signal);}
  finally{activeStream=null;}
 };
}
