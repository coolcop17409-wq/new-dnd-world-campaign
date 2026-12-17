/** Disposable Level 1 human Draconic Bloodline sorcerer. */
export function sorcerer() {
  return {
    name:'Test', speciesId:'human-phb', backgroundId:'acolyte-phb',
    classes:[{classId:'sorcerer', level:1, subclassId:'sorcerer-draconic-bloodline-phb'}],
    abilityMethod:'standard-array', abilities:{str:8,dex:14,con:13,int:12,wis:10,cha:15},
    equipmentMethod:'wealth', startingGoldRolls:[4,4,4], equipment:[],
    choices:{
      'species.language':['Dwarvish'], 'background.language':['Elvish','Giant'],
      'class.sorcerer.skills':['arcana','deception'],
      'subclass:sorcerer-draconic-bloodline-phb:draconic-ancestor':['sorcerer-draconic-bloodline-phb-draconic-ancestor-black-acid']
    },
    spells:{sorcerer:{cantrips:['fire-bolt-phb','mage-hand-phb','light-phb','prestidigitation-phb'],known:['mage-armor-phb','shield-phb']}}
  };
}
