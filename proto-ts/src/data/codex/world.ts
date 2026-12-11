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
];
