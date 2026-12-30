// DM-only revision for new starts. The location graph, real participants,
// travel times, money and sourced 2014 profiles come from the original packs.
import {revisedStart} from './opening-premises.mjs';

const arden = {
  "title": "The Winter Herd",
  "situation": [
    "Brackenfold feeds five households. Its forty sheep are breeding stock for the spring as well as food for winter. The Dominion gave Kesra’s company a farm across the pass. It came with bare pens. She needs live ewes, especially those with lambs. Dead sheep will not earn her soldiers a home.",
    "A local guide in debt opened the bottom gate. One shepherd saw him and was captured before the rush. The guide and captive are already at the old fort. Durn’s missing son escaped into the hill hut. Finding one tells you nothing certain about the safety of the other.",
    "Durn leads the rescue crew. He keeps the upper gate open for the last people coming down the hill. Bera can call her lead ewe. She wants both shepherds back even at the price of her sheep. Durn starts a search after ten minutes if he has enough people free. Show who stayed with the families.",
    "Crow-Ear is a worg. It was promised meat and empty hunting grounds once the soldiers left. Kesra has kept the meat for her troops and plans to settle those grounds. It understands Goblin and Worg. Show choices through wind, smell and movement if nobody can speak with it. It can leave. Nobody gets a tame wolf.",
    "A driven flock reaches the spring after 35 minutes and needs ten there. Count only animals the riders have. Without sheep, the riders may withdraw with news. A full rescue never produces another stolen flock. Kesra puts her soldiers ahead of the prize. The guide knows a second farm. A threat there needs the guide, a willing force and time to reach it."
  ],
  "chapters": [
    {
      "id": "gates",
      "goal": "Protect people or turn the flock, then find a missing shepherd or establish where to look.",
      "requires": [
        "flock",
        "search"
      ]
    },
    {
      "id": "winter",
      "goal": "End this raid and leave the households a real way through winter. Count sheep already saved.",
      "requires": [
        "band",
        "winter"
      ]
    }
  ],
  "beats": {
    "pen": "The dog knows Bera’s low whistle. The lead ewe keeps looking up at her. A helper could steady Bera while she calls, a cloak on the rail could turn the first animals, or a shout could send Durn to the latch. Let a sound diversion work in time. A rider will cut loose a snagged lead before risking a fall. The wolf watches the sheep. Give the player room to save people without fighting three enemies. After the rush, let Bera count people. If the two are still missing, Durn calls his son’s name. The dog looks up the hill where the bootprints lead.",
    "field": "The hedge has a gap. A farmer braces a hurdle across it with a shoulder. From here a hero could finish the turn, give the farmer a chance to help at the wall or climb onto the hedge bank. Two trails cross the slope. One set of boots ran uphill with the dog. The other prints drag between heavy boots toward the pass. The farmer can describe only the part visible from here.",
    "home": "A woman sets out two extra bowls, then counts the people in the kitchen again. Durn asks a volunteer to take charge before he runs to look for his son. The dog scratches at the uphill door. A line of small bootprints heading uphill, the view from the field and the dog each offer a start. If the party stays, let the player direct a real search, negotiate winter pasture or bring the families together to shelter a neighbor.",
    "hut": "A voice behind the stove whistles for the dog and gets the last note wrong. Durn’s son saw a shepherd pushed up the high trail. He also saw the guide turn back to wrap the man’s feet in wool. He can draw the turn on the dusty floor. Give him a safe way home. If he has left, a strip of wool on the thorn above the fork and a pair of badly scuffed heels still point toward the pass.",
    "road": "A soldier kneels to fill a skin. His spear lies on the far side of the spring. He needs water for the trip up and wants to know whether the riders made it out. A careful approach along the creek can reach the mine unseen. Someone who secures the spring can offer safe passage for a return of the flock or signal the village. If no sheep came this way, let the guard wonder aloud why the riders are late.",
    "pass": "An old warning bell hangs below the path. The rope broke years ago. A shepherd with a staff can still strike it from the lower turn. The shepherds know that sound carries to both farms and the sentry on a calm day. Tell the player who might hear before the choice. A silent approach, a public challenge and a warning that gives the next farm time to close its gates each buy something different. If the sentry is gone, keep the way clear.",
    "mine": "The last miners hammered sheep bells into cracks where the roof was weak. One trembles in the draft. Ahead, something breathes in the dark. The bear has fresh hair caught in a beam and room to move away. Show the safe turn back. Following the moving air reaches the rear shelf. A light can reveal the cut steps and also announce an arrival. A bear driven outside has no reason to appear again at the fort.",
    "fort": "Kesra has unpacked a wooden model of the farm gate. She slides a carved ewe through it while she listens. Behind the tank the captive can lift his hands as far as the drain ring holding his rope. A person at the rear door can reach the ring behind cover. From the pens someone can show Crow-Ear the soldiers’ meat, turn the animals or challenge Kesra openly. She will exchange the captive for a clear retreat if she trusts the way out. If fighting starts, the guard tries to hold the exit while she gets her people out. The guide may run for the other farm. Let allies, warning and an unguarded escape change the fight."
  },
  "scenes": {
    "pen": "Daylight. Forty sheep. Bera is 5 ft left on a 4 ft wall. The field latch is at hand on the right. Durn stands at the upper gate. The farmhouse path starts 15 ft behind you. A 50 ft walkway reaches the lower gate. Two riders wait outside it. The wolf is 35 ft uphill. The leaders are about to reach the exit. A prompt turn can save all forty. Show the crush risk first. Rushing across the moving flock calls for DC 10 Dexterity (Acrobatics). A miss leaves the runner prone by the wall as ten escape if the way out is still clear. Reassess if a different plan changed the rush.",
    "fort": "The open pens lie 70 ft below the lookout. A level path runs 40 ft from the lookout to the rear door. A tank 20 ft inside screens the captive from the cooking fire. Kesra sits there. The guide shelters behind a wall. One guard covers the east exit. Add only arrivals that have made the journey. A worg has to reach the scent. The mine and pass both lead away. Survivors with the flock need at least 30 minutes after arrival to get it through the upper pass.",
    "road": "One guard watches the road from the spring 80 ft ahead. He cannot see the creek below the bank. He can shout a warning to anyone actually within earshot or head up the switchback. A flock arriving after 35 minutes stops for ten if undisturbed. Return to the farm, negotiate or use the bank to reach the mine.",
    "pass": "Loose stones cross 20 ft of path 60 ft above the road. A shelf immediately below feeds a gentler trail back to the switchback. Travel slowly with willing help or use DC 11 Dexterity (Acrobatics) if rushing. A slip puts you on that visible trail. Return to the hut or continue toward the lookout."
  },
  "effects": {
    "enough": [
      "pen field home",
      "flock",
      "Between thirty and thirty-nine of the forty sheep are secured. Record the actual count."
    ],
    "part": [
      "pen field home",
      "flock",
      "Fewer than thirty sheep are secured, at least one. Name the count and who still needs help."
    ],
    "pursue": [
      "road pass hut field mine fort pen home",
      "search",
      "The party has established the missing shepherd’s route, directly or through searchers who report back."
    ],
    "ward": [
      "home pen field pass road fort",
      "band",
      "The party has ended this raid by denying the band access to both farms or securing a lasting withdrawal."
    ],
    "loose": [
      "fort pass road mine",
      "captive",
      "The captured shepherd has a safe way out and gets clear."
    ],
    "recover": [
      "fort pass road pen field home",
      "winter",
      "The households now have at least thirty of their original forty sheep safe. Record the final count."
    ],
    "exchange": [
      "fort pass road",
      "band",
      "An exchange frees the shepherd and ends the raid under a truce."
    ]
  },
  "returns": {
    "all": "If the flock is safe, let the player hear forty bells die away as the sheep settle. Bera starts counting people. Her voice catches at the second missing name.",
    "turn": "If Bera was able to call the lead ewe, it noses the same hand that barely caught the wall. She might show a friend how to make the call.",
    "enough": "A shepherd can point out the empty places in the pen and the lambs that will have milk tonight. An exact count matters to the families.",
    "part": "A neighbor brings the first recovered lamb into the kitchen. Ask whose winter feed can be shared and who needs a place to sleep.",
    "lost": "If the people got out, a parent can sit down with both children. The empty pen stays empty. A bed and a share of winter stores are worth fighting for now.",
    "track": "Bera traces the trail the hunter showed her, then points to the cut that would bring the searchers home fastest.",
    "find": "Once he is actually home, Durn’s son can ask to blow the rescue whistle. His father may have to sit down before he can answer.",
    "pursue": "A real report can send Durn’s volunteers up the right trail. Give them travel time and a reason to turn back if they reach a defended pass.",
    "loose": "A freed shepherd may ask for a moment alone with the guide who bound his feet against the cold. A rescue earns no promise of forgiveness.",
    "exchange": "If both parties keep the truce, let the shepherd knock on the farmhouse door with his own hand. Durn can still insist on learning who opened the gate.",
    "withdraw": "A watch on the ridge can see the last rider turn away. A villager may want the guide named while Bera asks who will keep his family safe.",
    "ward": "A reply from the second farm can be as simple as a lantern moving across the fields. Wait until someone can actually see it.",
    "recover": "Let a family stop packing when their share comes through the gate. Someone may invite the hero to return when the lambs are born.",
    "shelter": "A family can take the bed offered and offer to mend its owner’s roof. Show which household can now stay together.",
    "settle": "The first thing a shepherd looks for at a new home is a place the dog can sleep. Let someone choose to go back in spring."
  },
  "close": "At supper Bera puts a carved sheep on the table for each household staying through winter. A family that moves gets to take its carving. Durn wants the guide named. Bera asks what will happen to the people who owe none of his debt. Let the player speak or leave. No crowd automatically agrees.",
  "wider": [
    [
      "city-harrowdelve-v1",
      "A willing rescuer traveling to Harrowdelve can offer an introduction to a rope crew at Centerbridge. Only after real travel and local evidence may the trouble below the bridge surface. The raid did not cause it."
    ],
    [
      "continental-ar-c01-v1",
      "If a shepherd or a soldier learned why Kesra needed live ewes, a later dispute over the grain that feeds a frontier settlement has a human face. The player could help people hold a granary, get out with their seed or deny an army its supplies. Verify an actual local threat. A single raid does not establish an invasion."
    ]
  ]
};

const orath = {
  "title": "Wanted Alive",
  "situation": [
    "Dunwall’s council asked Allhaven for help. The help came too late. A group of private river crews then tried to free a council member and two adult relatives. No government ordered the attempt. Their captain, Iven Marr, bribed Sergeant Oren Kest. Kest kept the money and set an ambush. Marr killed a soldier in the fighting and left the portrait in his bag. He knows the meeting place and fears a second trap. He will admit the bribe before the killing.",
    "Kest moved the three prisoners to the storeroom beside Ava Pell’s barrel shop. At dusk a second crew from Allhaven expects to meet Marr at the shop. They think the rescue succeeded. Kest knows the plan from the bribe. He wants them caught inside so he can claim he stopped a foreign attack. He needs Marr isolated and his guard loyal. Arrest, flight or a convincing warning can stop the trap early.",
    "Officer Leda Sorn wants to know who killed her soldier and whether an attack is coming. The army gave her one public reward. She can protect a witness, take Kest into custody and still try Marr for the killing. She cannot promise amnesty. Separate what she can prove from what the crowd believes.",
    "Ava hid a wounded crew member in a neighbor’s shed. She saw the prisoners moved and knows a second crew is due at dusk. Her brother translates for the army. She fears for both men. The council member wants to escape. One relative wants to stay to protect family still in Dunwall. The other wants to speak without either one in the room. Ask each where they want to go.",
    "At 16:00 the boat owner normally leaves the stalls for the port. At 18:00 the incoming crew approaches unless warned or delayed. Kest needs fifteen minutes to get from the market to the shop. Only actual messengers can change a plan elsewhere. If the trap fails before dusk, let the rescue and the question of blame stand separately. A local lie cannot start a war on its own."
  ],
  "chapters": [
    {
      "id": "marr",
      "goal": "Change who controls Marr’s fate and get a warning or protection to someone caught in the rescue.",
      "requires": [
        "captain",
        "rescue"
      ]
    },
    {
      "id": "hoop",
      "goal": "Resolve the danger to the boat crew and secure a choice for the prisoners or change what Dunwall can prove.",
      "requires": [
        "crew",
        "account"
      ]
    }
  ],
  "beats": {
    "market": "A fish seller holds one corner of the canvas over a row of crates. If the player gets it raised, Sorn can see the bleeding man. If she hears a public claim she calls for him herself. Kest tries to steer Marr into the gap beside the stall. Give the player time to act before the flanking guard arrives. A quiet signal to a vendor, blocking the gap, taking the side aisle or openly helping the sergeant can change who sees what. Sorn has to receive Marr alive to pay. A shout by itself earns nothing. On public delivery, give the reward immediately if claimed. In that same exchange, if the officer can speak and be heard, let her ask, “What did he tell you that my sergeant didn’t want me to hear?” A still-free sergeant can try to leave for the river, visibly defying a call to stay. Give a choice before he gets clear. If he is held or gone, the prisoners and incoming boats still matter. A boat owner can point out the stair. Never demand a new bargain or a chase.",
    "row": "At the market end of the row a boat owner scrapes river mud off a bent hook. She found it below the barrel shop after the fight. She knows the reply to the boat call. Marr or Ava’s injured guest can tell her when to expect the relief crew. For a passenger she would risk her livelihood. For a warning she might risk a whistle. A runner can take the same news. If she has gone, follow the wet tracks to the quay or ask a fish seller where the stair begins.",
    "yard": "Two broken boards lie in the yard. Blood marks the inner face of the gate. A neighbor saw soldiers waiting on both sides before the crew entered. Ava’s injured guest saw Kest pocket the money but needs shelter before he will talk. The guard at the shop took a share and can give his own account. The boards place a fight. They cannot identify the killer or prove who ordered a rescue. If every witness refuses, getting the boats away is still a complete intervention.",
    "shop": "If someone reaches the storeroom wall, a voice whispers through the slats. “He gets to go. Do I get to stay?” Ava can roll a barrel across the gap between the benches to cover someone moving past the hatch. The guard can see the hatch but loses sight of the shutter when he goes to the front. A player can lower a line from the loft, block the yard door, draw the guard to bargain or get the three to safety by the river stair. If Kest arrives, he wants witnesses outside and the crew inside. A guard who knows Kest means to blame him may turn. Put the door in the player’s reach before Kest can close it.",
    "dock": "If the first boat comes in, two crew members watch different things. The one at the bow looks for the lamp on the barrel shop stair. The one at the oars watches the soldiers at the moorings. Before dusk a pilot can explain the signal. A hood over the lamp, a shouted warning, a boat intercept or soldiers in plain view could turn them back. If they already have the warning, they can choose to help, leave or ask about a relative. They do not have to enter the trap to prove it existed."
  },
  "scenes": {
    "market": "11 am in daylight. Marr is beside you. Kest is 20 ft ahead. Sorn is 45 ft away beyond canvas and can hear a shout. A public call stops Kest for inspection without a check. The right aisle is 10 ft away. A guard circles behind in two rounds of movement if unopposed. Use initiative only if the actual contest needs it. No carts inside the market. If nobody helps, Marr tries to slip left and Kest tries to head him off.",
    "row": "Sailcloth blocks sight. Stealth against an alert guard uses Dexterity (Stealth) against passive Perception 12 if their actual profile and circumstances support it. A failure draws a question. Retreat with the shoppers. The boat owner normally works at the mouth of the lane on the market side. Verify her location before direct contact. The road leads to the port and a back lane reaches the yard. A secure room can permit an ordinary rest.",
    "shop": "Ava works the front. The shop measures 30 by 20 ft. Benches give half cover. The loft is 10 ft up. A 10 ft goods hatch leads to the east storeroom. Three prisoners sit by a shutter 15 ft past the guard. The rear door opens south to the river stair. One guard calls out, bargains or surrenders to Sorn. Kest has to reach the shop and the door. Neither can cover both exits alone.",
    "dock": "The stair opens onto two moorings 40 ft apart. A willing boat needs 25 minutes to relay a warning. A crew that sees a cordon backs away. After dusk only pools of lamplight illuminate the quay. Unless something changes, the crew plans to approach at 18:00 and climb the river stair. The back door is six minutes away."
  },
  "effects": {
    "escort": [
      "market row yard shop",
      "rescue",
      "A real witness to the failed rescue reaches protection or a guarded route out."
    ],
    "hold": [
      "shop dock yard market",
      "crew",
      "The trap is dismantled and the crew has a verified safe way to land or turn back."
    ],
    "evidence": [
      "market row shop dock yard",
      "account",
      "Evidence reaches a person able to challenge the claim that Allhaven ordered the rescue."
    ],
    "quiet": [
      "dock shop",
      "prisoners",
      "The survivors leave quietly. Kest’s story has not been publicly challenged by this escape."
    ],
    "safe": [
      "shop dock market row",
      "crew",
      "The second crew gets clear of the trap."
    ],
    "warn": [
      "market dock shop row yard",
      "rescue",
      "A warning reaches the crew or someone who takes effective action to protect them in time."
    ],
    "free": [
      "shop dock",
      "prisoners",
      "The rescued adults can each choose whether to stay or leave."
    ]
  },
  "returns": {
    "deliver": "The bounty ends here. If it is still before dusk, Sorn can question Kest, the boat owner can pass a warning and a friend can seek Ava at Hoop Court. None of them knows what Marr whispered until told. If the player leaves, keep the money and respect the departure.",
    "surrender": "Sorn can keep Marr under guard, protect a threatened witness and investigate Kest without releasing the captain. If the hero is done, the veteran owes the army no further service.",
    "shelter": "Once safe from the patrol, Marr can admit the bribe. If asked whose blood was in the yard, he may take a long time to answer.",
    "intercept": "Kest can now question Marr out of Sorn’s sight. Let anyone who saw where he went say just that. Neither death nor a confession follows automatically.",
    "cargo": "From the quay a boat can answer the call and keep moving. The owner has risked a warning. She still decides whom she carries.",
    "testimony": "A guard sent by Sorn may stand between a witness and the door. A witness can choose to walk out with protection and still decline to testify.",
    "escort": "If safe, the protected witness can decide who hears the story and what name, if any, may be used.",
    "warn": "A warning can reach a rower without reaching the captain. Show which boat changes course and who can see that from shore.",
    "safe": "Once clear, a rower can turn down an empty cup on the seat reserved for a missing friend. A quiet berth is a real win even if Kest keeps his rank.",
    "hold": "If the trap is gone, the people on shore can light the shop lamp for an ordinary reason again. Let the crew decide whether to come in.",
    "detained": "A crew member can ask someone to tell a waiting family where the soldiers took them. Custody has a location and witnesses. It grants nobody immunity.",
    "quiet": "Ava can use the first empty barrel to hide a change of clothes instead of a person. The escape can be worth the silence.",
    "free": "The relative who wanted to stay can walk back up the stair against the flow of people leaving. Let them ask for company.",
    "evidence": "If Sorn heard credible evidence, let her ask a new question in public. “Who told you Allhaven sent them?” Her own soldier is still dead."
  },
  "close": "If someone witnessed the choice at the shop, give them the last word. A relative who stayed might open the shutter for the first time. If the accusation was challenged, a neighboring trader may say the name of their home again without lowering their voice. Neither gesture acquits Marr. A friend of the dead soldier can ask whether he will be tried.",
  "wider": [
    [
      "city-dunwall-v1",
      "In Dunwall a willing neighbor or dockworker may know a household at Three Ovens Yard. A first visit can be for bread. Check local evidence of any disappearances separately. No one at the shop knows the answer by association."
    ],
    [
      "continental-or-c01-v1",
      "At a later crossing a boat owner who met the player might ask for help when an army claims the only ferry booked by families. A protected witness might instead bring news through a private contact. The player can challenge a seizure or defend a landing without choosing a country. Establish the order and the ferry first. The Veyran occupation outlives Kest."
    ]
  ]
};

const namarra = {
  "title": "The Road Below",
  "situation": [
    "The road broke under the first wagon. Its driver, Rell’s nephew, and three passengers are on a broad shelf 30 ft down. Four rings came from their mule’s bell. Farther below, Vadi rang once for each of eleven other workers trapped behind a rockfall. He is on the reachable side. He did not count himself. Only someone with a way to learn this can explain it.",
    "Rain had already washed soil through cracks. To bring drinking water to Tallowdeep, the workers widened a stream tunnel. It washed out the last support beneath the road. The wagon’s weight broke the surface. The collapse exposed a quarry stair and blocked the workers’ way home. The rest of Selwick is on firm ground. The accident has a local cause.",
    "Nessa leads the rescue. She returns to the road five minutes after the opening and needs fifteen minutes to walk there. She has rope and willing hands. Rell controls one purse for the wagon owners. He wants his nephew back and might later want sole rights to a new market. Anka needs water for the town. Vadi warned the diggers and then helped them anyway. No one person can decide for both settlements.",
    "From the opening, if nothing changes, water in the low cut rises a foot every thirty minutes for two hours. The workers try the high vent after thirty minutes. The low air worsens after ninety. The high tunnel stays dry. Check the actual waterline and help on arrival. Asking about the rules costs no rescue time. No automatic casualties.",
    "Vadi can give a count in Common. Undercommon, an interpreter or a sketch can get the rest of his story. His drawing shows two paths behind the fall. A dry mushroom garden leads to the workers’ side. A lower ledge crosses the stream. Air moves through a high crack above them. Let anyone choose a route or organize the crews from above. A wall blocks sight even for someone with darkvision."
  ],
  "chapters": [
    {
      "id": "bells",
      "goal": "Reach the four or get them to safety, and make useful contact with the people below.",
      "requires": [
        "wagon",
        "signal"
      ]
    },
    {
      "id": "water",
      "goal": "Secure a way for the workers to survive and settle how the road and drinking water will be handled for now.",
      "requires": [
        "workers",
        "road"
      ]
    }
  ],
  "beats": {
    "yard": "Nessa lays a rope beside her sketch. Across the yard a driver traces a gentler slope on the back of a flour sack. A cave trader can offer to interpret if someone can get close enough to hear. The rescue will leave with its own rope. Rell offers the whole purse for getting the crew to the wagon. Explain that directions from above count before the hero risks the drop. Ask whose help the player wants or where else they are headed.",
    "road": "A white streak of flour runs down the rock and disappears sideways under a lip. The last driver can point to old wheel marks on solid ground west of the hole. Roots hanging over flat steps lead toward the quarry. Voices carry from the high bank to the shelf when the water dips. A volunteer there can pass signals without climbing. Show loose mud sliding off the near edge. Let the player lead from here, take the west path or call someone back before a fall.",
    "shelf": "A passenger has looped a strap around the wagon wheel. It keeps the wagon still. A sack of flour slides and pulls the strap tight. The driver can tell the hero which knot would let the load go and which would free the wheel. A second line to stable rock, unloading by hand or crossing one person at a time can all work. If everyone is already up, the ledge is simply a listening post. Let the lower bell answer a pattern of taps.",
    "quarry": "A plant root grows through a hole drilled for a handrail. A second hole runs level with it. A breath of cool air carries the smell of frying onions. An old stone stair drops into a dark fork. Chalk marks, knotted rope or two messengers can keep a return path open. A distant reply can answer a count without explaining the language. A carter can run a message up the steps. Show how long a reply will take.",
    "tunnel": "Vadi strikes the bell once, touches his own chest and shakes his head. He puts eleven chips of stone beyond a line of mud and stands a twelfth on the near side. Water creeps over the line. A high tapping comes from behind the rock. A draft lifts dust toward a crack above. A sketch, a relay or a shared language can help the workers find that air. The vent buys time. A dry pocket does not bring anyone home.",
    "garden": "A beetle shell as big as a shield twists on a strand of silk. Two long holes pierce it. Vadi can draw the spider and show how one bite could kill a traveler. Behind the husks, a child’s footprints turn toward a row of pale mushroom caps. A narrow path between them skirts the web. A guide could test each step with a walking stick while someone tugs a distant strand, or the party could shield the workers past the opening. Give the first workers through a chance to guide the last. Anyone can retreat to the fork.",
    "stream": "The crossing is twenty feet long. Water surges over a ledge between the workers and a dry stair. The cut is too loud for a call across it. From the stair a lamp is visible at both ends. Anka’s people can divert the flow for fifteen minutes. A player could signal when the last worker reaches the stair, send a line across, bring a guide by the garden or stop the flow entirely. A worker with an injured ankle can hold the lamp for someone else. Set the actual time to cross before the water turns.",
    "town": "Kitchens climb the cavern wall. A girl tries to pry a clean shirt out of the jaws of a beetle as big as a pony. Anka has saved a place for each worker. At the empty places she sets a stone. Rell wants the only right to trade on the new road. Anka wants to know whether the people who found her town will tell anyone where it lies. The hero can offer to keep the entrance secret, bring the two sides to a meal or help willing families move. A promise to share drinking water and keep heavy wagons off the weak ground can buy time. A permanent channel takes two days, stone and a safe approach through the garden. The town can refuse trade and still welcome a guest."
  },
  "scenes": {
    "tunnel": "Dark past the fork. Vadi stands 15 ft from the blockage. Eleven are beyond it. Nobody can see through the stone. Fresh air reaches a high tunnel 40 ft above the far side. Listen for a change in tapping before assuming they reached it. Return up the stair or along the ledge. Reach the far side by the old garden or the stream.",
    "garden": "Dark. Broken shells and silk give warning 60 ft before the opening. One giant spider 30 ft up behind the wall has blindsight 10 ft, darkvision 60 ft and web sense on the same web. Warn about potentially lethal venom. It wants prey in the side cave and breaks off outside. Return to the fork for the stream route. No compulsory fight.",
    "stream": "The work lamps leave dark gaps. Calls are lost beyond 20 ft. At the bend a water gate diverts the flow into the old spillway. After fifteen minutes the spillway fills unless someone frees its outlet. Explain the cost of shutting the intake to the town. The towpath and the old channel offer routes out."
  },
  "effects": {
    "answer": [
      "tunnel",
      "signal",
      "Vadi and the hero establish a rescue signal in Undercommon without relying on a prior connection.",
      "vadi"
    ],
    "tapping": [
      "shelf quarry road tunnel stream garden",
      "signal",
      "A repeated pattern or drawing has carried a usable direction to the trapped crew."
    ],
    "relief": [
      "town stream quarry road tunnel yard",
      "road",
      "A temporary route and a real source of drinking water are secured with the people affected."
    ],
    "out": [
      "stream garden tunnel town road quarry shelf",
      "workers",
      "The workers reach safety outside the blocked cut."
    ],
    "aid": [
      "shelf road yard quarry",
      "wagon",
      "All four travelers reach safety by another method. No guiding fee is assumed."
    ],
    "escort": [
      "stream garden tunnel town road quarry shelf",
      "homecoming",
      "After sheltering at the vent, the workers reach a safe route home."
    ]
  },
  "returns": {
    "driver": "A flour wagon stays in the yard. If the driver really led the crew, Miren can ask who will help with tomorrow’s ovens. Nobody owes her a second favor.",
    "lead": "The driver can ring four times again once the crew reaches the ledge. Rell still needs the news to reach him before he can pay.",
    "above": "Let the last rescuer on the ledge raise a hand toward the person giving directions. The hero can have saved four people without stepping off the road.",
    "aid": "When all four reach the road, one can ask for the mule’s bell to be kept safe. It was the only way they could answer.",
    "translate": "If the warning was understood, Vadi asks the traveler to repeat it back. He still needs to know whether the people beyond the rock heard it.",
    "answer": "Vadi can put a mark on the wall at the height the water stood when help arrived. A second mark can show whether the plan is working.",
    "tapping": "A reply in the same rhythm comes from a higher place. Let the player work out what changed before anyone explains it.",
    "sketch": "After the first answer, Vadi moves one of his stone chips up the wall. Wait for a report before moving the rest.",
    "relay": "A messenger can bring back the first answer and the actual time the trip took. A route that carried one warning might carry the next.",
    "vent": "Give the vent a sound. If voices can carry, let the eleven answer a count one by one from up high. Keep the onward rescue possible without demanding that the hero repeat the work.",
    "out": "At a safe reunion, the eleven can ring the bell once for Vadi. He forgot himself when he counted. Let the player see who puts the rope in his hand.",
    "escort": "On arrival the workers can take the last stone chip from Vadi and put it beside the others. The man on the near side was part of the rescue too.",
    "divert": "If the diversion holds, a cart makes the longer trip while water runs into the town tank. Show who pays for that extra trip.",
    "repair": "An agreement can put tools and stone by the dry channel. Only after the work is done can clear water reach the first kitchen.",
    "relief": "A cook offers the first cup to the person who carried water the farthest. A temporary answer still needs someone willing to keep it going.",
    "shut": "If the supply is cut, Anka can mark the remaining water on the tank. People with full buckets now have a choice about sharing."
  },
  "close": "At a meal, a worker might ask the hero to draw the sky after rain. If the hero stayed above, a returning carter can bring that request along with a child’s drawing of the mushroom gardens. Let the town withhold the drawing if it wants its gardens kept secret. Let the person who kept faith with both sides be the one each trusts to carry a reply. A rescue never obliges either community to open a trade route.",
  "wider": [
    [
      "city-selwick-v1",
      "A driver or rescue worker who met the hero can introduce a diver at Old Hook in Selwick. A paid dive and the events beneath the wharf need their own cause, offer and consent. The broken road ends here."
    ],
    [
      "continental-na-c02-v1",
      "A willing water keeper who saw the old channel may ask the hero to compare another collapse if travelers bring news from Waymeet or Prismhollow. Soil washed away here. Look for actual animal sign there. No shared tunnel, monster or cause is established."
    ],
    [
      "continental-na-c01-v1",
      "Only if the subject is welcome and independent evidence arrives, a trader or a worker can ask why named travelers who took paid work were not free to come home. Protect a willing speaker and check the actual carrier. No one in Tallowdeep is automatically involved and the quarry stair is no shortcut to Vhalzareth."
    ]
  ]
};

const stories={arden,orath,namarra};
export function reviseOpening(original){
  const id=original.public.id;
  const {title,scenes,effects,...chapter}=stories[id];
  if(title!==original.public.title)throw Error('Check the matching starting adventure.');
  const story={...original,...chapter,storyRevision:2,public:revisedStart(original.public),
    scenes:{...original.scenes,...scenes},effects:{...original.effects,...effects},
    // The new situation is compact private context. Only the matching site's
    // scene is sent. Old line-number filters apply to the old passages alone.
    hiddenUntil:{}};
  if(id==='arden')story.fund={...story.fund,payFor:[...story.fund.payFor,'enough']};
  if(id==='namarra')story.requiresLanguage={...story.requiresLanguage,answer:'undercommon'};
  return story;
}
