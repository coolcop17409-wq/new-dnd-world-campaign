import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundledContent } from '../src/content.mjs';
import { applyAdventureEffect } from '../src/adventure-effects.mjs';
import { actorIsPresent, localObservation, resolveObservedActorReference, planActorInteraction } from '../src/local-interaction.mjs';
import { interpretPlayerIntent, bindIntentCandidate, resolveSemanticIntent, getIntentClarification, resolveIntentClarification } from '../src/player-intent.mjs';

function sceneFixture() {
  const content = loadBundledContent();
  const state = { character: { id: 'hero', name: 'Ari' }, party: [], combat: null,
    scene: structuredClone(content.startingScene),
    world: { actors: structuredClone(content.adventure.actors) },
    known: { actors: [], locations: structuredClone(content.atlas.locations) } };
  const nessa = state.world.actors.find(a => a.id === 'nessa-reed');
  return { state, content, nessa };
}
function observe(state, actor, extra = {}) {
  state.known.actors.push({ id: actor.id, name: actor.name, description: actor.publicDescription,
    observedLocationId: actor.locationId, publicReference: 'woman pinning a charcoal likeness', ...extra });
}

test('interaction target resolution uses public observations and refuses ambiguity or private identities', () => {
  const { state, nessa } = sceneFixture();
  assert.equal(resolveObservedActorReference(state, 'Nessa Reed'), null);
  observe(state, nessa);
  assert.equal(resolveObservedActorReference(state, 'the woman pinning a charcoal likeness'), nessa.id);
  assert.equal(resolveObservedActorReference(state, 'Nessa Reed'), nessa.id);
  assert.equal(resolveObservedActorReference(state, 'Iven Marr'), null);
  assert.equal(resolveObservedActorReference(state, 'her'), null);
  state.known.actors.push({ id: 'other-observed-person', name: 'Another woman', description: 'A woman with white glass dust on her sleeves.', publicReference: 'woman pinning a charcoal likeness' });
  assert.equal(resolveObservedActorReference(state, 'the woman pinning a charcoal likeness'), null);
  assert.equal(resolveObservedActorReference(state, 'woman'), null);
});

test('local approach reads an authored route without granting presence, contact or movement', () => {
  const { state, content, nessa } = sceneFixture();
  observe(state, nessa);
  state.scene.markers.push({ id: nessa.id, x: 520, y: 100, visible: true });
  assert.equal(actorIsPresent(state, nessa), false, 'A display marker cannot override the actual child-site location.');
  const before = JSON.stringify(state), beforeContent = JSON.stringify(content);
  const observed = localObservation(state, content, nessa), plan = planActorInteraction(state, content, nessa.id);
  assert.equal(observed.present, false);
  assert.equal(plan.route.id, 'quay-glazier'); assert.equal(plan.minutes, 5);
  assert.equal(plan.to, nessa.locationId);
  assert.equal(JSON.stringify(state), before); assert.equal(JSON.stringify(content), beforeContent);
});

test('old observations cannot follow a privately moved NPC or reveal the new location', () => {
  const { state, content, nessa } = sceneFixture();
  observe(state, nessa);
  const lastObserved = state.known.actors[0].observedLocationId;
  nessa.locationId = 'desktop.glasshouse.lens-chamber';
  const before = JSON.stringify(state);
  assert.throws(() => planActorInteraction(state, content, nessa.id), error => {
    assert.ok(!error.message.includes(nessa.locationId));
    assert.ok(!error.message.includes('Lens chamber'));
    return /whereabouts/.test(error.message);
  });
  assert.equal(state.known.actors[0].observedLocationId, lastObserved);
  assert.equal(JSON.stringify(state), before);
});

test('concealed actors cannot be contacted through an old public observation', () => {
  for (const flag of ['hidden', 'concealed']) for (const present of [false, true]) {
    const { state, content, nessa } = sceneFixture();
    observe(state, nessa);
    if (present) nessa.locationId = state.scene.id;
    nessa[flag] = true;
    const before = JSON.stringify(state);
    assert.throws(() => localObservation(state, content, nessa));
    assert.throws(() => planActorInteraction(state, content, nessa.id));
    assert.equal(JSON.stringify(state), before);
  }
});

test('combat, city-wide containment, obstructions and undisclosed sites do not authorize approach', () => {
  for (const change of [
    ({ state }) => { state.combat = { round: 1 }; },
    ({ content }) => { content.adventure.routes.find(r => r.id === 'quay-glazier').unobstructed = false; },
    ({ content }) => { content.adventure.routes.find(r => r.id === 'quay-glazier').requiresEncounterResolved = 'synthetic-guard'; },
    ({ content }) => { content.adventure.routes.find(r => r.id === 'quay-glazier').minutes = 600; },
    ({ state, nessa }) => { state.known.locations = state.known.locations.filter(l => l.id !== nessa.locationId); },
    ({ state, content, nessa }) => {
      const remote = content.atlas.locations.find(l => l.kind === 'district' && l.parentId === 'atlas.orsaven.2b74c018' && l.id !== state.scene.id);
      nessa.locationId = remote.id; state.known.actors[0].observedLocationId = remote.id;
      content.adventure.routes.push({ id: 'synthetic-city-route', from: state.scene.id, to: remote.id, minutes: 5, bidirectional: true, unobstructed: true });
    }
  ]) {
    const fixture = sceneFixture(); observe(fixture.state, fixture.nessa); change(fixture);
    const before = JSON.stringify(fixture.state);
    assert.throws(() => planActorInteraction(fixture.state, fixture.content, fixture.nessa.id));
    assert.equal(JSON.stringify(fixture.state), before);
  }
});

test('legacy known identities without observed whereabouts remain conservative', () => {
  const { state, content, nessa } = sceneFixture();
  state.known.actors.push({ id: nessa.id, name: nessa.name, description: nessa.publicDescription });
  assert.equal(resolveObservedActorReference(state, 'Nessa Reed'), nessa.id);
  assert.throws(() => planActorInteraction(state, content, nessa.id), /whereabouts/);
  assert.throws(() => planActorInteraction(state, content, 'iven-marr'), /observed/);
});

test('a publicly known companion can be addressed only when actually present', () => {
  const { state, content } = sceneFixture();
  const companion = { id: 'synthetic-companion', name: 'Companion', locationId: state.scene.id };
  state.party.push(companion);
  const before = JSON.stringify(state);
  assert.equal(planActorInteraction(state, content, companion.id).minutes, 0);
  assert.equal(JSON.stringify(state), before);
  companion.locationId = 'desktop.glasshouse.lens-chamber';
  state.scene.markers.push({ id: companion.id, x: 100, y: 100, visible: true });
  assert.throws(() => planActorInteraction(state, content, companion.id));
});

function intentFixture() {
  const content = loadBundledContent(), character = structuredClone(content.starters.find(s => s.id === 'wizard').character);
  character.name = 'Ari'; character.currency = { gp: 50, sp: 0, cp: 0 };
  const state = { revision: 0, character, party: [], rules: {}, scene: { markers: [] },
    known: { actors: [{ id: 'nessa-reed', name: 'Nessa Reed', publicReference: 'woman pinning a charcoal likeness' }, { id: 'tammel-vane', name: 'Tammel Vane' }], locations: [{ id: 'glazier', name: 'North Quay Glazier' }], quests: [] } };
  return { state, content };
}
function candidate(input, action, values) {
  return { disposition: 'action', action, bindings: Object.entries(values).map(([field, text]) => {
    const start = input.indexOf(text); assert.ok(start >= 0);
    return { field, start, end: start + text.length, text };
  }) };
}

test('semantic exact spans do not turn mentioned mechanics or offers into resource authority', () => {
  const { state, content } = intentFixture();
  for (const [input, action, bindings] of [
    ['I use the phrase Second Wind as a greeting.', 'second-wind', { verb: 'use' }],
    ['I cast a glance at Nessa Reed while describing Magic Missile.', 'cast', { verb: 'cast', target: 'Nessa Reed', spell: 'Magic Missile' }],
    ['I offer ten gold to Nessa Reed.', 'transfer', { verb: 'offer', quantity: 'ten', unit: 'gold', target: 'Nessa Reed' }],
    ['I draw a picture of my Dagger.', 'equip', { verb: 'draw', item: 'Dagger' }],
    ['I take the short rest rules as inspiration.', 'short-rest', { verb: 'take' }],
    ['I draw a picture of my Dagger.', 'equip', { verb: 'draw a picture of', item: 'Dagger' }],
    ['I use the words in my poem to invoke Second Wind.', 'second-wind', { verb: 'use the words in my poem to invoke' }],
    ['I cast a glance while describing Magic Missile at Nessa Reed.', 'cast', { verb: 'cast a glance while describing', spell: 'Magic Missile', target: 'Nessa Reed' }]
  ]) assert.equal(bindIntentCandidate(candidate(input, action, bindings), input, state, content).kind, 'chat', input);
});

test('semantic candidates cannot choose a branch or silently perform part of multiple actions', () => {
  const { state, content } = intentFixture();
  for (const [input, action, bindings] of [
    ['I use Second Wind, use Action Surge.', 'second-wind', { verb: 'use' }],
    ['I ask Nessa Reed or Tammel Vane about work.', 'approach-talk', { verb: 'ask', target: 'Nessa Reed' }],
    ['I cast Magic Missile at Nessa Reed, attack Tammel Vane.', 'cast', { verb: 'cast', spell: 'Magic Missile', target: 'Nessa Reed' }],
    ['I approach Nessa Reed and ask about work and use Second Wind.', 'approach-talk', { verb: 'approach', target: 'Nessa Reed' }]
  ]) {
    assert.equal(interpretPlayerIntent(input, state, content).kind, 'chat', `direct: ${input}`);
    assert.equal(bindIntentCandidate(candidate(input, action, bindings), input, state, content).kind, 'chat', `bound: ${input}`);
  }
});

test('negative, hypothetical, quoted and information-seeking prompts never authorize actions', () => {
  const { state, content } = intentFixture();
  for (const input of ['Could I use Second Wind?', 'I do not use Second Wind.', 'If I use Second Wind, what happens?', 'OOC: use Second Wind.', '"Use Second Wind."', 'I describe how to use Second Wind.', 'I use Second Wind only if Nessa attacks.']) {
    assert.equal(interpretPlayerIntent(input, state, content).kind, 'chat', input);
    const verb = input.includes('use') ? 'use' : 'Use';
    assert.equal(bindIntentCandidate(candidate(input, 'second-wind', { verb }), input, state, content).kind, 'chat', input);
  }
});

test('speech tails cannot conceal conditional, retracted or multiple player actions', () => {
  const { state, content } = intentFixture();
  for (const input of [
    'I ask Nessa Reed about work if she is friendly.',
    'I ask Nessa Reed about work; I cast Mage Armor on myself.',
    'I ask Nessa Reed about work or I use Second Wind.',
    'I ask Nessa Reed about work, use Second Wind.',
    'I approach Nessa Reed and ask about work if the guardian is gone.',
    'I ask Nessa Reed about work, but I do not actually do that.'
  ]) {
    const verb = input.includes('approach') ? 'approach' : 'ask';
    assert.equal(interpretPlayerIntent(input, state, content).kind, 'chat', `direct: ${input}`);
    assert.equal(bindIntentCandidate(candidate(input, 'approach-talk', { verb, target: 'Nessa Reed' }), input, state, content).kind, 'chat', `bound: ${input}`);
  }
  assert.equal(interpretPlayerIntent('I ask Nessa Reed if she needs help.', state, content).actionId, 'approach-talk');
  assert.equal(interpretPlayerIntent('I say "If I help, will you pay me?" to Nessa Reed.', state, content).actionId, 'approach-talk');
});

test('ordinary self-targets and public references bind without choosing extra resources', () => {
  const { state, content } = intentFixture();
  assert.equal(interpretPlayerIntent('Please use Second Wind.', state, content).actionId, 'second-wind');
  const armor = interpretPlayerIntent('I cast Mage Armor on myself.', state, content);
  assert.equal(armor.targetId, 'hero'); assert.equal(armor.spellId, 'mage-armor'); assert.equal(armor.options.slotLevel, 1);
  const talk = interpretPlayerIntent('I walk over to the woman pinning a charcoal likeness and ask if she needs help.', state, content);
  assert.equal(talk.actionId, 'approach-talk'); assert.equal(talk.targetId, 'nessa-reed');
  state.character.resources.push({ id: 'pactMagic', name: 'Pact Magic', level: 1, slotLevel: 1, current: 1, max: 1 });
  assert.equal(interpretPlayerIntent('I cast Mage Armor on myself.', state, content).kind, 'chat');
  assert.equal(interpretPlayerIntent('I cast Unknown Spell on Nessa Reed.', state, content).kind, 'chat');
  assert.equal(interpretPlayerIntent('I equip a Staff of Power.', state, content).kind, 'chat');
});

test('attack verbs cannot substitute an unrelated equipped weapon', () => {
  const { state, content } = intentFixture();
  state.character = structuredClone(content.starters.find(s => s.id === 'fighter').character);
  for (const verb of ['punch', 'kick', 'shoot']) {
    const input = `I ${verb} Nessa Reed.`;
    for (const result of [interpretPlayerIntent(input, state, content), bindIntentCandidate(candidate(input, 'attack', { verb, target: 'Nessa Reed' }), input, state, content)]) {
      assert.notEqual(result.attackId, 'longsword', input);
    }
  }
});

test('clarification replies preserve questions, quotations and withdrawn intent as non-actions', () => {
  const { state, content } = intentFixture();
  state.character = structuredClone(content.starters.find(s => s.id === 'fighter').character);
  const pending = getIntentClarification('I attack.', state, content);
  assert.deepEqual(pending.missingFields, ['targetId']);
  for (const reply of ['Nessa Reed?', '"Nessa Reed"', "'Nessa Reed'", 'not Nessa Reed', 'Nessa Reed if she attacks', 'Nessa Reed or Tammel Vane', 'Nessa Reed; use Second Wind', 'Never mind.']) {
    assert.notEqual(resolveIntentClarification(reply, state, content, pending)?.command?.kind, 'action', reply);
  }
  assert.equal(resolveIntentClarification('Nessa Reed', state, content, pending)?.command?.targetId, 'nessa-reed');
  assert.equal(resolveIntentClarification('Nessa Reed', { ...state, revision: 1 }, content, pending), null);
});

test('sequential spell clarifications retain the selected class before selecting a scarce slot pool', () => {
  const { state, content } = intentFixture();
  const spell = state.character.spells.find(s => s.id === 'mage-armor');
  spell.castingProfiles = [{ classId: 'wizard', prepared: true }, { classId: 'warlock', prepared: true }];
  state.character.resources.push({ id: 'pactMagic', name: 'Pact Magic', slotLevel: 1, level: 1, current: 1, max: 1 });
  const before = JSON.stringify(state), initial = getIntentClarification('I cast Mage Armor on myself.', state, content);
  assert.deepEqual(initial.missingFields, ['castingClassId']);
  const selectedClass = resolveIntentClarification('wizard', state, content, initial);
  assert.equal(selectedClass.command.kind, 'chat');
  assert.deepEqual(selectedClass.clarification.missingFields, ['slotResourceId']);
  assert.equal(selectedClass.clarification.known.castingClassId, 'wizard');
  assert.notEqual(resolveIntentClarification('Pact Magic?', state, content, selectedClass.clarification)?.command?.kind, 'action');
  const selectedPool = resolveIntentClarification('regular', state, content, selectedClass.clarification);
  assert.equal(selectedPool.command.actionId, 'cast');
  assert.equal(selectedPool.command.options.castingClassId, 'wizard');
  assert.equal(selectedPool.command.options.slotResourceId, 'spellSlots1');
  assert.equal(selectedPool.command.targetId, state.character.id);
  assert.equal(JSON.stringify(state), before);
});

test('chat receipt of a disclosed NPC gift uses existing custody rules and never invents inventory', () => {
  const { state, content } = intentFixture();
  const definition = structuredClone(content.adventure.actors.find(a => a.id === 'nessa-reed'));
  const nessa = { ...definition, ...definition.stats, inventory: [{ id: 'synthetic-token', definitionId: 'synthetic-token', name: 'Glass Token', quantity: 2, equipped: false, attunement: false, secret: 'Synthetic undisclosed maker' }] };
  state.world = { actors: [nessa] }; state.clock = { day: 1, minute: 600 }; state.scene.id = nessa.locationId;
  const ctx = { state, content, command: { kind: 'chat' } };
  const effect = (kind, id, quantity) => applyAdventureEffect(ctx, { operationId: `synthetic-${kind}-${id}`, kind, id, status: nessa.id, targetId: state.character.id, quantity, basis: 'Synthetic actual offer and player response fixture.' });
  assert.equal(interpretPlayerIntent('I receive one Glass Token from Nessa Reed.', state, content).kind, 'chat');
  effect('offer-transfer', 'synthetic-token', 1);
  const before = JSON.stringify(state);
  for (const input of ['Can I receive one Glass Token from Nessa Reed?', 'I do not receive one Glass Token from Nessa Reed.', 'I receive one Glass Token from Nessa Reed if she agrees.', '"I receive one Glass Token from Nessa Reed."', 'I receive two Glass Token from Nessa Reed.', 'I receive one Diamond from Nessa Reed.', 'I receive one Glass Token from Nessa Reed and use Second Wind.']) {
    assert.equal(interpretPlayerIntent(input, state, content).kind, 'chat', input);
    assert.equal(JSON.stringify(state), before);
  }
  state.known.offers.push({ ...state.known.offers[0], id: 'synthetic-ambiguous-offer' });
  assert.equal(interpretPlayerIntent('I receive one Glass Token from Nessa Reed.', state, content).kind, 'chat');
  state.known.offers.pop();
  ctx.command = interpretPlayerIntent('I receive one Glass Token from Nessa Reed.', state, content);
  assert.equal(ctx.command.actionId, 'transfer'); effect('transfer', 'synthetic-token', 1);
  const received = state.character.inventory.find(i => i.definitionId === 'synthetic-token');
  assert.equal(received.quantity, 1); assert.equal(received.secret, undefined); assert.equal(nessa.inventory[0].quantity, 1);
  assert.equal(interpretPlayerIntent('I receive one Glass Token from Nessa Reed.', state, content).kind, 'chat');
  effect('offer-transfer', 'currency:cp', 100);
  ctx.command = interpretPlayerIntent('I accept one gold from Nessa Reed.', state, content);
  assert.equal(ctx.command.options.quantity, 100); effect('transfer', 'currency:cp', 100);
  assert.equal(state.character.currency.gp, 51); assert.equal(nessa.currency.gp, 34);
});

function restAndEscortFixture() {
  const f = intentFixture(), { state } = f;
  state.scene = { id: 'synthetic-camp', restContext: 'secure', markers: [] };
  state.clock = { day: 2, minute: 1200 };
  state.character.level = 4;
  state.character.hitDice = { current: 2, max: 4, pools: [{ classId: 'fighter', sides: 10, current: 1, max: 2 }, { classId: 'wizard', sides: 6, current: 1, max: 2 }] };
  state.character.homebrew = { rebornShortRest: true, rest: { units: 4 } };
  state.rules = { homebrew: { preset: 'campaign-homebrew', weightedRests: true, restRecovery: true } };
  const companion = { id: 'nessa-reed', name: 'Nessa Reed', level: 2, locationId: state.scene.id, hp: { current: 10, max: 10 }, hitDice: { current: 1, max: 2, pools: [{ classId: 'wizard', sides: 6, current: 1, max: 2 }] }, homebrew: { restConsent: { sceneId: state.scene.id, granted: true }, rest: { units: 4 } } };
  state.party = [companion]; state.world = { actors: [], relationships: { [companion.id]: { escortReady: true } } };
  state.known.locations = [{ id: 'quay', name: 'North Quay' }];
  return { ...f, companion };
}

test('chat rest plans preserve motionless participation and exact actor-owned dice choices', () => {
  const { state, content, companion } = restAndEscortFixture(), before = JSON.stringify(state);
  const input = 'I remain motionless for a short rest with Nessa Reed, spending one fighter hit die for me and one hit die for Nessa Reed.';
  const result = interpretPlayerIntent(input, state, content);
  assert.equal(result.actionId, 'short-rest'); assert.equal(result.options.motionless, true);
  assert.deepEqual(result.options.actorIds, [state.character.id, companion.id]);
  assert.deepEqual(result.options.hitDiceByActor, { [state.character.id]: { hitDiceByClass: { fighter: 1 } }, [companion.id]: { hitDice: 1 } });
  assert.equal(JSON.stringify(state), before);
  const clarification = getIntentClarification('I take a short rest.', state, content);
  assert.deepEqual(clarification.missingFields, ['motionless']);
  for (const reply of ['Yes?', '"Yes"', 'Yes if Nessa agrees', 'No']) assert.notEqual(resolveIntentClarification(reply, state, content, clarification)?.command?.kind, 'action', reply);
  assert.equal(resolveIntentClarification('I remain motionless', state, content, clarification)?.command?.options?.motionless, true);
  for (const mutate of [s => { s.party[0].homebrew.restConsent.granted = false; }, s => { s.party[0].locationId = 'remote'; }, s => { s.party = []; }]) {
    const changed = structuredClone(state); mutate(changed);
    assert.equal(interpretPlayerIntent(input, changed, content).kind, 'chat');
  }
  for (const invalid of [input.replace('one fighter', 'two fighter'), input.replace('one hit die for Nessa', 'two hit dice for Nessa'), input.replace('Nessa Reed,', 'Tammel Vane,'), `${input} I use Second Wind.`]) assert.equal(interpretPlayerIntent(invalid, state, content).kind, 'chat', invalid);
});

test('long-rest and qualifying overnight recovery use explicit class allocations without guessed pools', () => {
  const { state, content, companion } = restAndEscortFixture();
  const overnight = interpretPlayerIntent('I take an overnight rest with Nessa Reed, remaining motionless, recovering one fighter hit die for me and one wizard hit die for me and one wizard hit die for Nessa Reed.', state, content);
  assert.equal(overnight.actionId, 'overnight-rest');
  assert.deepEqual(overnight.options.hitDiceByActor, { [state.character.id]: { recoverHitDiceByClass: { fighter: 1, wizard: 1 } }, [companion.id]: { recoverHitDiceByClass: { wizard: 1 } } });
  state.rules = { homebrew: { preset: 'standard-2014' } };
  state.character.hitDice.pools.forEach(p => { p.current = 0; }); state.character.hitDice.current = 0;
  const pending = getIntentClarification('I take a long rest.', state, content);
  assert.deepEqual(pending.missingFields, ['recoverHitDiceByClass']);
  assert.notEqual(resolveIntentClarification('yes', state, content, pending)?.command?.kind, 'action');
  assert.notEqual(resolveIntentClarification('one fighter', state, content, pending)?.command?.kind, 'action');
  const recovered = resolveIntentClarification('one fighter and one wizard', state, content, pending)?.command;
  assert.equal(recovered.actionId, 'long-rest');
  const allocation = recovered.options.hitDiceByActor?.[state.character.id] || recovered.options;
  assert.deepEqual(allocation.recoverHitDiceByClass, { fighter: 1, wizard: 1 });
});

test('ordinary route escorts remain explicit public, present and independently willing people', () => {
  const { state, content, companion } = restAndEscortFixture(), input = 'I travel to North Quay with Nessa Reed.';
  const before = JSON.stringify(state), travel = interpretPlayerIntent(input, state, content);
  assert.deepEqual(travel.options.escortIds, [companion.id]); assert.equal(travel.locationId, 'quay');
  assert.equal(JSON.stringify(state), before);
  for (const mutate of [s => { s.world.relationships[companion.id].escortReady = false; }, s => { s.party[0].locationId = 'remote'; }, s => { s.party[0].hp.current = 0; }]) {
    const changed = structuredClone(state); mutate(changed);
    assert.equal(interpretPlayerIntent(input, changed, content).kind, 'chat');
  }
  for (const invalid of ['Can I travel to North Quay with Nessa Reed?', 'I do not travel to North Quay with Nessa Reed.', 'I travel to North Quay with Nessa Reed if she agrees.', 'I travel to North Quay with Nessa Reed and Secret Duke.', 'I travel to North Quay with Nessa Reed and Nessa Reed.']) assert.equal(interpretPlayerIntent(invalid, state, content).kind, 'chat', invalid);
});

test('semantic binding rejects invented or altered spans and extra authoritative fields', () => {
  const { state, content } = intentFixture(), input = 'I saunter over to Nessa Reed.';
  const valid = candidate(input, 'approach-talk', { verb: 'saunter', target: 'Nessa Reed' });
  assert.equal(bindIntentCandidate(valid, input, state, content).targetId, 'nessa-reed');
  for (const mutate of [
    c => { c.targetId = 'orlan-voss'; },
    c => { c.bindings[1].text = 'Orlan Voss'; },
    c => { c.bindings[1].start++; },
    c => { c.bindings.push(c.bindings[1]); },
    c => { c.options = { spend: true }; }
  ]) {
    const invalid = structuredClone(valid); mutate(invalid);
    assert.equal(bindIntentCandidate(invalid, input, state, content).kind, 'chat');
  }
});

test('completed semantic extraction and binding reuse receipts without inference or state mutation', async () => {
  const { state, content } = intentFixture(), input = 'I saunter over to Nessa Reed.';
  state.world = { actors: [{ id: 'orlan-voss', name: 'Orlan Voss', privateMotives: 'Hidden debt and engine scheme' }] };
  const before = JSON.stringify(state), saved = new Map(); let calls = 0;
  const provider = { async respond(request) {
    calls++; assert.ok(!JSON.stringify(request.input).includes('Orlan Voss'));
    assert.ok(!JSON.stringify(request.input).includes('Hidden debt'));
    return { id: 'synthetic-extraction', toolCalls: [{ name: 'extract_intent', namespace: 'game', arguments: candidate(input, 'approach-talk', { verb: 'saunter', target: 'Nessa Reed' }) }] };
  } };
  const receipts = { get: key => saved.get(key), put(key, spec, result) { saved.set(key, structuredClone(result)); return result; } };
  const args = { input, state, content, provider, model: 'synthetic', requestId: 'synthetic-request', expectedRevision: 0, receipts };
  const first = await resolveSemanticIntent(args), retry = await resolveSemanticIntent(args);
  assert.equal(first.actionId, 'approach-talk'); assert.deepEqual(retry, first); assert.equal(calls, 1);
  assert.ok(saved.has('provider:intent')); assert.ok(saved.has('intent:binding'));
  assert.equal(JSON.stringify(state), before);
  const changed = structuredClone(state); changed.known.actors[0].description = 'A different current observation';
  await assert.rejects(resolveSemanticIntent({ ...args, state: changed }), { code: 'INTENT_RECEIPT_MISMATCH' });
  assert.equal(calls, 1);
});

test('interruption after extraction reuses the completed candidate before binding', async () => {
  const { state, content } = intentFixture(), input = 'I saunter over to Nessa Reed.', saved = new Map(); let calls = 0, interrupted = false;
  const provider = { async respond() { calls++; return { id: 'synthetic-extraction', toolCalls: [{ name: 'extract_intent', namespace: 'game', arguments: candidate(input, 'approach-talk', { verb: 'saunter', target: 'Nessa Reed' }) }] }; } };
  const receipts = { get: key => saved.get(key), put(key, spec, result) {
    if (key === 'intent:binding' && !interrupted) { interrupted = true; throw Error('Synthetic interruption before binding persistence'); }
    saved.set(key, structuredClone(result)); return result;
  } };
  const args = { input, state, content, provider, model: 'synthetic', requestId: 'synthetic-interrupted-request', expectedRevision: 0, receipts };
  await assert.rejects(resolveSemanticIntent(args), /Synthetic interruption/);
  assert.ok(saved.has('provider:intent')); assert.ok(!saved.has('intent:binding'));
  assert.equal((await resolveSemanticIntent(args)).targetId, 'nessa-reed'); assert.equal(calls, 1);
});
