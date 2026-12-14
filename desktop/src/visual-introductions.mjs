import {createHash} from 'node:crypto';

// A conservative second pass for introductions made only in prose. It can
// issue a presentation reminder, never reveal an entity or create an item.
// Identity is scoped to the current location and exact visible phrase.
const nouns={
  object:'bottles cask casks keys vials jars jar scrolls flasks key seal letter parcel locket tome book journal scroll map ring amulet pendant prism lantern dagger sword blade spear staff helmet shield chest casket purse vial flask statue idol mirror token compass coin bottle relic gem mask bracelet cup bell rope tablet crown brooch shard figurine box portrait candle rune sigil chalice crystal door archway trapdoor fountain altar statuette hourglass orb scrollcase satchel talisman gauntlet badge lever banner tapestry',
  person:'man woman stranger girl boy child merchant priest priestess guard knight sentry official smith clerk shopkeeper messenger porter ferryman sailor dwarf elf halfling rider captain courier monk acolyte innkeeper prisoner vendor beggar scholar traveler traveller mage witch archer figure blacksmith soldier noble sorcerer apprentice bartender baker nun hermit steward',
  creature:'dragon griffon griffin wolf goblin wraith ghoul skeleton mimic basilisk chimera zombie wyvern golem spider troll harpy giant demon devil imp sprite kobold owlbear owl eagle snake serpent beast monster creature stag fox raven hound ogre specter spectre apparition worm ooze gargoyle hydra manticore vampire wight bat goblin gorgon aberration beholder elemental minotaur lizard drake horse rat',
  scene:'cavern chamber cave grotto vault shop tavern inn hall chapel temple ruin courtyard cellar tunnel corridor gallery square market workshop dungeon alley clearing shrine catacomb crypt forest village harbor harbour castle fortress palace tower city library observatory garden quay bridge valley passage sanctuary plaza tomb cathedral warehouse camp bazaar'
};
const classes=new Map(Object.entries(nouns).flatMap(([kind,items])=>items.split(' ').map(word=>[word,kind])));
const introduction=new RegExp("\\b(?:a|an|another|(?:holds?|lifts?|slides?|uncovers?|reveals?|presents?|displays?|shows? you|sets? down|lays? out) the)\\s+((?:(?!a\\b|an\\b|the\\b|you\\b|with\\b|of\\b|and\\b|to\\b|in\\b|on\\b|from\\b|by\\b)[\\p{L}’'\\-]{2,26}\\s+){0,4}?("+[...classes.keys()].join('|')+"))\\b",'giu');
const arrivals=/\b(?:enter|reach|step into|arrive at|find yourself in|lead[s]? (?:you )?into|open[s]? (?:onto|into)|emerge (?:in|into)|stand (?:in|before)|cross into)\s*$/i;
const indirect=/\b(?:mentions?|describes?|says?|if|would|might|could|imagine|remember|like|as|perhaps|about|without|not|rumou?rs? of|search(?:ing)? for|look(?:ing)? for|seeking|seeks?|needs?|dreams? of)\b[^.!?]{0,70}$/i;
const tidy=v=>String(v||'').toLowerCase().replace(/[^\p{L}]+/gu,' ').trim();
export function narrativeIntroductions(text,{location,excluded=[],seen=new Set()}={}){
  const output=[],ignore=excluded.filter(Boolean).map(tidy).filter(Boolean);
  const prose=String(text||'').slice(0,16000).replace(/“[^”\n]{1,1200}”|"[^"\n]{1,1200}"|\x60[^\x60\n]{1,1000}\x60/g,' ').replace(/\*/g,'');
  for(const match of prose.matchAll(introduction)){
    const before=prose.slice(Math.max(0,match.index-90),match.index);
    const label=match[1].replace(/\s+/g,' '),kind=classes.get(match[2].toLowerCase());
    if(!/^(?:a|an|another)\s/i.test(match[0])&&kind!=='object')continue;
    if(indirect.test(before)||kind==='scene'&&!arrivals.test(before)||/^(?:pair|flock|group|picture|drawing|story|rumor) /i.test(label))continue;
    if(/^\s*(?:\?|would\b|might\b|or\b)/i.test(prose.slice(match.index+match[0].length)))continue;
    const key=tidy(label);
    if(ignore.some(name=>name===key||name.endsWith(' '+key)||key.endsWith(' '+name)))continue;
    const id='illustration:'+createHash('sha256').update(JSON.stringify([location||null,kind,key])).digest('hex').slice(0,28);
    if(seen.has(id)||output.some(sub=>sub.id===id))continue;
    output.push({kind,id,label});
    if(output.length>=8)break;
  }
  return output;
}
