import test from 'node:test';
import assert from 'node:assert/strict';
import { transformSync } from 'esbuild';
import { readFileSync } from 'node:fs';
const text = readFileSync(new URL('../src/renderer/chat-stream.ts',import.meta.url),'utf8');
const { applyDraftDelta } = await import(`data:text/javascript;base64,${Buffer.from(transformSync(text,{loader:'ts',format:'esm'}).code).toString('base64')}`);


test('activity is visible while private drafts and malformed IPC remain hidden until verified completion', () => {
  let draft={text:'',phase:'responding'};
  for(const phase of ['responding','reading','searching','resolving','composing','saving']){
    draft=applyDraftDelta(draft,{text:'SECRET partial outcome',reset:true,phase,requestId:'turn'},['turn'],true);
    assert.deepEqual(draft,{text:'',phase});
  }
  for(const event of [{phase:'private reason'},{phase:'saved',reset:false},{phase:'saved',reset:true,requestId:'stale'},
      {phase:'saved',reset:true,requestId:undefined},{phase:'saved',reset:true,text:' '}]) {
    assert.equal(applyDraftDelta(draft,{requestId:'turn',text:'SECRET',...event},['turn'],true),draft);
  }
  const saved={requestId:'turn',text:'The glazier looks up.',phase:'saved',reset:true};
  assert.equal(applyDraftDelta(draft,saved,['turn'],false),draft);
  draft=applyDraftDelta(draft,saved,['turn'],true);
  assert.deepEqual(draft,{text:saved.text,phase:'saved'});
  assert.equal(applyDraftDelta(draft,{...saved,text:'late'},['turn'],true),draft);
});

test('a dice reply accepts only the verified answer tied to the original request or its continuation', () => {
  const active=['dice-reply','original-turn'],initial={text:'',phase:'responding'};
  const saved={text:'Your result is 14.',requestId:'original-turn',phase:'saved',reset:true};
  assert.equal(applyDraftDelta(initial,{...saved,requestId:'another'},active,true),initial);
  assert.deepEqual(applyDraftDelta(initial,saved,active,true),{text:saved.text,phase:'saved'});
});
