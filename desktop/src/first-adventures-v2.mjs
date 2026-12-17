// Private preparation for new local campaigns. Only history and the public
// entrance of each story are sent to the creator. Keep published editions fixed.
export const history = [
  {
    label:'The broken road', title:'The boy who went for salt',
    text:'The sea was six doors down from the boy’s house. One morning his mother sent him to the shore for a pail of salt water. He came back with a pine cone.\n\n“Where’s the water?”\n“There’s a forest in the way.”',
    detail:'That’s how one telling of the Convergence begins. Twelve centuries ago, pieces of other worlds joined a world of humans. Elven kingdoms came with their forests. Dwarven roads ended in midair. On the far side of every broken road, someone else was trying to get home.'
  },
  {
    label:'The empty shrine', title:'Who killed a god?',
    text:'When the wounded god Bane came home, he called for his soldiers. Some of them took their places beside the people who had come to kill him.',
    detail:'Gods walk this world in flesh. About 950 years ago, mortals finished what another god had begun. The rebels of Veyr promised that no god would ever own their country again. Their generals kept the army. Today, on Orath, that army decides which songs the people of occupied Dunwall may teach their children.'
  },
  {
    label:'The long pilgrimage', title:'What survives a dead god?',
    text:'At Lastlight, a priest can wash a wound, set a bone and sit up with you through the fever. The prayer that once closed the wound has gone unanswered for three hundred years.',
    detail:'When Lathander died, his ordinary priests lost their spells. The faithful built a home around his last sanctuary. Elsewhere in Namarra, pilgrims still make the journey to the grave of Tiamat, the dragon goddess, at Vathrune. Five Great Wyrms killed her long before the worlds met. People still argue over whether to mourn.'
  },
  {
    label:'The new borders', title:'Two families, one kitchen',
    text:'A family sits down to supper in a farmhouse the emperor gave them. A hundred miles away, another family can still tell you which stair creaks and where the best apples grow.',
    detail:'On Arden, the living god Gruumsh rules the Iron Dominion. His emperor settles veterans on conquered land. Across the sea on Orath, Veyr makes conquests of its own. In Namarra, people escaping slavery in the Underdark can reach the surface and still have a long way to run.'
  }
];

const orath={
  public:{
    id:'orath',continent:'Orath',country:'Ossent',city:'Orsaven',cityId:'atlas.orsaven.2b74c018',
    place:'Bridgeward Carters’ Court',locationId:'city.orsaven.site.design-025',
    title:'The Second Voice',flavor:'Espionage in a city of exiles',
    local:'Dunwall surrendered when the Veyran Commonwealth promised to honor its charter. Then the generals suspended the council. Here in Orsaven, singers who escaped the occupation are gathering to perform the verses Veyr struck from the schoolbooks.',
    hook:'Six people have come for a ride to rehearsal. The woman calling them aboard is standing outside the coach, listening to herself sing.',
    question:'Why did no army come to Dunwall’s aid?',
    scene:'“One for the oar, two for the tide…”\n\nA woman’s voice drifts through the coach curtains. In occupied Dunwall the Veyran army has forbidden the last verse. Here in Orsaven six exiles have come to sing it. Two climb aboard.\n\nBeside you, a woman drops a bag of pears. “That’s me in there.” She grabs the sleeve of a passing carter. “Listen. I cough just before the high note.”\n\nThe voice coughs. The driver slips a bolt across the outside of the door.',
    leads:{
      shelter:'One passenger has a hand through the open window. The carter holds up a wheel chock, trying to catch her eye.',
      truth:'A boy selling pears mouths the cough in perfect time. “Third trip today,” he says. “Always the same cough.”',
      wonder:'A fleck of amber on the step hums the high note. As the voice draws breath the little stone goes cloudy.'
    },
    decision:'The driver gathers the reins. What do you do?'
  },
  localColor:'The ferrymen’s verse counts the people who pulled the old crossing through a flood. In the occupation song the army does the pulling. Ossent and Crownsunder still dispute the throne, even as they exchange warnings about Veyr. Dunwall is on the Dornal. This is a local coach journey within Orsaven, never a shortcut to Dunwall.',
  cast:[
    'Ena Voss, the singer with the pears. She left Dunwall before the surrender and has been arranging beds for displaced teachers. She wants her brother Jori back. She will risk a public performance herself, but refuses to decide for the others. She has no idea her rehearsal was recorded. “I held that note for eight whole beats. He could have stolen a better take.”',
    'Jori, her brother, escaped the occupation. Inside the old dyehouse he has found a way to speak through a pipe to the lane. He wants to warn the remaining guests without exposing the households sheltering them. He knows the staging loft and the real last verse.',
    'Sil Orrel, an exiled music tutor. A Veyran political officer offered to release his detained wife for the names of those sheltering dissident teachers. Sil secretly recorded Ena, believes the offer and hired a local driver. He will hurt someone to keep the bargain. No evidence the officer can or will honor it. Sil has no jurisdiction here.',
    'Kett, the driver, was paid for three trips. He knows Sil by sight, wants the second half of his fee, and will abandon the carriage before risking prison. The horses are ordinary, responsive to a calm handler. No other hired muscle.'
  ],
  chapters:[
    {id:'coach',goal:'Decide the immediate passengers’ fate through actual intervention and break the deception enough to reach the people taken on earlier trips. A quiet pursuit and an extraction route count even if the coach got away.',
      scenes:[
        'The court. Late morning market traffic, daylight, coach ten feet from the hero, open window at shoulder height. The street bends thirty feet beyond the gate. State that the horses walk before they trot. Calling out can keep four people off the step. The latch is outside and easy to slide at rest. The carter can chock a stationary wheel. A moving climb is DC 10 Dexterity (Acrobatics), a miss leaves the hero behind with a view of the turn. Do not compress conversation into an automatic getaway.',
        'Ask Ena to sing against herself. The false voice never takes a fresh breath. A hollow horn behind the curtain holds a thumb of amber that repeats the same six lines. Plugging the horn muffles it. The passengers can pull a window open or make a scene. If attacked, Kett uses one 2014 bandit profile and tries to flee, not fight from a moving vehicle. A calm warning from the Watch can stop him without combat.',
        'The trail. A pear seller saw both earlier loads turn into the old dye court. Wet indigo on the wheels shows a turn by the public washhouse. A rooftop shortcut looks down into a yard filled with drying blue cloth. Each clue is independently available. If followed, Kett stops there to demand his pay. If prevented, a knock on the dyehouse drain brings Jori’s answering verse.',
        'The washhouse is a refuge with witnesses and room to plan. Two earlier loads brought four people, including Jori. Count actual later arrivals separately. One slipped out by a cooling flue and can show its street end. The other three are being held in the drying loft. From outside, the familiar voice asks for names and addresses. The reply comes back in someone else’s frightened voice.'
      ]},
    {id:'toll',goal:'Settle who gets out of the dyehouse and what becomes of the recorded addresses before they can be used against the hosts. Rescue, a counter-deception or a costly bargain can all resolve the threat. Sil’s capture is optional.',
      scenes:[
        'Sil is in the stripping room below the loft. A speaking pipe carries voices both ways. Each amber cylinder keeps one minute of sound. A windup horn plays it back. A fresh recording replaces it. Show a cylinder taking in the squeak of a drying rack and playing it back. The blue cylinder holds three host addresses. The gold one in the coach holds Ena’s voice. No remote transmission or mind reading.',
        'A public gallery overlooks the wash yard. Cloth screens block sight but sway when brushed. A stair leads thirty feet to the loft bolt. The low flue admits a crawling adult behind the captives. Jori can direct a rescue from inside or pass the warning through the drain. A wet clothesline hauled from the gallery can hide the stairs. DC 11 Dexterity (Stealth) to cross creaking boards unseen under watch. On a miss Sil hears and pockets the cylinder, leaving the horn.',
        'Sil plans to pass the blue cylinder to an unwitting parcel carrier when the dye vats finish steaming at dusk. The carrier announces arrival from the street and waits for payment. Warn of this through Sil asking the hour and the cooling vats. Beforehand the party may swap in a harmless rehearsal, persuade Sil to keep his only bargaining chip, get help from the Watch, or confront him. He wants the recording intact. If cornered he fights as one 2014 bandit, then tries the dye yard exit. Keep Kett separate at the street even if still present.',
        'Release the singers or let them signal the ward. If the recording leaves, the carrier has an ordinary route to the coach station. The threatened households can be warned individually and moved at a real cost. If the blue cylinder is destroyed, Sil can still betray anyone he personally heard. Establish whom he heard before an exchange. A public performance can defend Dunwall’s version of events while exposing faces. Private lodging is possible without a performance. Ask each survivor what they want. The singers’ mutual fund can offer up to 18 gp for a safe return before a commitment, or six nights of food and lodging for one. Establish terms in play. Track payment, witnesses and surviving cylinders.'
      ]}
  ],
  bridges:[
    ['The Firebird at the Marigold','If Ena still sings and trusts the hero, she can introduce a stagehand who works with Kitty Cresswell. If the singers leave, ordinary ferry traffic remains a way to reach the Marigold. Check the independent opening. The amber did not cause the firebird.','orsaven.md'],
    ['The Long Vigil Beneath Gardenwall','If a host moves to Gardenwall Court, an invitation could follow. Otherwise an actual visit can introduce local residents. Check the separate vigil first.','packets/orsaven/long-vigil.md']
  ]
};

const arden={
  public:{
    id:'arden',continent:'Arden',country:'Zafira',city:'Sarazir',cityId:'atlas.sarazir.ff89c602',
    place:'South Bridge Square',locationId:'city.sarazir.site.south-bridge-square',
    district:'Bridge Market',districtId:'city.sarazir.district.bridge-market',
    siteDescription:'Fruit growers, smallholders and boat crews trade small lots by the southern crossing.',
    title:'The Last Boat Out',flavor:'A river rescue during the invasion',
    local:'As the Iron Dominion invades the north, its veterans take over conquered farms. Oathmark wants Zafira’s help defending the frontier. While the two sides argue, families who lost their land are arriving by boat in Sarazir.',
    hook:'A boat full of displaced families hangs above the market. One of the people trying to save them wears the colors of the army that drove them out.',
    question:'Why does Zafira need Oathmark if the two still argue over the river?',
    scene:'A silver fish hits a melon stall hard enough to split a melon.\n\nThirty feet above the square, a river is flowing uphill. A flatboat rides it toward a shuttered grain tower. Eight people cling to the rail beside a bundle of saplings. A man in a torn Iron Dominion coat is lowering a girl on a rope.\n\n“Catch her!” he shouts.\n\nA grower throws you one corner of a striped awning. The rope won’t reach the ground.',
    leads:{
      shelter:'The girl is keeping the rope wrapped tight around her wrists. “You’ve got to count to three,” she calls. “I can’t just let go.”',
      truth:'Someone at the tower window is waving the boat in. The man in the Dominion coat sees him and shouts, “That’s the one who sold us!”',
      wonder:'An old mosaic runs up the bridge pier. The little bronze fish in it are swimming toward a door in the tower wall.'
    },
    decision:'The boat is drifting past the awning. What do you do?'
  },
  localColor:'Growers in Sarazir measure the Serevan against the stain on the bridge pier. A low river can ruin the citrus crop. The lift serves one old granary here above Deepgate Gorge. The families traveled in stages overland, then took boats on a navigable stretch. No siege of Sarazir or fall of Oathmark. The Kheldorn fighting is still localized.',
  cast:[
    'Rima Haddad, grower and shareholder in the landing. Her sister paid for two boats to bring the displaced growers here. She saw the first rise out of the river at dawn. The tower keeper assured her they were unloading. She knows the outside stair and will rally the square. “That cloth is imported. If you’re going to tear it, catch somebody.”',
    'Orel, a conscript who walked away from the Dominion after guarding a confiscated orchard. He led the families out. He wants a chance to disappear, and fears the growers he once guarded may tell the Watch what he did. He saw Daman take money from a familiar labor broker at their last landing. If he spots Daman, he suspects betrayal. He does not know who has been paid for whom.',
    'Tala, orchard grafter on the first boat. She wants her seven fellow passengers free and the last living cuttings from their valley replanted. She remembers Orel standing guard when her father was taken. She will help him get the boat down and still speak honestly about him.',
    'Daman, local tower keeper. A labor broker is paying him to recover escaped agricultural workers from an occupied estate. He has diverted the two boats into his old grain lift to hide them until a covered wagon comes at sunset. He needs living captives and an apparently innocent accident. He has one guard and no imperial authority in Zafira.'
  ],
  chapters:[
    {id:'flatboat',goal:'Resolve the immediate peril in the square and secure access to the missing first boat or an effective means of getting its people out. Evacuation can count if the boat is lost.',
      scenes:[
        'Daylight. The loose end of the rope leaves a six-foot gap. Rima can move the awning with other volunteers. A clear signal, two people to stretch it and a clear landing work. A stall roof, the fruit wagon or bringing the rope to the bridge rail can work too. Count the girl among eight aboard including Orel. Never declare the catch, injury or a player action before it happens.',
        'The boat follows the lifted branch slowly. Show it pass the awning, the bridge rail and the tower mouth in sequence as time passes. A thrown mooring line reaches the bridge. A rushed swing over open air is DC 11 Strength (Athletics). On a miss the climber hangs at the pier, able to call for help. If the boat passes inside, it grounds on a loading shelf. Let the passengers act. They can wedge the shutter with a pole. Falling is a real risk only after warning and an opportunity to respond.',
        'Rima can show the public grain stair and bring a landing crew. A seat cushion in the lower race bears her sister’s stitching. Someone in the tower taps on an empty cistern and calls down its drinking pipe. The lift mosaic shows a fish ascending, a pool and a fish descending. A trickle follows a raised bronze float. Pouring a cup on the model demonstrates the route before anyone risks the full current.',
        'Behind the wheelhouse are the first flatboat and a locked drying room full of people. A pipe carries Tala’s plan to use handcarts to shift a blocked fire door. The mooring balcony reaches that door. Through the grain chute a climber can reach the latch. Rima can fetch the river watch if told where and why. They need time to come up through the crowd. They can hold the street while locals work the lift.'
      ]},
    {id:'spillway',goal:'End Daman’s ability to ship people back and settle who escapes the upper granary and where the suspended water goes. A hard-won rescue can cost the harvest or let a captor escape.',
      scenes:[
        'A timber gallery circles a shallow landing pool. A drop of twenty feet to the square is visible through a missing section of rail. The far side holds a freight hoist, an orchard chest and the bronze controls. Three doors lead to the drying room, outside stair and a walled nursery. The crew can open the blocked exit from both sides. If free, Tala takes charge of moving her group and can wedge the drain for a few minutes.',
        'The guard is one 2014 bandit by the stair. He thinks he is stopping grain theft. Let him hear a prisoner, see the crowded boats, or hear a better offer. If alerted he goes downstairs to stop more people coming up. Daman starts in the wheelhouse with a way out across the nursery. He can be lured by a false arrival, held for the Watch or fought as one 2014 bandit. Neither can see through shutters. Keep honest distances. If together they argue over the prisoners. Avoid a forced two-on-one.',
        'When exposed Daman tries to tip the lift toward the crowded lane to cover a getaway. Show the current sag and market cloth whipping before it spills. The brass catch holds the wheel if someone reaches it. The marked spillway drains harmlessly into the nursery but washes out the chest of cuttings. The river outlet spares both if someone clears its jammed screen while a second holds the catch. Moving the chest first takes time and two willing hands. Other solutions stand. If ignored the wagon comes at sunset for the first group, in sight of the landing. Escaped people can raise their own alarm.',
        'Those who survive can give conflicting accounts of Orel. Distinguish past responsibility, current help and any actual arrest. Free workers choose where to go. If the landing is saved, Rima can offer 24 gp from the shareholders’ recovery fund for both crews before work, or 12 gp per boat brought safely in. No double payment. If cuttings survive, Tala may invite help planting the first tree. Losing them costs the valley its last stock here. Save actual rewards, safe contacts and any broker still at large.'
      ]}
  ],
  bridges:[
    ['The Crocodile with the Sun in Its Teeth','Rima can introduce a pilot bound for Reedboat Wharf and Bahija. If the landing closes, a visit to the Long Shade offers an independent route. Check the missing pilot adventure there first. The lift has no connection to the disk.','sarazir.md'],
    ['The Stone Harvest','Tala may need help finding growers at Wheat Landing whether the cuttings were saved or lost. Show the separate problem only if the local adventure is eligible.','packets/sarazir/city-packet.md']
  ]
};

const namarra={
  public:{
    id:'namarra',continent:'Namarra',country:'The Elderweald',city:'Thalanor',cityId:'atlas.thalanor.f96c220b',
    place:'The common path by Return Hall',locationId:'city.thalanor.site.return-hall',
    district:'Returning Walk',districtId:'city.thalanor.district.returning-walk',
    siteDescription:'At Return Hall travelers bring word of paths and riverbanks to their hosts.',
    title:'Where the Orchard Fell',flavor:'A descent into the Underdark',
    local:'At the edge of Thalanor, wood elves tend orchards above a maze of old watercourses. People who have escaped slavery in the Underdark sometimes come north through these woods. There are still people willing to sell them back.',
    hook:'An orchard sinks into the earth. Below it, someone has been building houses in the roots.',
    question:'How can someone who has escaped the Underdark still be in danger here?',
    scene:'The pear trees beside Return Hall sink straight down. For a moment the fruit hangs in the air. Then every pear drops at once.\n\nA kitchen hangs in the roots of the last standing tree. Beyond it, a ribbon of blue fungus winds down into the Underdark. A pot is still swinging over the fire. A woman in a floury apron leans out and calls, “Is there a tall man up there with a green scarf?”\n\nA man in a green scarf is tying a rope around the trunk.\n\n“Please,” she says. “He sold me once.”',
    leads:{
      shelter:'From the kitchen, a second voice counts heads. “Five here. Where are the two from the mill?”',
      truth:'The man calls down, “I came alone, Bessa.” A second loop of green wool tightens around a root across the gap.',
      wonder:'Far beneath the kitchen a wheel turns in empty air. With every revolution, a line of blue mushrooms goes dark beneath the road.'
    },
    decision:'The man tests the rope. The tree leans toward the hole. What do you do?'
  },
  localColor:'A local Underdark seam under the Returning Walk joins a neglected drain. This refuge is far north of Vhalzareth. Some residents escaped its slave estates months or years ago by several routes and long stretches above ground. No direct tunnel to its capital, no implication of an official raid. The surface hosts share rights in the orchard and need clean water. The refuge makes bread and grows mushrooms for sale through a trusted neighbor.',
  cast:[
    'Bessa, baker. She designed the hanging houses with her neighbors. Her priority is getting two millers out and keeping the onward path secret. She recognizes the broker who returned her to slavery before her second escape. “You can argue about my roof after you’ve got off it.” She knows the flood channels and has a coil of line.',
    'Tovan, orchard keeper. He has been bringing flour to the kitchen. He wants the wounded tree saved because its roots hold up the path to Return Hall. He knows the dry steps but has never gone beyond the oven. He will bring surface help, taking care over whom he tells if given reason.',
    'Harven, the broker in green. He paid a tracker to block the mill outflow and flush the residents out. He expected a slow flood. He needs to learn where the others escape before his buyer will pay. He claims to be a rescuer. The tracker waits by the mill outlet. A green wool signal line runs over a root to the tracker, out of sight of the road. Both are locals acting for money.',
    'Two millers downstream, an elven woman and a deep gnome, are cutting a side channel to save the houses. One wants the entrance exposed so rescuers can reach it. The other has family still in hiding. Neither will wait quietly for a stranger to choose.'
  ],
  chapters:[
    {id:'orchard',goal:'Resolve the peril at the broken lip and establish a real way to reach or extract the people cut off by the rising water. Turning the broker away alone is insufficient.',
      scenes:[
        'Daylight at the lip. Firm ground begins five feet back by a gatepost. The kitchen is twelve feet below. The tree groans before another shift. The rope can be moved to the post, or Tovan can lay out his picking ladder from firm ground. Bessa can throw a line. An unassisted descent down wet roots under pressure is DC 10 Strength (Athletics). A slip leaves the climber in the woven kitchen roof, noisy and visible. If the tree goes, the kitchen drops onto a lower root shelf and the dry steps stay accessible.',
        'Harven argues that delay will kill people. A challenge makes him signal the tracker. A tug addressed to the mill brings an answering tug. The orchard keeper knows no hired rescuer. Residents recognize the broker independently. He tries to follow a group or take the steps if refused. The crowd can watch him, but naming the hidden house publicly risks exposing the other entrance.',
        'The oven. Five residents hold the lower floor together with a bread board wedged between roots. They can evacuate along the ladder or lead the way down to the spill gallery. Flour on a beam shows the water has risen a hand since the collapse. Taps on the mill pipe answer a knock. Wet grain floating the wrong way and the blue lamps going out both mark the mill passage. A surface party can reach the same outlet by following a suddenly dry streambed.',
        'Tovan can cordon off the old path and put guests up at Return Hall. If everyone retreats, describe the water reaching the oven, then a ceiling vent. The millers abandon their cut to climb to a high air pocket. Rescue remains possible from above. Let the residents save their own stores or take cover according to the actual time and danger.'
      ]},
    {id:'roots',goal:'Decide the fate of the millers and the refuge by resolving the flood and the pursuit. Evacuation, exposure or loss of a home may be part of a real resolution. Nobody must surrender their freedom or accept a particular rescuer.',
      scenes:[
        'The mill. Diverted water turns a wheel by falling from above. Its paddles sweep across glowing fungus, casting a moving shadow toward the road. The dammed outflow has backed up under the orchard and washed earth out of the roof. A dry wheel ledge and a low arch above the water meet at the millers’ air pocket. Root curtains and solid walls block sight even with darkvision. Apply each actual sense and light source. Air bubbles mark a submerged opening. A dry ladder reaches the same place.',
        'A giant wolf spider driven up by the flood has webbed the ledge. Show wrapped beetles, tremors and silk. One creature only. It follows vibrations, will take a tossed bundle, and retreats up a crack if cut off from prey. The low arch bypasses it. Use its 2014 profile including blindsight, web sense and poison before any fight. No hidden swarm. Never stack it with the tracker. If a lone hero cannot safely take a hit, make the alternate route obvious.',
        'The tracker waits outside at the blocked outlet with a green cord around a root. Wet clay holds impressions of his boots and the stakes he drove into the channel. When warned, he follows the first group out to learn the route. A decoy, the millers’ side cut or a sentry can turn that against him. Harven tries to seize a lone witness if he can and abandons the tracker when cornered. Use a single 2014 bandit for each at separate sites. Neither fights to die. A surviving hunter knows only routes personally seen.',
        'Pulling the obstruction sends a rush through the low arch. Show debris shooting through a gap first. Clear everyone before opening, finish the side cut to drain into the surface fishponds at the cost of the orchard wall, or bring people out above and abandon the mill. Two willing crews can use the wheel to raise the blockage slowly. If ignored, the oven is lost before the high ledge floods. Residents can leave independently and ask to be met in the woods.',
        'Public help can save the houses at the cost of secrecy. A concealed evacuation gives up a home. Disabling or misleading the pursuers may preserve both. Ask Bessa and each miller before disclosing their routes. The orchard households can offer 20 gp for safeguarding the common path once Tovan has consulted them. The bakers can offer sanctuary and a guide only if safe and willing. Record actual survivors, route exposure, material losses and payment. Never make freedom contingent on a fee.'
      ]}
  ],
  bridges:[
    ['The Stag with a Door in Its Side','Tovan can introduce a visitor to keepers at the Ring Orchard if he trusts them. Otherwise a basket maker at Return Hall might be met in person. Check the stag’s independent circumstances. The collapse did not create it.','thalanor.md'],
    ['The River That Refuses a Border','A household seeking another water source could ask for company on a visit to the ford. Check the separate river dispute before introducing it. Do not relocate the underground community automatically.','packets/thalanor/river.md']
  ]
};

export const stories=[orath,arden,namarra];
