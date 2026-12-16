// Explicit species initialization choices from 2014 sources. Mutable benefits
// chosen after a future rest remain reference actions, never automatic play.
const list = value => Array.isArray(value) ? value : [];
const slug = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function speciesSupplementRequirements({ species, level, abilities, catalog, group, skills, tools, languages, proficiencies = [] }) {
  const features = [], resources = [], speeds = {}, naturalAttacks = [];
  let acBonusWithoutHeavyArmor = 0;
  if (!species) return { features, resources, speeds, naturalAttacks, acBonusWithoutHeavyArmor };
  const skillIds = list(catalog.skills).map(x => typeof x === 'string' ? x : x.id);
  const toolIds = list(catalog.tools).map(x => typeof x === 'string' ? x : x.id);
  const weapons = list(catalog.equipment).filter(x => x.weaponCategory && x.damageDice && !x.magic && !x.campaignRestricted && !x.selectableGroup);
  const profBonus = 2 + Math.floor((Math.max(1, level) - 1) / 4);
  const modifier = ability => Math.floor(((abilities?.[ability] || 10) - 10) / 2);
  const walk = typeof species.speed === 'number' ? species.speed : 30;
  const addProf = name => { if (!proficiencies.includes(name)) proficiencies.push(name); };
  const record = (id, name, selections, extra = {}) => features.push({ id: `species-${species.id}-${id}`, name, source: [species.source, species.page != null ? `p. ${species.page}` : null].filter(Boolean).join(', '), level: 1, description: `Selected: ${selections.join(', ')}.`, selections: [...selections], automation: 'reference', supported: false, ...extra });
  function skillChoice(id, name, count) {
    const selected = group(`species.${id}`, name, 'skill', count, skillIds.filter(s => !skills.has(s)), {allOptions:skillIds});
    selected.forEach(s => skills.add(s)); record(id, name, selected);
  }
  function weaponToolChoice(id, name, count) {
    const options = [...toolIds.filter(t => !tools.has(t)).map(t => ({ id: `tool:${t}`, name: t })), ...weapons.filter(w => !proficiencies.some(p => slug(p) === slug(w.name))).map(w => ({ id: `weapon:${w.id}`, name: w.name }))];
    const selected = group(`species.${id}`, name, 'feature-choice', count, options, {allOptions:toolIds.map(t=>({id:'tool:'+t,name:t}))});
    for (const id of selected) {
      if (id.startsWith('tool:')) { const tool = id.slice(5); tools.add(tool); addProf(tool); }
      else { const weapon = weapons.find(w => `weapon:${w.id}` === id); if (weapon) addProf(weapon.name); }
    }
    record(id, name, selected.map(id => options.find(o => o.id === id)?.name || id), { temporaryUntilChangedAfterRest: true });
  }
  if (species.id === 'simic-hybrid-ggr') {
    const first = [{ id: 'manta-glide', name: 'Manta Glide' }, { id: 'nimble-climber', name: 'Nimble Climber' }, { id: 'underwater-adaptation', name: 'Underwater Adaptation' }];
    const later = [...first, { id: 'grappling-appendages', name: 'Grappling Appendages' }, { id: 'carapace', name: 'Carapace' }, { id: 'acid-spit', name: 'Acid Spit' }];
    const selected = group('species.simic-enhancement.1', 'Animal Enhancement: level 1', 'feature-choice', 1, first);
    if (level >= 5) selected.push(...group('species.simic-enhancement.5', 'Animal Enhancement: level 5', 'feature-choice', 1, later.filter(o => !selected.includes(o.id))));
    for (const id of selected) {
      if (id === 'nimble-climber') speeds.climb = walk;
      if (id === 'underwater-adaptation') speeds.swim = walk;
      if (id === 'carapace') acBonusWithoutHeavyArmor = 1;
      if (id === 'grappling-appendages') naturalAttacks.push({ id: 'simic-grappling-appendages', name: 'Grappling Appendages', actionType: 'action', attackBonus: modifier('str') + profBonus, damage: `1d6${modifier('str') < 0 ? '' : '+'}${modifier('str')}`, damageDice: { count: 1, sides: 6, bonus: modifier('str') }, damageType: 'bludgeoning', ability: 'str', reach: 5, range: 5, ranged: false, proficient: true, natural: true, equipped: true, automation: 'reference', supported: false });
      if (id === 'acid-spit') resources.push({ id: 'simicAcidSpit', name: 'Acid Spit', max: Math.max(1, modifier('con')), current: Math.max(1, modifier('con')), recovery: 'long rest', automation: 'reference', saveDC: 8 + modifier('con') + profBonus, damageDice: { count: level >= 17 ? 4 : level >= 11 ? 3 : 2, sides: 10 }, damageType: 'acid' });
    }
    record('animal-enhancement', 'Animal Enhancement', selected.map(id => later.find(o => o.id === id)?.name || id), { amphibious: selected.includes('underwater-adaptation'), grantsFlyingSpeed: false });
  }
  if (['elf-eladrin-mtf', 'eladrin-mpmm'].includes(species.id)) {
    const selected = group('species.eladrin-season', 'Eladrin: current season', 'feature-choice', 1, ['autumn', 'winter', 'spring', 'summer']);
    record('eladrin-season', 'Eladrin season', selected, { temporaryUntilChangedAfterRest: true });
  }
  if (['dhampir-vrgr', 'reborn-vrgr', 'hexblood-vrgr'].includes(species.id) && !list(species.skillChoices).some(c => c.count === 2)) {
    skillChoice('ancestral-legacy', 'Ancestral Legacy: two skills for a new character', 2);
  }
  if (species.id === 'astral-elf-aag') {
    skillChoice('astral-trance.skill', 'Astral Trance: current skill', 1);
    weaponToolChoice('astral-trance.training', 'Astral Trance: current weapon or tool', 1);
  }
  if (species.id === 'githyanki-mpmm') {
    // Existing packs may already encode the skill selection. Weapon/tool is a
    // combined choice, never an extra tool added on top of that permission.
    if (!list(species.skillChoices).some(c => c.count === 1)) skillChoice('astral-knowledge.skill', 'Astral Knowledge: current skill', 1);
    if (!list(species.toolChoices).length) weaponToolChoice('astral-knowledge.training', 'Astral Knowledge: current weapon or tool', 1);
  }
  if (['eladrin-mpmm', 'sea-elf-mpmm', 'shadar-kai-mpmm'].includes(species.id)) weaponToolChoice('trance.training', 'Trance: current weapons or tools', 2);
  if (species.id === 'gith-githyanki-mtf') {
    const selected = group('species.decadent-mastery.kind', 'Decadent Mastery: skill or tool', 'feature-choice', 1, ['skill', 'tool']);
    if (selected[0] === 'skill') skillChoice('decadent-mastery.skill', 'Decadent Mastery: skill', 1);
    if (selected[0] === 'tool') { const picked = group('species.decadent-mastery.tool', 'Decadent Mastery: tool', 'tool', 1, toolIds.filter(t => !tools.has(t)), {allOptions:toolIds}); picked.forEach(t => { tools.add(t); addProf(t); }); record('decadent-mastery', 'Decadent Mastery', picked); }
    const languageIds = list(catalog.languages).map(x => typeof x === 'string' ? x : x.id);
    const language = group('species.decadent-mastery.language', 'Decadent Mastery: language', 'language', 1, languageIds.filter(l => !languages.has(l)), {allOptions:languageIds});
    language.forEach(l => languages.add(l));
  }
  return { features, resources, speeds, naturalAttacks, acBonusWithoutHeavyArmor };
}
