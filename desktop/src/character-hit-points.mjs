/** Creation and advancement HP choices. Reported faces are player inputs, never RNG receipts. */
export function characterHitPoints({ classes, classOrder, constitution, hpMethod = 'fixed', hpRolls }, issue) {
  const rows = Array.isArray(classes) ? classes : [];
  const order = Array.isArray(classOrder) ? classOrder : rows.flatMap(c => Array(c.level).fill(c.id));
  const con = Math.floor((constitution - 10) / 2);
  const levels = order.map((classId, index) => ({ characterLevel: index + 1, classId, sides: rows.find(c => c.id === classId)?.hitDie }));
  const validDie = sides => [6, 8, 10, 12].includes(sides);
  const firstLevel = levels[0] || null;
  const rolls = levels.slice(1);
  const fixedBase = levels.reduce((sum, row, index) => sum + (validDie(row.sides) ? Math.max(1, (index === 0 ? row.sides : row.sides / 2 + 1) + con) : 0), 0);
  const requirements = { method: hpMethod, firstLevel, rolls, fixedBase };
  if (!['fixed', 'manual', 'mixed'].includes(hpMethod)) {
    issue('hpMethod', 'HP_METHOD', 'Choose fixed hit points or enter your actual Hit Die rolls.');
    return { base: fixedBase, requirements, reported: false };
  }
  if (hpMethod === 'fixed') {
    if (hpRolls !== undefined && (!Array.isArray(hpRolls) || hpRolls.length)) issue('hpRolls', 'HP_ROLLS_UNUSED', 'Remove reported HP rolls when using fixed hit points.');
    return { base: fixedBase, requirements, reported: false };
  }
  const faces = Array.isArray(hpRolls) ? hpRolls : [];
  if (!Array.isArray(hpRolls) || faces.length !== rolls.length) issue('hpRolls', 'HP_ROLL_COUNT', `Enter exactly ${rolls.length} actual Hit Die rolls, one for each level after first.`);
  // For mixed progression, null means the fixed amount. Keeping this
  // distinct from a reported die face preserves the actual rolling history.
  const mixed = hpMethod === 'mixed';
  if (mixed && (!faces.includes(null) || !faces.some(Number.isSafeInteger)))
    issue('hpRolls', 'HP_ROLL_MIX', 'Mixed hit points require both fixed levels and reported rolls.');
  let base = firstLevel && validDie(firstLevel.sides) ? Math.max(1, firstLevel.sides + con) : 0;
  for (const [index, row] of rolls.entries()) {
    const face = faces[index];
    if (mixed && face === null && validDie(row.sides)) {
      base += Math.max(1, row.sides / 2 + 1 + con);
      continue;
    }
    if (!Number.isSafeInteger(face) || face < 1 || face > row.sides) {
      issue(`hpRolls.${index}`, 'HP_ROLL_FACE', `Level ${row.characterLevel} (${row.classId}): enter an actual d${row.sides} result from 1 to ${row.sides}.`);
      if (validDie(row.sides)) base += Math.max(1, row.sides / 2 + 1 + con);
    } else base += Math.max(1, face + con);
  }
  return { base, requirements, reported: true };
}
