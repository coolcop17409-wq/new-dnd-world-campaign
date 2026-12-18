// Test-only provider. Never included in the packaged application.
import assert from 'node:assert/strict';
import {fixtureAuthority,fixtureCall,fixtureTools,fixturePacket,fixtureStream,assertFixtureResults} from './open-dm-fixture-helpers.mjs';
export function installHomebrewUIFixture(Provider) {
  Provider.prototype.respond=async function(options) {
    const authority=fixtureAuthority(options,input=>/^I roll a .+ check\.$/.test(input));
    if(authority)return authority;
    const packet=fixturePacket(options.input);
    if(options.input.some(row=>row.type==='function_call_output')) {
      assertFixtureResults(options.input);
      return fixtureStream('TEST FIXTURE: The skill check and actual die face were recorded. What do you do next?',options.onDelta);
    }
    const input=options.input.at(-1).content;
    const skill=packet.current.character.skills.find(row=>input===`I roll a ${row.name} check.`);
    assert.ok(skill&&!skill.proficient,'The synthetic fixture only handles its explicit nonproficient skill action.');
    return fixtureTools([
      fixtureCall('resolve_action',{operationId:'skill-check',commandJson:JSON.stringify({kind:'action',actionId:'check',skillId:skill.id}),dc:15,basis:'Isolated synthetic UI fixture: a fixed DC15 nonproficient skill task.'},'skill-check'),
      fixtureCall('finish_turn',{pendingDecision:'What do you do next?',changed:true},'finish')
    ]);
  };
}
