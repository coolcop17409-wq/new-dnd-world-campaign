// Shared by the renderer and the campaign initializer. Only public information
// belongs here. Deliberately do not infer allegiance, identity or events from prose.
export const motives = [
  {id:'shelter', label:'Get people to safety', region:'arden', reason:'A boat full of families fleeing the invasion has nowhere to land.'},
  {id:'truth', label:'Expose a betrayal', region:'orath', reason:'Someone is using a familiar voice to lure people fleeing Dunwall into a coach.'},
  {id:'wonder', label:'Explore a lost place', region:'namarra', reason:'A fallen orchard has opened a way into a settlement beneath the roots.'}
];

const aptitudes = [
  {region:'arden', ids:['soldier-phb','folk-hero-phb','sailor-phb','fisher-gos','marine-gos','shipwright-gos','mercenary-veteran-scag','variant-sailor-pirate-phb'], reason:'A river rescue puts practical experience to work.'},
  {region:'orath', ids:['city-watch-scag','courtier-scag','criminal-phb','charlatan-phb','entertainer-phb','investigator-vrgr','variant-city-watch-investigator-scag','variant-criminal-spy-phb','urchin-phb','noble-phb','faction-agent-scag'],reason:'An impostor in a crowded city gives you people to question and secrets to uncover.'},
  {region:'namarra',ids:['outlander-phb','sage-phb','hermit-phb','archaeologist-toa','anthropologist-toa','cloistered-scholar-scag','far-traveler-scag'],reason:'An opening beneath an ancient forest rewards a keen eye for the unfamiliar.'}
];

// An explicit selection is held separately, so changing background can never
// overwrite a player's destination. An empty selection is the classic campaign.
export function suggestStart(starts, answers={}, backgroundId) {
  const motive=motives.find(m=>m.id===answers.motive);
  const home=starts.find(p=>p.id===answers.home);
  const background=aptitudes.find(b=>b.ids.includes(backgroundId));
  const id=motive?.region??home?.id??background?.region??starts[0]?.id;
  const reason=motive ? motive.reason : home ? 'Begin on your home continent, in '+home.city+'.'
    : background ? background.reason : 'Choose a place on the map or tell us what matters to you.';
  return {id,reason,matched:!!(motive||home||background)};
}

export function openingScene(start, motive) {
  const lead=motives.some(m=>m.id===motive)&&start.leads?.[motive];
  return lead ? start.scene+'\n\n'+lead : start.scene;
}
