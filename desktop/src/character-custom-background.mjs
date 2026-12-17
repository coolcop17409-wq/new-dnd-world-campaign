// A 2014 custom background keeps its own proficiency choices while selecting
// its feature and (only in package mode) equipment from source-defined owners.
export function customBackgroundRequirements({ background, catalog, group, equipmentMethod = 'package' }) {
  if (background?.id !== 'custom-background-phb') return background;
  const options = catalog.backgrounds.filter(b => b.id !== background.id);
  const featureId = group('background.custom-feature', 'Custom background: feature source', 'background', 1, options.filter(b => b.features?.length).map(b => ({ id: b.id, name: b.name })))[0];
  const selectedFeature = options.find(b => b.id === featureId);
  let selectedEquipment;
  if (equipmentMethod === 'package') {
    const equipmentId = group('background.custom-equipment', 'Custom background: equipment package', 'background', 1, options.filter(b => b.startingEquipmentRules?.length || b.startingEquipmentFixed?.length).map(b => ({ id: b.id, name: b.name })))[0];
    selectedEquipment = options.find(b => b.id === equipmentId);
  }
  return {
    ...background,
    features: selectedFeature ? [
      ...(selectedFeature.features || []),
      { id: `custom-background-feature-${selectedFeature.id}`, name: 'Custom background feature', source: selectedFeature.source, page: selectedFeature.page, level: 1, description: `Feature selected from ${selectedFeature.name}.`, referenceOnly: true }
    ] : [],
    featRules: structuredClone(selectedFeature?.featRules || []),
    featRulesMode: selectedFeature?.featRulesMode || 'alternatives',
    grantedFeats: structuredClone(selectedFeature?.grantedFeats || []),
    grantedFeatCount: selectedFeature?.grantedFeatCount || 0,
    additionalSpells: structuredClone(selectedFeature?.additionalSpells || []),
    startingGold: selectedEquipment?.startingGold || 0,
    startingEquipmentRules: structuredClone(selectedEquipment?.startingEquipmentRules || []),
    startingEquipmentFixed: structuredClone(selectedEquipment?.startingEquipmentFixed || []),
    customFeatureBackgroundId: selectedFeature?.id || null,
    customEquipmentBackgroundId: selectedEquipment?.id || null
  };
}
