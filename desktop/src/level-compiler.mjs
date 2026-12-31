import { previewCharacter, multiclassIssues } from './character-creator.mjs';
import { validateCharacterCatalog } from './character-catalog.mjs';
import { markTraining } from './training-options.mjs';
import {hasSourceLevels,sourceLevelInput,sourceMatches} from './source-level.mjs';
import {isValenthia} from './valenthia.mjs';

// Keep the creator as the single source of class tables, spell availability,
// prerequisites and derived statistics. Only decisions earned at this level
// may be added to the saved build. Never accept a model-provided character.
const fields = ['classId','subclassId','learnSpells','replaceSpells','prepareSpells','choices','hpGain'];
const tag = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 240;
const plain = value => value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const only = (row, keys) => plain(row) && Object.keys(row).every(k => keys.includes(k));
const names = values => Array.isArray(values) && values.length <= 50 && values.every(tag);
const normalize = value => value.trim().toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-');
const issue = (path, code, message) => ({path, code, message});
const emptyRequirements = () => ({groups:[], asi:[], subclasses:[], classes:[], spells:null});
const rejected = (path, code, message) => ({
  ready:false, issues:[issue(path,code,message)], requirements:emptyRequirements(),
  previous:null, compiled:null, choices:null, summary:null
});

function validInput(input) {
  if (!only(input, fields) || (input.classId != null && !tag(input.classId))
    || (input.subclassId != null && !tag(input.subclassId))
    || (input.learnSpells != null && !names(input.learnSpells))
    || (input.prepareSpells != null && !names(input.prepareSpells))
    || (input.replaceSpells != null && (!Array.isArray(input.replaceSpells) ||
      !input.replaceSpells.every(r => only(r,['from','to']) && tag(r.from) && tag(r.to))))) return false;
  const choices = input.choices ?? {};
  if (!plain(choices) || Object.keys(choices).length > 80) return false;
  return Object.entries(choices).every(([key,value]) => {
    if (!tag(key) || ['__proto__','prototype','constructor'].includes(key)) return false;
    if (key !== 'asi') return names(value);
    if (value == null) return true;
    if (value.kind === 'feat') return only(value,['kind','featId']) && tag(value.featId);
    return value.kind === 'ability' && only(value,['kind','increases'])
      && only(value.increases,['str','dex','con','int','wis','cha'])
      && Object.values(value.increases).every(Number.isSafeInteger);
  });
}

// A name is a convenience only where exactly one eligible printing matches.
function findRecord(rows, input) {
  const key = normalize(input);
  const exact = rows.find(row => row.id.toLowerCase() === input.trim().toLowerCase());
  if (exact) return exact;
  const matches = rows.filter(row => normalize(row.name) === key ||
    (row.runtimeId && normalize(row.runtimeId) === key));
  return matches.length === 1 ? matches[0] : null;
}

function applySpells(build, catalog, changes, classId, request, issues) {
  const learn = changes.learnSpells ?? [], replace = changes.replaceSpells ?? [];
  if (!request) {
    if (learn.length || replace.length || changes.prepareSpells?.length)
      issues.push(issue('learnSpells','NO_SPELLCASTING','This class level grants no spell selections.'));
    return;
  }
  const eligible = new Set(request.spellOptions);
  const pool = catalog.spells.filter(row => eligible.has(row.id));
  build.spells ??= {};
  const picks = build.spells[classId] ??= {};
  const resolve = (input, field) => {
    const spell = findRecord(pool, input);
    if (!spell) issues.push(issue(field,'SPELL_UNAVAILABLE',
      `Choose an eligible ${request.className} spell. “${input}” does not uniquely match an available spell at this level.`));
    return spell;
  };
  if (replace.length > 1 || (replace.length && request.mode !== 'known')) {
    issues.push(issue('replaceSpells','SPELL_REPLACEMENT','Only one previously known leveled spell can be replaced on gaining a level in a known-spell class.'));
  } else if (replace.length) {
    const old = resolve(replace[0].from, 'replaceSpells'), next = resolve(replace[0].to, 'replaceSpells');
    const index = picks.known?.indexOf(old?.id) ?? -1;
    if (index < 0 || !next?.level || picks.known.includes(next.id))
      issues.push(issue('replaceSpells','SPELL_REPLACEMENT','Replace a leveled spell you already know in this class with a different, new leveled spell.'));
    else picks.known[index] = next.id;
  }
  for (const value of learn) {
    const spell = resolve(value,'learnSpells');
    if (!spell) continue;
    const field = spell.level === 0 ? 'cantrips' : request.mode === 'book' ? 'spellbook' : 'known';
    if (field === 'known' && request.mode !== 'known') {
      issues.push(issue('learnSpells','PREPARE_INSTEAD',`${request.className} prepares leveled spells. Specify the full prepared list to change it.`));
    } else (picks[field] ??= []).push(spell.id);
  }
  if (changes.prepareSpells != null) {
    if (!['prepared','book'].includes(request.mode))
      issues.push(issue('prepareSpells','NO_PREPARATION',`${request.className} does not prepare spells.`));
    else picks.prepared = changes.prepareSpells.map(name => resolve(name,'prepareSpells')?.id).filter(Boolean);
  }
}

function newRequirements(result, priorGroups, classId, subclasses) {
  markTraining(result.requirements.groups,result.character,priorGroups);
  const req = result.requirements.classes.find(c => c.classId === classId);
  const spells = result.choices.spells?.[classId] || {};
  const groups = result.requirements.groups.filter(g => !priorGroups.has(g.id) || priorGroups.get(g.id).count < g.count);
  const needed = field => Math.max(0, req[field] - (spells[field]?.length || 0));
  return {
    groups, subclasses, classes: req ? [req] : [],
    asi:result.requirements.asi.filter(row => row.characterLevel === result.character.level),
    spells:req ? {classId, mode:req.mode, maxSpellLevel:req.maxSpellLevel, prepared:req.prepared,
      cantrips:needed('cantrips'), known:needed('known'), spellbook:needed('spellbook')} : null
  };
}

function describeSpellCount(error, requirements) {
  if (error.code !== 'SPELL_COUNT') return error;
  const kind = error.path.split('.').at(-1), pending = requirements.spells?.[kind];
  if (!pending || kind === 'prepared') return error;
  const label = {cantrips:'cantrip', known:'known spell', spellbook:'spellbook spell'}[kind];
  return {...error, message:`Choose ${pending} more ${label}${pending === 1 ? '' : 's'} for ${requirements.classes[0].className} level ${requirements.classes[0].level}.`};
}

function updateHitDice(build, oldLevel, face) {
  if (face == null && (!build.hpMethod || build.hpMethod === 'fixed')) return;
  const faces = build.hpMethod === 'manual' || build.hpMethod === 'mixed'
    ? build.hpRolls.slice() : Array(oldLevel - 1).fill(null);
  faces.push(face ?? null);
  build.hpRolls = faces;
  build.hpMethod = faces.includes(null) ? 'mixed' : 'manual';
}

function sameClassHistory(actor, previous) {
  return actor?.level === previous.level && actor.speciesId === previous.speciesId &&
    Array.isArray(actor.classes) && actor.classes.length === previous.classes.length &&
    previous.classes.every((row, index) => {
      const current = actor.classes[index];
      return current?.id === row.id && current.level === row.level &&
        (current.subclassId ?? null) === row.subclassId &&
        (!actor.classLevels || actor.classLevels[row.id] === row.level);
    }) && (!actor.classLevels || Object.keys(actor.classLevels).length === previous.classes.length);
}

function pinned(state, catalog) {
  // loadCharacterCatalog has already verified the file against its manifest.
  // Older saves may have recorded the digest in provenance only.
  const pin = state.initialization?.characterCatalog;
  const source = state.initialization?.characterProvenance;
  return /^[a-f0-9]{64}$/.test(catalog.sha256)
    && (pin?.sha256 ?? source?.catalogueSHA256) === catalog.sha256
    && (source?.catalogueSHA256 == null || source.catalogueSHA256 === catalog.sha256)
    && [pin?.id,source?.catalogueId].every(id => id == null || id === catalog.id)
    && [pin?.version,source?.catalogueVersion].every(v => v == null || v === catalog.version)
    && [pin?.edition,source?.edition,state.rules?.edition].every(v => v == null || v === '2014');
}

export function planLevel(state, catalog, changes = {}) {
  if (!validInput(changes))
    return rejected('changes','INVALID_LEVEL_CHOICES','Supply only class, spell, subclass, HP and newly earned choices.');
  const source = state?.progression?.characterChoices ?? state?.initialization?.characterChoices;
  const imported = hasSourceLevels(state);
  if(isValenthia(state)&&changes.hpGain!=null)
    return rejected('hpGain','FIXED_HP','Use fixed class HP plus Constitution for this campaign. Omit any die face.');
  if (!imported && (!source || state.sourceImport))
    return rejected('character','MISSING_CREATION_CHOICES','This save has no supported local character build. Keep its original sheet and history intact.');
  try { validateCharacterCatalog(catalog); }
  catch { return rejected('catalog','CATALOG_INVALID','A verified 2014 character catalogue is required.'); }
  if (!imported && !pinned(state, catalog))
    return rejected('catalog','CATALOG_MISMATCH','The saved character and installed 2014 catalogue do not match. Restore the matching catalogue before advancing.');
  let inputSource;
  try { if (imported) inputSource=sourceLevelInput(state,catalog); }
  catch (error) {
    return rejected('character','SOURCE_LEVEL_HISTORY',error.code==='LEVEL_DRIFT'?error.message:'Verify the imported class history and training before leveling.');
  }
  const preview=inputSource?.preview ?? (build=>previewCharacter(build,catalog));
  let before;
  try { before = preview(inputSource?.build ?? source); }
  catch { return rejected('character','BUILD_INVALID','The saved class choices could not be read. Check the original character build.'); }
  const previous = before.character;
  if (!previous || before.issues.length)
    return rejected('character','BUILD_INVALID',`Resolve the saved character choices before leveling. ${before.issues[0]?.message || ''}`);
  if (!(imported ? sourceMatches(state.character,previous) : sameClassHistory(state.character,previous)))
    return rejected('character','CLASS_HISTORY_MISMATCH','The current sheet and saved build disagree on species, class, subclass or level. Check the saved history before advancing.');
  if (previous.level >= 20)
    return rejected('classId','LEVEL_CAP','This character has reached the level 20 limit.');
  const input = changes.classId ?? (previous.classes.length === 1 ? previous.classes[0].id : '');
  const cls = findRecord(catalog.classes, normalize(input) === 'sorc' ? 'sorcerer' : input);
  const classId = cls?.id;
  const build = before.choices;
  if (!cls)
    return rejected('classId','CLASS_REQUIRED','Choose which class gains the level. You can advance an existing class or enter an eligible new one.');
  let row = build.classes.find(item => item.classId === classId);
  if (!row) {
    const candidates = [...previous.classes,cls];
    const blocked = multiclassIssues(candidates,previous.abilities,cls,previous.level+1);
    if (blocked.length) return {ready:false,issues:blocked,requirements:emptyRequirements(),
      previous,compiled:null,choices:null,summary:null};
    if (Object.keys(previous.abilities).some(stat=>previous.abilities[stat]!==state.character.abilities?.[stat]))
      return rejected('abilities','ABILITY_HISTORY_MISMATCH','Reconcile the saved ability scores with the character build before entering another class.');
    row = {classId,level:0};
    build.classes.push(row);
  }
  if (changes.hpGain != null && (!Number.isSafeInteger(changes.hpGain) || changes.hpGain < 1 || changes.hpGain > cls.hitDie))
    return rejected('hpGain','HP_ROLL_FACE',`Enter your d${cls.hitDie} result before modifiers, or use fixed hit points.`);

  const issues = [];
  const order = build.classOrder?.length ? build.classOrder : build.classes.flatMap(c => Array(c.level).fill(c.classId));
  build.classOrder = [...order, classId];
  row.level += 1;
  const subclasses = row.level === cls.subclassLevel
    ? catalog.subclasses.filter(s => s.classId === classId).map(({id,name}) => ({id,name})) : [];
  if (changes.subclassId != null) {
    const selected = findRecord(catalog.subclasses.filter(s => s.classId === classId), changes.subclassId);
    if (!selected || (row.subclassId && row.subclassId !== selected.id) || row.level < cls.subclassLevel)
      return rejected('subclassId','SUBCLASS_INVALID','Choose only a subclass available at the new level. Previously chosen subclasses are retained.');
    row.subclassId = selected.id;
  }
  updateHitDice(build, previous.level, changes.hpGain);

  const priorGroups = new Map(before.requirements.groups.map(g => [g.id,g]));
  build.choices ??= {};
  // Early single-class builds could store Expertise outside the choice map.
  // Preserve the original owner's picks when that shorthand becomes ambiguous.
  if(build.classes.length>1&&previous.classes.length===1){
    const owner='class.'+previous.classes[0].id+'.expertise';
    const chosen=priorGroups.get(owner)?.selected;
    if(chosen?.length)build.choices[owner]??=chosen.slice();
  }
  for (const [key,selected] of Object.entries(changes.choices ?? {})) {
    if (key === 'asi') {
      if (selected) (build.asi ??= []).push({classId,level:row.level,...structuredClone(selected)});
      continue;
    }
    // A group can grow (e.g. Metamagic). Keep all earlier selections in order
    // even if the caller supplied only the newly chosen options.
    const old = priorGroups.get(key)?.selected || [];
    const full = old.every((id,i) => selected[i] === id);
    build.choices[key] = full ? selected.slice() : [...old,...selected];
  }

  const draft = preview(build);
  const spellClass = draft.requirements.classes.find(c => c.classId === classId);
  applySpells(build,catalog,changes,classId,spellClass,issues);
  const result = preview(build);
  const compiled = result.character;
  if (!compiled || compiled.level !== previous.level + 1)
    return rejected('character','BUILD_INVALID',result.issues[0]?.message || 'The level gain could not be verified.');
  const requirements = newRequirements(result,priorGroups,classId,subclasses);
  for (const key of Object.keys(changes.choices ?? {})) {
    if (key !== 'asi' && !requirements.groups.some(g => g.id === key))
      issues.push(issue(`choices.${key}`,'LOCKED_CHOICE','Only selections newly earned at this level may be supplied.'));
  }
  issues.push(...result.issues.map(err => {
    if(err.code==='CHOICE_COUNT'){
      const group=requirements.groups.find(g=>'choices.'+g.id===err.path);
      if(group?.exact&&priorGroups.get(group.id)?.selected.length&&group.selected.length<group.count)
        return {...err,message:group.label+' requires '+(group.count-group.selected.length)+' more. Keep your previous selections.'};
    }
    return describeSpellCount(err,requirements);
  }));
  const summary = {
    classId, className:cls.name, fromLevel:previous.level, toLevel:compiled.level,
    fromClassLevel:row.level - 1, toClassLevel:row.level
  };
  if (issues.length) return {ready:false,issues,requirements,previous,compiled:null,choices:null,summary};
  const gained=key=>compiled[key].filter(id=>!previous[key].includes(id));
  const training={
    skills:compiled.skills.filter(s=>s.proficient&&!previous.skills.find(old=>old.id===s.id)?.proficient).map(s=>s.name),
    tools:gained('toolProficiencies'),languages:gained('languages'),expertise:gained('expertise')
  };
  if(Object.values(training).some(items=>items.length))summary.training=training;
  Object.assign(summary,{
    hpGain:compiled.hp.max-previous.hp.max, hpMethod:changes.hpGain == null ? 'fixed' : 'manual',
    learnedSpells:compiled.spells.filter(spell => !previous.spells.some(old => old.id === spell.id)).map(s => s.name),
    newFeatures:compiled.features.filter(feature => !previous.features.some(old => old.id === feature.id)).map(f => f.name)
  });
  return {ready:true,issues,requirements,previous,compiled,choices:result.choices,summary,...(imported?{sourcePin:inputSource.pin}:{})};
}
