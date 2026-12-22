// Numerical and selection facts for 2014 class features. No campaign mutation,
// dice, imported book prose, or permission to perform the selected abilities.
const list = value => Array.isArray(value) ? value : [];
const slug = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ARTISANS = ["alchemist's supplies", "brewer's supplies", "calligrapher's supplies", "carpenter's tools", "cartographer's tools", "cobbler's tools", "cook's utensils", "glassblower's tools", "jeweler's tools", "leatherworker's tools", "mason's tools", "painter's supplies", "potter's tools", "smith's tools", "tinker's tools", "weaver's tools", "woodcarver's tools"];
const GAMES = ['dice set', 'dragonchess set', 'playing card set', 'three-dragon ante set'];
const BANNED_SPELLS = ['goodberry', 'create-food-and-water', 'create-or-destroy-water', 'purify-food-and-drink'];

/** Called after starting/multiclass proficiencies, before feats and Expertise.
 * The privileged compiler supplies group(), which validates submitted IDs and
 * returns only eligible selections. Sets/arrays are the compiler's local state.
 */
export function classSupplementRequirements(ctx) {
  const { classes, catalog, group, issue } = ctx;
  const skills = ctx.skills || new Set(), tools = ctx.tools || new Set();
  const languages = ctx.languages || new Set(), expertise = ctx.expertise || new Set();
  const savingThrows = ctx.savingThrows || new Set(), proficiencies = ctx.proficiencies || [];
  const extraSpellGrants = [], resources = [], features = [], knownReductions = {};
  const skillIds = list(catalog.skills).map(s => typeof s === 'string' ? s : s.id);
  const languageIds = list(catalog.languages).map(s => typeof s === 'string' ? s : s.id);
  const toolIds = list(catalog.tools).map(s => typeof s === 'string' ? s : s.id);
  const availableArtisans = ARTISANS.filter(t => toolIds.includes(t));
  const spellBans = new Set([...BANNED_SPELLS, ...list(catalog.policy?.bannedSpellIds)]);
  const spellPool = list(catalog.spells).filter(s => s.eligible !== false && !spellBans.has(s.id) && !spellBans.has(s.runtimeId || slug(s.name)));
  const chosenSecrets = new Set();
  const addProf = (...items) => items.forEach(v => { if (!proficiencies.includes(v)) proficiencies.push(v); });
  const addTool = value => { tools.add(value); addProf(value); };
  function record(c, suffix, name, selected = [], atLevel = c.level) {
    const owner = list(c.features).find(f => f.name === name) || c.subclass || c;
    features.push({ id: `creation-${c.id}-${suffix}`, name, classId: c.id, subclassId: c.subclass?.id,
      level: atLevel, source: [owner.source, owner.page != null ? `p. ${owner.page}` : null].filter(Boolean).join(', '),
      description: selected.length ? `Selected: ${selected.join(', ')}.` : 'Proficiencies are included in the character sheet.',
      automation: 'reference', supported: false, selections: [...selected] });
  }
  function chooseSkills(c, suffix, label, count, from = skillIds, double = false) {
    const selected = group(`subclass.${c.id}.${suffix}`, label, 'skill', count, from.filter(id => !skills.has(id)), {allOptions:from});
    selected.forEach(id => { skills.add(id); if (double) expertise.add(id); });
    record(c, suffix, label, selected);
    return selected;
  }
  function chooseTools(c, suffix, label, count, from = availableArtisans) {
    const selected = group(`subclass.${c.id}.${suffix}`, label, 'tool', count, from.filter(id => !tools.has(id)), {allOptions:from});
    selected.forEach(addTool); record(c, suffix, label, selected); return selected;
  }
  function chooseLanguages(c, suffix, label, count) {
    const selected = group(`subclass.${c.id}.${suffix}`, label, 'language', count, languageIds.filter(id => !languages.has(id)), {allOptions:languageIds});
    selected.forEach(id => languages.add(id)); record(c, suffix, label, selected); return selected;
  }
  function skillOrLanguage(c, from) {
    const key = `subclass.${c.id}.bonus-proficiency`;
    const branch = group(`${key}.kind`, `${c.subclass.name}: skill or language`, 'feature-choice', 1, ['skill', 'language']);
    if (branch[0] === 'skill') chooseSkills(c, 'bonus-skill', `${c.subclass.name}: skill`, 1, from);
    if (branch[0] === 'language') chooseLanguages(c, 'bonus-language', `${c.subclass.name}: language`, 1);
  }
  function toolWithReplacement(c, tool) {
    if (tools.has(tool)) chooseTools(c, 'artisan-replacement', `${c.subclass.name}: replacement artisan tool`, 1);
    else addTool(tool);
  }
  function wisdomSave(c, minimum) {
    if (c.level < minimum) return;
    if (savingThrows.has('wis')) group(`subclass.${c.id}.save`, `${c.subclass.name}: replacement saving throw`, 'ability', 1, ['int', 'cha'].filter(a => !savingThrows.has(a))).forEach(a => savingThrows.add(a));
    else savingThrows.add('wis');
  }
  function secrets(c, atLevel, count, name, reduceKnown) {
    const maxLevel = Math.ceil(atLevel / 2);
    const eligible = spellPool.filter(s => s.level <= maxLevel && !chosenSecrets.has(s.id));
    const id = `class.${c.id}.magical-secrets.${atLevel}`;
    const selected = group(id, `${name} (bard ${atLevel}; spell level 0–${maxLevel})`, 'spell', count, eligible.map(s => s.id));
    for (const spellId of selected) {
      const spell = eligible.find(s => s.id === spellId); if (!spell) continue;
      chosenSecrets.add(spellId);
      extraSpellGrants.push({ spell, ability: 'cha', classId: 'bard', mode: 'known', grantId: id, acquiredAtClassLevel: atLevel });
    }
    if (reduceKnown) knownReductions.bard = (knownReductions.bard || 0) + count;
    record(c, `magical-secrets-${atLevel}`, name, selected.map(id => spellPool.find(s => s.id === id)?.name || id), atLevel);
  }
  for (const c of classes) {
    const name = c.subclass?.name || '', id = c.subclass?.id || '';
    if (c.id === 'wizard' && c.level >= 18) {
      const book = new Set(list(ctx.spells?.wizard?.spellbook));
      const chooseBookSpells = (suffix, label, spellLevel, count) => {
        const options = spellPool.filter(s => s.level === spellLevel && list(s.classes).includes('wizard'));
        const selected = group(`class.wizard.${suffix}`, label, 'spell', count, options.map(s => s.id));
        for (const selectedId of selected) if (!book.has(selectedId)) issue?.('spells.wizard.spellbook', 'FEATURE_SPELLBOOK_REQUIRED', `${label}: each selected spell must be in the wizard spellbook.`);
        return selected.map(id => options.find(s => s.id === id)).filter(Boolean);
      };
      const mastery = [
        ...chooseBookSpells('spell-mastery.1', 'Spell Mastery: first-level spell', 1, 1),
        ...chooseBookSpells('spell-mastery.2', 'Spell Mastery: second-level spell', 2, 1)
      ];
      record(c, 'spell-mastery', 'Spell Mastery', mastery.map(s => s.name), 18);
      for (const spell of mastery) extraSpellGrants.push({ spell, ability: 'int', classId: 'wizard', mode: 'mastery', grantId: 'class.wizard.spell-mastery', usesSpellSlot: false, atWill: true, requiresPrepared: true, castAtLevel: spell.level });
      if (c.level >= 20) {
        const signature = chooseBookSpells('signature-spells', 'Signature Spells: two third-level spells', 3, 2);
        record(c, 'signature-spells', 'Signature Spells', signature.map(s => s.name), 20);
        for (const spell of signature) {
          const resourceId = `signatureSpell-${spell.runtimeId || slug(spell.name)}`;
          resources.push({ id: resourceId, name: `Signature Spell: ${spell.name}`, max: 1, current: 1, recovery: 'short rest', classId: 'wizard', automation: 'reference' });
          extraSpellGrants.push({ spell, ability: 'int', classId: 'wizard', mode: 'signature', grantId: 'class.wizard.signature-spells', resourceId, usesSpellSlot: false, castAtLevel: 3, alwaysPrepared: true, countsAgainstPrepared: false });
        }
      }
    }
    if (c.id === 'bard') {
      if (/college of lore/i.test(name) && c.level >= 3) chooseSkills(c, 'bonus-skills', 'College of Lore: three skills', 3);
      if (/college of lore/i.test(name) && c.level >= 6) secrets(c, 6, 2, 'Additional Magical Secrets', false);
      for (const threshold of [10, 14, 18]) if (c.level >= threshold) secrets(c, threshold, 2, 'Magical Secrets', true);
      if (/college of valor/i.test(name) && c.level >= 3) addProf('medium armor', 'shields', 'martial weapons');
      if (/college of swords/i.test(name) && c.level >= 3) addProf('medium armor', 'scimitar');
    }
    if (c.id === 'warlock') {
      if (/hexblade/i.test(name)) addProf('medium armor', 'shields', 'martial weapons');
      for (let spellLevel = 6; spellLevel <= 9; spellLevel++) {
        const atLevel = spellLevel * 2 - 1; if (c.level < atLevel) continue;
        const grantId = `class.warlock.mystic-arcanum.${spellLevel}`, resourceId = `mysticArcanum${spellLevel}`;
        const eligible = spellPool.filter(s => s.level === spellLevel && list(s.classes).includes('warlock'));
        const selected = group(grantId, `Mystic Arcanum: level ${spellLevel} spell`, 'spell', 1, eligible.map(s => s.id));
        for (const spellId of selected) { const spell = eligible.find(s => s.id === spellId); if (spell) extraSpellGrants.push({ spell, ability: 'cha', classId: 'warlock', mode: 'arcanum', grantId, resourceId, castAtLevel: spellLevel, usesSpellSlot: false }); }
        resources.push({ id: resourceId, name: `Mystic Arcanum (${spellLevel})`, max: 1, current: 1, recovery: 'long rest', classId: 'warlock' });
        record(c, `mystic-arcanum-${spellLevel}`, `Mystic Arcanum (${spellLevel})`, selected.map(id => spellPool.find(s => s.id === id)?.name || id), atLevel);
      }
    }
    if (!c.subclass) continue;
    if (c.id === 'cleric') {
      if (/^(Life|Nature|Tempest|War|Forge|Order|Twilight) Domain$/.test(name)) addProf('heavy armor');
      if (/^(Death|Tempest|War|Twilight) Domain$/.test(name)) addProf('martial weapons');
      if (name === 'Forge Domain') addTool("smith's tools");
      if (name === 'Knowledge Domain') { chooseSkills(c, 'knowledge-skills', 'Blessings of Knowledge: skills with expertise', 2, ['arcana', 'history', 'nature', 'religion'], true); chooseLanguages(c, 'knowledge-languages', 'Blessings of Knowledge: languages', 2); }
      if (name === 'Arcana Domain') skills.add('arcana');
      if (name === 'Nature Domain') chooseSkills(c, 'nature-skill', 'Acolyte of Nature: skill', 1, ['animal-handling', 'nature', 'survival']);
      if (name === 'Order Domain') chooseSkills(c, 'order-skill', 'Order Domain: skill', 1, ['intimidation', 'persuasion']);
      if (name === 'Peace Domain') chooseSkills(c, 'peace-skill', 'Implement of Peace: skill', 1, ['insight', 'performance', 'persuasion']);
    }
    if (c.id === 'fighter') {
      if (name === 'Arcane Archer' && c.level >= 3) chooseSkills(c, 'arcane-archer-lore', 'Arcane Archer Lore: skill', 1, ['arcana', 'nature']);
      if (name === 'Battle Master' && c.level >= 3) chooseTools(c, 'student-of-war', 'Student of War: artisan tool', 1);
      if (name === 'Rune Knight' && c.level >= 3) { addTool("smith's tools"); languages.add('Giant'); }
      if (name === 'Cavalier' && c.level >= 3) skillOrLanguage(c, ['animal-handling', 'history', 'insight', 'performance', 'persuasion']);
      if (name === 'Samurai' && c.level >= 3) { skillOrLanguage(c, ['history', 'insight', 'performance', 'persuasion']); wisdomSave(c, 7); }
      if (/banneret/i.test(name) && c.level >= 7) { if (skills.has('persuasion')) chooseSkills(c, 'royal-envoy', 'Royal Envoy: replacement skill', 1, ['animal-handling', 'insight', 'intimidation', 'performance']); else skills.add('persuasion'); expertise.add('persuasion'); }
    }
    if (c.id === 'rogue' && c.level >= 3) {
      if (name === 'Assassin') { addTool('disguise kit'); addTool("poisoner's kit"); }
      if (name === 'Mastermind') { addTool('disguise kit'); addTool('forgery kit'); chooseTools(c, 'gaming-set', 'Master of Intrigue: gaming set', 1, GAMES.filter(t => toolIds.includes(t))); chooseLanguages(c, 'intrigue-languages', 'Master of Intrigue: languages', 2); }
      if (name === 'Scout') for (const skill of ['nature', 'survival']) { skills.add(skill); expertise.add(skill); }
    }
    if (c.id === 'artificer' && c.level >= 3) {
      if (name === 'Alchemist') toolWithReplacement(c, "alchemist's supplies");
      if (name === 'Artillerist') toolWithReplacement(c, "woodcarver's tools");
      if (name === 'Armorer' || name === 'Battle Smith') toolWithReplacement(c, "smith's tools");
      if (name === 'Armorer') addProf('heavy armor');
      if (name === 'Battle Smith') addProf('martial weapons');
    }
    if (c.id === 'monk' && c.level >= 3) {
      if (/ascendant dragon/i.test(name)) chooseLanguages(c, 'tongue-of-dragons', 'Tongue of Dragons: language', 1);
      if (/drunken master/i.test(name)) { skills.add('performance'); addTool("brewer's supplies"); }
      if (/kensei/i.test(name)) {
        chooseTools(c, 'way-of-the-brush', 'Way of the Brush: artisan tool', 1, ["calligrapher's supplies", "painter's supplies"]);
        const eligible = list(catalog.equipment).filter(e => e.damageDice && !e.magic && !e.campaignRestricted && !e.selectableGroup && ['simple', 'martial'].includes(e.weaponCategory) && (e.name === 'Longbow' || !list(e.properties).some(p => ['heavy', 'h', 'special', 's'].includes(slug(p)))));
        const isRanged = e => Number(e.rangeNormal) > 0 && !list(e.properties).some(p => ['thrown', 't'].includes(slug(p)));
        const chosen = new Set();
        for (const [suffix, label, options] of [['melee', 'melee weapon', eligible.filter(e => !isRanged(e))], ['ranged', 'ranged weapon', eligible.filter(isRanged)]]) {
          group(`subclass.monk.kensei.${suffix}`, `Kensei: ${label}`, 'equipment', 1, options.map(e => e.id)).forEach(eid => chosen.add(eid));
        }
        for (const threshold of [6, 11, 17]) if (c.level >= threshold) group(`subclass.monk.kensei.${threshold}`, `Kensei: additional weapon at monk ${threshold}`, 'equipment', 1, eligible.filter(e => !chosen.has(e.id)).map(e => e.id)).forEach(eid => chosen.add(eid));
        const names = [...chosen].map(eid => eligible.find(e => e.id === eid)?.name).filter(Boolean); addProf(...names); record(c, 'kensei-weapons', 'Kensei weapons', names);
      }
    }
    if (c.id === 'ranger') {
      if (/fey wanderer/i.test(name) && c.level >= 3) chooseSkills(c, 'otherworldly-glamour', 'Otherworldly Glamour: skill', 1, ['deception', 'performance', 'persuasion']);
      if (/gloom stalker/i.test(name)) wisdomSave(c, 7);
    }
    if (c.id === 'wizard' && /bladesing/i.test(name) && c.level >= 2) {
      addProf('light armor'); skills.add('performance');
      const eligible = list(catalog.equipment).filter(e => e.damageDice && !e.magic && !e.campaignRestricted && !e.selectableGroup && ['simple', 'martial'].includes(e.weaponCategory) && !list(e.properties).some(p => ['two-handed', '2h'].includes(slug(p))) && (!Number(e.rangeNormal) || list(e.properties).some(p => ['thrown', 't'].includes(slug(p)))));
      const selected = group('subclass.wizard.bladesinging-weapon', 'Training in War and Song: one-handed melee weapon', 'equipment', 1, eligible.map(e => e.id));
      selected.forEach(eid => addProf(eligible.find(e => e.id === eid).name)); record(c, 'training-in-war-and-song', 'Training in War and Song', selected);
    }
  }
  return { extraSpellGrants, resources, features, knownReductions };
}
