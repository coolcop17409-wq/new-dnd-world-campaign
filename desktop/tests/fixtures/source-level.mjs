import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {prepareSourceImport,validateSourceState} from '../../src/campaign-import.mjs';
import {enrichSourceActors} from '../../src/source-character.mjs';
import {sourceFixture} from './source-import-fixture.mjs';

// Real sheet and counters in a disposable offline fixture. Never open a player save.
const readText=path=>path.startsWith('archive/')?'':readFileSync(new URL('../../../'+path,import.meta.url),'utf8');
const head=JSON.parse(readText('campaigns/valenthia/live/current.json'));
export function importedV(){
  const archive=sourceFixture({configure({files,state}){
    const {level,hp,resources,ac,name,purse_cp}=head.state.actors.v;
    Object.assign(state.actors.v,{level,hp,resources,ac,name,purse_cp});
    for(const kind of ['character','skills']){
      const path='trackers/csv/v/v-'+kind+'.csv';
      files[path]=readText(path);
    }
  }});
  const state=prepareSourceImport(archive);
  state.character.homebrew.martialEnrolled=true;
  const enriched=enrichSourceActors({state,head,profile:{},readText,sourceReference:path=>path===archive.source.headPath?state.character.sourceReferences[0]:({path,sha256:createHash('sha256').update(readText(path)).digest('hex')})});
  validateSourceState(enriched);
  return enriched;
}
