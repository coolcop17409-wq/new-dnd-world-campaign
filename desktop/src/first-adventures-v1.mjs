// Frozen Alpha 13 definitions. The original content hashes include property order and all prose.
const history = [
  {label:'The broken road', title:'The mile home', text:'Imagine a woman walking home from market. She knows the last mile by heart. Today the road ends at a cliff. Across the gulf, where her house should be, a city is ringing bells she has never heard.',
    detail:'About 1,200 years ago the Convergence joined pieces of several worlds to a human one. Whole kingdoms arrived with their gods, their enemies and their own accounts of how the world began. Some of the first neighbors went to war over a well. Others built a bridge. An elder elf alive today might once have sat on the knee of someone who remembered the old road.'},
  {label:'The empty shrine',title:'Who killed a god?',text:'Bane came back wounded from a fight with another god. He expected his people to shelter him. Soldiers, defectors and ordinary citizens finished what his enemy had begun.',
    detail:'Gods walk this earth in bodies that can die. When one falls, the spells of the god’s ordinary priests fail. When Lathander died three centuries ago, his followers gathered at his last sanctuary. Their descendants still tend it. If you are hurt on the road to Lastlight, a priest can wash and bind the wound. The old prayer for healing has gone unanswered for three hundred years.'},
  {label:'The pilgrim road',title:'Five dragons and a grave',text:'Long before the worlds met, five Great Wyrms killed Tiamat. All five were wounded. Dragonborn clans seized the chance to take them captive.',
    detail:'Pilgrims still travel to Tiamat’s burial place at Vathrune. For some, her fall is a sacred tragedy. Ask someone whose family remembers life under a dragon what ought to be mourned. You might get a long silence before the answer.'},
  {label:'The frontier',title:'A place at the table',text:'A family sits down to supper in a farmhouse the Dominion gave them. Another family, a hundred miles away, can still tell you which stair creaks and where the best apples grow.',
    detail:'Gruumsh chose the emperor who has ruled for the past thirty years. Veterans settle the land they conquer. Their children grow grain for the next campaign. Neighboring rulers have exchanged promises of aid for years. If the army comes to your valley, whose banners will you actually see on the road?'}
];

const stories = [
  {
    public:{
      id:'orath', continent:'Orath', country:'Ossent', city:'Orsaven', cityId:'atlas.orsaven.2b74c018',
      title:'The Last Mile', flavor:'A ghost road and a family divided',
      local:'Eighty years ago a war over the throne split Ossent in two. Crownsunder still claims the crown. In the old capital, a carter can have kin on both sides and a pass good for neither.',
      hook:'A coach is coming down a road that was torn up eighty years ago. Someone inside is trying to get out.',
      question:'Why would a carter here risk crossing the border?',
      place:'Bridgeward Carters’ Court', locationId:'city.orsaven.site.design-025',
      scene:'An iron wheel rolls upright across the court. A second follows it, then two more. Rain runs down the sides of an invisible coach between them. A fist pounds on the glass from inside.\n\n“Bram?” A carter drops her tea. “Bram, if that’s you, pull the red cord!”\n\nA real brass handle jolts into view, close enough to catch. The wheels are turning toward a bricked-up arch. A stable lad has a hand on the yard brake, waiting for a signal.',
      decision:'The coach is picking up speed. What do you do?'
    },
    localColor:'If someone asks Nell about the war, she can sing two versions of the same carters’ rhyme. Her cousins finish on the name of a different king. She can still carry either tune.',
    cast:[
      'Nell Varro, carter. Her adult brother Bram went to collect two stranded singers. Nell can operate the brake, recognizes his knock and knows the road rhyme. She uses the mile to avoid a long detour when bringing her cousins to the border ferry. Losing it means fewer visits.',
      'Bram Varro, driver. Pike caught him at the relay, locked him inside and sent the horseless coach rolling home to force the carters to bargain for the singers. Bram knows the cord releases the latch, but it has snagged outside the door. He saw a captive signal from the toll loft. He cannot see the yard from inside. He objects to leaving the singers behind.',
      'Corven Pike, toll keeper turned kidnapper. His buyer wants the route. He needs the coach intact and will trade names or prisoners for a guarded exit if cornered. He has a dog and one confederate, no royal backing.'
    ],
    chapters:[
      {id:'coach',goal:'Get control of the runaway and establish a real way to reach or extract the people still missing. Saving just the paintwork or hearing the rhyme is insufficient.',
        scenes:[
          'The threshold. The old paired tollstones keep one mile of the prewar road folded between the yard and a disused relay inside Ossent. Rolling wheels cross. A stopped wheel makes the coach solid. The arch opens onto the road for the moving coach only. The brake is a timber drag across its path. A timely signal lets the lad drop it without a check. Boarding in motion risks a DC 10 Dexterity (Acrobatics) check. A miss leaves the hero on the cobbles and the coach passing through, not a compulsory injury.',
          'The turnaround. The red cord is caught around the outer handle. Once freed, it opens the door from either side. Speak through the thin glass, jam a wheel or take the coach back through. If lost, its tracks return at the next quarter-hour. Nell can lend a cart if persuaded it will bring Bram home. A weighted handcart also works. Fresh tracks and a singer’s scarf snagged inside the door show a struggle at the far stop. A ransom demand is chalked on the running board. Pike wants the key to the yard gate so his buyer can use the road at night. A singer sounding three notes through the loft chute can guide the search even if Bram cannot.',
          'The relay. A hayloft overlooks the covered coach run. A steep luggage chute connects loft and lane. A tethered mastiff warns before biting and cannot reach the chute. It knows Bram’s whistle. Food, the far rail or a quiet approach can bypass it. Under pressure a failed DC 11 Dexterity (Stealth) alerts the keeper. He moves a hostage away from the window, leaving the chute unguarded.'
        ]},
      {id:'toll',goal:'Resolve the captives’ fate and break Pike’s control of the mile. Rescue by stealth, a prisoner bargain or making the road unusable after evacuation all count. A public accusation alone does not.',
        scenes:[
          'Inside the loft. One singer is bound beside the winding drum. The other hides in the hollow stage scenery and can imitate the dog whistle. Pike controls the descending gate from a gallery. The winch can hoist a person or lower the scenery as cover. The inside release is reachable from the rafters. One loose plank audibly sags before giving way. Announce it. A fall lands on the wagon roof ten feet below.',
          'Pike plans to send the coach out with one hostage at dusk if he still controls it. His confederate, one bandit, watches the far landing and flees a losing fight. A false buyer, an exchange on the coach roof, a climb from the chute or a Watch cordon can split them. Resolve Pike separately as one bandit if needed. He will bargain to keep breathing. No surprise reinforcements.',
          'Turning either tollstone face down while the coach is stopped leaves both ends ordinary streets. With the carters’ help the route could instead remain open under their care. Show anyone left behind and hear their wishes before an irreversible closure. If prisoners escape first, Pike can flee and remain at large. The singers can offer a paid introduction to their troupe only if they still have work. No cash is guaranteed.'
        ]}
    ],
    bridges:[
      ['The Firebird at the Marigold','A freed singer can invite the hero to a rehearsal or introduce a stagehand to Kitty Cresswell. If the troupe has scattered, a carter actually hauling scenery can offer a trip to the passenger ferry. Check the Marigold or ferry opening independently. Pike did not cause the firebird.','orsaven.md'],
      ['The Long Vigil Beneath Gardenwall','If the route closes, Nell may seek another hauling job through Gardenwall Court. If it survives, a carter may make a delivery there instead. A visit permits meeting residents, never a presumed emergency.','packets/orsaven/long-vigil.md']
    ]
  },
  {
    public:{
      id:'arden',continent:'Arden',country:'Zafira',city:'Sarazir',cityId:'atlas.sarazir.ff89c602',
      title:'A River Overhead',flavor:'A rescue in the sky above a thirsty city',
      local:'The Serevan waters the fields of Zafira. Upstream, independent Oathmark holds important headwaters. Here a pilot can read a season’s fortunes from the height of the stain on a stone.',
      hook:'A branch of the river has lifted out of its bed. A boat hangs above a crowded market, and the water is starting to fall.',
      question:'Why would growers here care who rules the headwaters?',
      place:'South Bridge Square',locationId:'city.sarazir.site.south-bridge-square',
      district:'Bridge Market',districtId:'city.sarazir.district.bridge-market',
      siteDescription:'Fruit growers, smallholders and boat crews trade small lots by the southern crossing.',
      scene:'A silver fish hits a melon stall hard enough to split a melon. High over South Bridge Square a ribbon of brown water pours between two stone arches. A flatboat rides it upside down. Two hands grip the rail.\n\nAn old woman at a fruit press is already winding out a striped awning. “Take the other end!” she calls. Above her, the boat’s trailing line snags on a balcony. The balcony starts to crack.',
      decision:'The square is filling with people looking up. What do you do?'
    },
    localColor:'Rima marks the first draw of each planting season on the clay beside her press. Three years of low water make a tight band near the bottom. She knows what the growers lost. She has never been upstream to Oathmark and cannot say who held back the water.',
    cast:[
      'Rima Haddad, grower. She knows the awning and the channel that used to water the tenant plots. She wants that water back, even if it costs the landlord his private orchard. She will organize the crowd.',
      'Yasin, the boatman. Knows where the old lift draws water, saw a young man in a blue sash at its turning wheel and can pilot a light craft. He cannot swim. He is reluctant to blame the keeper before hearing him.',
      'Fadil, a young adult sluice keeper. Opened the old flood lift to bypass an estate diversion. His brother is stranded on the upper spillway. Fadil will risk the market rather than drop him. An estate foreman wants the lift smashed before anyone sees where the missing water goes.'
    ],
    chapters:[
      {id:'flatboat',goal:'End the immediate danger to the square and establish a workable approach to the lift or its stranded occupants. A clever evacuation and a lost boat can qualify.',
        scenes:[
          'The square. The suspended current wraps the boat against its underside, leaving the pilot hanging in air. The awning is a two-person catch net if they clear the stalls below. The balcony opens onto a flat roof. The line can be made fast there, or cut once the fall is controlled. Let plain cooperation work. A hurried swing onto the line calls for DC 11 Strength (Athletics). A slip leaves the climber hanging at the balcony with the stone giving way. Telegraph the drop and allow a response.',
          'Each significant delay loosens a bracket, then the balcony falls if still strained. Rima moves bystanders, with whatever help they actually give. A loose boat moves toward the upper spillway. People and cargo can be saved separately. Do not assume casualties. A dry millrace beneath the arches, a rope of wet weeds climbing the pier and a child’s floating fig each trace the intake without a mandatory check.',
          'At the intake, bright canal tiles depict a field, a cistern and a spill basin. Water climbs along a painted path whenever the corresponding bronze float is raised. A pebble tossed into the flow shows the direction. A maintenance stair beside the channel is dry and safe until the floats move. The river itself still runs below. Only this branch is suspended.'
        ]},
      {id:'spillway',goal:'Settle who can reach safety and return the lifted water to a stable outlet without leaving an imminent collapse. Resolve the human cost of the selected course, including costly or imperfect solutions.',
        scenes:[
          'On the high walk Fadil, in a blue sash, refuses to move the wheel. His brother grips a grate above the open spill basin. A roof ladder, an empty pilot basket traveling up the current, or convincing Fadil to lash two planks together offer approaches. The brother can speak and move. A hatch under the grating opens into the cistern walkway. A rush of trapped air first pushes loose hats through its seams.',
          'A single hired thug (use the 2014 bandit profile, not Thug) is coming up the stairs with a hammer to break the float. He needs his job but has family in the square. Show his approach. Confront, misdirect, isolate or enlist him. If delayed until the next irrigation bell, the old basin overflows into the low gardens. A broken float drops the raised branch onto the lane. Warn by showing the sagging current first.',
          'Lowering the active float gradually lets water drain. Opening the field gate first gives tenants the crop but floods the foreman’s private store. The cistern saves the market reserve but leaves the plots dry. Dividing the flow calls for a second operator and clearing the blocked bypass. Any stable outlet ends the aerial danger. Future water rights are separate. Rima can offer shelter over her press for a night if intact and she agrees. No Crown title or public payment.'
        ]}
    ],
    bridges:[
      ['The Crocodile with the Sun in Its Teeth','If Yasin can work he may take a willing guest to Reedboat Wharf to meet Bahija. Otherwise growers moving produce can seek a pilot at the Long Shade. From either contact check the independent missing-pilot and navigation story. The lift has no link to the disk.','sarazir.md'],
      ['The Stone Harvest','A field saved or lost gives Rima a reason to visit the cultivators at Wheat Landing. Let a real introduction or a witnessed crop problem open contact after checking SA-G2. Do not turn the irrigation accident into its cause.','packets/sarazir/city-packet.md']
    ]
  },
  {
    public:{
      id:'namarra',continent:'Namarra',country:'The Elderweald',city:'Thalanor',cityId:'atlas.thalanor.f96c220b',
      title:'The Hunt in Borrowed Skins',flavor:'A forest hunt where prey can speak',
      local:'Wood elven halls stand on the forest floor among farms and fishponds. In the Elderweald a family that has tended a path for six generations may have more right to use it than a visiting elf of royal blood.',
      hook:'A fox begs a hunting party for sanctuary. The woman beside the hounds can only bark.',
      question:'Whose welcome does a visitor need to enter the woods around Thalanor?',
      place:'The common path by Return Hall',locationId:'city.thalanor.site.return-hall',
      district:'Returning Walk',districtId:'city.thalanor.district.returning-walk',
      siteDescription:'At Return Hall travelers bring word of paths and riverbanks to their hosts.',
      scene:'A red fox limps out of the hazel and places a wedding ring on the path. “Please,” it says in a woman’s voice. “My husband is about to set the dogs on me.”\n\nA horn sounds. A man in a green coat comes around the bend with two hounds on a leash. Beside him walks a woman with blood on her bare feet. She opens her mouth and barks.',
      decision:'The man reaches for the leash clip. What do you do?'
    },
    localColor:'The cut hazel by the ford bears small notches, one per household that has tended the crossing. Lethen can explain why his grandmother gets the first say over felling here even when a royal messenger is in a hurry.',
    cast:[
      'Lethen, a coppice keeper. His wife Seli sings their bad wedding song whenever he is frightened. He trusts his dogs’ noses. He can call them back and wants Seli safe in either body.',
      'Seli speaks through the fox and carries the ring she slipped off her own hand after the exchange. She saw a fur buyer hang carved masks on a trail arch. When she freed a vixen from a snare under it, both stumbled through together. The buyer took the masks back toward the charcoal shelter. Seli had followed him hoping to buy one.',
      'The vixen is in Seli’s body. She can bark, point and recognize the scent of her den. She wants her kits. Oris used the trail arch to test the masks. He now wants to wear the body of a local guide long enough to raid protected nesting grounds. He knows the shelter, not the family song.'
    ],
    chapters:[
      {id:'hound',goal:'Resolve the mistaken hunt and establish which beings were exchanged and how to reach the shelter. Saving the fox is valuable but another credible recovery after a loss can qualify.',
        scenes:[
          'The scent. The dogs follow fox scent on the fox’s fur. Lethen can hold both if given reason. A spoken warning or Seli’s off-key wedding verse can stop him. A low woven fence and a stream give the fox escape routes. A failed DC 10 Wisdom (Animal Handling) trying to catch a loose dog sends it along the scent trail instead of instantly killing the fox. An active dog uses a mastiff profile. The second stays leashed with Lethen.',
          'The den. The barefoot woman leads to a thorn hedge, digs furiously and offers food to two kits. The smaller one has a paw snagged in a loop of cord. Loosening the loop gently works. Pulling the kit free against the barbs scares it deeper. The trail arch nearby has two empty pegs and a carving of faces exchanging breath. A trail of spilled charcoal leads to the shelter. Lethen can also guide a guest. A stranger can follow the buyer’s boot prints to the public ford.',
          'At the shelter two hollow speaking roots pierce opposite walls. Through one, the hero can hear a captive guide imitating a cuckoo to call for help. Through the other, Oris bargains with a frightened porter. A mossy roof overhang reaches the pen. Watching shows Oris guard the path but never the roof. A greeting from outside gives him time to hide the second mask.'
        ]},
      {id:'masks',goal:'End the threat of further forced exchanges and settle the present victims’ fate. Breaking the trade while respecting a refusal to return also counts. Killing a body cannot free its occupant.',
        scenes:[
          'The old lodge behind the shelter. Oris has fitted the paired masks to facing pegs on its entry arch. If warned, he has hidden one in a coal sack. When two creatures pass through together with the masks hung facing inward, their minds trade bodies. Repeating with the same pair reverses it. Turning either mask to the wall prevents swaps. A carving and a demonstration with two differently voiced caged birds reveal the rule. The effect is local. Never swap a player by surprise or invent a new sheet.',
          'Oris has one guide bound in a pen, a rope ladder and an unarmed porter who wants out. His buyer leaves at moonrise. If he controls both masks and guide then, he tries to force the guide through beside him. The guide can brace against a post. Offer a chance to intervene. Entry by the roof, bargaining with the porter, a staged bird call or a direct fight with one scout on open ground are possible. Show a clear escape path. Use an easier single bandit profile instead at initial encounter setup if a lone wounded adventurer cannot face the scout fairly. Lock the chosen profile before the encounter.',
          'A calm approach to the kits can win the vixen’s cooperation. Let both victims communicate before the crossing. Destroying the masks too soon strands them. Entrusting one to each household protects against another forced swap but leaves the craft alive. If Oris escapes without the masks he remains a witness, not an automatic returning villain. Lethen can offer his own guiding time on an open path if he trusts the hero.'
        ]}
    ],
    bridges:[
      ['The Stag with a Door in Its Side','A grateful household can introduce a guest to the keepers of the Ring Orchard. If estranged, a basket maker visiting Return Hall can be met independently. Verify the stag opening there before showing any sign. The masks have no connection to the refuge.','thalanor.md'],
      ['The River That Refuses a Border','If the guide is free, a journey to the ford can bring a voluntary introduction to seasonal users. Otherwise a displaced household might seek help at the basin only after actual contact. Read the separate river dispute before making a claim.','packets/thalanor/river.md']
    ]
  }
];

export {history,stories};
