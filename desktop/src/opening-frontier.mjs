import {arden as situation} from './opening-situations.mjs';
const state='world.state.kheldorn',farm='local.v3.brackenfold';
const sites={pen:'local.v3.upper-pen',field:'local.v3.side-field',home:'local.v3.farmhouse',hut:'local.v3.hill-hut',
  road:'local.v3.spring-road',pass:'local.v3.pass',mine:'local.v3.mine',fort:'local.v3.fort'};
export const frontier={
  sites,visible:[farm,sites.field,sites.home],
  nodes:[['world.continent.arden','Arden','continent',null],[state,'Kheldorn','state','world.continent.arden'],
    [farm,'Brackenfold','holding',state],...[['pen','Upper sheep pen'],['field','Empty field'],['home','Farmhouse'],['hut','Hill hut'],
      ['road','Spring road'],['pass','Mountain pass'],['mine','Old mine'],['fort','Old fort']].map(([k,name])=>[sites[k],name,'site',['pen','field','home','hut'].includes(k)?farm:state])],
  edges:[['pen','home',1,'Farm path behind the wall'],['pen','field',1,'Side gate'],['home','field',1,'Orchard hedge'],
    ['pen','hut',8,'Dog trail uphill'],['pen','road',20,'Flock tracks'],['hut','pass',32,'High traverse'],['road','pass',18,'Switchback'],
    ['hut','mine',15,'Old spoil path'],['road','mine',14,'Creek path'],['mine','fort',23,'Mine gallery to rear shelf'],['pass','fort',10,'Crest trail to shelf']],
  people:[['bera','Bera Vennik','pen','Common, Dwarvish'],['durn','Durn Slate','pen','Common, Dwarvish'],
    ['crow-ear','Crow-Ear','pen','Goblin, Worg'],['kesra','Kesra','fort','Common, Orc'],['guide','Local guide','fort','Common, Dwarvish']],
  profiles:{Guard:'1/8',Commoner:'0',Worg:'1/2','Black Bear':'1/2','Riding Horse':'1/4'},
  contacts:[['pen','Two mounted guards, two riding horses and one worg.'],['road','One guard at the spring.'],['mine','One sleeping black bear.'],
    ['fort','Kesra and one guard, plus only confirmed arrivals. The guide avoids combat.']],
  fund:{id:'bera',gp:25,payFor:['all','turn','recover'],agreement:'intro-winter-flock',
    terms:'Five families put five gold pieces each in Bera’s keeping. They offer all 25 for securing at least 30 of the 40 sheep. No payment for a second count.'},
  darkness:['mine'],lodging:['home'],
  situation,hiddenUntil:{10:['hut','road','mine','pass','fort'],11:['road','pass','mine','fort']},
  scenes:{
    pen:'40 sheep. Daylight. Bera 5 ft to your left on a 4 ft wall. Durn stays with the families behind you. Farmhouse path 15 ft back. Empty field latch at your right hand. Walkway above the crush runs 50 ft straight to the lower gate. Two riders outside, wolf 35 ft uphill, focused on flock. Show the crush risk of shutting the bottom gate alone. The first sheep reach it next round. A prompt side diversion can save all. A risky crossing through the flock calls for DC 10 Dexterity (Acrobatics), failure knocks you prone beside the wall as ten escape. Worg withdraws after the last sheep, never hunts the hero for sport.',
    field:'Open pasture with a solid hedge 30 ft west. A farmer at the hedge sees the side gate but not the road. Count or guide the actual flock. If abandoned the farmer closes the hedge gap. Return to pen or shelter.',
    home:'Stone kitchen 60 ft behind pen. Families can count tags, send help or offer beds and ordinary rests after danger passes. No view of hill. One runner needs the full outward and return trips. Search starts after ten minutes regardless.',
    hut:'Durn’s son hides behind the stove, can see the track through the shutter. Reassure him or follow bootprints. If missed, he follows the dog home when quiet. Two ways up, or go back.',
    road:'Open spring 80 ft ahead, one guard can see the road, not the creek. He warns the pass on a shout or rides off if alone against help. Flock reaches water after 35 minutes, stops to count for 10. Try parley or use the bank as cover to reach the mine.',
    pass:'Loose 20 ft crossing 60 ft above the road. Travel slowly with help or use DC 11 Dexterity (Acrobatics) if rushing. A slide leaves you on the lower path in sight of the guard. Cleared flock can leave 30 minutes after reaching the fort. Go back to the hut or approach the shelf.',
    mine:'Black bear asleep 40 ft beyond fresh tracks, fur at entrance. Keen Smell, passive 13 or 18 by smell. Wind blows outward. Wait for it to leave, return or cross quietly if feasible. It flees from the open end when given room. Darkness past the first 30 ft, miner cuts and moving air at fork, daylight at exit.',
    fort:'Rock shelf 70 ft above open pens, 40 ft from rear door. A water tank screens the prisoner 20 ft inside. Kesra at the cook fire, guard at narrow east exit, guide in the lee. No reinforcements except actual returning riders. Cooked meat matters only if the worg can smell it. Kesra trades time for a captive or retreats rather than lose people. Back out through the mine or pass.'
  },
  chapters:[
    {id:'gates',goal:'Resolve the rush and materially advance the search or pursuit.',requires:['flock','search']},
    {id:'winter',goal:'Settle the threat from this band and change how the families get through winter.',requires:['band','winter']}
  ],
  effects:{
    all:['pen field','flock','All forty sheep are safe.'],
    turn:['pen','flock','Bera brings every sheep into the field at the farmer’s signal.','bera'],
    part:['pen field home','flock','The families save part of the flock. Count them.'],
    lost:['pen field home','flock','The flock gets through while the people reach safety.'],
    track:['pen','search','The hunter shows Bera which path the wolf took.','bera'],
    find:['hut home pen','search','The missing son is found.'],
    pursue:['road pass mine fort pen','search','The route of the missing shepherd is established.'],
    withdraw:['fort pass road pen','band','The raiders leave without a way to threaten the next farm.'],
    exchange:['fort pass road','band','The prisoner comes home under a truce.'],
    recover:['fort pass road pen field','winter','The families recover enough sheep for winter.'],
    shelter:['home pen field fort pass road','winter','Winter shelter or supplies have been secured.'],
    settle:['home pen field fort','winter','The displaced families secure a new place to settle.']
  },
  hooks:{
    farmer:{action:'turn',actor:'bera',returnAt:'pen home field',consequence:'Bera invites you back for the first lambing. She can introduce a tenant but cannot promise land.'},
    hunter:{action:'track',actor:'bera',returnAt:'pen home',consequence:'Bera offers to put your name to the search crew. She wants her friends back before anyone goes hunting.'}
  },
  bridgeCity:'atlas.harrowdelve.b70772af',
  bridges:[['The Hungry Pillar of Centerbridge','Only after actual travel to Harrowdelve and a local introduction.','harrowdelve.md']]
};
