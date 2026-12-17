import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, cpSync, rmSync, symlinkSync, mkdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadBundledContent, loadContentFromDirectory, publicCatalog, validateContent, validateManifest, checkForContentUpdate, downloadContent, validateContentSnapshot } from '../src/content.mjs';
const dir = fileURLToPath(new URL('../content/', import.meta.url));
const sha = x => createHash('sha256').update(x).digest('hex');
const clone = x => structuredClone(x);
const temp = () => realpathSync(mkdtempSync(join(tmpdir(), 'solo-content-test-')));

test('bundled preparation closes actor/site/mechanical dependencies with unplayed initialization', () => {
  const content = loadBundledContent();
  assert.equal(content.edition, '2014'); assert.equal(content.starters.length, 2);
  assert.equal(content.adventure.chapters.length, 6);
  assert.ok(content.adventure.quests.every(q => q.status === 'unintroduced'));
  assert.ok(content.adventure.schemes.every(s => s.status === 'unstarted'));
  assert.deepEqual(content.startingScene.markers.map(m => m.id), ['hero']);
  assert.equal(content.manifest.distribution.publicReleaseApproved, false);
});
test('public catalogue excludes NPC motives, private chapters, hidden site maps, and accepted V history', () => {
  const publicView = publicCatalog(loadBundledContent());
  assert.equal(publicView.adventure, undefined);
  assert.equal(publicView.atlas.maps.some(m => m.id === 'lens-chamber'), false);
  const serialized = JSON.stringify(publicView);
  for (const secret of ['orlan-voss','orlan-extraction','Iven saw','Known history:', 'D462-', 'Valenthia']) assert.equal(serialized.includes(secret), false, secret);
  assert.ok(publicView.atlas.locations.some(l => l.id === 'atlas.north-quay.182513b3'));
  assert.ok(publicView.atlas.maps.find(m => m.id === 'atlas-orsaven').areas.some(a => a.polygon.length > 3));
});
test('same source and repeated reads produce exact manifest identity; mutation rejected', () => {
  const root = temp();
  try {
    cpSync(dir, root, { recursive: true });
    const original = loadContentFromDirectory(root);
    assert.equal(original.sha256, loadBundledContent().sha256);
    writeFileSync(join(root, 'rules.json'), '{}');
    assert.throws(() => loadContentFromDirectory(root), /integrity mismatch/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test('semantic validation rejects missing monsters, unfunded offers, known quests, and wrong edition', () => {
  for (const mutate of [c=>c.adventure.monsters=[], c=>c.adventure.quests[0].funding.availableGp=0, c=>c.adventure.quests[0].status='accepted', c=>c.rules.edition='2024', c=>c.adventure.actors[0].motive='', c=>c.startingScene.markers.push({id:'orlan-voss'})]) {
    const content = clone(loadBundledContent()); mutate(content); assert.throws(() => validateContent(content));
  }
});
test('manifest rejects traversal, code, duplicate files, unknown schemas and asset execution', () => {
  for (const mutate of [m=>m.files[0].path='../rules.json', m=>m.files[0].path='rules.js', m=>m.files[0].mediaType='text/javascript', m=>m.files[1].path=m.files[0].path, m=>m.schemaVersion=2, m=>m.assets=[{path:'evil.html'}]]) {
    const manifest = clone(loadBundledContent().manifest); mutate(manifest); assert.throws(() => validateManifest(manifest));
  }
});
function networkFixture() {
  const commit = 'a'.repeat(40), requests=[];
  const fakeFetch = async (url, options) => {
    requests.push({url,options});
    if (url.endsWith('/commits/main')) return new Response(JSON.stringify({sha:commit}));
    const prefix=`https://raw.githubusercontent.com/coolcop17409-wq/new-dnd-world-campaign/${commit}/desktop/content/`;
    assert.ok(url.startsWith(prefix));
    const filename=url.slice(prefix.length); assert.match(filename,/^[a-z-]+\.json$/);
    return new Response(readFileSync(join(dir, filename)));
  };
  return {commit,requests,fakeFetch};
}
test('GitHub update downloads exact pinned JSON via GET, verifies cache, and never mutates current campaign', async () => {
  const {fakeFetch,requests,commit}=networkFixture(); const cache = temp();
  const current = loadBundledContent(); const before=JSON.stringify(current);
  try {
    const offer=await checkForContentUpdate({current:{id:current.id,version:'0.0.1',sha256:'0'.repeat(64)},fetchImpl:fakeFetch});
    assert.equal(offer.available,true);assert.equal(offer.revision,commit);
    const downloaded=await downloadContent({offer,cacheDir:cache,fetchImpl:fakeFetch});
    assert.equal(downloaded.sha256,current.sha256);
    assert.equal(loadContentFromDirectory(join(cache,downloaded.sha256)).sha256,current.sha256);
    assert.equal((await downloadContent({offer,cacheDir:cache,fetchImpl:fakeFetch})).sha256,current.sha256);
    assert.equal(JSON.stringify(current),before);
    assert.ok(requests.every(r=>r.options.method==='GET'&&r.options.redirect==='error'));
  } finally { rmSync(cache,{recursive:true,force:true}); }
});
test('stale/replaced manifest, unexpected origin, oversized stream and unavailable network fail without adoption', async () => {
  const {fakeFetch}=networkFixture();const current=loadBundledContent();const cache=temp();
  try {
    const offer=await checkForContentUpdate({current,fetchImpl:fakeFetch});
    await assert.rejects(downloadContent({offer:{...offer,baseUrl:'https://evil.example/'},cacheDir:cache,fetchImpl:fakeFetch}), /origin/);
    await assert.rejects(downloadContent({offer:{...offer,manifestSha256:'0'.repeat(64)},cacheDir:cache,fetchImpl:fakeFetch}), /changed after review/);
    await assert.rejects(checkForContentUpdate({current,fetchImpl:async()=>new Response('',{status:503})}), /unavailable/);
    await assert.rejects(checkForContentUpdate({current,fetchImpl:async()=>new Response('a'.repeat(2*1024*1024+1))}), /too large/);
  } finally { rmSync(cache,{recursive:true,force:true}); }
});

test('portable snapshots verify actual role bytes and identity before use', () => {
  const content=loadBundledContent();
  assert.equal(validateContentSnapshot(content,{id:content.id,version:content.version,sha256:content.sha256}).sha256,content.sha256);
  for (const mutate of [c=>c.starters[0].character.hp.max=900, c=>c.adventure.actors[0].motive='Changed after approval', c=>c.sourceBytes.files['rules.json']='{}', c=>c.sha256='0'.repeat(64), c=>delete c.sourceBytes]) {
    const corrupted=clone(content);mutate(corrupted);assert.throws(()=>validateContentSnapshot(corrupted));
  }
  assert.throws(()=>validateContentSnapshot(content,{id:content.id,version:'9.9.9',sha256:content.sha256}),/pin mismatch/);
});
test('content load rejects symbolic package directory and symbolic ancestor', () => {
  const root=temp();
  try {
    const actual=join(root,'real');cpSync(dir,actual,{recursive:true});
    symlinkSync(actual,join(root,'alias'),'dir');
    assert.throws(()=>loadContentFromDirectory(join(root,'alias')),/symbolic link/);
    mkdirSync(join(root,'parent'));cpSync(dir,join(root,'parent','nested'),{recursive:true});
    symlinkSync(join(root,'parent'),join(root,'parent-alias'),'dir');
    assert.throws(()=>loadContentFromDirectory(join(root,'parent-alias','nested')),/symbolic link/);
  } finally {rmSync(root,{recursive:true,force:true});}
});

test('alternate water route has an accessible source, actual guide equipment, consent and bounded failure', () => {
  const c=loadBundledContent(),route=c.adventure.routes.find(r=>r.id==='quay-water-hatch');
  const guide=c.adventure.actors.find(a=>a.id===route.waterHatch.ownerActorId);
  assert.equal(guide.locationId,c.startingScene.id);
  assert.equal(c.adventure.facts.find(f=>f.id===route.alternativeAccessFactId).revealsLocationIds[0],route.to);
  assert.equal(route.unobstructed,false);assert.equal(route.waterHatch.prerecordedOutcome,false);
  assert.equal(route.waterHatch.requiredConsent,'crossing-ready');
  const broken=clone(c);broken.adventure.actors.find(a=>a.id===guide.id).stats.inventory=[];
  assert.throws(()=>validateContent(broken),/Crossing equipment/);
});
