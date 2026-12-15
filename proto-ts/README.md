# FE-ELDORIA: the TypeScript game

This folder is the game that the live site serves at `/`. It is a tactics RPG with D&D 3.5e d20 fights,
built with TypeScript, Phaser 3 and Vite. It started as a one-map prototype (Gravewatch Ford, seven
level-3 Haterades, two fights) and now has a story layer: a party creator, a field map, townsfolk,
quests, cutscenes, shops, camp talks, a journal, an encyclopedia and saves.

For setup, the pull request checks and the code conventions, see the [README](../README.md) and
[CONTRIBUTING.md](../CONTRIBUTING.md) at the top of the repo.

## Run it

```
cd proto-ts
npm ci
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build      # type check, then a static site in dist/
```

Add `?seed=123` for a fixed run seed. `?mode=battle` opens the plain prototype battle;
add `&fight=mummy` for the second fight, in the crypt.

## Battle maps

`src/data/maps.ts` holds the field battle maps, one character per square (legend in `src/rules/terrain.ts`):

- Gravewatch Ford: the river, the bridge and the walled graveyard. The ghoul fight.
- Gravewatch Crypt: the crypt under the graveyard. The mummy waits on a raised dais at the north end. A stone screen with a two-square arch crosses the nave, so a hero in the arch's lane meets the mummy's despair and a hero behind the screen does not. Stone coffins and the dais give higher ground. Dry straw and the carpet up the nave burn.
- Ford Shallows: the ford below the bridge, for the training fight. The road crosses the river on one row of firm ground, with shallow water (difficult terrain) on each side; deep water above and below.

`node scripts/browser-maps.mjs <url> <outdir>` takes screenshots of each map on phone portrait, phone landscape and desktop screens.

## New game

1. Title, then New game. Three choices: the quick-start squad (Puncho, Frieren, Fern and Clerico, ready at level 3: one tap to the market), make your own party (the Haterades are your rivals in both) or play as the premade Haterades (four of the seven, picked at random, D-264).
2. Your own party: pick 4 of the 12 pixel figures and type a name for each. The figure sets the race. "Pick for me" fills the empty heroes.
3. Training at the ford: you command 4 Haterades against 3 fire beetles, with or without hints. You can skip it.
4. Each hero picks a class (any of 9), then levels up from 1 to 3 with a feat pick at each new feat. Then your party sets out from the market.

A reload during these steps goes back to the same step. Decisions D-240 to D-242 and D-282 in `docs/decisions.md`.

## Tutorial Arena

Walk to the Tutorial Arena gate in Eldoria Market (three squares east of where a new game starts, a stone gate with a
red banner) and press A, or open the Menu and pick Arena. It is an open 12 x 10 practice map. Fight waves of creatures; each wave beaten gives every hero 100 XP. Each run picks its waves at random from 17
creatures, CR 1/4 (kobold) to CR 5 (mummy), within a CR budget that grows each wave and scales with party size and
difficulty. The break window names the next wave and each creature's CR before the fight.
Between waves, open Party (potions, gear, level up), buy from the Arena Smith (weapons, armor, shields) and the Arena
Alchemist (potions, fire flasks, scrolls), or leave. Hit points carry over from wave to wave, and a lost wave ends the run
with the XP already won kept. Code: `src/rpg/tutorialArena.ts`, `src/ui/arenaView.ts`. Stat blocks: `src/data/bestiary.ts`. Decisions D-281, D-285 and D-290.

## How to play

- Each turn follows D&D 3.5e: a move action and a standard action, or a full-round action. The HUD shows what is left.
- Every step below works with the pad or the keyboard alone (D-289): A on a square is the same as a tap on it. See [docs/ui-and-controls.md](../docs/ui-and-controls.md).
- Tap a blue square to preview the move: the path, the squares that provoke (red) and the foes that get an attack of opportunity. Tap it again or press A to go. A white dot marks a square one move reaches; a pale ring marks a double move (it uses the attack) (D-263, second set).
- A red edge marks a square a foe threatens. Moves take the shortest route and only warn. Turn on "Avoid AoO" to route around threats where a route exists.
- 5-ft step: one square, never provokes, and still allows a full attack. Withdraw: double move, the start square does not provoke.
- Tap a red foe for the forecast, then tap again or press A. Full attack is on when it gives more attacks.
- Spell: Tamsin casts Grease, Ilsabet casts Magic Missile and Web. Fire flask: Pell throws alchemist's fire.
- Tap a closed door next to you to open it: the ferryman's shed west of the river, or the graveyard gate. Tap the palisade next to you to smash it.
- Undo takes back any command made this turn. It replays the fight from its seed, so the dice come out the same. Auto turn lets the AI play the current Haterade.
- Zoom: pinch or drag on a phone, mouse wheel or the + and - buttons on a desktop. On a phone the map zooms to the move range at the start of each turn. A phone held sideways gets the map on the left and the controls on the right.
- Warnings about attacks of opportunity show right under the action title, and the pad line reads "Move (provokes)" (D-284).
- When a fight ends, the End turn button becomes "Next fight" (after a won ghoul fight) or "Play again" (a new seed).
- The mummy: weapons lose 5 damage a hit to its DR 5/-, but Magic Missile does not. Fire does half again as much damage, so Pell's flasks count. Each Haterade who sees it makes one Will save (DC 16) or is paralyzed with fear for 1d4 rounds. It stays on its dais until someone comes within 4 squares or hurts it.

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
| Attacks of opportunity: leaving a threatened square, ranged attacks, casting, standing up; one a round, more with Combat Reflexes | Combat: attacks of opportunity |
| Concentration DC 10 + damage + spell level when hit while casting | Concentration skill |
| Cover (corner method), soft cover from creatures | Combat: cover |
| Prone, entangled, helpless; doors; smashing objects (hardness) | Conditions, breaking objects |
| Grease, Web, Magic Missile, alchemist's fire | Spells, special items |
| Damage reduction x/- (weapons only; can stop all damage), vulnerability to fire (+50%) | Special abilities |
| Mummy despair: Will DC 16 on sight or paralyzed 1d4 rounds, once per mummy | Mummy |

Stats: `src/data/haterades-l3.json` comes from `roll20/npcs/build.py` in dnd-eldoria-story (branch claude/keen-davinci-ty3lim, batch `haterades_l3.py`). Ghoul, giant fire beetle and mummy stats come from that repo's `npcs/enemies/` files. Mummy rot is left out: its incubation is 1 minute, longer than a fight.

## Tests

Unit tests are in `tests/*.test.ts`, one file for each area (rules, map, layout, save, story, shop and so on).
Some that guard the rules core:

- `tests/rules.test.ts`: dice, movement costs, line of sight, crits, sneak attack, concealment, paralysis, range.
- `tests/house-rules.test.ts`: one test for each house rule in `src/rules/houseRules.ts`.
- `tests/mummy.test.ts`: DR, fire vulnerability, despair (and a wall blocking it), the mummy's guard AI, the AI's flask throw and the fight order.
- `tests/golden.test.ts`: seed 20261211 plays a full AI-vs-AI fight and must end in the recorded state hash.
- `tests/codex-clips.test.ts`: each Encyclopedia fight clip (`src/data/codex/clips.ts`) still shows what its caption explains. After a rule change, `npx vite-node scripts/clip-seeds.ts write` finds new seeds for the clips that fail.
- `tests/story.test.ts` (`npm run story:check`): every story reference resolves, and the given/when/then cases in `story/tests/` pass.

Win-rate runs over many seeded fights are in `tests/*.balance.test.ts`. `npm test` leaves them out; `npm run test:balance` runs them.

`npx vite-node scripts/simulate.ts [seed] [ghouls|mummy]` prints a full fight log. `npx vite-node scripts/balance.ts [seeds]` prints win counts and Haterades down for each fight.

## Screenshots

`npm run build && npm run screenshots` writes desktop and phone screenshots of the move range, a move preview with its warnings, an attack forecast and an attack result to `screenshots/`.
