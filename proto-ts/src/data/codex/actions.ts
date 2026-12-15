import type { CodexEntry } from '../../rpg/codex';

const action = (e: Omit<CodexEntry, 'category' | 'locked'>): CodexEntry => ({ ...e, category: 'actions', locked: 'always-open' });
const condition = (e: Omit<CodexEntry, 'category' | 'locked'>): CodexEntry => ({ ...e, category: 'conditions', locked: 'always-open' });

/** Actions in combat. Always open. */
export const ACTIONS: CodexEntry[] = [
  action({
    id: 'action.turn',
    title: 'Actions on your turn',
    summary: 'Each turn: a move action and a standard action, or one full-round action.',
    body: [
      'On its turn a creature can take one move action and one standard action, in either order. It can swap the standard action for a second move action.',
      'Or it can spend the whole turn on one full-round action, such as a full attack or a withdraw.',
      'It can also take one 5-foot step, if it does not move any other way that turn.',
      'The battle screen shows which actions are left. Press End turn when you are done.',
    ],
    keywords: ['action economy', 'End turn', 'actions in combat'],
    see: ['action.move', 'action.standard', 'action.full-round', 'action.five-foot-step'],
    srd: 'Combat: actions in combat',
  }),
  action({
    id: 'action.move',
    title: 'Move action',
    summary: 'Move up to your speed, open a door or stand up.',
    body: [
      'A move action lets you move up to your speed: 30 feet (6 squares) for most heroes, 20 feet (4 squares) for dwarves, gnomes and halflings, and less in heavy armor.',
      'Opening a door and standing up from prone are also move actions.',
      'Tap a blue square to preview the move, then tap again or press Confirm.',
    ],
    keywords: ['movement', 'speed', 'move range', 'blue square'],
    see: ['action.double-move', 'rule.diagonals', 'rule.aoo', 'control.preview'],
    srd: 'Combat: move actions',
  }),
  action({
    id: 'action.standard',
    title: 'Standard action',
    summary: 'One attack, one spell, or one thrown flask.',
    body: [
      'A standard action is the main thing you do on a turn: one attack, cast one spell, throw a flask of alchemist\'s fire, or smash at a wall.',
      'You can give up your standard action to take a second move action instead.',
    ],
    keywords: ['standard', 'attack action', 'single attack'],
    see: ['action.turn', 'action.full-attack', 'action.cast', 'action.double-move'],
    srd: 'Combat: standard actions',
  }),
  action({
    id: 'action.full-round',
    title: 'Full-round action',
    summary: 'An action that uses your whole turn: full attack, withdraw, or breaking out of a web.',
    body: [
      'A full-round action takes both your move action and your standard action. You can still take a 5-foot step before or after a full attack.',
      'Full attack, withdraw and breaking free of a web are full-round actions.',
    ],
    keywords: ['full round', 'whole turn'],
    see: ['action.full-attack', 'action.withdraw', 'house.web'],
    srd: 'Combat: full-round actions',
  }),
  action({
    id: 'action.full-attack',
    title: 'Full attack',
    summary: 'Every attack you have in one turn, but you can only add a 5-foot step.',
    body: [
      'Some creatures get more than one attack in a turn: a ghoul bites and claws twice, and high-level fighters swing more than once. Using them all is a full attack, a full-round action.',
      'You cannot move except for a 5-foot step. The game turns Full attack on when it gives you more attacks.',
    ],
    keywords: ['full attacks', 'multiple attacks', 'iterative attacks'],
    see: ['action.full-round', 'action.five-foot-step', 'action.standard'],
    srd: 'Combat: full attack',
  }),
  action({
    id: 'action.power-attack',
    title: 'Power Attack',
    summary: 'A feat: swing harder in melee, taking points off the attack roll and adding them to damage.',
    body: [
      'A hero with the Power Attack feat can take up to their base attack bonus off a melee attack roll and add the same to damage. A two-handed weapon adds twice as much.',
      'In battle, press L (or tap the action bar) until the weapon says Power. The hero then takes the full amount, their base attack bonus: the bar and the forecast show the lower attack bonus and the higher damage. Press L again to swing normally.',
      'It pays against foes with low Armor Class. Against a well-armored foe, swing normally.',
    ],
    keywords: ['power attack', 'swing harder', 'trade attack for damage'],
    see: ['action.full-attack', 'rule.attack-roll'],
    srd: 'Feats: Power Attack',
  }),
  action({
    id: 'action.double-move',
    title: 'Double move',
    summary: 'Use your standard action as a second move action to go twice as far.',
    body: [
      'You can move twice in one turn by using your standard action as a move action. You cannot attack that turn.',
      'Light blue squares on the map are only reachable with a double move.',
    ],
    keywords: ['two moves', 'light blue', 'move twice'],
    see: ['action.move', 'action.withdraw', 'control.map-colors'],
    srd: 'Combat: move actions (double move)',
  }),
  action({
    id: 'action.five-foot-step',
    title: '5-foot step',
    summary: 'Move one square. It never provokes and still allows a full attack.',
    body: [
      'Once per turn, if you do not otherwise move, you can step one square. A 5-foot step never provokes an attack of opportunity.',
      'You can step before or after a full attack or a spell. It is the safe way for a caster to slip away from a foe and cast.',
      'You cannot step into or out of difficult terrain, grease or web.',
      'In battle, tap a square one step away (it has a cyan edge). Tap a foe one step out of reach and the game steps up to it, then attacks.',
    ],
    keywords: ['5 foot step', 'five-foot step', '5-ft step', '5-ft. step', 'step'],
    see: ['rule.aoo', 'action.withdraw', 'rule.difficult-terrain'],
    srd: 'Combat: 5-foot step',
  }),
  action({
    id: 'action.withdraw',
    title: 'Withdraw',
    summary: 'Move up to double speed; leaving your first square does not provoke.',
    body: [
      'Withdraw is a full-round action. You move up to twice your speed, and the square you start in does not count as threatened.',
      'Other threatened squares you pass through on the way still provoke, so pick a path straight away from the foe.',
    ],
    keywords: ['retreat', 'withdrawing', 'fall back'],
    see: ['rule.aoo', 'action.five-foot-step', 'action.full-round'],
    srd: 'Combat: withdraw',
  }),
  action({
    id: 'action.cast',
    title: 'Casting a spell',
    summary: 'A standard action. Casting next to a foe provokes an attack of opportunity.',
    body: [
      'Most spells take a standard action to cast. Each caster has a few uses. A use spent in a fight stays spent until the party rests.',
      'Casting while a foe threatens you provokes an attack of opportunity. If it hurts you, you must pass a Concentration check or lose the spell.',
      'Take a 5-foot step away first when you can.',
    ],
    keywords: ['cast', 'casting', 'spellcasting', 'spell'],
    see: ['rule.concentration', 'rule.aoo', 'spell.grease', 'spell.web', 'spell.magic-missile', 'house.rest'],
    srd: 'Magic: casting spells',
  }),
  action({
    id: 'action.stand-up',
    title: 'Stand up',
    summary: 'A move action that gets you up from prone. It provokes attacks of opportunity.',
    body: [
      'A prone hero must stand up before moving. Standing is a move action, and foes next to you get an attack of opportunity.',
      'You can still take your standard action after standing up.',
    ],
    keywords: ['standing up', 'get up'],
    see: ['condition.prone', 'rule.aoo'],
    srd: 'Combat: move actions (stand up)',
  }),
];

/** Conditions. Always open. */
export const CONDITIONS: CodexEntry[] = [
  condition({
    id: 'condition.prone',
    title: 'Prone',
    summary: 'Lying on the ground: -4 on melee attacks, easier to hit in melee, harder to hit with arrows.',
    body: [
      'A prone creature takes -4 on melee attacks and cannot use most ranged weapons (a crossbow still works).',
      'Foes get +4 to hit it in melee, but -4 to hit it with ranged attacks.',
      'Standing up is a move action and provokes attacks of opportunity. Grease can knock creatures prone.',
    ],
    keywords: ['knocked down', 'falls prone', 'lying down'],
    see: ['action.stand-up', 'spell.grease', 'house.grease'],
    srd: 'Conditions: prone',
  }),
  condition({
    id: 'condition.entangled',
    title: 'Entangled',
    summary: 'Caught in something sticky: half speed, -2 to hit, -4 Dexterity.',
    body: [
      'An entangled creature moves at half speed, takes -2 on attack rolls and -4 to Dexterity (about -2 AC).',
      'Web entangles. A creature caught fast in a web is stuck and cannot move at all until it breaks free.',
    ],
    keywords: ['stuck', 'tangled'],
    see: ['spell.web', 'house.web'],
    srd: 'Conditions: entangled',
  }),
  condition({
    id: 'condition.helpless',
    title: 'Helpless',
    summary: 'Cannot defend at all: Dexterity counts as 0, +4 to hit in melee, sneak attacks apply.',
    body: [
      'A helpless creature (paralyzed, asleep, tied up) is treated as having Dexterity 0, which takes 5 more off its AC.',
      'Melee attacks against it get +4. A rogue can sneak attack it.',
      'In the full SRD, a foe can kill a helpless creature outright with a full-round coup de grace. This game does not use that rule.',
    ],
    keywords: ['defenseless', 'coup de grace'],
    see: ['condition.paralyzed', 'rule.sneak-attack'],
    srd: 'Conditions: helpless',
  }),
  condition({
    id: 'condition.paralyzed',
    title: 'Paralyzed',
    summary: 'Frozen in place: cannot move or act, and helpless.',
    body: [
      'A paralyzed creature cannot move, attack or cast. It is helpless, and it threatens no squares.',
      'A ghoul\'s bite and claws paralyze living foes for 1d4+1 rounds unless they pass a DC 12 Fortitude save. Elves are immune to ghoul paralysis.',
    ],
    keywords: ['paralysis', 'paralyze', 'ghoul paralysis'],
    see: ['condition.helpless', 'monster.ghoul', 'race.elf', 'rule.saving-throw'],
    srd: 'Conditions: paralyzed',
  }),
];
