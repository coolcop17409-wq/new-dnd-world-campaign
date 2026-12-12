// Test-only provider. Never included in the packaged application.
import assert from 'node:assert/strict';
import {fixtureAuthority,fixtureCall,fixtureTools,fixturePacket,fixtureStream,assertFixtureResults} from './open-dm-fixture-helpers.mjs';
export function installHomebrewUIFixture(Provider) {
  Provider.prototype.respond=async function(options) {
    const authority=fixtureAuthority(options,input=>/^I use Figure It Out on .+, spending 2 Martial Points\.$/.test(input));
    if(authority)return authority;
    const packet=fixturePacket(options.input);
    if(options.input.some(row=>row.type==='function_call_output')) {
      assertFixtureResults(options.input);
      return fixtureStream('TEST FIXTURE: The declared Martial Points and actual die face were recorded. What do you do next?',options.onDelta);
    }
    const input=options.input.at(-1).content;
    const skill=packet.current.character.skills.find(row=>input===`I use Figure It Out on ${row.name}, spending 2 Martial Points.`);
    assert.ok(skill&&!skill.proficient,'The synthetic fixture only handles its explicit nonproficient skill action.');
    return fixtureTools([
      fixtureCall('resolve_action',{operationId:'martial-use',commandJson:JSON.stringify({kind:'action',actionId:'martial-exploit',skillId:skill.id,options:{exploitId:'figure-it-out',points:2}}),dc:15,basis:'Isolated synthetic UI fixture: a fixed DC15 nonproficient skill task.'},'martial-use'),
      fixtureCall('finish_turn',{pendingDecision:'What do you do next?',changed:true},'finish')
    ]);
  };
}
