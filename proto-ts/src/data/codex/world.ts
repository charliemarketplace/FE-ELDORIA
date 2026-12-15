import type { CodexEntry } from '../../rpg/codex';

type Draft = Omit<CodexEntry, 'category' | 'locked'>;
const monster = (e: Draft): CodexEntry => ({ ...e, category: 'monsters', locked: 'on-unlock' });
const person = (e: Draft): CodexEntry => ({ ...e, category: 'people', locked: 'on-unlock' });
const place = (e: Draft): CodexEntry => ({ ...e, category: 'places', locked: 'on-unlock' });

/** Monsters (src/data/roster.ts). They open the first time the party fights one. */
export const MONSTER_ENTRIES: CodexEntry[] = [
  monster({
    id: 'monster.ghoul',
    title: 'Ghoul',
    summary: 'Undead flesh-eater, CR 1. Its bite and claws can paralyze.',
    body: [
      'Ghouls haunt graveyards and battlefields. They are undead: immune to critical hits and sneak attacks.',
      'A ghoul bites (1d6+1) and claws twice (1d3) in a full attack. A living creature it hits makes a DC 12 Fortitude save or is paralyzed for 1d4+1 rounds. Elves are immune.',
      'AC 14, 13 hit points, speed 30 feet. Fight them side by side, so a paralyzed friend has someone to cover them.',
    ],
    keywords: ['ghouls', 'undead', 'ghoul bite'],
    see: ['condition.paralyzed', 'rule.undead', 'race.elf', 'class.cleric'],
    srd: 'Monsters: ghoul',
  }),
  monster({
    id: 'monster.giant-fire-beetle',
    title: 'Giant Fire Beetle',
    summary: 'A big glowing beetle, CR 1/3. Hard shell, painful bite, few hit points.',
    body: [
      'Giant fire beetles are vermin about 2 feet long. Glowing glands over their eyes light the ground around them.',
      'Their shell gives AC 16, but they have only about 4 hit points. The bite deals 2d4.',
      'They are mindless and simply attack the nearest creature.',
    ],
    keywords: ['fire beetle', 'fire beetles', 'beetle', 'beetles', 'vermin'],
    see: ['rule.armor-class'],
    srd: 'Monsters: giant fire beetle',
  }),
  monster({
    id: 'monster.mummy',
    title: 'Mummy',
    summary: 'Undead guardian wrapped in rags, CR 5. Slow, very tough, and afraid of fire.',
    body: [
      'A mummy is a dead body kept by old magic to guard a tomb. It is undead: immune to critical hits and sneak attacks.',
      'Each hero who sees it makes one DC 16 Will save. Fail, and the hero freezes in despair: paralyzed for 1d4 rounds. Pass or fail, that hero does not face this mummy\'s despair again in the fight.',
      'Its slam hits hard (1d6+10). Damage reduction 5 takes 5 off every weapon hit. Fire deals half again as much damage to it (+50%).',
      'It walks only 20 feet a turn and guards its chamber rather than chasing. Fight it from range, or with fire.',
      'The mummy in the Gravewatch Crypt has just woken, so on Normal and Story it is softer than this. See The newly woken crypt mummy.',
    ],
    keywords: ['mummies', 'despair'],
    see: ['house.mummy', 'rule.undead', 'condition.paralyzed', 'rule.saving-throw', 'item.alchemists-fire', 'place.gravewatch-crypt'],
    srd: 'Monsters: mummy',
  }),
  monster({
    id: 'monster.giant-owl',
    title: 'Giant Owl',
    summary: 'A huge, clever owl. Sharp claws, sharper hearing.',
    body: [
      'Giant owls nest on cliffs and hunt at night. They hear almost everything, even asleep, so sneaking past one is hard.',
      'A giant owl claws twice (1d6+4) and bites (1d8+2) in a full attack. AC 15, 26 hit points. It flies 70 feet.',
      'A hen guards her nest and holds her ground until someone comes close or hurts her.',
    ],
    keywords: ['giant owl', 'owl', 'owls', 'hen'],
    see: ['place.owl-roost', 'person.hesper'],
    srd: 'Monsters: owl, giant',
  }),
  monster({
    id: 'monster.kobold',
    title: 'Kobold',
    summary: 'A small scaly trickster, CR 1/4. Weak alone, a nuisance in numbers.',
    body: [
      'Kobolds are small reptile-like humanoids who dig warrens and set traps. One kobold is the weakest foe in the arena.',
      'A kobold stabs with a spear (1d6-1) or slings stones (1d3-1, range 50 feet). AC 15, 4 hit points.',
    ],
    keywords: ['kobolds'],
    see: ['rule.range-increment'],
    srd: 'Monsters: kobold',
  }),
  monster({
    id: 'monster.goblin',
    title: 'Goblin',
    summary: 'A small, quick raider, CR 1/3. Morningstar and javelins.',
    body: [
      'Goblins are small, sharp-eared humanoids who raid in gangs.',
      'A goblin swings a morningstar (1d6) or throws a javelin (1d4, range 30 feet). AC 15, 5 hit points.',
    ],
    keywords: ['goblins'],
    see: ['rule.range-increment'],
    srd: 'Monsters: goblin',
  }),
  monster({
    id: 'monster.skeleton',
    title: 'Skeleton',
    summary: 'Undead bones with a scimitar, CR 1/3. Blades and arrows do little; maces crush it.',
    body: [
      'A skeleton is a dead warrior raised by magic. It is undead: immune to critical hits and sneak attacks.',
      'It has damage reduction 5/bludgeoning: every weapon hit loses 5 damage, unless the weapon crushes. A mace, club, quarterstaff, sling or morningstar hits it in full. Fire and Magic Missile also get through.',
      'It slashes with a scimitar (1d6+1) and, in a full attack, a claw too (1d4). AC 15, 6 hit points. It acts fast (initiative +5).',
    ],
    keywords: ['skeletons', 'bludgeoning'],
    see: ['rule.undead', 'action.full-attack', 'item.alchemists-fire'],
    srd: 'Monsters: skeleton',
  }),
  monster({
    id: 'monster.hobgoblin',
    title: 'Hobgoblin',
    summary: 'A disciplined goblin soldier, CR 1/2. Longsword, shield and javelins.',
    body: [
      'Hobgoblins are larger cousins of goblins who fight in drilled ranks.',
      'A hobgoblin swings a longsword (1d8+1, threat 19-20) or throws a javelin (1d6+1, range 30 feet). AC 15, 6 hit points.',
    ],
    keywords: ['hobgoblins'],
    see: ['rule.critical-hit'],
    srd: 'Monsters: hobgoblin',
  }),
  monster({
    id: 'monster.orc',
    title: 'Orc',
    summary: 'A savage raider, CR 1/2. Few hit points, but its falchion hits very hard.',
    body: [
      'Orcs are brutish humanoids with tusks. An orc warrior wears little armor and swings a big curved falchion.',
      'Falchion 2d4+4 (threat 18-20) or javelin 1d6+3 (range 30 feet). AC 13, only 5 hit points: strike first.',
    ],
    keywords: ['orcs', 'falchion'],
    see: ['rule.critical-hit', 'rule.initiative'],
    srd: 'Monsters: orc',
  }),
  monster({
    id: 'monster.wolf',
    title: 'Wolf',
    summary: 'A fast pack hunter, CR 1. Runs 50 feet a move.',
    body: [
      'Wolves hunt in packs and close the distance fast: 50 feet a move.',
      'A wolf bites (1d6+1). AC 14, 13 hit points. (In the d20 rules a wolf can also trip; the battles here have no trip yet.)',
    ],
    keywords: ['wolves'],
    see: ['rule.flanking'],
    srd: 'Monsters: wolf',
  }),
  monster({
    id: 'monster.gnoll',
    title: 'Gnoll',
    summary: 'A hyena-headed raider, CR 1. Battleaxe up close, shortbow at range.',
    body: [
      'Gnolls are tall humanoids with the heads of hyenas.',
      'A gnoll swings a battleaxe (1d8+2, x3 on a critical hit) and knows Power Attack, or shoots a shortbow (1d6, range 60 feet). AC 15, 11 hit points.',
    ],
    keywords: ['gnolls'],
    see: ['action.power-attack', 'rule.critical-hit'],
    srd: 'Monsters: gnoll',
  }),
  monster({
    id: 'monster.bugbear',
    title: 'Bugbear',
    summary: 'A big, hairy goblin cousin, CR 2. Tough and hard to hit.',
    body: [
      'Bugbears are the largest goblinoids: hairy, strong and sneaky.',
      'A bugbear swings a morningstar (1d8+2) or throws a javelin (1d6+2, range 30 feet). AC 17, 16 hit points.',
    ],
    keywords: ['bugbears'],
    see: ['rule.armor-class'],
    srd: 'Monsters: bugbear',
  }),
  monster({
    id: 'monster.worg',
    title: 'Worg',
    summary: 'A wolf as big as a pony and as clever as a person, CR 2.',
    body: [
      'Worgs are huge evil wolves. Goblins sometimes ride them.',
      'A worg bites (1d6+4) and runs 50 feet a move. AC 14, 30 hit points.',
    ],
    keywords: ['worgs'],
    see: ['monster.wolf'],
    srd: 'Monsters: worg',
  }),
  monster({
    id: 'monster.black-bear',
    title: 'Black Bear',
    summary: 'A strong forest bear, CR 2. Two claws and a bite when it stands its ground.',
    body: [
      'A black bear attacks with a claw (1d4+4). If it does not move first, it makes a full attack: two claws (1d4+4) and a bite (1d6+2).',
      'AC 13, 19 hit points, speed 40 feet. Make it move each turn, and it attacks only once.',
    ],
    keywords: ['black bears'],
    see: ['action.full-attack'],
    srd: 'Monsters: bear, black',
  }),
  monster({
    id: 'monster.dire-wolf',
    title: 'Dire Wolf',
    summary: 'A huge prehistoric wolf, CR 3. One bite can drop a hero.',
    body: [
      'A dire wolf is as big as a horse. Its bite deals 1d8+10.',
      'AC 14, 45 hit points, speed 50 feet. Keep wounded heroes away from it.',
    ],
    keywords: ['dire wolves'],
    see: ['monster.wolf', 'rule.hit-points'],
    srd: 'Monsters: dire wolf',
  }),
  monster({
    id: 'monster.ogre',
    title: 'Ogre',
    summary: 'A huge, dim brute, CR 3. Its greatclub hits for 2d8+7.',
    body: [
      'Ogres are big, greedy giants. One swing of the greatclub (2d8+7) can take a hero out.',
      'It also throws javelins (1d8+5, range 30 feet). AC 16, but touch AC only 8: Magic Missile and alchemist\'s fire find it easily. 29 hit points.',
    ],
    keywords: ['ogres', 'greatclub'],
    see: ['rule.armor-class', 'item.alchemists-fire'],
    srd: 'Monsters: ogre',
  }),
  monster({
    id: 'monster.owlbear',
    title: 'Owlbear',
    summary: 'Half owl, half bear and all angry, CR 4. Two claws and a beak.',
    body: [
      'An owlbear has a bear\'s body and an owl\'s head. It attacks with a claw (1d6+5). If it does not move first, it makes a full attack: two claws (1d6+5) and a bite (1d8+2).',
      'AC 15, 52 hit points. (In the d20 rules it can also grab; the battles here have no grapple yet.)',
    ],
    keywords: ['owlbears'],
    see: ['action.full-attack', 'monster.black-bear'],
    srd: 'Monsters: owlbear',
  }),
];

/** People from the story (story/cutscenes, story/choices.yaml). They open when the party meets them. */
export const PEOPLE_ENTRIES: CodexEntry[] = [
  person({
    id: 'person.saldana',
    title: 'Saldana',
    summary: 'God-Empress of Eldoria and leader of the Ironfist Vanguard. The Guild and the Sanctioned Depths answer to her.',
    body: [
      'Saldana has ruled Eldoria for three hundred years. She still judges market quarrels herself. She can lay a zone of truth over a dispute, and her word ends it.',
      'Under her law an accusation needs a second witness. A wronged party can claim its right to justice in an honor duel.',
      'She hands out the guild\'s trial floors and watches how parties use the law. Her favor opens doors in the city.',
      'Blessings come from the gods, for deeds that amuse them. Saldana has one. Nobody in the city can name the deed.',
    ],
    keywords: ['judge', 'Lady Saldana', 'God-Empress'],
    see: ['spell.zone-of-truth', 'place.guild-hall', 'place.sanctioned-depths'],
  }),
  person({
    id: 'person.oriel',
    title: 'Oriel the Reshaper',
    summary: 'Keeper of the Stillwater Font, who rebuilds heroes for a fee.',
    body: [
      'Oriel tends a basin of perfectly still water at the east edge of the Eldoria market. A hero who looks into it wakes as the hero they might have been: a new race, class, scores, skills and feats, with the same memories and gear.',
      'The first rebuild of each hero is free. After that Oriel asks 50 gold pieces for each level of the hero.',
    ],
    keywords: ['Oriel', 'Reshaper', 'Stillwater Font', 'respec', 'rebuild'],
    see: ['place.market'],
  }),
  person({
    id: 'person.veras',
    title: 'Veras',
    summary: 'A smith in Section A8 of the market, and Theodogre\'s main rival.',
    body: [
      'Veras runs a forge and a stall in the market. He sells rope, oil and potions on the side. He says Theodogre sells too cheap to be clean, but under Eldorian law he needs a second witness.',
      'He remembers who stood with him. A good friend of Veras gets a discount; an enemy finds his stall closed.',
    ],
    keywords: ['merchant', 'Veras the merchant'],
    see: ['person.theodogre', 'place.market'],
  }),
  person({
    id: 'person.theodogre',
    title: 'Theodogre',
    summary: 'A half-orc smith with the lowest prices in the market, and a secret: a devil-pact forge.',
    body: [
      'Theodogre runs a forge in the Steamworks Quarter. His blades are good and cheap, and the market wants to know why.',
      'Under a zone of truth he admitted it: his fire is cheap because a devil keeps it hot.',
    ],
    keywords: ['smith', 'the smith', 'devil-pact forge', 'forge'],
    see: ['person.veras', 'item.theodogre-axe', 'spell.zone-of-truth'],
  }),
  person({
    id: 'person.haterades',
    title: 'The Haterades',
    summary: 'A rival guild party of seven: loud, skilled, and always looking for a fight.',
    body: [
      'The Haterades are Brannoc Hale (human fighter), Gorza Redtusk (half-orc fighter), Pell Underbough (halfling rogue), Wren Calloway (human ranger), Brother Durgan Ashfall (dwarf cleric), Tamsin Reyl (half-elf bard) and Ilsabet Marrow (human sorcerer).',
      'They like a fight that is not even, and they bet on it. How you treat them decides whether they stay rivals, turn hostile, or become friends.',
      'If you start with the premade party, you play the Haterades yourself.',
    ],
    keywords: ['Haterades', 'Haterade', 'rivals', 'Brannoc', 'Pell', 'Wren', 'Durgan', 'Ilsabet'],
    see: ['person.tamsin', 'person.gorza'],
  }),
  person({
    id: 'person.tamsin',
    title: 'Tamsin Reyl',
    summary: 'The Haterades\' bard and voice. Quick with a bet and a jibe.',
    body: [
      'Tamsin speaks for the Haterades. Tamsin opens a fight with Grease and likes the odds to be uneven.',
      'Treat the Haterades fairly and Tamsin may one day offer a joint job.',
    ],
    keywords: ['Tamsin'],
    see: ['person.haterades', 'class.bard', 'spell.grease'],
  }),
  person({
    id: 'person.gorza',
    title: 'Gorza Redtusk',
    summary: 'The Haterades\' half-orc fighter. Food first, then the score.',
    body: ['Gorza is a half-orc fighter with a big weapon. Gorza keeps score of every fight, and of every meal.'],
    keywords: ['Gorza'],
    see: ['person.haterades', 'race.half-orc', 'class.fighter'],
  }),
  person({
    id: 'person.alco-holic',
    title: 'Alco Holic',
    summary: 'The loud voice of the Arcane Eye, who sponsors parties and broadcasts their fights.',
    body: [
      'Alco Holic runs the Arcane Eye, a magic eye that floats over a party and shows its fights to the whole city.',
      'A sponsorship from Alco Holic brings gear, rest coins and fans who call in with hints and gifts. It also means your foes can watch your plans.',
      'The guild licenses the Arcane Eye. The Eye shows the guild\'s parties to the city. The city pays to watch. Everyone agrees this is not a tax.',
    ],
    keywords: ['Alco', 'Arcane Eye', 'sponsor', 'broadcast'],
    see: ['place.sanctioned-depths', 'place.guild-hall'],
  }),
  person({
    id: 'person.lost-boy',
    title: 'Whereza Mamama',
    summary: 'A small boy of the Mamama clan who walks the market looking for his mother.',
    body: [
      'The boy says his mother has long yellow hair and kind eyes, and that she went to the old fortress. Goblins live there now.',
      'He has no coins. He has his mother\'s gold pocketwatch, and every merchant in the market honors it.',
    ],
    keywords: ['lost boy', 'Whereza', 'Mamama'],
    see: ['place.market'],
  }),
  person({
    id: 'person.lyra',
    title: 'Lyra Keswick',
    summary: 'The guild registrar, by the guild door in the market.',
    body: [
      'Lyra stamps every party\'s rank card and keeps the guild\'s books. Some people call Lyra the guild master. Lyra does not correct them.',
      'A rank F card does not open a rank C quest. Lyra checks.',
    ],
    keywords: ['Lyra', 'registrar', 'guild master'],
    see: ['place.guild-hall', 'person.saldana'],
  }),
  person({
    id: 'person.oswin',
    title: 'Brother Oswin',
    summary: 'A travelling pilgrim who prays for the dead at Gravewatch Ford.',
    body: [
      'Brother Oswin walks the North Road to pray at the graves by the ford. He knows the dead there have been restless.',
      'Talk to him on the road before and after the ford.',
    ],
    keywords: ['Oswin', 'pilgrim'],
    see: ['place.north-road', 'place.gravewatch-ford'],
  }),
  person({
    id: 'person.hesper',
    title: 'Hesper Quill',
    summary: "The guild's beast-keeper. She raises the animals the guild uses as scouts.",
    body: [
      'Hesper keeps crates of straw by the market notice board and always smells of feathers.',
      'She wants a giant owl egg to raise a guild owl, and pays a bonus only if the mother lives.',
    ],
    keywords: ['Hesper', 'beast-keeper'],
    see: ['place.owl-roost', 'monster.giant-owl'],
  }),
  person({
    id: 'person.edda',
    title: 'Edda Thorne',
    summary: 'The gravedigger at Gravewatch Ford.',
    body: [
      'Edda keeps the graves by the river. While the ghouls walk she digs by day and sleeps with a shovel.',
      'Talk to her before the ford fight, after it, and after the crypt.',
    ],
    keywords: ['Edda', 'gravedigger'],
    see: ['place.gravewatch-ford', 'place.gravewatch-crypt'],
  }),
  person({
    id: 'person.wren',
    title: 'Ash Fallow',
    summary: 'A hunter who camps under the owl cliff.',
    body: [
      'Ash hunts rabbits under the cliff and watches the giant owl hen through the trees. She does not hunt the owl.',
      'She knows the cut steps wake the hen, and that sharp eyes can find a quieter way up.',
    ],
    keywords: ['Ash Fallow', 'hunter'],
    see: ['place.owl-roost', 'monster.giant-owl', 'person.hesper'],
  }),
];

/** Places. They open when the party first goes there. */
export const PLACE_ENTRIES: CodexEntry[] = [
  place({
    id: 'place.eldoria',
    title: 'Eldoria',
    summary: 'The city where adventurers sign up with the Guild and prove themselves in the Depths.',
    body: [
      'Eldoria is a city of guilds, markets and law, ruled by Saldana\'s courts. Its districts include the market, the Steamworks Quarter and the Temple District.',
      'Below it lie the Sanctioned Depths, where guild parties earn rank.',
    ],
    keywords: ['city', 'Eldorian', 'Steamworks Quarter', 'Temple District'],
    see: ['place.market', 'place.guild-hall', 'place.sanctioned-depths', 'person.saldana'],
  }),
  place({
    id: 'place.guild-hall',
    title: 'The Guild Hall',
    summary: 'Home of the adventurers\' guild: jobs, ranks, and the trial gates.',
    body: [
      'The Guild Hall posts jobs on its board and tracks each party\'s rank, from F up to S. Rank opens harder jobs.',
      'The gates to the Sanctioned Depths trials open from here, and an anchor coin brings a party straight back.',
    ],
    keywords: ['Guild Hall', 'guild', 'guild board', 'guild rank', 'anchor coin'],
    see: ['place.sanctioned-depths', 'person.saldana'],
  }),
  place({
    id: 'place.market',
    title: 'The Market',
    summary: 'Eldoria\'s busy shopping district, full of stalls, smiths and gossip.',
    body: [
      'Merchants sell gear, potions and odd finds in the market square. Prices depend on who likes you.',
      'Disputes here are settled by Saldana\'s law: two witnesses, a zone of truth, and sometimes an honor duel in the square.',
    ],
    keywords: ['market', 'market square', 'shopping district', 'shops', 'shop', 'stall'],
    see: ['person.veras', 'person.theodogre', 'person.saldana'],
  }),
  place({
    id: 'place.sanctioned-depths',
    title: 'The Sanctioned Depths',
    summary: 'Guild trial floors under the city: five floors to clear to rise past rank F.',
    body: [
      'The Depths are dungeon floors the Guild stocks with monsters for its trials. Each floor has its own terrain and its own trick.',
      'Clear the floors to raise your guild rank. The Arcane Eye may be watching.',
      'Licensed trappers stock the floors. The guild pays them for each monster that goes in, and again for each one that comes out dead.',
    ],
    keywords: ['Depths', 'trial', 'trials', 'trial floor'],
    see: ['place.guild-hall', 'person.alco-holic'],
  }),
  place({
    id: 'place.gravewatch-ford',
    title: 'Gravewatch Ford',
    summary: 'A river crossing by an old graveyard, where ghouls and fire beetles wait.',
    body: [
      'One wooden bridge crosses the river here. On the east bank a palisade with a single door rings an old graveyard.',
      'Undergrowth gives cover on both banks, and a small hill watches the road from the west.',
    ],
    keywords: ['Gravewatch', 'the ford'],
    see: ['terrain.bridge', 'terrain.grave-mound', 'monster.ghoul', 'monster.giant-fire-beetle'],
  }),
  place({
    id: 'place.north-road',
    title: 'The North Road',
    summary: 'The road from Eldoria\'s south gate to Gravewatch Ford.',
    body: [
      'Saldana\'s guild opens the market\'s south gate for parties on guild business. The road beyond it leads to Gravewatch Ford.',
      'Pilgrims walk it to pray for the dead at the ford.',
    ],
    keywords: ['north road', 'south gate'],
    see: ['place.gravewatch-ford', 'person.oswin', 'place.market'],
  }),
  place({
    id: 'place.theodogre-forge',
    title: "Theodogre's forge",
    summary: 'The smith\'s workshop, with a chained cellar hatch under the bellows.',
    body: [
      'While Theodogre works his stall, the party can search his forge for proof. There is time for one careful search before sundown.',
      'The search is a Search check (DC 12). Pass it and you find what hides in the cellar. Fail it and the smith comes home.',
    ],
    keywords: ['forge cellar', 'cellar hatch', 'Forge Below the Forge'],
    see: ['person.theodogre', 'person.saldana', 'place.market'],
  }),
  place({
    id: 'place.gravewatch-crypt',
    title: 'The Gravewatch crypt',
    summary: 'A stone crypt in the graveyard across Gravewatch Ford, opened when the ghouls fell.',
    body: [
      'Cold air rolls out of the open door. Something old and wrapped in rags walks the dark below.',
      'You can face it at once or leave it for later. The door stays open, and the fight starts when you step inside.',
    ],
    keywords: ['crypt', 'crypt door', 'Gravewatch crypt'],
    see: ['monster.mummy', 'place.gravewatch-ford'],
  }),
  place({
    id: 'place.owl-roost',
    title: 'Owl Roost',
    summary: 'A cliff east off the north road, where a giant owl hen nests.',
    body: [
      'A trail runs east from the north road to a rock face. Steps cut in the rock lead to a narrow ledge and the nest.',
      'There is a campfire at the foot of the cliff. Keep your voice down.',
    ],
    keywords: ['roost', 'owl roost', 'the cliff'],
    see: ['monster.giant-owl', 'person.hesper'],
  }),
];
