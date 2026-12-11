# FE-ELDORIA: TypeScript + Phaser prototype

One map (Gravewatch Ford), seven level-3 Haterades from the Eldoria D&D campaign, and a D&D 3.5e d20 fight against ghouls and giant fire beetles. It runs in a desktop or phone browser with mouse or touch.

This folder is separate from the Python game. Nothing here changes the live build.

## Run it

```
cd proto-ts
npm install
npm run dev        # http://localhost:5173, add ?seed=123 for another fight
npm test           # rules tests, under 1 second
npm run build      # static site in dist/
```

## How to play

- Each turn follows D&D 3.5e: a move action and a standard action, or a full-round action. The HUD shows what is left.
- Tap a blue square to preview the move: the path, the squares that provoke (orange flags) and the foes that get an attack of opportunity. Tap it again or press Confirm to go. Light blue squares are a double move (it uses the attack).
- A red edge marks a square a foe threatens. Moves take the shortest route and only warn. Turn on "Avoid AoO" to route around threats where a route exists.
- 5-ft step: one square, never provokes, and still allows a full attack. Withdraw: double move, the start square does not provoke.
- Tap a red foe for the forecast, then tap again or press Confirm. Full attack is on when it gives more attacks.
- Spell: Tamsin casts Grease, Ilsabet casts Magic Missile and Web. Fire flask: Pell throws alchemist's fire.
- Tap a closed door next to you to open it: the ferryman's shed west of the river, or the graveyard gate. Tap the palisade next to you to smash it.
- Undo takes back moves until a die is rolled. Auto turn lets the AI play the current Haterade.
- Zoom: pinch or drag on a phone, mouse wheel or the + and - buttons on a desktop. On a phone the map zooms to the move range at the start of each turn. A phone held sideways gets the map on the left and the controls on the right.
- Warnings about attacks of opportunity show right under the action title, and Confirm reads "Confirm: provokes".

## Rules in the core (src/rules, no rendering)

| Rule | SRD source |
|---|---|
| d20 + attack bonus vs AC, natural 1 misses, natural 20 hits | Combat: attack roll |
| Threat range, confirmation roll, damage multiplier | Combat: critical hits |
| Undead immune to critical hits and sneak attack | Undead type, Rogue |
| Flanking +2, sneak attack when flanking or vs helpless | Combat modifiers, Rogue |
| Range increments -2 each, firing into melee -4 (Precise Shot removes) | Combat, feats |
| Point Blank Shot +1/+1 within 30 ft. | Feats |
| Diagonals 1-2-1-2, difficult terrain x2 (diagonal 3), no corner cutting | Movement |
| Undergrowth 20% concealment, +1 melee from higher ground | Terrain, combat modifiers |
| Ghoul paralysis: Fort DC 12 or paralyzed 1d4+1 rounds, helpless AC | Ghoul |
| Initiative d20 + modifier, flat-footed until the first turn | Combat: initiative |
| Move + standard, double move, full attack, 5-ft step, withdraw | Combat: actions in combat |
| Attacks of opportunity: leaving a threatened square, ranged attacks, casting, standing up; one a round | Combat: attacks of opportunity |
| Concentration DC 10 + damage + spell level when hit while casting | Concentration skill |
| Cover (corner method), soft cover from creatures | Combat: cover |
| Prone, entangled, helpless; doors; smashing objects (hardness) | Conditions, breaking objects |
| Grease, Web, Magic Missile, alchemist's fire | Spells, special items |

Stats: `src/data/haterades-l3.json` comes from `roll20/npcs/build.py` in dnd-eldoria-story (branch claude/keen-davinci-ty3lim, batch `haterades_l3.py`). Ghoul and giant fire beetle stats come from that repo's `npcs/enemies/` files.

## Tests

- `tests/map.test.ts`: every square has a known terrain, every unit starts on its own passable square, the bridge is the only crossing.
- `tests/rules.test.ts`: dice, movement costs, line of sight, crits, sneak attack, concealment, paralysis, range.
- `tests/layout.test.ts`: desktop, portrait and landscape layouts; squares at least 44 px on a phone at the start of a turn.
- `tests/house-rules.test.ts`: one test for each house rule in `src/rules/houseRules.ts`.
- `tests/golden.test.ts`: seed 20261211 plays a full AI-vs-AI fight and must end in the recorded state hash.

`npx vite-node scripts/simulate.ts [seed]` prints a full fight log and win counts over 500 seeds.

## Screenshots

`npm run build && npm run screenshots` writes desktop and phone screenshots of the move range, a move preview with its warnings, an attack forecast and an attack result to `screenshots/`.
