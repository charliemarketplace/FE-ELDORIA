# FE-ELDORIA: TypeScript + Phaser prototype

One map (Gravewatch Ford), five level-3 Haterades from the Eldoria D&D campaign, and a D&D 3.5e d20 fight against ghouls and giant fire beetles. It runs in a desktop or phone browser with mouse or touch.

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

- The current Haterade has a yellow frame. Blue squares: where it can move. Red squares: foes it can hit now.
- Tap a blue square to move. Tap a red foe to see the forecast (hit chance, damage, every modifier). Tap it again or press Attack.
- A unit that does not move makes a full attack: Wren fires two arrows (Rapid Shot), a ghoul bites and claws twice.
- Weapon switches between melee and ranged. Auto turn lets the AI play the current Haterade.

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
| Initiative d20 + modifier | Combat: initiative |

Stats: `src/data/haterades-l3.json` comes from `roll20/npcs/build.py` in dnd-eldoria-story (branch claude/keen-davinci-ty3lim, batch `haterades_l3.py`). Ghoul and giant fire beetle stats come from that repo's `npcs/enemies/` files.

## Tests

- `tests/map.test.ts`: every square has a known terrain, every unit starts on its own passable square, the bridge is the only crossing.
- `tests/rules.test.ts`: dice, movement costs, line of sight, crits, sneak attack, concealment, paralysis, range.
- `tests/golden.test.ts`: seed 20261211 plays a full AI-vs-AI fight and must end in the recorded state hash.

`npx vite-node scripts/simulate.ts [seed]` prints a full fight log and win counts over 500 seeds.

## Screenshots

`npm run build && npm run screenshots` writes desktop and phone screenshots of the map, a move range, an attack forecast and an attack result to `screenshots/`.
