// Account discovery controls model availability. These documented fallbacks only
// describe reasoning settings; they never add a model to the account catalogue.
// Checked 2026-12-11: https://developers.openai.com/api/docs/guides/deployment-checklist
// and https://developers.openai.com/api/docs/guides/reasoning . Unknown model IDs
// use the provider default unless the account catalogue advertises capabilities.
const EFFORTS = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
const DOCUMENTED = {
  'gpt-6.3-astra': ['low', 'medium', 'high', 'xhigh', 'max'],
  'gpt-6.2-astra': ['low', 'medium', 'high', 'xhigh', 'max'],
  'gpt-6.2-sol': ['low', 'medium', 'high', 'xhigh', 'max'],
  'gpt-6.1-terra': ['none', 'low', 'medium', 'high', 'xhigh', 'max'],
  'gpt-6-luna': ['none', 'low', 'medium', 'high', 'xhigh', 'max'],
};
const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);

export function reasoningCapabilities(model) {
  if (!model || typeof model !== 'object') return { efforts: [], source: 'unavailable', defaultEffort: null };
  let advertised;
  for (const key of ['reasoningEfforts', 'supported_reasoning_efforts', 'reasoning_efforts']) {
    if (own(model, key)) { advertised = model[key]; break; }
  }
  if (advertised === undefined && own(model.capabilities, 'reasoning_efforts')) advertised = model.capabilities.reasoning_efforts;
  if (advertised !== undefined) {
    const candidates = Array.isArray(advertised) ? advertised.map(value => typeof value === 'string' ? value : value?.reasoning_effort || value?.effort) : [];
    const efforts = [...new Set(candidates.filter(value => EFFORTS.has(value)))];
    const preferred = model.defaultReasoningEffort ?? model.default_reasoning_effort;
    return { efforts, source: model.reasoningSource === 'documented-model' ? 'documented-model' : 'account-catalogue', defaultEffort: efforts.includes(preferred) ? preferred : null };
  }
  const efforts = DOCUMENTED[model.slug] || [];
  return { efforts: [...efforts], source: efforts.length ? 'documented-model' : 'provider-default', defaultEffort: efforts.length ? 'medium' : null };
}

export function publicModelEntry(row) {
  const result = { slug: row.slug, display_name: row.display_name };
  const modalities=row.input_modalities??row.capabilities?.input_modalities;
  if(Array.isArray(modalities)&&modalities.every(v=>typeof v==='string'))result.imageInput=modalities.includes('image');
  else if(typeof row.supports_image_input==='boolean')result.imageInput=row.supports_image_input;
  const capability = reasoningCapabilities(row);
  if (capability.source === 'account-catalogue' || capability.efforts.length) {
    result.reasoningEfforts = capability.efforts;
    result.reasoningSource = capability.source;
    result.defaultReasoningEffort = capability.defaultEffort;
  }
  return result;
}

export function selectedReasoningEffort(model, requested) {
  const { efforts, defaultEffort } = reasoningCapabilities(model);
  if (requested === undefined) return efforts.includes('high') ? 'high' : defaultEffort;
  if (requested === null || requested === '') return null;
  if (typeof requested !== 'string' || !efforts.includes(requested)) {
    throw Object.assign(new Error('That thinking setting is not supported by the selected model. Choose an available setting.'), { code: 'unsupported_reasoning_effort' });
  }
  return requested;
}

export function modelSelectionStatus(models, model, reasoningEffort) {
  const selected = (models || []).find(entry => entry.slug === model);
  let effort = null, error = null;
  if (selected) {
    try { effort = selectedReasoningEffort(selected, reasoningEffort); }
    catch (failure) { error = { code: failure.code, message: failure.message }; }
  }
  return {
    model: model || null,
    available: !!selected,
    reasoningEffort: effort,
    reasoningEfforts: selected ? reasoningCapabilities(selected).efforts : [],
    error: error || (model && !selected ? { code: 'model_unavailable', message: 'Your selected model is unavailable in the current account catalogue. Refresh models or choose another model.' } : null),
  };
}
