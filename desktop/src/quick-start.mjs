// Choose a legal standard-array build with the class equipment package.
// No wealth dice, campaign defaults, player approvals or opening choices.
export function starterChoices(id){
  const common={'species.language':['Elvish'],'equipment.class.0.choice':['a'],'equipment.class.1.choice':['a'],'equipment.class.2.choice':['a']};
  const role=starters.find(r=>r.id===id);
  if(!role)throw Error('Unknown starter');
  const wizard=id==='wizard', fighter=id==='fighter';
  return {
    speciesId:'human-phb',backgroundId:role.background+'-phb',classes:[{classId:id,level:1}],abilityMethod:'standard-array',
    abilities:fighter?{str:15,dex:12,con:14,int:8,wis:13,cha:10}:wizard?
      {str:8,dex:14,con:13,int:15,wis:12,cha:10}:{str:8,dex:15,con:13,int:12,wis:10,cha:14},
    choices:{...common,...(fighter?{
      'background.tool.0':['dice set'],'class.fighter.skills':['perception','survival'],
      'equipment.class.1.choice.a.0.item.0':['longsword-phb'],'class:fighter:fighting-style':['defense-phb'],'equipment.class.3.choice':['b'],'equipment.background.1.choice':['a']
    }:wizard?{
      'background.language':['Dwarvish','Giant'],'class.wizard.skills':['insight','investigation']
    }:{
      'background.tool.0':['playing card set'],'class.rogue.skills':['acrobatics','investigation','perception','persuasion'],
      'class.rogue.expertise':['stealth','perception']
    })},
    equipmentMethod:'package',
    equipment:(fighter?['chain-mail-phb','longsword-phb','shield-phb']:wizard?
      ['quarterstaff-phb','component-pouch-phb']:['leather-armor-phb','rapier-phb'])
      .map(itemId=>({itemId,quantity:1,equipped:true})),startingGoldRolls:[],asi:[],
    spells:wizard?{wizard:{cantrips:['fire-bolt-phb','mage-hand-phb','light-phb'],spellbook:['magic-missile-phb','shield-phb','mage-armor-phb','detect-magic-phb','identify-phb','sleep-phb'],prepared:['magic-missile-phb','shield-phb','mage-armor-phb','sleep-phb']}}:{}
  };
}
export const starters=[
  {id:'fighter',background:'soldier',name:'Rowan',title:'Stand your ground',blurb:'Fighter · Soldier'},
  {id:'rogue',background:'criminal',name:'Ash',title:'Slip past trouble',blurb:'Rogue · Criminal'},
  {id:'wizard',background:'sage',name:'Iris',title:'Solve it with magic',blurb:'Wizard · Sage'}
];
