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
];

/** People from the story (story/cutscenes, story/choices.yaml). They open when the party meets them. */
export const PEOPLE_ENTRIES: CodexEntry[] = [
  person({
    id: 'person.saldana',
    title: 'Saldana',
    summary: 'The highest judge in Eldoria. The Guild and the Sanctioned Depths answer to her.',
    body: [
      'Saldana keeps the law of Eldoria. She can cast a zone of truth over a dispute, and her word ends it.',
      'Under her law an accusation needs a second witness. A wronged party can claim its right to justice in an honor duel.',
      'She hands out the guild\'s trial floors and watches how parties use the law. Her favor opens doors in the city.',
    ],
    keywords: ['judge', 'Lady Saldana'],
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
    summary: 'A market merchant who accused the smith Theodogre of cheating.',
    body: [
      'Veras runs a stall in the market. He says Theodogre cheats on his prices, but under Eldorian law he needs a second witness.',
      'He remembers who stood with him. A good friend of Veras gets a discount; an enemy finds his stall closed.',
    ],
    keywords: ['merchant', 'Veras the merchant'],
    see: ['person.theodogre', 'place.market'],
  }),
  person({
    id: 'person.theodogre',
    title: 'Theodogre',
    summary: 'A smith with fine prices and a secret: a devil-pact forge.',
    body: [
      'Theodogre runs a forge in the Steamworks Quarter. His blades are good and cheap, and the market wants to know why.',
      'Under a zone of truth he admitted it: every blade from his forge is quenched in a devil\'s bargain.',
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
    summary: 'The Haterades\' half-orc fighter, who hopes you do not back down.',
    body: ['Gorza is a half-orc fighter with a big weapon and a bigger wish for a good fight.'],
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
    ],
    keywords: ['Alco', 'Arcane Eye', 'sponsor', 'broadcast'],
    see: ['place.sanctioned-depths', 'place.guild-hall'],
  }),
  person({
    id: 'person.lost-boy',
    title: 'The lost boy',
    summary: 'A small boy who walks the market looking for his mother.',
    body: [
      'The boy says his mother has long yellow hair and kind eyes, and that she went to the old fortress. Goblins live there now.',
      'He remembers who helped him. That story goes on in a later build.',
    ],
    keywords: ['lost boy'],
    see: ['place.market'],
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
    title: 'Wren Fallow',
    summary: 'A hunter who camps under the owl cliff.',
    body: [
      'Wren hunts rabbits under the cliff and watches the giant owl hen through the trees. She does not hunt the owl.',
      'She knows the cut steps wake the hen, and that sharp eyes can find a quieter way up.',
    ],
    keywords: ['Wren', 'hunter'],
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
