// Public narrative only. Dates and sequence follow world/politics/history.md.
// Keep seven stable chapter positions for existing reader bookmarks.
type Entry = [date: string, title: string, body: string, exclude?: string];
type Era = {title:string, span:string, focus:string, events:Entry[]};

export const eras: Era[] = [
  {title:'The Convergence',span:'Before Year 0 – Year 30',focus:'world',events:[
    ['Before Year 0','The fall of Tiamat','Five Great Wyrms slew the dragon goddess Tiamat. All five came away wounded. In separate encounters, dragonborn took each of them captive. Pilgrims still travel to her tomb at Vathrune, and the five cities that hold the wyrms still guard their independence.','War'],
    ['Year 0','The worlds meet','A human world acquired new coastlines in a day. Whole stretches of land arrived with their inhabitants, their roads, their courts and, in some cases, their gods. Around the Meeting Seas lay three continents, Arden to the northwest, Orath to the east and Namarra to the south.'],
    ['Years 0–10','The Broken Roads','A road could run straight to the edge of a forest that nobody in the village had ever seen. The first ten years belonged to the people who found a way through. Markets grew at new crossings. Some towns at the ends of the old roads emptied for good.'],
    ['Years 0–30','The Boundary Wars','Two farmers could hold perfectly good deeds to the same field. The first disputes over water, land and taxes drew in neighboring rulers. Each valley made its own peace, and in a few places the border still depends on which bank of the river you stand on.','War']
  ]},
  {title:'Roads and harbors',span:'Years 0–250',focus:'arden',events:[
    ['Years 0–50','The Harbor Compacts','A foreign captain needed a pilot to bring a ship in, a stall to sell the cargo and some assurance that the harbor would send boats if the ship struck a reef. Port by port, the first agreements settled those questions.'],
    ['Late in the first century','The First Pass Agreements','In Arden, the dwarven crowns of Aundar and Kheldorn began paying for repairs, shelters and protected markets along the high road between the Ambercrags and the Ironspine.'],
    ['Years 100–180','A road becomes a home','Farmers settled near the shelters to feed passing caravans. Smiths and wheelwrights followed. Soon the people who kept the road open were collecting their own tolls and deciding together how to spend them.'],
    ['Years 120–220','The sailing seasons','Regular voyages now linked ports on all three continents. Talassar could keep its distant harbors supplied. Sailors carried a human trade language with them, borrowing words at every stop. Their descendants call it Common.'],
    ['Years 150–250','The Schools of Exchange','Human patrons offered newcomers a place to live in exchange for teaching their arts. Some lessons took place behind palace doors. Others passed from a craftsperson to an apprentice at the workbench. Access to magic depended a great deal on who would take you in.']
  ]},
  {title:'Who holds power',span:'Years 250–500',focus:'vathrune',events:[
    ['Around Year 250','The first mortal godslaying','Bane, a god and king in Orath, came home gravely wounded by another god. He expected his soldiers to protect him. Some joined the people rising against him. Together they killed him, the first recorded time mortals had slain a god.','War'],
    ['Years 250–350','The Veyran Commonwealth','The officers who took charge kept the old kingdom’s offices, records and chains of command. As the new Commonwealth took shape, civilians continued to claim a share in the freedom they had won. The highest office in Veyr still belongs to a soldier.'],
    ['Years 300–400','The seven mountain holds','The settlements on the high road united as Talveren. Gold and shield dwarf families chose a high ruler of their own. In time the two crowns that had paid to build the road recognized a third country between them.'],
    ['Years 300–450','The Open Table grows','Two new halfling states, the Unbarred March and the Bellwether Coast, joined an alliance older than the Convergence. The forest gnomes of the Wandering Wood joined too. The Open Table Accord now had six members.'],
    ['Years 400–500','The First Tomb Guarantees','Disputes over who took precedence at Tiamat’s tomb brought the dragonborn states back to an older promise. They renewed their guarantees of independence for Vathrune and access for pilgrims from every shore.']
  ]},
  {title:'Rivers and rival ports',span:'Years 500–825',focus:'namarra',events:[
    ['Years 500–600','The Serevan water disputes','Diverting water to one estate could leave a downstream village with a dry channel and a bill for its upkeep. Settlements along the Serevan worked out local bargains. Zafira and its upland communities still disagreed over who could change them.'],
    ['Years 550–650','The War of the Three Landings','Talassar held on to several harbors in Namarra with the help of local allies. The crown rewarded the port families that stood by it with privileges. Their descendants grew powerful enough to bargain with the crown itself.','War'],
    ['Years 600–700','Veyr withdraws from the west','Local resistance and failing supplies forced Veyr to abandon occupied settlements. Neighbors who had helped one another through the campaign fell out over the costs and the land they had recovered.','War'],
    ['Around Year 700','Allhaven’s charter','Merchants and long-established communities at a busy junction agreed to govern it together. The charter guaranteed the founding communities a voice. As new districts grew, those guarantees became the subject of an argument that still fills meeting halls.'],
    ['Years 750–825','The disputed sanctuary','Veyr seized a sanctuary after its keepers refused to surrender a source of divine power. The struggle damaged the very works the expedition needed. Later expeditions took pains to bring specialists and keep such sites intact.','War']
  ]},
  {title:'Refuge and independence',span:'Years 800–1150',focus:'lastlight',events:[
    ['Years 800–900','The Broken Granaries','Poor harvests struck parts of Arden. A family’s prospects depended as much on who held the keys to the granary as on what grew in the fields. Some communities began keeping shared reserves. Elsewhere, a season’s debt cost families their land.'],
    ['Around Year 900','The last dawn of Lathander','When Lathander died, the spells he had granted his priests failed. Survivors gathered at the god of dawn’s last sanctuary, on an island where the urgent work of finding beds and feeding strangers fell to everyone.'],
    ['Years 900–950','The Dawnrest Settlement','The island’s households, defenders and sanctuary keepers agreed to share responsibility for the refuge. Over two generations, a place people had fled to became a state in its own right. They called it Lastlight.'],
    ['Years 900–1150','Magic passes into more hands','Apprentices inherited records, techniques and instruments from generations of practitioners. Where schools and workshops could keep that knowledge together, mortals learned to undertake work once beyond them. Other places still depended on a single gifted neighbor.'],
    ['Around Year 980','Oathmark breaks away','The frontier paid taxes to Zafira and saw little protection in return. Its settlements formed the Oathmark federation. Recognition settled who governed them. The old disputes over water, borders and access to markets survived.'],
    ['Around Year 1040','The Charter Coast','Talassar raised naval taxes and restricted foreign trade. Merchant councils won the backing of the people who built, loaded and sailed the ships. Their ports secured independence in exchange for compensation and naval concessions. Today Selwick, on the northern shore of Namarra, sends representatives across the sea to a common Assembly.']
  ]},
  {title:'Crowns and charters',span:'Years 1050–1195',focus:'orath',events:[
    ['Years 1050–1150','The contested charters','Towns offered their rulers money, supplies and service in exchange for written rights. A charter could shelter a guild from arbitrary taxation while leaving its tenants and newly arrived workers with no say at all.'],
    ['Around Year 1120','One succession, two kingdoms','A disputed inheritance divided Ossent. The old crown kept Orsaven, the treasury and the royal records. In the new kingdom of Crownsunder the monarch depended far more on the goodwill of nobles and towns. Families on both sides still lay claim to estates across the border.'],
    ['Years 1150–1170','Farms on conquered land','In Arden the Iron Dominion settled veterans and their families on land taken in earlier campaigns. The new provinces supplied grain and recruits for the next advance. Many of the people driven off those farms were still alive to see it.','War'],
    ['Around Year 1170','An emperor beneath a god','Gruumsh, the living orc god who rules the Dominion, appointed a successful commander as emperor. His veterans followed him into office. Founding clans that had long counted on those appointments had new rivals.','War'],
    ['Years 1170–1190','Veyr’s expeditions','Far away in Orath, successive Veyran commands sent expeditions in search of divine power. The Commonwealth pursued its own ambitions. Months of travel separated its heartland from the Iron Dominion.','War'],
    ['Years 1180–1195','Promises of aid','Threatened neighbors exchanged warnings, promised supplies and sometimes sent help. Each crisis raised the same difficulty. A promise made in one capital carried little weight with the people expected to pay for it in another.','War']
  ]},
  {title:'The present frontiers',span:'Around Year 1200',focus:'world',events:[
    ['Recent years','The silent temples','Several gods have died. Others have withdrawn from public life. Worshippers watch for a familiar sign, a prayer that still brings an answer. Rulers who relied on divine protection have begun sounding out their neighbors.'],
    ['Recent months','The valleys of Kheldorn','The fighting in Arden has reached outlying farms and valleys. Moradin has joined the defense of Kheldorn. The great mountain holds remain beyond the fighting, though the roads leading to them carry families who have left their homes.','War'],
    ['Weeks ago','The bridge at Dunwall','In Orath, Veyr promised to respect Dunwall’s charter. Once its soldiers held the bridge, military officers suspended the city council. The crossing now carries supplies for the army. The first acts of resistance have only just begun.','War'],
    ['Around Year 1200','The world today','A traveler can cross three continents speaking Common in the markets and still need a different language at every family table. The passes, bridges and harbors that brought strangers together after the Convergence remain the places where their descendants decide how much they owe each other.']
  ]}
];
