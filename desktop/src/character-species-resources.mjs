// Small, source-versioned numerical grants omitted by the generic reference
// catalogue. These are new-character counters, not permission to use an effect.
// Existing saves and imported character exceptions are never passed here.
const selectedTraits = species => new Set((species?.traits || []).map(t => t.id));
const LATER_AASIMAR = new Set(['necrotic-shroud-vgm','radiant-consumption-vgm','celestial-revelation-necrotic-shroud-mpmm','celestial-revelation-radiant-consumption-mpmm']);

export function speciesFeatureLevel(feature) {
  return LATER_AASIMAR.has(feature.id) ? 3 : feature.level || 1;
}

export function speciesResourceCounters({ species, level, proficiencyBonus, catalog } = {}) {
  if (!species) return [];
  const traits = selectedTraits(species), result = [];
  const add = (id, name, max, recovery, featureId, extra = {}) => {
    const feature = species.traits.find(t => t.id === featureId);
    if (!feature || level < speciesFeatureLevel(feature)) return;
    result.push({ id, name, current:max, max, recovery, originalRecovery:recovery, automation:'reference', supported:false, origin:{kind:'species',speciesId:species.id,featureId,source:species.source,page:species.page}, sourceReferences:[{kind:'character-catalogue',id:catalog?.id,version:catalog?.version,source:species.source,page:species.page,featureId}], ...extra });
  };
  if (species.id === 'reborn-vrgr' && traits.has('knowledge-from-a-past-life-vrgr')) add('knowledgeFromPastLife','Knowledge from a Past Life',proficiencyBonus,'long rest','knowledge-from-a-past-life-vrgr',{dieSize:6});
  if (species.baseName === 'Shifter' && species.source === 'ERLW') add('shift','Shifting',1,'short rest','shifting-erlw');
  if (species.baseName === 'Shifter' && species.source === 'MPMM') {
    const featureId = [...traits].find(id => /^shifting-.*-mpmm$/.test(id));
    if (featureId) add('shift','Shifting',proficiencyBonus,'long rest',featureId);
  }
  if (species.baseName === 'Aasimar' && ['VGM','MPMM'].includes(species.source)) {
    const source = species.source.toLowerCase();
    add('healingHands','Healing Hands',1,'long rest',`healing-hands-${source}`);
    for (const id of traits) if (LATER_AASIMAR.has(id)) add(source === 'mpmm' ? 'celestialRevelation' : id === 'necrotic-shroud-vgm' ? 'necroticShroud' : 'radiantConsumption',species.traits.find(t=>t.id===id).name,1,'long rest',id);
  }
  return result;
}
