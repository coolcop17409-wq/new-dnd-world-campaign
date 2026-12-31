// Public text only. The creator, final approval and saved journal must agree.
// Keep the first edition-three text and its connection wording recoverable.
const openings = {
  "arden": {
    "hook": "Two riders are stealing a village’s winter flock. The huge wolf behind the sheep is taking orders.",
    "local": "You’re at Brackenfold, a farm on the border of Kheldorn, the dwarven kingdom. Across the mountains, the Iron Dominion gives captured farms to its soldiers.",
    "scene": "The sheepdog comes down the hill without the shepherd. It runs through the upper gate beside you, turns and barks up the road.\n\nThen forty sheep come charging into the pen.\n\nA shepherd in a torn coat scrambles up the stone wall at your left. “The bottom gate!” she shouts. “Shut it!”\n\nBeyond the bottom gate, two riders in Iron Dominion uniforms block the road home. The only way past their horses is up a narrow mountain trail. One sheep breaks away. A rider whistles.\n\nA black wolf the size of a pony turns the stray back. Then it looks to the rider and waits.\n\nThe first sheep are almost at the bottom gate. The rest are still pouring in. If the gate shuts now, the ones in front could be crushed against it.\n\nA stone comes loose under the shepherd’s boot. You can reach her hand. At your right elbow is the latch of a smaller gate into an empty field. A wooden walkway runs along the wall to the bottom gate.",
    "silent": "The sheepdog runs past you without its shepherd. Forty sheep pour through the upper gate. Beyond the bottom gate two uniformed riders are steering them onto a mountain trail. A huge black wolf turns a stray at a whistle.\n\nThe shepherd slips on the wall beside you. You can reach her hand or the latch of a side gate into an empty field. A walkway leads to the bottom gate. Closing it now could crush the sheep still running in.",
    "links": {
      "farmer": "You recognize the split brass tags on the lead ewe and her lambs. On farms like this a shepherd can often call the lead ewe by name. The wind is blowing from the empty field toward the flock.",
      "hunter": "The rider whistles twice. The wolf sits. From the wall you can see both the wolf and the rider’s hands."
    }
  },
  "orath": {
    "hook": "A wounded captain wants you to collect the reward for turning him in. He needs a whole market full of witnesses.",
    "local": "You’re in Dunwall, beside the stalls facing Market Stone. A few weeks ago the Veyran army took the city and forced its council out. The neighboring country of Allhaven tried to help.",
    "scene": "An officer climbs onto Market Stone and holds up a purse.\n\n“Sixty gold pieces for Captain Iven Marr of Allhaven. Bring him to me alive and I’ll pay you here, in front of everyone.”\n\nShe shows the crowd a drawing. Broken nose. A scar through one eyebrow. A terrible scowl.\n\n“My mother paid a silver piece for that picture,” says a man at your elbow. “I was smiling.”\n\nSame nose. Same scar. Blood is dripping from his sleeve.\n\n“Turn me in,” he whispers. “Shout for the gold. I want everyone here to see her take me.”\n\nHe glances toward the river. “My crew lands at the river steps at dusk. They think I freed three prisoners. All three are still locked up.”\n\nA sergeant between you and the stone spots him and sends a soldier around the stalls. Marr grips his wounded arm.\n\n“That sergeant knows where they’ll land. If he gets me alone, he’ll kill me.”\n\nA strip of canvas hides you both from the officer. She’s close enough to hear a shout. To your right, shoppers are slipping down a covered aisle. The sergeant is coming straight toward you.",
    "silent": "An officer on Market Stone holds up a purse and a drawing. The man beside you has the same broken nose and scar as the man in the picture. His sleeve is soaked with blood.\n\nHe points at the officer, cups his hands around his mouth and looks at you. When a sergeant approaches, the man shakes his head and backs away. A soldier circles the stalls. The officer can hear you through the canvas. Shoppers are leaving by a side aisle.",
    "links": {
      "carrier": "Behind you a boat owner calls out for cargo bound for Allhaven. You know the call from your days carrying messages. She can see Marr’s face from her stall.",
      "veteran": "You know the drill from your time in the Veyran army. Once the officer takes a prisoner, the sergeant has to answer to her for his safety. You have no command here."
    }
  },
  "namarra": {
    "hook": "Four people survived a wagon’s fall through the road. A second bell answers from much deeper underground.",
    "local": "You’re in the Teamsters’ Yard inside Selwick’s south gate. Selwick is a mainland port in the Charter Coast, a human republic. Less than a mile inland, the road has given way under a wagon.",
    "scene": "“Forty gold pieces to whoever gets the rescue crew down to that wagon!” a merchant calls.\n\nA woman in a dust-covered coat hurries through the gate. He pushes through the crowd to meet her.\n\n“The next driver saw the road fall in. Did you find my nephew?”\n\n“Yes. His wagon landed on a wide shelf of rock.” She pulls a coil of rope off a cart. “I asked him to ring the mule’s bell once for every person still alive. Four rings. Your nephew and three passengers.”\n\nShe stops to listen as a mule shakes its bell across the yard.\n\n“Then another bell answered. Much deeper down. It rang eleven times.”\n\n“Eleven more people?”\n\n“I don’t know. Someone shouted up at us. It sounded like Undercommon, the language the cave traders use.”\n\nShe kneels and sketches the broken road in the dust. A second line leads down from the old quarry.\n\n“Can anyone here speak it? Or guide us down this path? The edge of the road is still breaking away.”",
    "silent": "A woman covered in white dust draws a broken road in the dirt. She sketches a wagon on a ledge below it and taps four times. Then she draws a bell much farther down and taps eleven times.\n\nShe holds up a rope, points through the gate and traces a path with one finger. A merchant holds up a purse. Several drivers are watching her drawing.",
    "links": {
      "baker": "Miren, who sells you flour, kneels beside the drawing. “My driver knows that path. If he goes with her, can you manage tomorrow without the flour?”",
      "traveler": "You’ve heard traders call back and forth underground. A drawing or a pattern of taps can carry a simple message when voices won’t reach."
    }
  }
};

export function revisedStart(start){
  const {hook,local,scene}=openings[start.id];
  return {...start,storyRevision:2,hook,local,scene};
}

export function revisedPremise(start,hook,languages){
  const entry=openings[start.id];
  const knows=name=>languages.some(l=>String(l).toLowerCase()===name);
  const common=knows('common');
  const details=[start.local,common?start.scene:entry.silent];
  if(hook==='traveler'&&common&&knows('undercommon'))
    details.push('She repeats the cry. You recognize one word in Undercommon. It means “water.”');
  if(hook&&(common||['farmer','hunter','veteran','carrier','traveler'].includes(hook)))
    details.push(!common&&hook==='carrier'
      ?'A boat owner behind you gives the hand signal for cargo. You remember it from your days carrying messages.'
      :entry.links[hook]);
  if(!common&&hook==='baker')details.push('Miren, who sells you flour, points from the drawing to her driver. He nods and reaches for his coat.');
  return details.join('\n\n');
}
