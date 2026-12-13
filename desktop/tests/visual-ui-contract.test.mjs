import test from 'node:test';
import assert from 'node:assert/strict';
import { isLocalVisualURL, isMapImageURL, visualSubjectLabel, referenceMapMarkers } from '../src/renderer/visual-media.ts';

test('chat images accept only opaque verified local image routes', () => {
  const valid='sdnd://app/media/'+'a'.repeat(64);
  assert.equal(isLocalVisualURL(valid),true);
  for(const invalid of ['https://example.com/image.png','file:///secret.png','app://image','data:image/png;base64,AAAA',valid+'?path=secret',valid+'#x',valid+'/../source','sdnd://other/media/'+'a'.repeat(64),'sdnd://app/media/'+'A'.repeat(64)])assert.equal(isLocalVisualURL(invalid),false,invalid);
  assert.equal(isMapImageURL('data:image/png;base64,AAAA'),true);
  assert.equal(isMapImageURL('data:image/svg+xml;base64,AAAA'),false);
});

test('reference raster maps never inherit unrelated legacy diagram coordinates', () => {
  const locations=[{id:'known',mapId:'orsaven',x:100,y:40},{id:'other',mapId:'elsewhere'}];
  assert.deepEqual(referenceMapMarkers({id:'orsaven',referenceOnly:true},locations),[]);
  assert.deepEqual(referenceMapMarkers({id:'orsaven'},locations),[locations[0]]);
  assert.equal(visualSubjectLabel({subjects:[{label:'the quay'},{label:'the workshop'}]}),'the quay, the workshop');
  assert.equal(visualSubjectLabel({name:'Approved map'}),'Approved map');
});
