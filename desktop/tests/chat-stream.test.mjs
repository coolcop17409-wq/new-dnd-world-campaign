import test from 'node:test';
import assert from 'node:assert/strict';
import { transformSync } from 'esbuild';
import { readFileSync } from 'node:fs';
const text = readFileSync(new URL('../src/renderer/chat-stream.ts',import.meta.url),'utf8');
const { applyDraftDelta } = await import(`data:text/javascript;base64,${Buffer.from(transformSync(text,{loader:'ts',format:'esm'}).code).toString('base64')}`);

test('tool-round drafts reset and final stream stays provisional; stale and completed request events are inert', () => {
  let draft={text:'',phase:'responding'};
  draft=applyDraftDelta(draft,{text:'I will look up the quay.',requestId:'turn'},['turn'],true);
  assert.equal(draft.text,'I will look up the quay.');
  draft=applyDraftDelta(draft,{text:'',reset:true,phase:'reading',requestId:'turn'},['turn'],true);
  assert.deepEqual(draft,{text:'',phase:'reading'});
  draft=applyDraftDelta(draft,{text:'The glazier ',phase:'responding',requestId:'turn'},['turn'],true);
  draft=applyDraftDelta(draft,{text:'looks up.',requestId:'turn'},['turn'],true);
  assert.equal(draft.text,'The glazier looks up.');
  assert.equal(applyDraftDelta(draft,{text:'wrong',reset:true,requestId:'old'},['turn'],true),draft);
  assert.equal(applyDraftDelta(draft,{text:'late',requestId:'turn'},['turn'],false),draft);
  assert.equal(applyDraftDelta(draft,{text:'',phase:'private tool reasoning'},['turn'],true).phase,'responding');
});

test('a dice reply may continue its original pending request without displaying unrelated request output', () => {
  const active=['dice-reply','original-turn'];
  const draft=applyDraftDelta({text:'',phase:'responding'},{text:'Your result is 14.',requestId:'original-turn'},active,true);
  assert.equal(draft.text,'Your result is 14.');
  assert.equal(applyDraftDelta(draft,{text:'Other campaign',requestId:'another'},active,true),draft);
});
