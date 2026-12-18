// This shelf follows the public histories in world/politics, in particular
// human-states, dwarves-accord, dragonborn-vathrune, elves-underdark,
// iron-dominion, veyr-regional-security and languages-magic-trade.
type Society = {
  title:string, peoples:string, chapter:number, exclude?:string[],
  text:[heading:string, paragraph:string, exclude?:string[]][]
};

export const societies:Society[]=[
  {title:'The old kingdoms',peoples:'Humans',chapter:0,text:[
    ['Two human histories','Humans already lived here when the worlds met. More arrived with their own kingdoms and gods. A language of the older human world became Common, but a shared market tongue can hide a great distance between two homes. Four of the older states survived the Convergence.'],
    ['Ossent and Drusk','In Ossent even a king must reckon with the old rights of noble houses and chartered cities. In the Drusk highlands, valleys, lordships and towns send delegations to choose a First Speaker for seven years. They keep the government of their own communities close to home.'],
    ['Zafira and Talassar','Along the Serevan, Zafira’s monarchy needs landowners who can keep water moving through the fields. Talassar needs the port cities that supply its fleet. Both crowns discovered how much leverage lay in the hands of the people they taxed.']
  ]},
  {title:'Five new states',peoples:'Human and mixed communities',chapter:4,text:[
    ['Oathmark and Crownsunder','Frontier settlements left Zafira to form Oathmark, a federation with an old argument over water. Crownsunder broke with Ossent over the royal succession. Its nobles and towns can ask a high price for their loyalty because the old crown kept the treasury and the records.'],
    ['The Charter Coast','An Assembly binds ports on opposite sides of the sea. Merchants led the break with Talassar, but shipwrights, sailors and dockworkers made independence possible. The interests of a shipowner and a crew can diverge the moment the ship ties up.'],
    ['Allhaven','The charter gave founding wards and incorporated communities a guaranteed voice in a city of many peoples. To a small founding ward, that promise guards against being swallowed by its neighbors. To a larger new district paying taxes without equal influence, the same promise looks like inherited privilege.'],
    ['Lastlight','Former priests, defenders and displaced families built an island refuge around Lathander’s last sanctuary. Teaching, healing and rebuilding carry his memory forward. Three centuries on, every new arrival gives the island another reason to debate how far its duty of shelter extends.']
  ]},
  {title:'The Veyran Commonwealth',peoples:'Humans of Orath and incorporated peoples',chapter:2,exclude:['War'],text:[
    ['The country that overthrew a god','Bane’s human kingdom arrived with the Convergence. His own people helped bring him down. The military leaders who inherited his offices claimed the right to guard the freedom won that day. Today First Marshal Ilyra Vask stands at the head of the Commonwealth.'],
    ['The language of belonging','A child can speak one language at supper and another through every hour of school. In Veyr the second is Primordial, the language of classrooms, military instruction, official records and law. Fluency opens doors. Citizenship is a further question.'],
    ['Beyond the bridge','Dunwall’s residents were promised the protection of their charter. They now answer to officers. In nearby Allhaven, people who agree that Dunwall needs help disagree about what they can risk to give it.']
  ]},
  {title:'The mountain kingdoms',peoples:'Gold dwarves and shield dwarves',chapter:1,text:[
    ['Aundar in the Ambercrags','A household in the gold dwarf kingdom may lay out pieces of work handed down through the family when an apprentice presents a new one. At Embercrown, the royal halls surround a vast forge. Clan standing rests in part on what one generation can entrust to the next.'],
    ['Kheldorn in the Ironspine','Harrowdelve, the capital of the shield dwarves, crosses a chasm on immense stone bridges. In the holds, neighbors train for rescues and inspect one another’s defenses. The people who make room at the table for a returning crew have their share of the work.'],
    ['Talveren and its seven holds','The families who settled the road between the kingdoms came from both peoples. In Kithring the seven holds meet around a common cavern. A council of founding clans shares power with an elected high ruler. Service on the roads and other public works can earn a newcomer standing.']
  ]},
  {title:'The Open Table Accord',peoples:'Halflings and gnomes',chapter:2,text:[
    ['An alliance older than the map','Halflings and rock gnomes came through the Convergence together. Three allied states kept their old agreements. Three more joined them in the following centuries. Halfling and Gnomish remain distinct languages, often heard under the same roof.'],
    ['Four halfling traditions','In the Honeymeads, villages share rights to keep bees. In the Crooked Bridges, river markets bind a league of towns. The Unbarred March wrote the protection of common land and open roads into its founding charter. The Bellwether Coast takes its name from the bell that guides sailors through the fog.'],
    ['The Glass Warrens and the Wandering Wood','Rock gnomes built glass-roofed courts and observatories in their hillside federation. The forest gnomes of the Wandering Wood use illusions to hide the paths home. Their people emerged from a branch of the rock gnomes after the Convergence. Even close relatives disagree about what that kinship means today.']
  ]},
  {title:'The Vathrune Compact',peoples:'Dragonborn and dragons',chapter:2,text:[
    ['A tomb with no sovereign above it','Dragonborn pilgrims from distant cities meet at Tiamat’s tomb. Vathrune governs itself. Its independence lets houses with rival claims to precedence share the same ceremonial ground. Their common language, Draconic, carries both the pilgrimage traditions and the records of captivity.'],
    ['Five cities, five captives','Ashcrown and Frostbound stand in Arden, Blackweir in the Broken Isles, Stormhold off Orath and Thornveil in Namarra. Each city guards one Great Wyrm. A great clan brings together many houses, some bound by descent and others by oath. The cities make their own laws, and aid from a fellow custodian may be a sea voyage away.'],
    ['Living memory','Some dragons are old enough to remember the dragonborn struggle for independence. For a dragonborn household, a meeting with a dragon can call up that history even when the two have every reason to trade in peace.']
  ]},
  {title:'The elven courts',peoples:'High elves, wood elves and drow',chapter:0,text:[
    ['A long generation','An elf can spend a human lifetime learning a craft. The same long life can keep a master in the best workshop for centuries while younger artisans wait for a place. Children are born far apart, and a community may feel the loss of a single generation for a very long time.'],
    ['Ilvaran and the Elderweald','In northwestern Orath, the high elven crown of Ilvaran governs among old noble houses, temples and schools of magic. In Namarra the wood elven rulers of the Elderweald share authority with clans, religious leaders and the people responsible for defending their own communities.'],
    ['Vhalzareth','Beneath southeastern Namarra, powerful drow houses compete under the authority of Lolth’s priestesses. A patron can find an apprentice a home, training and protection in court. The price may include years of service and very little freedom to leave. Individual drow have many reasons to challenge the rule of the houses.',['Caves']],
    ['The limits of diplomacy','The surface courts can work together. Their agreement with Vhalzareth is narrower. It protects envoys, some trade and the citizens covered by its terms. A safe reception for a diplomat says little about the safety of anyone outside those terms.',['Caves']]
  ]},
  {title:'The Iron Dominion',peoples:'Orcs and the peoples of the empire',chapter:5,exclude:['War'],text:[
    ['Two seats of power','Gruumsh rules the empire his orc followers founded. The mortal emperor serves beneath him, appointing commanders and distributing land. Founding clans still enjoy advantages in both. Veterans who rose with the present emperor now compete for the same appointments.'],
    ['Clan standing','A wrestling match, a story told before witnesses or a difficult piece of craft can all establish a proven hand. An ancestral hold gives a family a place to keep its stores and remember its dead. The most prestigious new seats can stand on land taken from another family.'],
    ['Life in the provinces','The roads carry grain, recruits and officials in both directions. Service can bring a household land or a patron. Conquest can cost another its harvest, its home and its freedom. An orc raised beyond the Dominion may have as much reason to fear its approach as anyone else.']
  ]},
  {title:'After Maglubiyet',peoples:'Goblins, hobgoblins and bugbears',chapter:5,text:[
    ['A victory remembered differently','Gruumsh killed Maglubiyet during the rise of the Iron Dominion. No reliable date survives. Some families still honor the dead god. Some remember him as a conqueror and welcomed his fall. Others turned to Gruumsh, older traditions or new faiths.',['War']],
    ['Goblins','Goblins farm, run workshops, serve in the army and build settlements throughout the Dominion. Their contribution buys less recognition than the founding orc clans enjoy. At home a household may speak Goblin, while a child seeking office will also need Orc.'],
    ['Hobgoblins','Hobgoblin officer families preserved traditions of command and provincial government. Many want their authority to match the responsibilities the empire already expects them to carry.'],
    ['Bugbears','Extended kin groups link scattered bugbear settlements. Orders to move or enter service can pull relatives away from the livelihoods that hold those communities together. All three peoples also live outside the Dominion, in independent villages and mixed towns with their own leaders.']
  ]},
  {title:'The Underdark',peoples:'Drow, duergar, deep gnomes and their neighbors',chapter:0,exclude:['Caves'],text:[
    ['Durnak Hold and the Hushvaults','Durnak’s duergar foundries supply metalwork to caravans using the guarded road. Merchants seek dependable passage, commanders control of the route. In the concealed Hushvaults, deep gnome households trade through intermediaries. Some offer shelter to fugitives at the risk of revealing the way in.'],
    ['Myconids of Sable Bloom','Myconid communities tend the damp caverns where decaying matter feeds the next season’s growth. Pollution upstream can ruin that work. Neighbors who agree about the danger divide over whether to move deeper or confront the source.'],
    ['Kuo-toa of Bellwater','A boat across the lake saves a long journey round the shore. The ferries give Bellwater influence far beyond its fisheries. Boat owners, religious leaders and fishers with little to spare each have a stake in who sets the dues.'],
    ['Kobolds, quaggoths and goblins at Latch','An old supply fortress became a town shared by several peoples. Some residents escaped slavery in the surrounding states, including Vhalzareth. Latch refuses to return anyone as property. Farther along the trading roads, the same claim can find a sympathetic hearing.',['Slavery']],
    ['The language of the roads','Undercommon grew out of Elvish through contact with the drow. Traders and travelers gave it a grammar and sound of its own. It lets a duergar smith bargain with a deep gnome intermediary while each keeps a different language for home.']
  ]}
];
