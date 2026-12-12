import type { CodexEntry } from '../../rpg/codex';

const control = (e: Omit<CodexEntry, 'category' | 'locked'>): CodexEntry => ({ ...e, category: 'controls', locked: 'always-open' });

/** How to play: controls and settings. Always open. */
export const CONTROL_ENTRIES: CodexEntry[] = [
  control({
    id: 'control.preview',
    title: 'Tap to preview',
    summary: 'The first tap shows what will happen. Nothing moves until you tap again or press Confirm.',
    body: [
      'Tap a blue square to preview a move. The path appears, with orange flags on squares that provoke and on the foes that get an attack of opportunity.',
      'Tap a foe to see the attack forecast: the chance to hit, the damage, and every bonus that counts. If the foe is out of reach, the preview walks your hero up to it first, then attacks.',
      'Tap a square one step away for a 5-foot step (cyan edge). It never provokes.',
      'Like it? Tap the same square again, or press Confirm. Changed your mind? Tap somewhere else.',
      'With a keyboard: the arrow keys (or WASD) move the yellow cursor, Enter or Space acts on its square like a tap, and Esc steps back (closes More, drops the preview, or leaves a picked action).',
    ],
    keywords: ['preview', 'tap again', 'Confirm', 'keyboard', 'cursor', 'arrow keys'],
    see: ['control.confirm-setting', 'rule.aoo', 'control.map-colors'],
  }),
  control({
    id: 'control.confirm-setting',
    title: 'Confirm moves setting',
    summary: 'Turn off "Confirm moves" in Settings to act on the first tap.',
    body: [
      'With Confirm moves on (the default), every move and attack needs a second tap. That protects you from slips on a small screen.',
      'Turn it off in Settings if you would rather act on the first tap. Undo still takes back moves.',
    ],
    keywords: ['confirm moves', 'one tap', 'double tap'],
    see: ['control.preview', 'control.undo'],
  }),
  control({
    id: 'control.map-colors',
    title: 'Map colors',
    summary: 'Blue: move. Light blue: double move. Red edge: threatened. Orange flag: provokes.',
    body: [
      'Blue squares are in reach with one move action. Light blue squares need a double move, which uses your attack.',
      'A red edge marks a square a foe threatens, inside your reach (where your hero could go). Orange flags on a preview mark the squares where the move provokes an attack of opportunity.',
      'Red tokens are foes. Tap one to see the forecast.',
      'Tap a foe you cannot reach, and pink squares show where it can strike on its next turn: one move, then a melee attack. Tap it again to hide them.',
    ],
    keywords: ['colors', 'colours', 'overlay', 'highlights', 'danger', 'enemy range'],
    see: ['rule.threatened', 'action.double-move', 'rule.aoo'],
  }),
  control({
    id: 'control.avoid-aoo',
    title: 'Avoid AoO setting',
    summary: 'Makes moves route around threatened squares when it can. Off by default.',
    body: [
      'Normally a move takes the shortest path and only warns you about attacks of opportunity. You decide.',
      'With Avoid AoO on, the game picks the path that provokes the fewest attacks, even if it is longer. If no safe path exists, you still get the warning.',
      'It also covers spells: a caster next to a foe casts defensively instead of provoking (see Concentration).',
      'Find it under More in battle, or in Settings.',
    ],
    keywords: ['avoid attacks of opportunity', 'safe route', 'safe path'],
    see: ['rule.aoo', 'action.five-foot-step', 'action.withdraw'],
  }),
  control({
    id: 'control.more',
    title: 'More button',
    summary: 'The battle screen shows four buttons: More, Undo, Confirm and End turn. The rest are under More.',
    body: [
      'Most turns need only taps on the map: tap a square to move, tap a foe to attack.',
      'More opens: Weapon (and Power Attack), Full attack, Withdraw, Spell, Fire flask, Stand up, Avoid AoO and Auto turn. While you aim a spell, a flask or a withdraw, More reads Cancel.',
    ],
    keywords: ['battle buttons', 'battle menu'],
    see: ['control.preview', 'control.avoid-aoo', 'control.auto-turn'],
  }),
  control({
    id: 'control.zoom',
    title: 'Zoom',
    summary: 'Pinch or use the + and - buttons on a phone; mouse wheel on a desktop.',
    body: [
      'On a phone, pinch to zoom and drag to look around. The map zooms to your hero\'s move range at the start of each turn.',
      'On a desktop, use the mouse wheel or the + and - buttons.',
    ],
    keywords: ['pinch', 'zoom in', 'zoom out', 'camera', 'pan'],
    see: ['control.preview'],
  }),
  control({
    id: 'control.undo',
    title: 'Undo',
    summary: 'Takes back moves until a die is rolled.',
    body: [
      'Undo takes back your moves this turn, as long as no die has been rolled since. A move that provoked an attack of opportunity, or any attack, cannot be undone.',
      'Undo is a safety net for slips, not a way to re-roll bad luck.',
    ],
    keywords: ['take back', 'undo move'],
    see: ['control.preview'],
  }),
  control({
    id: 'control.auto-turn',
    title: 'Auto turn',
    summary: 'Lets the computer play the current hero\'s turn.',
    body: ['Press More, then Auto turn, and the computer plays this hero\'s turn with the same rules the foes use. Handy for a hero you do not want to micromanage.'],
    keywords: ['auto', 'AI turn', 'autoplay'],
    see: ['action.turn'],
  }),
  control({
    id: 'control.battle-speed',
    title: 'Battle speed',
    summary: 'Makes foe turns and hits play faster. Change it in Settings.',
    body: [
      'Normal (the default) plays every step, swing and pause at the usual pace.',
      'Fast plays them about three times faster. Instant plays foe turns almost at once.',
      'Damage numbers stay on screen long enough to read, and the battle log still lists every roll. Change it in Settings, even in the middle of a fight.',
    ],
    keywords: ['battle speed', 'animation speed', 'faster', 'speed up', 'skip animations'],
    see: ['control.auto-turn', 'control.ui-mode'],
  }),
  control({
    id: 'control.ui-mode',
    title: 'Simple and informative mode',
    summary: 'Simple mode shows less on screen. Informative mode shows every number and bonus.',
    body: [
      'Informative mode (the default) shows the full forecast: every bonus, the AC, the dice and the odds. It suits players who know d20 games.',
      'Simple mode shows just the chance to hit and the damage range, with fewer panels. Switch any time in Settings.',
    ],
    keywords: ['simple mode', 'informative mode', 'UI mode', 'display mode'],
    see: ['control.preview', 'control.tutorial'],
  }),
  control({
    id: 'control.saving',
    title: 'Saving the game',
    summary: 'Save from the menu into a slot. Loading a save continues the same dice.',
    body: [
      'Open the menu and choose Save to write the game to a slot on this device. Load picks it up again.',
      'Rolls come from the game\'s seed, so loading a save gives the same dice in the same order. Reloading will not change a bad roll.',
    ],
    keywords: ['save', 'load', 'save slot', 'saving'],
    see: ['control.menu'],
  }),
  control({
    id: 'control.menu',
    title: 'The menu',
    summary: 'Party, bag, Encyclopedia, settings and saves.',
    body: ['Open the menu on the field to see your party and bag, read the Encyclopedia, change settings, or save and load.'],
    keywords: ['menu', 'pause', 'settings'],
    see: ['control.codex', 'control.saving', 'control.ui-mode', 'control.pad'],
  }),
  control({
    id: 'control.pad',
    title: 'Game pad and keys',
    summary: 'D-pad walks, A talks and goes on, B goes back, Start opens the menu.',
    body: [
      'D-pad (or the arrow keys and WASD): walk. In a talk or a menu it moves the cursor between answers and buttons; the button under the cursor has a gold ring.',
      'In battle on a phone the cross and A and B sit over the map corners: the cross moves the yellow cursor, A acts on its square, B steps back. Taps on the map work as before.',
      'A (or Enter, Space, E): talk to the person in front of you, open a chest or door, go on to the next line, or pick the answer under the cursor.',
      'B (or Escape): close a talk or a window. On the field, hold B (or Shift) to walk faster.',
      'Start (or Escape, M): open the menu.',
      'Settings, Screen layout: Auto puts the pad under the map on a phone held upright, over the map on a phone on its side, and shows only a Menu button on a computer. Split (DS) keeps the map and the pad apart: the pad below the map, or beside it on a phone on its side. Over map lets the map fill the screen with the pad over it.',
    ],
    keywords: ['game pad', 'd-pad', 'A button', 'B button', 'Start', 'keys', 'keyboard', 'run', 'screen layout', 'split', 'DS'],
    see: ['control.menu'],
  }),
  control({
    id: 'control.codex',
    title: 'The Encyclopedia',
    summary: 'Every rule, action, place and person in the game, explained.',
    body: [
      'The Encyclopedia lists every rule the game uses, in plain words, with the SRD section it comes from. House rules are tagged.',
      'Monsters, people, places and spells show as "not met yet" until you meet them. Underlined words in battle and dialogue open their entry.',
    ],
    keywords: ['encyclopedia', 'codex', 'glossary', 'help'],
    see: ['rule.house-rules', 'control.tutorial'],
  }),
  control({
    id: 'control.tutorial',
    title: 'Tutorial and tips',
    summary: 'An optional guided start, and one-time tips you can turn off.',
    body: [
      'At a new game you can pick "Show me" for a short guided start or "I know d20 games" to skip it. You can skip the tutorial at any step.',
      'Tips pop up once, the first time something new happens, like your first attack of opportunity. Turn tips off in Settings.',
    ],
    keywords: ['tutorial', 'tips', 'hints', 'Show me'],
    see: ['control.codex'],
  }),
];
