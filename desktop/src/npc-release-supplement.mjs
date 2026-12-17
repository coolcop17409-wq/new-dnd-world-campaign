// The second reviewed Dunrath edition suppressed a whole paragraph because
// its final sentence names a campaign player. Only the campaign-neutral,
// verified prefix of the corresponding Git line is eligible. Never substitute
// an older cast sheet or write over the published bytes.
import {digestText} from './shared-projection.mjs';
const path='prep/dm-only/npcs/dunrath-cast.md';
const blob='b8beb08532b1fa17ba7a3568f5876a3d176aa48f';
const original='9b8b394f0e53a6cee2602ab1625a4f4cf9e7456e00431a8a26931ead5e3cf99a';
const published='8926fd24f53fcb2ec40b50e86388765a9b0e0109e5786c5d7ecf9a3609a3aca5';
const supplemented='35f364a4ae4683f8338cb1ffbab9d0a287acd08c8d17ebc5eff8372ece27238b';
const prefix="Precise hospitality and orderly stable. Controls own house/gate only. Wants guest safety and reputation, initially unaware of Jack's blind. Refuses mob, may consent on credible evidence or secure own gate.";

export function matchesSupplement(file,gitBlob,edition,digest){
  return file===path&&gitBlob===blob&&edition?.version===1&&edition.sha256===published&&
    edition.originalSha256===original&&digest===supplemented;
}

export function supplementProfile(entry,edition,doc){
  if(!matchesSupplement(entry.path,entry.gitBlob,edition,supplemented))return;
  if(doc.sha256!==published||doc.projection?.originalSha256!==original||digestText(doc.text)!==published)return;
  const lines=doc.text.split('\n');
  if(lines[26]!==''||!lines[24]?.startsWith('## dunrath-west-crag-steward — '))return;
  lines[26]=prefix;
  const text=lines.join('\n');
  if(digestText(text)!==supplemented)throw Error('Unverified NPC characterization supplement.');
  return {text,sha256:supplemented,projection:{...doc.projection,sha256:supplemented,publishedSha256:published}};
}
