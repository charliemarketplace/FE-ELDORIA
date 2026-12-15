/**
 * Pixel figures for everyone who is not a hero the player made: townsfolk, the rival Haterades, foes,
 * creatures and the places you talk to. Original pixel art drawn as text, in the same 16 x 16 style as the
 * twelve hero figures (src/rpg/sprites.ts). People are built from parts (body, outfit, hair, hat);
 * creatures and places are fixed pictures with their own colours.
 *
 * A real image can replace any of these by id: see public/sprites/README.md.
 */
import type { PixelArt, SpriteDef } from './sprites';

const SKIN = { fair: '#f2d2b4', peach: '#e8b48f', tan: '#c98e62', brown: '#9a6440', deep: '#6b432a', olive: '#c9a274', orc: '#8fa36a' };
/** The Haterades' acid-green sash. */
const SASH = '#9be22d';

/** Townsfolk, rivals and foes. NPCs pick theirs in world/npcs.yaml (look.sprite). */
export const CAST_FIGURES: SpriteDef[] = [
  // Eldoria market
  { id: 'npc-veras', label: 'Veras, market trader', race: 'human', hair: 'bun', features: [], skin: SKIN.peach, hairColor: '#6b4226', clothes: '#d9a441', hat: 'cap', garment: '#a8452f' },
  { id: 'npc-theodogre', label: 'Theodogre, the smith', race: 'human', hair: 'bald', features: ['beard'], skin: SKIN.tan, hairColor: '#3a2a22', clothes: '#b5381f', outfit: 'apron', garment: '#5a3b22' },
  { id: 'npc-saldana', label: 'Saldana, guild master', race: 'human', hair: 'long', features: [], skin: SKIN.deep, hairColor: '#2a2230', clothes: '#7a4fd1', outfit: 'robe', trim: '#e3bd4f', hat: 'circlet' },
  { id: 'npc-lost-boy', label: 'The lost boy', race: 'human', hair: 'short', features: [], skin: SKIN.fair, hairColor: '#8a5a2b', clothes: '#6fb7ff', small: true },
  { id: 'npc-oriel', label: 'Oriel the Reshaper', race: 'human', hair: 'long', features: [], skin: SKIN.olive, hairColor: '#d8dce6', clothes: '#3e9e9a', outfit: 'robe', trim: '#d8dce6', hat: 'hood', garment: '#2c6f6c' },
  { id: 'npc-hesper', label: 'Hesper Quill, beast-keeper', race: 'human', hair: 'long', features: [], skin: SKIN.tan, hairColor: '#e0c070', clothes: '#c9a26b', hat: 'cap', garment: '#7a5a2a' },
  // The road, the ford and the roost
  { id: 'npc-oswin', label: 'Brother Oswin, pilgrim', race: 'human', hair: 'bald', features: [], skin: SKIN.peach, hairColor: '#8a6a3a', clothes: '#e8e2c8', outfit: 'robe', trim: '#8a6a3a', hat: 'hood', garment: '#8a6a3a' },
  { id: 'npc-edda', label: 'Edda Thorne, gravedigger', race: 'human', hair: 'short', features: [], skin: SKIN.fair, hairColor: '#9a9aa0', clothes: '#8a7f6a', outfit: 'apron', garment: '#4a3f33' },
  { id: 'npc-wren', label: 'Wren Fallow, hunter', race: 'human', hair: 'short', features: [], skin: SKIN.brown, hairColor: '#6b4226', clothes: '#a0703a', outfit: 'cloak', hat: 'hood', garment: '#4f6b2f' },
  // The Haterades (rivals in the field; heroes or foes in battle)
  { id: 'npc-tamsin', label: 'Tamsin Reyl, bard', race: 'halfElf', hair: 'long', features: ['halfEars'], skin: SKIN.peach, hairColor: '#b5492a', clothes: '#2b2d42', outfit: 'cloak', garment: '#5f8f1f' },
  { id: 'npc-gorza', label: 'Gorza Redtusk', race: 'halfOrc', hair: 'crest', features: ['tusks'], skin: SKIN.orc, hairColor: '#1f1a1a', clothes: '#4a5568', outfit: 'armor', trim: SASH },
  { id: 'hat-brannoc', label: 'Brannoc Hale, fighter', race: 'human', hair: 'short', features: [], skin: SKIN.peach, hairColor: '#6b4226', clothes: '#3a5a7a', outfit: 'armor', trim: SASH },
  { id: 'hat-pell', label: 'Pell Underbough, rogue', race: 'halfling', hair: 'short', features: [], skin: SKIN.fair, hairColor: '#8a5a2b', clothes: '#5b6b3a', outfit: 'cloak', hat: 'hood', garment: '#3a3f2a' },
  { id: 'hat-wren', label: 'Wren Calloway, ranger', race: 'human', hair: 'long', features: [], skin: SKIN.tan, hairColor: '#2a2230', clothes: '#6b4a2a', outfit: 'cloak', garment: '#3f6b2f' },
  { id: 'hat-durgan', label: 'Brother Durgan Ashfall, cleric', race: 'dwarf', hair: 'bald', features: ['longBeard'], skin: SKIN.tan, hairColor: '#9a9aa0', clothes: '#6c6f7a', outfit: 'armor', trim: SASH },
  { id: 'hat-ilsabet', label: 'Ilsabet Marrow, sorcerer', race: 'human', hair: 'long', features: [], skin: SKIN.fair, hairColor: '#1f1a1a', clothes: '#6a2a6a', outfit: 'robe', trim: SASH },
  // A foe with no figure of its own: an armoured fighter in red.
  { id: 'npc-foe', label: 'A fighter in red', race: 'human', hair: 'short', features: [], skin: SKIN.tan, hairColor: '#241c1c', clothes: '#7a2430', outfit: 'armor', hat: 'helm', trim: '#c0392b' },
  // Arena humanoids (src/data/bestiary.ts).
  { id: 'kobold', label: 'Kobold', race: 'human', small: true, hair: 'bald', features: ['bigNose'], skin: '#b0603a', hairColor: '#5a2a1a', clothes: '#6b4a2a' },
  { id: 'goblin', label: 'Goblin', race: 'human', small: true, hair: 'short', features: ['halfEars'], skin: '#c9a22e', hairColor: '#241c1c', clothes: '#6b5a3a' },
  { id: 'hobgoblin', label: 'Hobgoblin', race: 'human', hair: 'crest', features: [], skin: '#c0602a', hairColor: '#241c1c', clothes: '#4a3a2a', outfit: 'armor', trim: '#8a2a1a' },
  { id: 'orc', label: 'Orc', race: 'halfOrc', hair: 'crest', features: ['tusks'], skin: '#7f9a5a', hairColor: '#1f1a1a', clothes: '#5a4a3a', outfit: 'armor', trim: '#7a2430' },
  { id: 'bugbear', label: 'Bugbear', race: 'human', hair: 'long', features: ['bigNose', 'beard'], skin: '#a0703a', hairColor: '#6b4226', clothes: '#5a3b22' },
  { id: 'ogre', label: 'Ogre', race: 'human', hair: 'bald', features: ['tusks'], skin: '#b89a6a', hairColor: '#3a2a22', clothes: '#7a5a3a', outfit: 'apron', garment: '#5a3b22' },
];

/** Wolves face left, side on. The worg and the dire wolf use the same shape in their own colours. */
const WOLF_ROWS = [
  '................',
  '................',
  '................',
  '...o.o..........',
  '..oGoGo.........',
  '..ogggGo........',
  'ooggyggGoooooo..',
  'olgggggGgggggGo.',
  'oolllggGggggggGo',
  '..ollgGgggggggGo',
  '...olGgGGGGgGGo.',
  '...oGo.oGo.oGGo.',
  '...oGo.oGo.oGo..',
  '...oGo.oGo.oGo..',
  '...ooo.ooo.ooo..',
  '................',
];

/** The bear's body, side on, facing left. The owlbear puts an owl's head on it. */
const BEAR_BODY = [
  '.obbbbbbbbbbbBo.',
  '.oBbbBbbbbBbBBo.',
  '.obBo.oBBo.obBo.',
  '.obBo.oBBo.obBo.',
  '.owwo.owwo.owwo.',
  '.oooo.oooo.oooo.',
  '................',
];

/** Creatures and places: fixed 16 x 16 pictures. */
export const PIXEL_ARTS: Record<string, PixelArt> = {
  ghoul: {
    id: 'ghoul',
    label: 'Ghoul',
    palette: { o: '#1b1622', g: '#8b7fa8', G: '#6a5f86', y: '#f4e04d', w: '#e8e2d0', m: '#b23a48', r: '#5a3b44', R: '#3e2830' },
    rows: [
      '................',
      '................',
      '......oooo......',
      '.....oggggo.....',
      '....ogggggGo....',
      '....ogyggyGo....',
      '....oGwmmwGo....',
      '.....oGGGGo.....',
      '...oogggggGoo...',
      '..ogGogggGoGgo..',
      '.ogG.oGggGo.Ggo.',
      '.ow..orrrro..wo.',
      '.w...oRrrRo...w.',
      '.....ogoogo.....',
      '....oGo..oGo....',
      '....ooo..ooo....',
    ],
  },
  mummy: {
    id: 'mummy',
    label: 'Mummy',
    palette: { o: '#2a2216', l: '#d8cfae', L: '#a89d7a', e: '#1b1408', y: '#9be28d' },
    rows: [
      '................',
      '.....oooooo.....',
      '....olLllLlo....',
      '....olllLllo....',
      '....oeyleyLo....',
      '....oLllllLo....',
      '.....olLLlo.....',
      '...oooLlllooo...',
      '..olLlllLlllLo..',
      '..ollLlllLllLo..',
      '..oLlolllLolLo..',
      '..olLollLlolLo..',
      '...oolLllLloo...',
      '....olLooLlo....',
      '....oLlooLLo....',
      '....ooo..ooo....',
    ],
  },
  'fire-beetle': {
    id: 'fire-beetle',
    label: 'Giant fire beetle',
    palette: { o: '#2a0d06', r: '#b5381f', R: '#7a2412', f: '#ff9a3c', s: '#e8704a', l: '#3a1a10' },
    rows: [
      '................',
      '......o..o......',
      '.......oo.......',
      '.....oRRRRo.....',
      '..l.ofRRRRfo.l..',
      '...looooooool...',
      '.l.orrsRRrrro.l.',
      '..lorrrRRrrrol..',
      '.l.orrrRRrrro.l.',
      '..lorrrRRrrrol..',
      '.l.oRrrRRrrRo.l.',
      '...oRrrRRrrRo...',
      '....oRrRRrRo....',
      '.....oRRRRo.....',
      '......oooo......',
      '................',
    ],
  },
  'giant-owl': {
    id: 'giant-owl',
    label: 'Giant owl',
    palette: { o: '#20160e', b: '#8a6a3a', B: '#5e4524', c: '#e8d9b0', C: '#c4b088', y: '#f4c430', k: '#20160e', n: '#d8a040' },
    rows: [
      '...o........o...',
      '...oBo....oBo...',
      '...obboooobbo...',
      '..obbbbbbbbbbo..',
      '..obyykbbkyybo..',
      '..obyyybbyyybo..',
      '..oBbbbnnbbbBo..',
      '.oBbbbbnnbbbbBo.',
      '.oBbccccccccbBo.',
      'oBBbcCcccCccbBBo',
      'oBbbccCccCccbbBo',
      'oBbbcccCcccCbbBo',
      '.oBbbccccccbbBo.',
      '..oBBbbbbbbBBo..',
      '...oonnoonnoo...',
      '................',
    ],
  },
  skeleton: {
    id: 'skeleton',
    label: 'Skeleton',
    palette: { o: '#1e1a24', w: '#e8e2d0', W: '#b8b0a0', k: '#8a1c1c', m: '#a7b0bd' },
    rows: [
      '................',
      '.....oooooo.....',
      '....owwwwwwo....',
      '....owkwwkwo....',
      '....owwoowwo....',
      '.....oWwwWo.....',
      '......owwo......',
      '...ooowwwwooo...',
      '..owoWwWwWwoWo..',
      '.owo.wWwWwW.owo.',
      '.ow..oWwWwo..wm.',
      '.o...owWWwo..mo.',
      '.....oWooWo..m..',
      '.....ow..wo.....',
      '....oWo..oWo....',
      '....ooo..ooo....',
    ],
  },
  wolf: { id: 'wolf', label: 'Wolf', palette: { o: '#1e1a24', g: '#8a8a90', G: '#5c5c64', l: '#c8c8cc', y: '#f4c430' }, rows: WOLF_ROWS },
  worg: { id: 'worg', label: 'Worg', palette: { o: '#0e0c12', g: '#4a4650', G: '#2e2a34', l: '#7a7480', y: '#e8503a' }, rows: WOLF_ROWS },
  'dire-wolf': { id: 'dire-wolf', label: 'Dire wolf', palette: { o: '#1a120c', g: '#7a6450', G: '#54402e', l: '#b8a488', y: '#f4c430' }, rows: WOLF_ROWS },
  gnoll: {
    id: 'gnoll',
    label: 'Gnoll',
    palette: { o: '#1e1a24', f: '#c9a050', F: '#8a6a30', d: '#5a4020', n: '#3a2a1a', r: '#e05030', l: '#6b4a2a', m: '#a7b0bd' },
    rows: [
      '................',
      '....o......o....',
      '...oFo....oFo...',
      '...oFfooooffo...',
      '....offdfffo....',
      '....orffffro....',
      '....offnnffo....',
      '.....ofnnfo.....',
      '...ooofffFooo...',
      '..ofllllllllfo..',
      '.ofolldlldlofom.',
      '.of.ollllllo.fmm',
      '.o..oFfooFfo..m.',
      '....oFo..oFo....',
      '....oFo..oFo....',
      '....ooo..ooo....',
    ],
  },
  'black-bear': {
    id: 'black-bear',
    label: 'Black bear',
    palette: { o: '#0e0b0a', b: '#3a302a', B: '#241e1a', n: '#a07850', y: '#d8c080', w: '#e8e2d0' },
    rows: [
      '................',
      '................',
      '................',
      '..o.o...........',
      '.oBoBo..........',
      '.obbbbooooooo...',
      'obybbbbbbbbbbo..',
      'onbbbbbbbbbbbBo.',
      'oobbbbbbbbbbbBo.',
      ...BEAR_BODY,
    ],
  },
  owlbear: {
    id: 'owlbear',
    label: 'Owlbear',
    palette: { o: '#1a120c', b: '#7a5a32', B: '#54401f', c: '#e8d9b0', y: '#f4c430', k: '#e0a020', w: '#e8e2d0' },
    rows: [
      '................',
      '................',
      '................',
      '..o..o..........',
      '.oBooBo.........',
      'occccccoooooo...',
      'ocyccycbbbbbbo..',
      'occkkccbbbbbbBo.',
      'oocccbbbbbbbbBo.',
      ...BEAR_BODY,
    ],
  },
  'crypt-door': {
    id: 'crypt-door',
    label: 'Crypt door',
    palette: { o: '#1a1a20', g: '#8c8c96', G: '#62626c', d: '#2a2420', D: '#3c332c', m: '#5b8a4a' },
    rows: [
      '................',
      '.....oooooo.....',
      '...oogggggGoo...',
      '..oggGoooogGgo..',
      '..ogGoddddoGgo..',
      '.oggodDDDDdogGo.',
      '.oGgoddDDddoggo.',
      '.ogGodddddDoGgo.',
      '.oggodddddDogGo.',
      '.oGmoddddddomgo.',
      '.ogmoddddddomGo.',
      '.ommoddddddommo.',
      'ooggoddddddoggoo',
      'oGggGGGGGGGGggGo',
      'oooooooooooooooo',
      '................',
    ],
  },
  'forge-cellar': {
    id: 'forge-cellar',
    label: 'Cellar hatch',
    palette: { o: '#1a120c', w: '#7a4f27', W: '#4a2e14', i: '#6c7480', f: '#ff7a30', s: '#6e6a64' },
    rows: [
      '................',
      '................',
      '..oooooooooooo..',
      '..osssssssssso..',
      '..oswwwWwwwwso..',
      '..oswwwWwwwwso..',
      '..osiiiiiiiiso..',
      '..oswwwWwwwwso..',
      '..oswwwioiwwso..',
      '..oswwwWiwwwso..',
      '..osiiiiiiiiso..',
      '..oswwwWwwwwso..',
      '..ofwwwWwwwwfo..',
      '..offffffffffo..',
      '..oooooooooooo..',
      '................',
    ],
  },
  'owl-nest': {
    id: 'owl-nest',
    label: 'Owl nest',
    palette: { o: '#20160e', n: '#8a6a3a', N: '#5e4524', e: '#f2ead8', E: '#cfc3a8', s: '#b0a8a0' },
    rows: [
      '................',
      '................',
      '................',
      '................',
      '......oooo......',
      '.....oeeeeo.....',
      '....oeeeeEeo....',
      '....oeeeeEEo....',
      '..oNoeeeEEEoNo..',
      '.onNnoEEEEonNno.',
      'onNnNnooooNnNnno',
      'oNnsnNnNnNnsnNno',
      '.onNnNnNnNnNnno.',
      '..ooonnNNnnooo..',
      '.....oooooo.....',
      '................',
    ],
  },
};

/** Battle units by their art slug (src/data/roster.ts): the Haterades. */
const BY_ART: Record<string, string> = {
  'brannoc-hale': 'hat-brannoc',
  'gorza-redtusk': 'npc-gorza',
  'pell-underbough': 'hat-pell',
  'wren-calloway': 'hat-wren',
  'durgan-ashfall': 'hat-durgan',
  'tamsin-reyl': 'npc-tamsin',
  'ilsabet-marrow': 'hat-ilsabet',
  ghoul: 'ghoul',
  mummy: 'mummy',
};

/** Battle units by id, then by race. */
const BY_ID: Record<string, string> = { theodogre: 'npc-theodogre' };
const BY_RACE: Record<string, string> = {
  Ghoul: 'ghoul', Mummy: 'mummy', 'Giant Fire Beetle': 'fire-beetle', 'Giant Owl': 'giant-owl',
  Kobold: 'kobold', Goblin: 'goblin', Skeleton: 'skeleton', Hobgoblin: 'hobgoblin', Orc: 'orc', Wolf: 'wolf', Gnoll: 'gnoll',
  Bugbear: 'bugbear', Worg: 'worg', 'Black Bear': 'black-bear', 'Dire Wolf': 'dire-wolf', Ogre: 'ogre', Owlbear: 'owlbear',
};

/**
 * The figure for a battle unit with no figure from the party: by art slug, then unit id, then race.
 * Any other humanoid foe gets the fighter in red.
 */
export function unitFigure(u: { id: string; art?: string; race: string; type?: string }): string {
  return (u.art && BY_ART[u.art]) || BY_ID[u.id] || BY_RACE[u.race] || 'npc-foe';
}

/**
 * The pixel figure for a look: its own sprite, else the figure drawn for its premade art (the Haterades' heroes
 * carry art slugs for campaign portraits that may not be in this build). Undefined for an old custom hero.
 */
export function lookFigure(look: { sprite?: string; art?: string } | undefined): string | undefined {
  return look?.sprite ?? (look?.art ? BY_ART[look.art] : undefined);
}
