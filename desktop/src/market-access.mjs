// A dormant preparation package cannot acquire stock or act as a seller.
// A signal makes a blocked review eligible. Only an actual review can reopen it.
const inactive = value => /\b(?:unassigned|unbound|dormant|closed|blocked|suspended|ended|cancelled|canceled|withdrawn|inactive|unavailable)\b/i.test(value || '');
export const dealerKey = lot => JSON.stringify([lot.settlement,lot.dealer]);
export const saleReleased=lot=>{
  const status=String(lot.status||'').trim().toLowerCase();
  return /^(?:prepared )?(?:open (?:owner-authorized )?sale|available for sale|available · owner-authorized sale|for sale)(?: · |$)/.test(status)&&
    !/conditional|pending|withdraw|reserved|not (?:offered|for sale)|retained/.test(status)&&!lot.hold;
};
export const unbound = row => /^(?:unassigned|unbound)(?:\b|_)/i.test(String(row?.settlement ?? row?.raw?.Settlement ?? '').trim()) ||
  /\b(?:unassigned|unbound|dormant)\b/i.test(row?.raw?.Status || row?.status || '');

export function marketOpen(domains,lot) {
  if (!lot || unbound(lot)) return false;
  const dealer=domains.marketReviews?.[dealerKey(lot)];
  if (!dealer) return !domains.sourceRefs?.['trackers/csv/magic-shops/dealers.csv'];
  return !unbound(dealer) && dealer.closed!==true && dealer.open!==false &&
    !inactive(dealer.status) && !inactive(dealer.lastOutcome) && !inactive(dealer.raw?.Status) &&
    Number.isSafeInteger(dealer.nextDay) && dealer.nextDay>=0;
}

export function currentOffer(quote) {
  return !!quote && !quote.cancelled && !quote.canceled && !quote.revoked && !quote.expired &&
    !quote.cancelledAt && !quote.withdrawn && quote.active!==false &&
    (!quote.status || ['active','open','offered','valid'].includes(String(quote.status).toLowerCase()));
}
