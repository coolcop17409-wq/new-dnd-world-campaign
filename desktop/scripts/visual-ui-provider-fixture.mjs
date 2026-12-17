// Synthetic protocol fixture. Approved image bytes still pass through the real
// repository, local store, IPC and protected image protocol.
import assert from 'node:assert/strict';
import { fixtureCall, fixtureTools, fixtureStream, fixturePacket, assertFixtureResults } from './open-dm-fixture-helpers.mjs';

export const VISUAL_FIXTURE = {
  input: 'OOC: Show me the approved city map of Orsaven.',
  answer: 'TEST FIXTURE: Here is the approved Orsaven map. Viewing it does not move your character or add discoveries.',
  missingInput: 'OOC: Show me my character’s approved portrait.',
  missingAnswer: 'TEST FIXTURE: The requested portrait is unavailable. Your campaign remains at the same pause.',
};
export function installVisualUIFixture(Provider) {
  Provider.prototype.respond = async function(options) {
    const { input, onDelta, signal } = options;
    const packet=fixturePacket(input);
    const last = input.filter(row => row.role === 'user').at(-1)?.content;
    assert.ok([VISUAL_FIXTURE.input,VISUAL_FIXTURE.missingInput].includes(last),'Only explicit image-reference fixture requests are supported.');
    if(input.some(row => row.type === 'function_call_output')) {
      assertFixtureResults(input);
      return fixtureStream(last === VISUAL_FIXTURE.input ? VISUAL_FIXTURE.answer : VISUAL_FIXTURE.missingAnswer,onDelta,300,signal);
    }
    const missing = last === VISUAL_FIXTURE.missingInput;
    return fixtureTools([
      missing ? fixtureCall('visual_unavailable',{subjects:[{kind:'person',id:packet.current.character.id,label:packet.current.character.name}],reason:'This isolated test has no approved portrait for that character.'},'fixture-visual-missing') :
        fixtureCall('show_visual',{assetId:'atlas:city:orsaven',subjects:[{kind:'reference',id:'atlas:city:orsaven',label:'Orsaven'}],caption:'Approved city map of Orsaven.'},'fixture-show-orsaven'),
      fixtureCall('finish_turn',{changed:false,pendingDecision:'Continue from the same campaign pause.'},'fixture-visual-finish'),
    ]);
  };
}
