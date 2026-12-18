// Source-bound initialization of a local fork. Current HP/resources come from
// the verified playable packet; CSV baselines supply only static sheet facts.
// No source is executed and no acquisition, roll or elapsed time is invented.
const copy = value => structuredClone(value);
const slug = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const need = (condition, message) => { if (!condition) throw Object.assign(new Error(message), { code: 'SOURCE_CHARACTER_INVALID' }); };
const integer = value => Number.isSafeInteger(value) && value >= 0;
const RULES = 'campaign/continuity/rules-combat-recovery.md';
const JOURNAL = 'data/characters/events.csv';
const INVENTORY_ANNEX = 'archive/continuity/accepted-d325-d462/inventory.md';
const CLASS_DICE = { barbarian:12, fighter:10, paladin:10, ranger:10, rogue:8, cleric:8, bard:8, druid:8, monk:8, warlock:8, artificer:8, sorcerer:6, wizard:6 };

export function sourceSheetRows(input) {
  const rows = []; let row = [], field = '', quoted = false;
  input = String(input).replace(/^\uFEFF/, '');
  for (let i = 0; i <= input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else { need(c !== undefined, 'Unterminated source CSV value.'); field += c; }
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',' || c === '\n' || c === undefined) {
      row.push(field.replace(/\r$/, '')); field = '';
      if (c !== ',') { rows.push(row); row = []; }
    } else field += c;
  }
  return rows;
}

function knownClasses(rows, level) {
  // Milestone IDs repeat class numbers after the prose; they are evidence IDs,
  // not a second set of character levels.
  const description = (rows[1]?.join(' ') || '').split(/\bAccepted\b/i)[0];
  const classes = [...description.matchAll(/\b(Barbarian|Bard|Cleric|Druid|Fighter|Monk|Paladin|Ranger|Rogue|Sorcerer|Warlock|Wizard|Artificer)\s*(\d+)/gi)].map(m => ({ id:m[1].toLowerCase(), name:m[1], level:Number(m[2]) }));
  return new Set(classes.map(c => c.id)).size === classes.length && classes.reduce((sum, c) => sum + c.level, 0) === level ? classes : [];
}

function resourceOrigins(actor) {
  const classes = { actionSurge:'fighter', secondWind:'fighter', superiorityDice:'fighter', psiRecovery:'rogue', psionicEnergyDice:'rogue', psychicWhispers:'rogue', rage:'barbarian', channelDivinity:'cleric', harnessDivinePower:'cleric' };
  for (const pool of actor.resources) {
    if (pool.id === 'knowledgeFromPastLife') pool.origin = { kind:'species', speciesId:'reborn-vrgr' };
    else if (pool.id === 'shift') pool.origin = { kind:'species', speciesId:'shifter-longtooth-mpmm' };
    else if (pool.id === 'hitDice') pool.origin = { kind:'character' };
    else if (classes[pool.id] || /^spellSlots\d/.test(pool.id)) pool.origin = { kind:'class', classId:classes[pool.id] || 'cleric' };
    if (pool.originalRecovery === undefined && pool.recovery != null) pool.originalRecovery = pool.recovery;
  }
}

function inventoryRows(rows, actor, sourceRef) {
  const headerIndex = rows.findIndex(r => r[0]?.trim().toUpperCase() === 'ITEM');
  if (headerIndex < 0) return [];
  const header = rows[headerIndex].map(s => s.toLowerCase().trim()), index = name => header.indexOf(name), value = (row, name) => row[index(name)] || '';
  const records = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const name = value(row, 'item').trim(), raw = value(row, 'qty').trim(), quantity = Number(raw), source = value(row, 'source').trim();
    if (!name || !/^\d+(?:\.\d+)?$/.test(raw) || !integer(quantity) || /^(gp|sp|cp|currency|tracker)$/i.test(source)) continue;
    // Only a row with an actual acquisition/build source can belong to the
    // inventory table. Later financial, forecast and load tables reuse these
    // columns for numbers and must never become objects merely because column
    // two looks like a quantity.
    if (!/(?:\.pdf\b|\bPDF\b|\bPLAYED\b|\bDay\s*\d|\bD\d{2,}-|player|^Explicit)/i.test(source)) continue;
    const detail = value(row, 'detail / custody'), holder = value(row, 'current holder');
    if (/no longer carried|not carried|transferred to|sold to/i.test(`${detail} ${holder}`) && quantity > 0) continue;
    // A historic custody note is evidence, not an item the actor can give away.
    // Those originals remain in the archive and domain owning records.
    if (/gifted to|left at|staged cache|not acquired|traded\b/i.test(name)) continue;
    // This mixed legacy sheet also contains financial plans and estate works.
    // They remain in the owning records, never physical character equipment.
    if (/production investment|production workers|quarry hoist|loading yard improvements|air-drying racks|sawmill blade|net personal transaction|scenario|gross profit|cogs|operating costs|sales received|acquisition deposit|minimum indirect|maximum possible|direct costs|overhead|cash claim already|booking|private bath|feed resupply|total \(summary|rations purchased Day130|animal feed purchased Day130/i.test(name)) continue;
    const unlimited = actor.id === 'v' && name.toLowerCase() === 'dart' && /^UNLIMITED DARTS/i.test(detail);
    const uncertain = /unconfirmed|verify|do not assume/i.test(`${detail} ${holder}`);
    records.push({ id:`source-item-${actor.id}-${slug(name)}`, name, quantity, description:detail.slice(0,700), sourceDescription:source.slice(0,300), holder:holder.slice(0,300), custody:'source-recorded', equipped:false, identified:true, automation:'reference', sourceReferences:[sourceRef], ...(detail.length>700?{sourceDetailTruncated:true}:{}), ...(unlimited ? { unlimited:true, quantityDisplay:'Unlimited (not tracked)' } : {}), ...(uncertain ? { custodyUncertain:true,transferable:false } : {}) });
  }
  need(new Set(records.map(r => r.name.toLowerCase())).size === records.length, `Ambiguous inventory baseline for ${actor.name}.`);
  return records;
}

function overlayInventory(items, actor, events, day, reference) {
  const owner = actor.id === 'v' ? 'valenthia' : actor.id, names = new Map(items.map(i => [i.name.toLowerCase(), i]));
  const seen = new Set();
  for (const event of events) {
    if (event.owner?.toLowerCase() !== owner || !['inventory','inventory_create'].includes(event.record_type) || event.status !== 'posted') continue;
    need(/^\d+$/.test(event.campaign_day) && Number(event.campaign_day) <= day, 'Inventory event lies after the accepted source pause.');
    need(event.event_id && !seen.has(event.event_id), 'Duplicate inventory event identity.'); seen.add(event.event_id);
    const key = event.target.toLowerCase(); let item = names.get(key);
    if (event.record_type === 'inventory_create') {
      need(!item && /^\d+$/.test(event.absolute_value) && Number(event.absolute_value) > 0 && !event.delta, 'Invalid or duplicated existing acquisition evidence.');
      let evidence; try { evidence = JSON.parse(event.evidence); } catch { need(false, 'Inventory acquisition lacks structured custody evidence.'); }
      need(['source_event','holder','detail'].every(k => typeof evidence[k] === 'string' && evidence[k]), 'Inventory custody evidence is incomplete.');
      item = { id:`source-item-${actor.id}-${slug(event.target)}`, name:event.target, quantity:Number(event.absolute_value), holder:evidence.holder, description:evidence.detail, custody:'source-recorded', equipped:/\bequipped\b/i.test(evidence.detail) && !/unequipped/i.test(evidence.detail), identified:true, automation:'reference', sourceReferences:[{ ...reference, eventId:event.event_id, sourceEvent:evidence.source_event }] };
      names.set(key, item); items.push(item);
    } else {
      need(item && !item.unlimited && !(event.absolute_value && event.delta), `Missing or ambiguous inventory quantity source: ${event.target}.`);
      const quantity = event.absolute_value !== '' ? Number(event.absolute_value) : item.quantity + Number(event.delta || 0);
      need(integer(quantity), `Invalid current inventory quantity: ${event.target}.`); item.quantity = quantity;
      item.sourceQuantityProvenance = { ...reference, eventCount:(item.sourceQuantityProvenance?.eventCount || 0)+1,lastEventId:event.event_id };
    }
  }
  return items.filter(i => i.quantity > 0);
}

function attackProfiles(rows, actor, reference, ruleReference) {
  const start = rows.findIndex(r => r[0]?.startsWith('ATTACKS & COMBAT'));
  if (start < 0) return [];
  const result = [];
  for (const row of rows.slice(start + 2)) {
    if (!row[0]) break;
    const [name, bonus, damageText, detail = ''] = row;
    const damage = /^(\d+)d(\d+)([+-]\d+)?\s+(\w+)$/.exec(damageText || '');
    if (!/^-?\d+$/.test(bonus) || !damage) continue;
    const psychic = actor.id === 'v' && /(?:Psychic|Bonus) Blade/.test(name), dart = actor.id === 'v' && name === 'Dart (thrown)', ranged = /\(thrown\)/.test(name), bonusAction = /^Bonus Blade/.test(name);
    const attack = { id:`source-${actor.id}-${slug(name)}`, ...(actor.id === 'v' ? {itemId:'inherited-silver-sword'} : {}), name, attackBonus:Number(bonus), damage:{ count:Number(damage[1]), sides:Number(damage[2]), modifier:Number(damage[3] || 0), type:damage[4] }, actionType:bonusAction ? 'bonus' : 'action', ranged, range:ranged ? psychic ? 60 : dart ? 20 : null : 5, reach:5, ...(dart ? { longRange:60, unlimitedAmmunition:true } : {}), description:detail, sourceReferences:[reference, ...(actor.id === 'v' ? [ruleReference] : [])], supported:psychic || dart, automation:psychic || dart ? 'automated' : 'reference', sourceRequirements:actor.id === 'v' ? ['sword-channel', ...(bonusAction ? ['psychic-blade-bonus'] : psychic ? ['psychic-blade-attack'] : [])] : ['source-effect-validation'] };
    result.push(attack);
  }
  return result;
}

function spellProfiles(rows, reference) {
  return rows.filter(r => /^\d$/.test(r[0]) && r[1] && /^(Known|Prepared|Confirmed in play|Always [Pp]repared)/.test(r[2] || '') && !/not currently prepared|not prepared|candidate/i.test(r[2])).map(r => ({ id:slug(r[1]), name:r[1], level:Number(r[0]), known:true, prepared:true, classId:'cleric', castingAbility:'wis', spellAttackModifier:8, spellSaveDC:16, sourceStatus:r[2], description:[r[3],r[4]].filter(Boolean).join('\n'), supported:false, automation:'reference', sourceReferences:[reference], ...(r[1] === 'Revivify' ? { sourceApprovedRevival:{ actionType:'action', range:'touch', maximumDeadMinutes:1, componentCostCp:30000, componentConsumed:true, campaignRecipientCheck:true } } : {}) }));
}

function currentItemState(actors, head, reference) {
  const v = actors.find(a => a.id === 'v'), cirren = actors.find(a => a.id === 'cirren');
  const add = (actor, pool) => { need(!actor.resources.some(r => r.id === pool.id), 'A shared item charge pool cannot be initialized twice.'); actor.resources.push(pool); };
  for (const [id, namePattern] of [['sending-v-tamsin',/^Sending Stones \(matched pair\)$/],['sending-v-meret',/^Sending Stones — new matched pair, V\/Meret$/]]) {
    const current = head.state.item_state?.[id], item = v?.inventory.find(i => namePattern.test(i.name));
    if (!current || !item) { if (v) v.sourceUnknowns.push(id); continue; }
    item.sharedPairId = id; item.resourceId = id; item.sourceCustody = current.custody; item.transferable = false; item.sourceReferences.push(reference);
    const verifiedCustody = id === 'sending-v-tamsin' ? 'one V, one Tamsin, shared pair' : 'one V, one Meret, shared pair';
    if (current.custody === verifiedCustody) {
      // This actor holds one physical stone. The distant matching stone stays
      // with its named holder; both share exactly one resource pool. Giving a
      // whole pair requires a supported custody transition, not item stacking.
      item.sourceQuantity = item.quantity; item.quantity = 1; item.localQuantity = 1; item.custody = 'carried'; delete item.custodyUncertain;
      // The sheet's holder column can contain an older recharge journal. The
      // verified live split above identifies the carrier of this stone.
      item.holder = v.name;
    } else { item.custody = 'source-recorded'; item.custodyUncertain = true; v.sourceUnknowns.push(`${id}-localCustody`); }
    add(v,{ id, name:item.name, current:current.current, max:current.max, recovery:'dawn', originalRecovery:'dawn', origin:{kind:'item',itemId:item.id}, sharedPairId:id, recharge:{mode:'full',itemId:item.id}, sourceReferences:[reference] });
  }
  const helm = head.state.item_state?.['helm-teleportation'];
  if (helm) {
    // The packet specifically identifies the current attuned holder. Title and
    // custody stay distinct; never derive charge counts from old item notes.
    const item = cirren?.inventory.find(i => i.name === 'Helm of Teleportation');
    if (item && /^Cirren, attuned; V title, party use$/.test(helm.custody)) {
      item.custody = 'carried'; delete item.custodyUncertain; item.holder = cirren.name; item.ownerId = 'v'; item.attuned = true; item.attunedTo = cirren.id; item.resourceId = 'helm-teleportation'; item.sourceReferences.push(reference);
      add(cirren,{id:'helm-teleportation',name:'Helm of Teleportation charges',current:helm.current,max:helm.max,recovery:'dawn',originalRecovery:'dawn',origin:{kind:'item',itemId:item.id},recharge:{count:1,sides:3,modifier:0,requiresAttunement:true,itemId:item.id},sourceReferences:[reference]});
    } else if (cirren) cirren.sourceUnknowns.push('helmCurrentCustody');
  }
  for (const [id, pattern] of [['cloak-protection',/Cloak of Protection/i],['luckstone',/Stone of Good Luck|Luckstone/i]]) {
    const record = head.state.item_state?.[id], item = v?.inventory.find(i => pattern.test(i.name));
    if (item && record?.custody === 'Valenthia, attuned') { if(item.custodyUncertain){delete item.custodyUncertain;delete item.transferable;} item.custody = 'carried'; item.attuned = true; item.attunedTo = 'v'; item.sourceReferences.push(reference); }
  }
}

/** Returns an enriched clone. Evidence remains source text, not new local play. */
export function enrichSourceActors({ state, head, profile, readText, sourceReference } = {}) {
  need(state && head?.state && profile && typeof readText === 'function' && typeof sourceReference === 'function', 'Verified source actor inputs are required.');
  const next = copy(state), actors = [next.character, ...next.party, ...next.world.actors];
  const eventRows = sourceSheetRows(readText(JOURNAL)), eventHeaders = eventRows.shift();
  const events = eventRows.filter(r => r.some(Boolean)).map(row => Object.fromEntries(eventHeaders.map((h, i) => [h, row[i] || ''])));
  const rules = readText(RULES), annex = readText(INVENTORY_ANNEX);
  const ruleReference = sourceReference(RULES);
  for (const actor of actors.filter(a => ['v','fenar','cirren'].includes(a.id))) {
    const path = `trackers/csv/${actor.id}/${actor.id}-character.csv`, rows = sourceSheetRows(readText(path)), ref = sourceReference(path);
    const classes = knownClasses(rows, actor.level);
    if (classes.length) { actor.classes = classes; actor.classLevels = Object.fromEntries(classes.map(c => [c.id,c.level])); actor.class = classes.map(c => c.name).join(' / '); }
    else actor.sourceUnknowns.push('classLevelAllocation');
    for (const row of rows.slice(0, 8)) for (let i = 0; i < row.length - 1; i += 2) {
      if (/^SPEED(?: \(FT\))?$/.test(row[i]) && actor.speed == null && /^\d+$/.test(row[i+1])) { actor.speed = Number(row[i+1]); actor.sourceUnknowns = actor.sourceUnknowns.filter(k => k !== 'speed'); }
      if (row[i] === 'PROFICIENCY' && /^\d+$/.test(row[i+1])) actor.proficiencyBonus = Number(row[i+1]);
    }
    const hd = actor.resources.find(r => r.id === 'hitDice');
    if (classes.length && hd && (hd.current === hd.max || classes.length === 1)) {
      actor.hitDice = { current:hd.current, max:hd.max, pools:classes.map(c => ({ classId:c.id, sides:CLASS_DICE[c.id], max:c.level, current:classes.length === 1 ? hd.current : c.level })) };
      actor.sourceUnknowns = actor.sourceUnknowns.filter(k => k !== 'hitDiceAllocation');
    }
    resourceOrigins(actor);
    actor.attacks = attackProfiles(rows, actor, ref, ruleReference);
    const inventoryPath = `trackers/csv/${actor.id}/${actor.id}-inventory.csv`;
    actor.inventory = overlayInventory(inventoryRows(sourceSheetRows(readText(inventoryPath)), actor, sourceReference(inventoryPath)), actor, events, head.state.clock.day, sourceReference(JOURNAL));
    if (actor.id === 'v') {
      actor.ancestry = 'Reborn'; actor.speciesId = 'reborn-vrgr'; actor.attackCount = 1;
      if (rules.includes('Tangible inherited silver sword') && annex.includes('Fenar returns and reequips, V retains sword')) actor.inventory.push({ id:'inherited-silver-sword', name:'Inherited silver sword', quantity:1, custody:'carried', holder:actor.name, equipped:true, channelForPsychicBlades:true, automation:'reference', description:'Existing tangible sword channels the established attacks. No extra weapon bonus or duplicated enchantment.', sourceReferences:[ruleReference,sourceReference(INVENTORY_ANNEX)] });
      else actor.sourceUnknowns.push('inheritedSwordCustody');
      actor.features.push({ id:'source-sneak-attack', name:'Sneak Attack', description:'3d6 once per turn when the actual 2014 eligibility conditions are satisfied. No automatic damage or expenditure.', damageDice:{count:3,sides:6}, supported:false, automation:'reference', sourceReferences:[ref,ruleReference] });
      for (const [name, quantity] of [['Rations (1 day)',head.state.supplies?.ration_days],['Feed (1 day)',head.state.supplies?.feed_days]]) {
        const item = actor.inventory.find(i => i.name === name); if (item && integer(quantity)) { item.quantity = quantity; item.sourceReferences.push(sourceReference(profile.entrypoint || next.sourceImport?.archive?.source?.headPath || 'campaigns/valenthia/live/current.json')); }
      }
    }
    if (actor.id === 'fenar') { actor.ancestry = 'Longtooth Shifter'; actor.speciesId = 'shifter-longtooth-mpmm'; }
    if (actor.id === 'cirren') { const p = 'trackers/csv/cirren/cirren-spells.csv'; actor.spells = spellProfiles(sourceSheetRows(readText(p)),sourceReference(p)); actor.spellcastingAbility = 'wis'; actor.spellAttackModifier = 8; actor.spellSaveDC = 16; }
    actor.sourceReferences.push(ref,sourceReference(inventoryPath),sourceReference(JOURNAL));
    actor.sourceUnknowns = [...new Set(actor.sourceUnknowns)];
  }
  currentItemState(actors,head,sourceReference(next.sourceImport?.archive?.source?.headPath || 'campaigns/valenthia/live/current.json'));
  return next;
}
