// Local accounts are counted in whole copper. Preserve cp-only older imports
// until a real transaction rewrites their purse. Unknown is never zero.
function amount(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw Object.assign(new Error('A known, nonnegative whole-copper amount is required.'), {code:'INVALID_ACTION'});
  }
  return value;
}

export function copperPurse(value) {
  amount(value);
  return {gp:Math.floor(value / 100), sp:Math.floor(value % 100 / 10), cp:value % 10};
}

export function purseCopper(actor) {
  const coins = actor?.currency;
  const keys = coins && typeof coins === 'object' && !Array.isArray(coins) ? Object.keys(coins) : [];
  if (!keys.length || !keys.every(k => ['gp','sp','cp'].includes(k))) {
    throw Object.assign(new Error('Actual purse contents must be known.'), {code:'INVALID_ACTION'});
  }
  const coin = k => Object.hasOwn(coins,k) ? amount(coins[k]) : 0;
  return amount(100 * coin('gp') + 10 * coin('sp') + coin('cp'));
}
