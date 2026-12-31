// A character name, id or class alone never selects another campaign's rulings.
export function isValenthia(s){
  return s?.sourceImport?.mode==='independent-local'&&
    s.sourceImport.archive?.source?.campaignId==='valenthia'&&
    s.initialization?.sourceCampaignId==='valenthia'&&s.character?.id==='v';
}

export function partyDirection(s){
  if(!isValenthia(s))return '';
  if(s.combat)return [
    'Check eligible Sneak Attack once per turn, including a separately triggered off-turn attack. Verify current advantage, disadvantage, weapon, adjacency, reaction and the turn of prior use. Offer legal positioning or Hide before an intended sneak attack only with cover or obscurity. Invisibility alone does not hide. Never choose movement, a trigger, a bonus action or reaction for the player.',
    'Check genuine party Help and range before a roll. Do not skip a dying opponent. Let the engine resolve death saves in initiative. Preserve rescue, stabilization and actual deaths.'
  ].join(' ');
  return 'Use fixed class HP for this party. Advance the two established classed companions one level behind the hero. Offer real party Help before checks when a capable ally can contribute. Respect standing pre-rest priorities. Carry out routine steward mandates within their scope. For delegated invitations check actual elapsed time, voluntary escorts, available transport and arrival evidence. Never turn a planned trip into an arrival or authorize new spending.';
}
