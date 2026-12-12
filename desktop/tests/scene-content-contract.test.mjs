import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundledContent, validateContentSnapshot } from '../src/content.mjs';
import { preparationIndex } from '../src/adventure-effects.mjs';

test('the quay frontage hook retains a distinct actor site and an explicit walking route', () => {
  const content = loadBundledContent();
  const quay = content.atlas.locations.find(l => l.id === content.startingScene.id);
  const glazier = content.atlas.locations.find(l => l.id === 'atlas.north-quay-glazier.a8e604f7');
  const nessa = content.adventure.actors.find(a => a.id === 'nessa-reed');
  const route = content.adventure.routes.find(r => r.from === quay.id && r.to === glazier.id);
  assert.equal(quay.kind, 'district'); assert.equal(glazier.kind, 'site');
  assert.equal(glazier.parentId, quay.id);
  assert.equal(nessa.locationId, glazier.id);
  assert.notEqual(nessa.locationId, content.startingScene.id);
  assert.equal(route.unobstructed, true); assert.equal(route.bidirectional, true); assert.equal(route.minutes, 5);
  assert.ok(content.atlas.knownAtStart.includes(glazier.id));
  assert.ok(content.adventure.chapters.some(c => c.locationId === quay.id && c.opening && c.leads.some(l => l.includes('Nessa'))));
  const sceneMap = content.atlas.maps.find(m => m.id === content.startingScene.mapId);
  assert.ok(sceneMap.areas.some(a => a.id === 'workshop'));
  assert.deepEqual(content.startingScene.markers.map(m => m.id), ['hero']);
  assert.equal(nessa.visible, false);
});

test('local preparation candidates do not establish contact, relocation, or underground disclosure', () => {
  const content = loadBundledContent();
  const state = { scene: structuredClone(content.startingScene), clock: structuredClone(content.startingScene.clock),
    world: { actors: structuredClone(content.adventure.actors), schemes: [], encounters: [] },
    known: { actors: [], facts: [], quests: [] } };
  const before = JSON.stringify(state), beforeContent = JSON.stringify(content);
  const index = preparationIndex(state, content);
  const nessa = index.actors.find(a => a.id === 'nessa-reed');
  assert.ok(nessa); assert.equal(nessa.candidateOnly, true);
  assert.equal(nessa.locationId, 'atlas.north-quay-glazier.a8e604f7');
  assert.equal(index.privateToDM, true); assert.equal(index.candidateOnly, true);
  assert.ok(!index.actors.some(a => ['iven-marr', 'sera-vane', 'orlan-voss', 'dellen-saye', 'rue-alken'].includes(a.id)));
  assert.equal(JSON.stringify(state), before);
  assert.equal(JSON.stringify(content), beforeContent);
  assert.equal(content.adventure.quests.find(q => q.offererId === 'nessa-reed').status, 'unintroduced');
});

test('public directory and geographic containment remain separate from route access and saved content identity', () => {
  const content = loadBundledContent();
  const city = content.atlas.locations.find(l => l.id === 'atlas.orsaven.2b74c018');
  const quay = content.atlas.locations.find(l => l.id === content.startingScene.id);
  assert.equal(quay.parentId, city.id);
  assert.ok(content.atlas.knownAtStart.includes(city.id));
  assert.ok(!content.adventure.routes.some(r => r.from === quay.id && r.to === city.id || r.to === quay.id && r.from === city.id));
  const gallery = content.adventure.sites.find(s => s.id === 'desktop.glasshouse.silt-gallery');
  assert.equal(gallery.parentId, 'desktop.glasshouse.yard');
  assert.ok(!content.atlas.knownAtStart.includes(gallery.id));
  const water = content.adventure.routes.find(r => r.to === gallery.id && r.from === quay.id);
  assert.equal(water.unobstructed, false); assert.ok(water.alternativeAccessFactId);
  const snapshot = structuredClone(content), before = JSON.stringify(snapshot);
  assert.equal(validateContentSnapshot(snapshot, { id: content.id, version: content.version, sha256: content.sha256 }).sha256, content.sha256);
  assert.equal(JSON.stringify(snapshot), before);
});
