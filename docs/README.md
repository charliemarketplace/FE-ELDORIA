# FE-ELDORIA docs

Reference docs for the TypeScript game in `proto-ts/`. Each system doc says what the system does, which files hold
it, how it works, the shape of its data with a real example, how to add a new piece step by step, how it is tested,
and its known gaps. Read the doc for a system before you change it, and update the doc in the same pull request.

All docs were checked against `main` at commit 02b854f on 2026-12-15.

## Start here

| Doc | Read it when |
| --- | --- |
| [WORKFLOW.md](WORKFLOW.md) | You start any task: which session and environment does which job, where records live, how to hand off, branch and merge rules. |
| [../README.md](../README.md) | You need to run the game or the checks on your computer. |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | You write code or tests: conventions and the checks on a pull request. |
| [decisions.md](decisions.md) | You want the reason for a choice. Every doc cites decision IDs (D-nnn) from it. |

## Game systems

| Doc | Covers |
| --- | --- |
| [combat.md](combat.md) | The d20 rules core: initiative and turns, actions, full attack, 5-ft step, withdraw, attacks of opportunity, flanking, sneak attack, crits, cover, concealment, conditions, doors, flasks, house rules, AI, forecasts, undo and seeded replay. |
| [spells.md](spells.md) | Battle spells (Grease, Magic Missile, Melf's Acid Arrow, Fireball and the rest), reserve feats, how a spell resolves, uses between rests, Concentration, and the spell picker and spellbook. How to add a spell. |
| [feats.md](feats.md) | The feat table, picks per level, prerequisites, battle effects of each feat, respec. How to add a feat. |
| [classes-and-party.md](classes-and-party.md) | Races, classes, ability scores, levels and XP, the new-party screen and opening, the Haterades, items, shops, equip, rest and respec. How to add a class, race or item. |
| [enemies.md](enemies.md) | Stat blocks, the bestiary, CR and the CR budget, Tutorial Arena waves, field and story fights, special monster rules. How to add an enemy. |
| [battle-maps.md](battle-maps.md) | The grid, terrains, map data, start squares, tile picking and the painted layer. Open PR 91 (Gravewatch Crypt and Ford Shallows). How to add a map or a terrain. |
| [field-map.md](field-map.md) | The overworld: world YAML, walking, objects, NPCs, exits and gates, camera, the world map screen, the world checker. How to add a field map, NPC or object. |
| [cutscenes-and-dialogue.md](cutscenes-and-dialogue.md) | Cutscene panels and staged cutscenes, dialogue files and portraits, camp talks. How to add each. |
| [story.md](story.md) | The story engine: flags, conditions, effects, choices, quests and the journal, battle story events, the end of the build. How to add a flag, choice, quest or story test case. |
| [encyclopedia.md](encyclopedia.md) | In-game Encyclopedia entries, unlocks, and the animated fight clips. How to add an entry or a clip. |
| [art-pipeline.md](art-pipeline.md) | Sprites, portraits, tiles, painted maps, code-drawn fallbacks, and Muse. How to add a sprite or tile, or repaint a map. |
| [ui-and-controls.md](ui-and-controls.md) | HTML over Phaser, the pad (pad-only play, two-tap End turn, hold B), keyboard, layouts, menus, settings, test ids and test hooks. |
| [saves.md](saves.md) | The save format, slots, autosave, repair on load, import and export. How to add a saved field. |

## Quality and delivery

| Doc | Covers |
| --- | --- |
| [testing.md](testing.md) | Unit, balance, golden, story and clip tests, browser scripts, simulation tools, where each check can run. |
| [acceptance.md](acceptance.md) | The 35 acceptance questions, the answer each takes, and the check that holds the game to it. |
| [ci-and-deploy.md](ci-and-deploy.md) | GitHub workflows, path filters, browser jobs, Cloudflare deploy, reading CI with `gh api`. |

## Other docs in the repo

- [`proto-ts/README.md`](../proto-ts/README.md): the game in short, how to play, the rules table.
- [`proto-ts/story/README.md`](../proto-ts/story/README.md): how to write story YAML.
- [`proto-ts/public/sprites/README.md`](../proto-ts/public/sprites/README.md): the sprite file format.
- [`proto-ts/art-src/tiles/README.md`](../proto-ts/art-src/tiles/README.md): the tile pipeline.
- The classic Python game has its own docs: `CONTENT_GUIDE.md`, `AUTHORING_CASE_STUDY.md`, `BACKLOG_AUDIT.md`,
  `TODO.md`, `cloudflare_review.md` and the skills in `.claude/skills/` (Lex Talionis recipes, not for `proto-ts/`).
