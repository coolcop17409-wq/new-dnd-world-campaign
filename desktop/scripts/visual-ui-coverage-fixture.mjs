// The existing UI scenarios use prerecorded provider replies. This adapter
// explicitly answers the new production image-delivery gate; it does not turn
// that gate off or claim a synthetic unavailable notice is delivered artwork.
import { fixtureCall, fixtureTools } from './open-dm-fixture-helpers.mjs';

function lastCoverage(input) {
  for(let index=input.length-1;index>=0;index--) {
    const row=input[index];
    if(row.role!=='developer'||typeof row.content!=='string'||!row.content.includes('VISUAL_REVIEW_REQUIRED'))continue;
    const prefix='The reply needs a presentation correction before saving: ';
    if(!row.content.startsWith(prefix))return null;
    // Both the original and resumable narration prompts carry the same
    // feedback object. Their instructions after the JSON differ.
    const end=row.content.lastIndexOf('}. ');
    if(end<prefix.length)return null;
    const feedback=JSON.parse(row.content.slice(prefix.length,end+1));
    if(feedback.code!=='VISUAL_REVIEW_REQUIRED')return null;
    const marker='Missing subjects: ',start=feedback.message.lastIndexOf(marker);
    if(start<0)return null;
    const subjects=JSON.parse(feedback.message.slice(start+marker.length));
    if(!Array.isArray(subjects)||!subjects.length)return null;
    if(input.slice(index+1).some(item=>item.type==='function_call_output'&&String(item.call_id).startsWith(`fixture-visual-coverage-${index}-notice`)))return null;
    return {index,subjects};
  }
  return null;
}

export function installVisualCoverageFixture(Provider) {
  const respond=Provider.prototype.respond;
  Provider.prototype.respond=async function(options) {
    const coverage=lastCoverage(options.input);
    if(!coverage)return respond.call(this,options);
    const calls=[];
    for(let offset=0;offset<coverage.subjects.length;offset+=12) {
      const subjects=coverage.subjects.slice(offset,offset+12);
      // A portrait search cannot justify an unavailable notice for an item.
      const searched=new Set();
      for(const {kind,label} of subjects){
        if(searched.has(kind))continue;
        searched.add(kind);
        calls.push(fixtureCall('search_visuals',{query:label,kind},`fixture-visual-coverage-${coverage.index}-search-${offset}-${kind}`));
      }
      calls.push(fixtureCall('visual_unavailable',{subjects,reason:'This synthetic UI fixture has no approved image for these subjects.'},`fixture-visual-coverage-${coverage.index}-notice-${offset}`));
    }
    return fixtureTools(calls);
  };
}
