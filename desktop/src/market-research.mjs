// Research only. These are trade possibilities, never a survey draw or an offer.
// Rank within each trade for a repeatable, geographically varied shortlist.
// The actual market still requires local access, owners, custody and evidence.
import {createHash} from 'node:crypto';
import {lookup2014} from './srd-2014.mjs';

const trades={
  'Freight and rigging':['bag-of-holding','rope-of-climbing','immovable-rod','gauntlets-of-ogre-power','gloves-of-swimming-and-climbing'],
  'Watch and search':['goggles-of-night','lantern-of-revealing','wand-of-secrets','eyes-of-the-eagle','gem-of-brightness'],
  'Apprentices and appraisers':['eyes-of-minute-seeing','helm-of-comprehending-languages','headband-of-intellect','wand-of-magic-detection'],
  'Road and wilderness guides':['boots-of-the-winterlands','boots-of-striding-and-springing','cloak-of-elvenkind','ring-of-warmth','boots-of-elvenkind'],
  'Salvage and rescue':['dust-of-dryness','necklace-of-adaptation','cloak-of-the-manta-ray','ring-of-swimming','slippers-of-spider-climbing']
};
export function marketResearch(location){
  return Object.entries(trades).map(([trade,items])=>{
    const index=createHash('sha256').update(JSON.stringify([location,trade])).digest().readUInt32BE()%items.length;
    const query=items[index],key='magic-items/'+query;
    const result=lookup2014({query,key,start:0});
    if(!result.complete||result.key!==key)throw Error('Cannot verify 2014 market source.');
    const {name,rarity,desc}=JSON.parse(result.text);
    const {sha256,commit}=result.sourceReferences[0];
    return {trade,key,name,rarity:rarity.name,mechanics:desc,sha256,commit};
  });
}
