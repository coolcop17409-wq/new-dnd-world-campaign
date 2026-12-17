import {orath as situation} from './opening-situations.mjs';
const city='atlas.dunwall-crossing.db40cd03';
const district='city.dunwall.district.',site='city.dunwall.site.';
const sites={market:site+'market-stone',row:site+'awning-row',shop:site+'hoop-court',dock:site+'lower-dornal-port',yard:'local.v3.broken-yard'};
export const dunwall={
  sites,visible:[district+'oval-market'],
  nodes:[
    ['world.continent.orath','Orath','continent',null],[city,'Dunwall','city','world.continent.orath'],
    [district+'oval-market','The Oval Market','district',city],[district+'ropewalk','Ropemakers’ Rise','district',city],
    [district+'lower-quays','Lower Dornal Quays','district',city],
    [sites.market,'Market Stone','site',district+'oval-market'],[sites.row,'Awning Row','site',district+'oval-market'],
    [sites.shop,'Hoop Court','site',district+'ropewalk'],[sites.dock,'Dunwall River Port','site',district+'lower-quays'],
    [sites.yard,'Broken yard','site',district+'ropewalk']
  ],
  edges:[['market','row',1,'Covered stalls, foot traffic only'],['market','shop',15,'Public road up the hill'],
    ['row','dock',12,'Fish sellers’ lane downhill'],['row','yard',11,'Back lane'],['yard','shop',3,'Barrel sheds'],
    ['dock','shop',6,'River stair to the back door'],['market','dock',14,'Quay road']],
  people:[['marr','Iven Marr','market'],['sorn','Leda Sorn','market','Common, Primordial'],['kest','Oren Kest','market','Common, Primordial'],
    ['carrier','Boat owner','market'],['ava','Ava Pell','shop'],['sentry','Storeroom guard','shop']],
  profiles:{Guard:'1/8',Commoner:'0'},contacts:[['market','Kest and one guard. Sorn commands both.'],['shop','One guard plus Kest only if he reaches the shop.']],
  restricted:{surrender:'veteran'},
  fund:{payFor:['deliver','surrender'],id:'sorn',gp:60,terms:'The army issued Sorn one purse for bringing her Marr alive in public. She pays immediately on delivery. No pledge required.'},
  darkness:[],lodging:['row'],
  situation,hiddenUntil:{12:['row','shop','dock','yard'],16:['yard','row','shop'],18:['shop','dock','yard'],19:['shop','dock']},
  scenes:{
    market:'11 am, bright. Marr within 5 ft, Kest 20 ft ahead, Sorn 45 ft away by the stone beyond a canvas stall. She can hear a shout but cannot see his face yet. A guard circles behind in two rounds. No carts. A public call stops Kest for inspection without a check. On silence he tries to isolate Marr. Marr ducks left into the crowd. A side aisle 10 ft right exits. No compulsory initiative before danger.',
    row:'Sailcloth blocks sight. A boat owner working the stalls takes the side lane as trade closes at 16:00. Ask about cargo or go down to the boats. A risky unnoticed crossing against an alert guard uses Dexterity (Stealth) vs passive Perception 12, failure draws a question. Retreat with the shoppers. A rented room here permits a normal rest if secure.',
    yard:'Daylight through a broken fence. Neighbors overlook two doors 20 ft apart. Blood on boards, a neighbor and Ava’s injured guest are separate sources. Lose the witness and the hidden soldiers can still be placed by the neighbor. Leave by either lane.',
    shop:'Ava works the front. The 30 by 20 ft shop has benches for half cover and a loft 10 ft up. A 10 ft goods hatch leads into the east storeroom. One paid guard there, three adults by a shutter 15 ft behind him. Back door south opens to river stair. He calls for aid if challenged, yields to Sorn or bargains if cut off. Kest needs the crew inside to close the front. An unarmed evacuation via shutter, exchange or official custody can end this. Separate prisoner choices.',
    dock:'Quay workers see the open stair and two moorings 40 ft apart. A boat may relay a warning in 25 min if willing. Crews approach at 18:00 unless warned. Kest needs 15 min from market to shop. After dusk lantern pools only. A crew seeing a cordon backs water. No news to absent families until a witness travels.'
  },
  chapters:[
    {id:'marr',goal:'Change Marr’s fate and the prospects of the second rescue.',requires:['captain','rescue']},
    {id:'hoop',goal:'Settle the second crew’s fate and change the fate of the survivors or the public account.',requires:['crew','account']}
  ],
  // Effects identify the actual change, independent of the method used.
  effects:{
    deliver:['market','captain','Sorn receives Marr alive before the crowd.','sorn','marr'],
    shelter:['market row','captain','Marr gets clear of the sergeant.','marr'],
    surrender:['market','captain','The officer personally takes custody on the veteran’s request.','sorn','marr'],
    intercept:['market row','captain','Kest isolates Marr.','kest'],
    cargo:['market row dock','rescue','The boat owner passes a quiet warning but refuses to risk her crew.','carrier'],
    testimony:['market','rescue','The officer sends protection for a witness.','sorn'],
    warn:['market dock shop row yard','rescue','A warning reaches the second crew.'],
    safe:['shop dock market','crew','The second crew gets clear.'],
    detained:['shop dock market','crew','The second crew is detained.'],
    evidence:['shop dock yard market','account','Witnesses put the independent rescue on record.'],
    free:['shop dock','account','The adults can choose where to go.'],
    quiet:['dock shop','account','The survivors leave quietly. The official account stands.']
  },
  hooks:{
    carrier:{action:'cargo',returnAt:'market row dock',actor:'carrier',consequence:'The boat owner will introduce you to a dock that takes goods from Allhaven. She will not carry passengers under patrol.'},
    veteran:{action:'testimony',returnAt:'market',actor:'sorn',consequence:'Sorn will speak for your conduct. Kest’s friends refuse to vouch for you.'}
  },
  bridges:[['The People Under Three Ovens Yard','Only through a willing local contact in Dunwall. The occupation continues.','dunwall.md']]
};
