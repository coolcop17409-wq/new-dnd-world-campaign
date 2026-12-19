import {missingTitle} from './estate-title.mjs';
import {dispatchConflict} from './delivery-times.mjs';
import {isDeepStrictEqual} from 'node:util';
import {purseCopper} from './purse.mjs';
import {publicRollRecord} from './roll-record.mjs';

const words = value => value.toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
const plainText = value => value.replace(/[*_\x60]/g,'').replace(/[−–]/g,'-').replace(/\s+/g,' ').trim();
const hypothetical = /^(?:example\b|e\.g\.|if (?:you|they|he|she|the|a)\b|suppose\b|hypothetical\b)/i;
const target = /\bDC\s*[:=]?\s*(\d{1,3})\b/i;
const result = /\b(success(?:ful)?|succeed(?:s|ed)?|fail(?:ed|ure|s)?)\b/i;
const arithmetic = /(?<![\w.])(\d{1,4})\s*([+-])\s*(\d{1,3})\s*(?:=|for(?: a total of)?|total(?:s|ing)?)\s*(-?\d{1,5})\b/g;
// In "rolls were 97 on a d100", 97 is a face. The last zero of d100
// cannot also be treated as a face following d10.
const rolled = /\b(?:roll(?:ed|s)?(?:\s+(?:of|was|were|is))?|d(?:4|6|8|10|12|20|100)\b|nat(?:ural)?)\s*(?:[:=]\s*)?(?:an?\s+)?(\d{1,4})(?![.\d]*\w)/ig;
const rollWord = /\b(?:roll(?:s|ed)?|d(?:4|6|8|10|12|20|100)|natural|DC|saving throw|check|initiative|attack roll)\b/i;
const completed = /\b(?:you|he|she|they|we|I) (?:have )?rolled\b|\b(?:you|they|he|she) (?:pass(?:es|ed)?|fail(?:s|ed)?|beat) (?:the )?DC\s*\d+|\b(?:passed|failed|made|succeeded on) (?:the |your |a |an )?(?:[\w'-]+ ){0,2}(?:save|check|saving throw)\b|\b(?:check|save|saving throw) (?:succeeds|fails|succeeded|failed)\b/i;
const rollFailure = 'Your report of a completed check, roll or result does not match the public dice receipts. Use the actual public faces, modifiers, totals and outcome. Do not expose hidden results or invent a check. If a roll is needed, call the proper tool and respect player dice.';

function correctResult(roll, sentence) {
  const dc = sentence.match(target), outcome = sentence.match(result);
  if (dc && Number(dc[1])!==roll.dc) return false;
  if (outcome && roll.result && /^(?:Success|Failure)$/.test(roll.result) &&
      /^fail/i.test(outcome[1])!==(roll.result==='Failure')) return false;
  return true;
}

// Prior rolls can substantiate an explicit recap, never a new attempt. Keep
// them separate from the current turn's receipts and reference only the same
// campaign's public, arithmetically valid results.
export function recapRolls(store, state, input) {
  if (!/\b(?:last|recap|summari[sz]e|history|earlier|previous|remind|what (?:was|happened|did)|rolled|result|did (?:I|he|she|we|they))\b/i.test(input)) return [];
  const rows=store.db.prepare("SELECT revision, json_extract(evidence_json,'$.rolls') AS rolls, json_extract(evidence_json,'$.outcomes') AS outcomes FROM accepted_events WHERE campaign_id=? AND revision<=? ORDER BY revision DESC LIMIT 20")
    .all(state.id,state.revision);
  return rows.flatMap(row=>{
    const results=JSON.parse(row.outcomes||'[]');
    return JSON.parse(row.rolls||'[]').flatMap(r=>publicRollRecord([r],results)
      .map(record=>({...record,revision:row.revision,player:r.actorId===state.character.id})));
  }).slice(0,32);
}

function checkRollTable(text,receipts) {
  let columns;
  for (const line of text.split(/\r?\n/)) {
    if (!line.includes('|')) { columns=null; continue; }
    const cells=plainText(line).trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim().toLowerCase());
    const face=cells.findIndex(c=>/^(?:(?:die |d20 )?face|d20|roll)$/.test(c));
    const modifier=cells.findIndex(c=>/^(?:mod(?:ifier)?|bonus)$/.test(c));
    const total=cells.indexOf('total');
    if(face>=0 && modifier>=0 && total>=0) {
      columns=[face,modifier,total];continue;
    }
    if(!columns)continue;
    const values=columns.map(i=>cells[i]);
    if(!values.every(s=>/^[+-]?\d+$/.test(s)))continue;
    const [n,m,t]=values.map(Number);
    if(!receipts.some(r=>r.faces.includes(n)&&r.modifier===m&&r.total===t&&correctResult(r,line)))return rollFailure;
  }
  return null;
}

// A combat list contains independent claims. A Constitution DC in the
// next bullet must not be imposed on the preceding attack or damage roll.
// Keep wrapped prose together so a line break cannot hide a false claim.
const combatRows = /\r?\n(?=[ \t]*(?:[-+*][ \t]+|\d+[.)][ \t]+|\||#{1,6}[ \t]+))/;
const printedDice = /\b(\d{1,2})d(\d{1,4})[ \t]*\((\d+(?:[ \t]*,[ \t]*\d+)*)\)[ \t]*(?:([+-])[ \t]*(\d+)[ \t]*)?=[ \t]*(-?\d+)\b/gi;
function matchesDice(row,count,faces,modifier,total){
  return row.count===Number(count)&&row.modifier===modifier&&row.total===Number(total)&&
    row.faces.join(',')===faces.replace(/[ \t]/g,'');
}

// Only the die size on an otherwise exact, unambiguous public poison roll
// can be repaired locally. Never infer faces, modifiers, HP or a new result.
export function verifiedCombatText(ctx,text){
  if(!ctx.localTurns||!ctx.changed||!ctx.evidence.outcomes.some(o=>o.action==='bite'&&o.poison?.dice))return text;
  const rolls=publicRollRecord(ctx.evidence.rolls,ctx.evidence.outcomes).filter(r=>r.purpose==='poison damage');
  return text.replace(/^([ \t]*(?:[-+*][ \t]+)?[*_]*Poison(?: damage)?[*_]*:[*_]*[ \t]*)(\d{1,2})d(\d{1,4})([ \t]*\((\d+(?:[ \t]*,[ \t]*\d+)*)\)[ \t]*=[ \t]*[*_]*(\d+)\b)/gim,
    (line,label,count,sides,math,faces,total)=>{
      const rows=rolls.filter(r=>matchesDice(r,count,faces,0,total));
      return rows.length===1?label+count+'d'+rows[0].sides+math:line;
    });
}

function checkDice(ctx,plain,publicRolls) {
  // "Ren rolled …, you rolled …" contains two independent claims. Keep the
  // player-only receipt filter local to its clause, in either word order.
  const clauses = plain.split(/(?<=[.!?])\s+(?!success\b|failure\b)|,?\s+(?=ahead of |behind (?:[A-Z][a-z]+)|versus )/i)
    .flatMap(line => hypothetical.test(line) ? [line] :
      line.split(/(?:[,;]\s*(?:(?:and|but|while)\s+)?|\s+(?:and|but|while)\s+)(?=[\p{L}'’-]+ (?:have )?rolled\b)/iu));
  for (const sentence of clauses) {
    if (hypothetical.test(sentence) && !/\b(?:you (?:actually |already )?(?:rolled|succeeded|failed))\b/i.test(sentence)) continue;
    if(ctx.localTurns&&!ctx.ooc)for(const [,count,sides,faces,sign,amount,total] of sentence.matchAll(printedDice)){
      const bonus=sign?Number(sign+amount):0;
      if(!publicRolls.some(r=>r.sides===Number(sides)&&matchesDice(r,count,faces,bonus,total)))return rollFailure;
    }
    const figures=[...sentence.matchAll(arithmetic)], mentions=[...sentence.matchAll(rolled)];
    const attackRoll=ctx.localTurns&&figures.length>0&&/\b(?:vs\.?|against)\s+AC\s*\d+/i.test(sentence);
    const claim=attackRoll||completed.test(sentence) || /\b(?:check|roll|save)\b.{0,48}\b(?:success|failure)\b/i.test(sentence) ||
      figures.length && (rollWord.test(sentence)||result.test(sentence)) || mentions.length && !/\b(?:please roll|would roll|could roll|roll a d|you need|to roll|roll \d+d)\b/i.test(sentence);
    if (!claim) continue;
    const self=/\b(?:you(?: have)? rolled|your (?:initiative|roll)|you (?:fail(?:ed)?|pass(?:ed)?) (?:the |your )?(?:check|save|DC))\b/i.test(sentence);
    const current=self ? publicRollRecord(ctx.evidence.rolls.filter(r=>r.actorId===ctx.state.character.id),ctx.evidence.outcomes) : publicRolls;
    const prior=ctx.ooc && !ctx.changed ? (ctx.recapRolls||[]).filter(r=>!self||r.player) : [];
    const rows = [...current,...prior].filter(r=>correctResult(r,sentence));
    if (!rows.length) return rollFailure;
    for (const [,face,sign,amount,total] of figures) {
      if (!rows.some(r=>(!attackRoll||r.sides===20)&&r.total===Number(total) && r.modifier===Number(sign+amount) &&
          (r.total-r.modifier===Number(face)))) return rollFailure;
    }
    for (const [,value] of mentions) {
      if (!rows.some(r=>r.faces.includes(Number(value)) || r.total===Number(value))) return rollFailure;
    }
    const total=sentence.match(/\b(?:total(?:ed|ling)?|for a total of)\s*(?:is|was|:|=)?\s*(-?\d+)/i);
    if (total && !rows.some(r=>r.total===Number(total[1]))) return rollFailure;
    const explicit=sentence.match(/\b(?:modifier|bonus)\s*(?:is|was|of|:|=)?\s*([+-]?\d+)\b/i);
    if (explicit && !rows.some(r=>r.modifier===Number(explicit[1]))) return rollFailure;
    const mode=sentence.match(/\b(?:with|at) (advantage|disadvantage)\b/i);
    if (mode && !rows.some(r=>r.mode===mode[1].toLowerCase())) return rollFailure;
    if (figures.length===1 && mentions.length===1 &&
        !rows.some(r=>r.total===Number(figures[0][4])&&r.faces.includes(Number(mentions[0][1]))))return rollFailure;
  }
  return null;
}

// Keep descriptions, dialogue and possibilities in the DM's voice. Check
// concrete completed operations against actual deltas, even on a mixed turn.
export function checkTurnFacts(ctx,text) {
  const plain = plainText(text);
  const rolls = publicRollRecord(ctx.evidence.rolls,ctx.evidence.outcomes);
  const rows=ctx.localTurns&&(ctx.base?.combat||ctx.state.combat)?text.split(combatRows).map(plainText):[plain];
  const issue = checkRollTable(text,[...rolls,...(ctx.ooc && !ctx.changed ? ctx.recapRolls||[] : [])]) ||
    rows.some(row=>checkDice(ctx,row,rolls))&&rollFailure;
  if (issue) return issue;
  const title=missingTitle(ctx,plain);
  if(title)return title;
  const timing=dispatchConflict(ctx,plain);
  if(timing)return timing;
  const {state,base}=ctx, a=state.character, b=base.character;
  for (const sentence of plain.split(/(?<=[.!?])\s+/)) {
    if (hypothetical.test(sentence)) continue;
    if (/^(?:[“"'‘(]*\s*)?(?:do|did|would|could|will|can|should|might|may) you\b[^?]*\?$/i.test(sentence.trim())) continue;
    const paid=sentence.match(/\byou (?:have |just )?(?:spent|paid|spend|pay|hand(?:ed)? over) (?:the )?(\d+(?:\.\d{1,2})?)\s*(gp|sp|cp|gold|silver|copper)\b/i);
    if (paid) {
      if(isDeepStrictEqual(a.currency,b.currency))return 'No such payment was applied to the character purse.';
      const factor={gold:100,gp:100,silver:10,sp:10,copper:1,cp:1}[paid[2].toLowerCase()];
      // Compare simple statements to the exact change. A multi-leg exchange
      // may also include sale proceeds, change or a second payment.
      if (!/(\d+)\s*(gp|sp|cp|gold|silver|copper)\b/i.test(plain.replace(paid[0],''))) {
        let net;
        try { net=purseCopper(b)-purseCopper(a); } catch { return 'Cannot verify the claimed payment.'; }
        if(net!==Math.round(Number(paid[1])*factor))return 'Use the actual purse change for this transaction.';
      }
    }
    const cast=sentence.match(/\byou (?:have |just )?(?:cast|casted) (?:your |the )?([\p{L}' -]+)/iu);
    if (cast && !/^(?:eyes|gaze|glance|doubt|shadow|net|line|vote)\b/i.test(cast[1])) {
      const spell=a.spells?.find(s=>words(cast[1]).startsWith(words(s.name)));
      const applied=ctx.evidence.outcomes.some(o=>
        o.action==='cast' && (!spell||o.spellId===spell.id) ||
        o.actorId===a.id && o.kind==='mechanical-resolution' && o.sourceId &&
          (!spell || o.sourceId===spell.id || words(o.sourceId)===words(spell.name)) ||
        o.reaction==='shield' && (!spell||spell.id==='shield'));
      if(!applied)return 'There is no matching cast recorded on this turn. Do not report that a spell was cast.';
    }
    if (/\b(?:you (?:have )?(?:lose|lost|take|took|heal|regain|recover)|your (?:hp|hit points) (?:fall|drop|rise)\w* to) \d+\s*(?:hp|hit points|(?:\w+ )?damage)\b/i.test(sentence)
        && isDeepStrictEqual(a.hp,b.hp) && !ctx.evidence.outcomes.some(row=>row?.damage===0))
      return 'The claimed change in player HP was not recorded.';
    if (/\byou (?:have |just )?(?:arrive(?:d)? at|travel(?:led|ed)? to|reach(?:ed)? (?:the )?(?:city|town|village) of|complete(?:d)? (?:a |your )?(?:long|short) rest|accepted (?:the|a) (?:quest|contract|job)|discovered|unlock(?:ed)? (?:the|a) (?:gate|door|chest))\b/i.test(sentence)
      && !ctx.changed) return 'The saved turn contains no change for this completed action.';
    if (/\b(?:you (?:have )?(?:spend|spent|use|used|expend|expended)|you['’]ve used) (?:your |a |one |the |last |first[- ]level |1st[- ]level )*(?:spell slot|sorcery point|martial point|hit die|second wind|action surge)\b/i.test(sentence)
      && isDeepStrictEqual(a.resources,b.resources)) return 'The claimed resource spend did not occur.';
    if (!ctx.changed && /\byou (?:successfully|manage(?:d)? to|succeeded in)\b/i.test(sentence))
      return 'There is no successful operation in the recorded turn.';
  }
  return null;
}

export function sheetConfirmation(ctx) {
  const hero=ctx.state.character;
  const gained=ctx.evidence.outcomes.find(row=>row.kind==='level-up');
  if (!gained) return '';
  const previous = new Set(ctx.base.character.spells.map(s=>s.id));
  const learned = hero.spells.filter(s=>!previous.has(s.id)).map(s=>s.name);
  const changed=hero.resources.filter(r=>ctx.base.character.resources.find(old=>old.id===r.id)?.max!==r.max);
  const newFeatures = hero.features.filter(r=>!ctx.base.character.features.some(o=>o.id===r.id)).map(r=>r.name);
  return ['**'+hero.class+' · Level '+hero.level+'**',learned.length?'You learned '+learned.join(', ')+'.':'',
    newFeatures.length?'New features include '+newFeatures.join(', ')+'.':'',
    ['HP '+hero.hp.current+'/'+hero.hp.max,...changed.map(r=>r.name+' '+r.current+'/'+r.max)].join(' · ')
  ].filter(Boolean).join('\n\n');
}

const gainLanguage = /\b(?:level(?:s|led|ed)?(?:[ -]up| \d+)|advancement|milestone|learn(?:ed)?|added to (?:the|your) (?:sheet|spell|character)|you (?:reach|are now|advanced to) (?:a )?\w+ \d+|sorcery points?|hit dice|spell slots?)\b/i;
export function withSheetConfirmation(ctx,narration,onlyLevel) {
  const confirmation=sheetConfirmation(ctx);
  if (!confirmation) return narration;
  if (onlyLevel) return confirmation;
  const story=narration.split(/(?<=[.!?])\s+|\n+/).filter(s=>!gainLanguage.test(s)).join(' ').trim();
  return [story,confirmation].filter(Boolean).join('\n\n');
}

export function unverifiedGain(ctx,text,catalog) {
  if (ctx.state.character.level!==ctx.base.character.level) return false;
  const plain=plainText(text);
  for (const [,name,number] of plain.matchAll(/\byou(?:['’]ve| have)? (?:reach(?:ed)?|advance(?:d)? to|are now|become) (?:a )?([a-z]+) (?:level )?(\d{1,2})\b/ig)) {
    const part=ctx.state.character.classes?.find(c=>c.id===name.toLowerCase());
    if(part && Number(number)!==part.level || name.toLowerCase()===ctx.state.character.class?.toLowerCase() && Number(number)!==ctx.state.character.level) return true;
  }
  if (/\b(?:you(?: have)? (?:reach(?:ed)?|advance(?:d)? to|gain(?:ed)?) (?:a )?(?:[\w'-]+ )?(?:level )?\d{1,2})(?!\d)/i.test(plain)
      && /\b(?:level|sheet|spell|advancement|milestone)\b/i.test(plain)) return true;
  if (/\b(?:spell|magic missile|[\w'-]+) (?:was|has been|is now) added to (?:your|the) (?:sheet|character|spellbook|spell list)\b/i.test(plain)) return true;
  const learned=plain.match(/\byou(?:['’]ve| have)? (?:just )?(?:learned|learnt|now know) (?:the spell )?([^.!?\n]{2,100})/i);
  if (!learned) return false;
  const label=words(learned[1]);
  if (ctx.state.character.spells.some(s=>label.startsWith(words(s.name)))) return false;
  return /\b(?:spell|level|milestone|sorc(?:erer)?|advancement|sheet)\b/i.test(plain+' '+ctx.request.input) ||
    catalog?.spells?.some(s=>label===words(s.name));
}
