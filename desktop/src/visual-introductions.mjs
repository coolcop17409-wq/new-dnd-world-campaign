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
// A mention, a sound, and an appearance are different events. Scope the
// test to the clause so a later actual appearance can still be illustrated.
const reported=/\b(?:mentioned|described|said|told|spoke of|warned|recalled|reported|heard|hears?|listens? to|sounds? (?:of|like)|voices? of|tales? of|stories? of|rumou?red|accounts? of|never saw|cannot see|can't see|didn't see|out of sight|without seeing)\b[^.!?;]*$/i;
const audible=/^\s*(?:[’']s\s+(?:voice|whisper|cry|words?|shout|footsteps?|breathing|laughter)|(?:speaks?|answers?|calls?|whispers?|shouts?|cries|laughs?|mutters?)\b[^.!?;]{0,48}\b(?:behind|beyond|unseen|out of sight|in the dark|through the|inside the))/i;
const hearsay=/^\s*(?:(?:that|whom|which)\s+)?(?:[\p{L}’'-]+\s+){0,3}(?:described|mentioned|spoke of|told you about|warned you about|reported|had seen|claimed to see|talked about|remembered|you heard about)\b/iu;
function onlyMentioned(kind,label,before,after){
  // A greedy noun match can cross a verb into a reference to existing gear.
  // "A steady breath steadies your sword hand" introduces no new object.
  if(kind==='object' && (/\b(?:my|your|his|her|our|their|its)\s+\S+$/i.test(label) ||
     /\bsword$/i.test(label)&&/^\s+(?:hand|arm|grip)\b/i.test(after)))return true;
  if(/\b(?:unseen|invisible|rumou?red|hypothetical|imagined)\b/i.test(label))return true;
  const clause=before.split(/[.!?;]|\b(?:but|then|instead)\b/i).at(-1);
  const visible=/\b(?:you (?:can )?(?:see|spot|notice)|into view (?:steps|comes)|before you stands)\s*$/i.test(clause)||
    /\b(?:steps? into view|comes? into view|appears? before you|stands? before you|is now visible)\b/i.test(after.split(/[.!?;]/)[0].slice(0,80));
  if(visible)return false;
  if(reported.test(clause)||hearsay.test(after))return true;
  return (kind==='person'||kind==='creature')&&(audible.test(after)||
    /^\s*(?:,\s*)?(?:still |remains? |is )?(?:unseen|invisible|out of sight|hidden from view)\b/i.test(after));
}
const tidy=v=>String(v||'').toLowerCase().replace(/[^\p{L}]+/gu,' ').trim();
// Scope aliases to explicit identification in this clause. Mere proximity
// to a known name is insufficient ("Martha calls another woman over").
function identifiesPerson(names,before,after){
  const preceding=before.match(/([^,;.!?—]+?)\s*[,—(]\s*$/u)?.[1];
  const following=after.match(/^\s*(?:[,—(]\s*|(?:is|named|called|introduces herself as|introduces himself as)\s+)([^,;.!?—)]+)/iu)?.[1];
  return names.some(name=>preceding&&(' '+tidy(preceding)).endsWith(' '+name)||
    following&&(tidy(following)+' ').startsWith(name+' '));
}
export function narrativeIntroductions(text,{location,excluded=[],namedPeople=[],seen=new Set(),legacy=false,spellBell=false,combatAttacks=[],combatOptions=false}={}){
  const names=namedPeople.map(tidy).filter(Boolean);
  const output=[],ignore=excluded.filter(Boolean).map(tidy).filter(Boolean);
  const prose=String(text||'').slice(0,16000).replace(/“[^”\n]{1,1200}”|"[^"\n]{1,1200}"|\x60[^\x60\n]{1,1000}\x60/g,' ').replace(/\*/g,'');
  for(const match of prose.matchAll(introduction)){
    const before=prose.slice(Math.max(0,match.index-90),match.index);
    const label=match[1].replace(/\s+/g,' '),kind=classes.get(match[2].toLowerCase());
    if(!/^(?:a|an|another)\s/i.test(match[0])&&kind!=='object')continue;
    if(indirect.test(before)||kind==='scene'&&!arrivals.test(before)||/^(?:pair|flock|group|picture|drawing|story|rumor) /i.test(label))continue;
    if(/^\s*(?:\?|would\b|might\b|or\b)/i.test(prose.slice(match.index+match[0].length)))continue;
    // A tactical reference to a known attack is not a newly discovered
    // object. Do not suppress physical items or other uses of the same noun.
    if(kind==='object'&&combatAttacks.length){
      const after=prose.slice(match.index+match[0].length,match.index+match[0].length+100);
      // A known attack offered at a specific range or as another attack
      // is a choice, even if declined. Keep physical discoveries distinct.
      if(combatOptions){
        const clause=before.split(/[.!?;]/).at(-1);
        const physical=/\b(?:see|spot|find|notice|appear|reveal|uncover|drop|hold|pick|discover|draw|carry|carri|present|lift|slide|display|show|lay|set|offer|wield)\w*\b/i.test(clause);
        const option=/^\s+(?:(?:is|remains|would be|will be|is still|would still be) (?:within|in|out of|beyond|at) (?:your |its )?(?:normal |long |melee |short |attack )?range\b|(?:qualifies|is eligible) for (?:a |your )?Sneak Attack\b)/i.test(after);
        const followUp=/\b(?:throw|launch|use|make|strike with|attack with)\s*$/i.test(clause)&&
          /^\s+(?:as (?:a |your )?bonus action|with your bonus action|at |against |for (?:a |your )?second attack)/i.test(after);
        const attackName=tidy(label).replace(/^(?:second|another|ranged|melee|thrown) /,'');
        if(!physical&&(option||followUp)&&combatAttacks.some(name=>{
          const known=tidy(String(name||'').replace(/\s*\([^()]*\)\s*$/,''));
          return known===attackName||(followUp&&tidy(label)==='second blade'&&known==='bonus blade');
        }))continue;
      }
      const action=tidy(label).replace(/^(?:ranged|melee|thrown|bonus) /,'');
      if(/^\s+(?:hits?\b|strikes?\b|attacks?\b|throws?\b|range\b|would (?:hit|reach)\b|could (?:hit|reach)\b)/i.test(after)&&
         !/\b(?:you (?:see|spot|find|notice)|appears?|reveals?|uncovers?|drops?|holds?|picks? up)\b/i.test(before.split(/[.!?;]/).at(-1))&&
         combatAttacks.some(name=>tidy(String(name||'').replace(/\s*\([^()]*\)\s*$/,'')).replace(/\s+(?:thrown|melee|ranged)$/,'')===action))continue;
    }
    // A toll is a sound. A visible bell or a different physical object
    // mentioned later still passes through ordinary introduction review.
    if(spellBell&&kind==='object'&&/\bbell$/i.test(label)&&
       !/\b(?:see|spot|notice|find|take|hold|reveal|carr(?:y|ies)|lift|ring|raise|swing|strike|visible|physical)\w*\b/i.test(before.split(/[.!?;]/).at(-1))&&
       /^\s+(?:tolls?|rings?|peals?|sounds?|echoes?|resounds?|booms?|rolls? (?:across|through|over))\b/i.test(prose.slice(match.index+match[0].length)))continue;
    if(!legacy&&onlyMentioned(kind,label,before,prose.slice(match.index+match[0].length,match.index+match[0].length+140)))continue;
    if(kind==='person'&&!legacy&&names.length&&identifiesPerson(names,before,prose.slice(match.index+match[0].length,match.index+match[0].length+160)))continue;
    const key=tidy(label);
    if(ignore.some(name=>name===key||name.endsWith(' '+key)||key.endsWith(' '+name)))continue;
    const id='illustration:'+createHash('sha256').update(JSON.stringify([location||null,kind,key])).digest('hex').slice(0,28);
    if(seen.has(id)||output.some(sub=>sub.id===id))continue;
    output.push({kind,id,label});
    if(output.length>=8)break;
  }
  return output;
}
