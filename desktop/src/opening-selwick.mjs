import {namarra as situation} from './opening-situations.mjs';
const coast='world.state.charter-coast',region='world.region.charter-coast-namarra',city='atlas.selwick.527cf536',gate='city.selwick.district.oxcart-gate';
const sites={yard:'city.selwick.site.the-teamsters-yard',road:'local.v3.broken-road',shelf:'local.v3.wagon-shelf',quarry:'local.v3.quarry-stair',
  tunnel:'local.v3.blocked-cut',garden:'local.v3.mushroom-garden',stream:'local.v3.stream',town:'local.v3.tallowdeep'};
export const selwick={
  sites,visible:[gate,region],
  nodes:[['world.continent.namarra','Namarra','continent',null],[coast,'Charter Coast','state',null],
    [region,'Charter Coast / Namarra','region','world.continent.namarra',coast],[city,'Selwick','city',region],[gate,'Oxcart Gate','district',city],
    [sites.yard,'The Teamsters’ Yard','site',gate],...[['road','Broken road'],['shelf','Wagon shelf'],['quarry','Quarry stair'],
      ['tunnel','Blocked cut'],['garden','Old mushroom garden'],['stream','Stream crossing'],['town','Tallowdeep']].map(([k,name])=>[sites[k],name,'site',region,coast])],
  edges:[['yard','road',15,'Three quarters of a mile on the stopped road'],['yard','quarry',22,'Old quarry road'],
    ['road','shelf',8,'Sloping work path to the ledge'],['road','quarry',6,'Follow the exposed root line'],['quarry','tunnel',9,'Steps in the dark'],
    ['shelf','tunnel',12,'Bench behind the wagon'],['tunnel','garden',6,'Old footpath'],['tunnel','stream',5,'Towpath'],
    ['garden','town',12,'Lamps on the terraces'],['stream','town',10,'Old channel'],['quarry','town',19,'Stone stair']],
  people:[['rell','Rell Madan','yard'],['nessa','Nessa Crowl','yard'],['miren','Miren','yard'],['vadi','Vadi','tunnel','Common, Undercommon, Gnomish'],
    ['anka','Anka','town','Undercommon, Dwarvish']],
  profiles:{Commoner:'0','Giant Spider':'1'},contacts:[['garden','One giant spider in the side cave. No reinforcements.']],
  fund:{id:'rell',gp:40,agreement:'intro-wagon',payFor:['lead','above'],
    terms:'Four wagon owners put ten gold pieces each in Rell’s purse. All 40 go to the guide who gets the crew to the wagon, including by directing them from above. No claim on later work.'},
  darkness:['tunnel','garden','stream'],lodging:['yard','town'],
  situation,hiddenUntil:{4:['quarry','tunnel','garden','stream','town'],13:['tunnel','garden','town'],14:['tunnel','stream','town','garden']},
  scenes:{
    yard:'Daylight. Rell and Nessa 10 ft away. Miren beside the grain cart. Drivers 30 ft down the yard, gate behind them. Find rope or a guide here, ask a cave trader to interpret, or leave toward the port. Nessa departs in 5 minutes with her own rope. Rell stays to pay on verified return. Stables have beds for normal rests.',
    road:'Stopped carts 60 ft before the crumbling lip. The driver sees the stable west track. Four people ring from 30 ft below, so warn before a risky drop. Crew works from sound ground. Follow the path or roots at the quarry, direct both crews from above, or withdraw. Rushing on mud requires DC 10 Dexterity save or slide to a lower bank ten feet back from the edge and lose sight of the wagon. No silent fall.',
    shelf:'Wagon on a 20 by 40 ft ledge, daylight near the opening. A ten-foot gap from the last bend can be crossed by the equipped crew with their own ropes. Driver and three passengers stay against the wall until reached. Footpath out. Lower bell audible when water ebbs. No line of sight to speaker.',
    quarry:'Air through roots and flat stone reveal buried stair. Lamps at head only. A carter waits above for directions. Stairs descend 60 ft to fork and continue to town. Send a runner or turn back. The wagon crew can reach the work path independently if guided.',
    tunnel:'Dark beyond the fork. Vadi stands 15 ft from blockage, eleven beyond it, none can see through. He can count in Common or draw. Undercommon lets him describe the stream. Slower relay with a trader or marks on stone works. Fresh air 40 ft above the far side. Workers try the vent after 30 minutes. Water rises 1 ft per 30 minutes for two hours if unchecked, leaving the high tunnel dry. No fixed death clock. Air at floor becomes poor after 90 minutes. Reassess ventilation and actual rescue times. Retreat to stair.',
    garden:'Dark, broken shells and moving silk 60 ft before opening. One giant spider 30 ft up behind wall with blindsight 10 ft, darkvision 60 ft, web sense on same web. Warn of potentially lethal poison and webs before approach. Lure away with noise on a distant strand or take stream. Spider stays by prey and breaks off outside cave. Abandon the garden or seek a guide.',
    stream:'Dark except work lamps. Noise drowns calls beyond 20 ft. Anka’s crew can divert water at the sluice for 15 minutes, enough for the eleven to cross the 20 ft shelf. Signal with a lamp or relay a guide. A permanent closure costs drinking water. Return by towpath or old channel.',
    town:'Terraces with lamp pools, kitchen gardens and beetles. Anka at the tank 40 ft down. Sediment is visible there. Families decide individually. A temporary road diversion buys time. Older channel needs stone, two days of willing labor and safe access past garden. Safe guest room by invitation. Only known exit above is quarry. No link to distant kingdoms.'
  },
  chapters:[
    {id:'bells',goal:'Secure an outcome for the wagon and a useful response to the second bell.',requires:['wagon','signal']},
    {id:'water',goal:'Resolve the workers’ fate and change the plan for both water and road.',requires:['workers','road']}
  ],
  requiresLanguage:{translate:'undercommon'},
  effects:{
    driver:['yard','route','Miren releases the driver to guide the crew, delaying the flour.','miren'],
    lead:['shelf road quarry','wagon','The crew reaches the wagon.'],
    above:['road quarry yard','wagon','Directions from above get the crew to the wagon.'],
    aid:['shelf road yard','wagon','All four travelers reach safety independently.'],
    translate:['tunnel','signal','Vadi explains the rising water directly in Undercommon.','vadi'],
    sketch:['tunnel','signal','Vadi draws the crossing and the workers get directions.','vadi'],
    relay:['road yard shelf quarry tunnel','signal','A guide or interpreter reaches the second team with directions.'],
    vent:['road quarry tunnel town','workers','All eleven reach the ventilated refuge.'],
    out:['stream garden tunnel town road quarry','workers','The trapped workers get clear.'],
    divert:['road yard stream town quarry','road','The towns agree to reroute carts while preserving water.'],
    repair:['garden stream town tunnel','road','The crews agree to reopen the older channel and protect the road.'],
    shut:['stream town','road','The stream is closed and the town must ration water.']
  },
  hooks:{
    baker:{action:'driver',actor:'miren',returnAt:'yard',consequence:'Miren offers a share in a new delivery run if you can find another driver. The flour is still late.'},
    traveler:{action:'translate',actor:'vadi',returnAt:'tunnel town',consequence:'Vadi asks if you can find a surface host for one family. He declines to reveal other roads.'}
  },
  bridges:[['The Last Dive Below Old Hook','Only in Selwick with a willing port contact. Its cause is separate.','selwick.md']]
};
