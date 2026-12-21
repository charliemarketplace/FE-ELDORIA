# Acceptance checks

This doc maps each of the 35 acceptance questions (Claude Doc "FE-ELDORIA acceptance questions", 2026-12-11) to the
check that holds the game to it. On 2026-12-17 the owner said to stop asking and fix everything, so each question
takes the default answer from that doc (D-320). Where the game has moved past a question since 2026-12-11, the row
says how the default was adapted, or why it does not apply.

Status words: **Covered** (a check existed before this doc), **Added** (added with this doc), **Adapted** (the
default was changed to fit the game as built), **Not built** (the default needs a feature the game does not have),
**Owner** (needs a setting that only the owner can change), **Does not apply**.

Test files are in `proto-ts/tests/`. Commands are in [testing.md](testing.md).

## Maps and grid

| # | Default | Status | Check |
| --- | --- | --- | --- |
| 1 | C: every square has a terrain, every open square can be reached | Covered | `map.test.ts`: every square has a known terrain with sane costs; every open square reaches every other (doors opened); every fight's units start on their own passable square. |
| 2 | C: unit tests plus seeded random maps where a path never crosses a wall or goes past MOV | Added | `acceptance-rules.test.ts` "Q2": 300 seeded random maps. Every route from `reachable()` stays in budget, steps one square at a time, enters no wall or water, cuts no blocked corner, and costs the same in `walkPath()`. A second run moves Large (2 x 2) and Huge (3 x 3) creatures on 200 more maps: every square of the space stays on open ground, corners included (D-332). Hand-made grids: `rules.test.ts`, `size.test.ts`. |
| 3 | C: each level loads with no graphics and plays a round; D on preview builds | Added | `acceptance-rules.test.ts` "Q3": every fight in `FIGHTS` and every field battle in `FIELD_BATTLES` builds for a new party and plays round 1 with each creature on its own passable squares (every square of a big creature's space). In a browser: the `browser` CI jobs play the built game on every pull request. |

## Rules against the SRD

| # | Default | Status | Check |
| --- | --- | --- | --- |
| 4 | B: 3.5e SRD plus a list of house rules, each with a test | Covered | `src/rules/houseRules.ts` lists every change from the SRD. `house-rules.test.ts` has one test per rule and fails when a rule has none. |
| 5 | C: table tests for attack against AC, natural 1 and 20, threat range and confirm roll | Covered | `rules.test.ts`: attack rolls (natural 1, natural 20, equal AC, 1-damage minimum), crits with threat range and confirm. |
| 6 | C: every spell in the game has a test | Added | The game has 8 spells (`SpellId` in `src/rules/units.ts`). `acceptance-data.test.ts` "Q6" fails when a spell id is named in no test file. Spell rules: `rules.test.ts`, `class-magic.test.ts`, `spell-rest.test.ts`. |
| 7 | B: six conditions, each with tests for start, effect and end | Adapted | The game has its own set of 13 (flat-footed, prone, entangled, stuck, paralyzed, burning, held by plants, raging, fatigued, blessed, enlarged, turned, down; table in [combat.md](combat.md)). Tests: `rules.test.ts`, `class-magic.test.ts`, `mummy.test.ts`, `size.test.ts`. Shaken, stunned and blinded are not in the game. |
| 8 | C: flanking, cover, attacks of opportunity, 5-foot step | Covered | `rules.test.ts` (flanking, cover, attacks of opportunity, 5-foot step, withdraw); `tap-plan.test.ts`, `square-menu.test.ts`. Big creatures (D-332): `size.test.ts` checks the 4- and 9-square spaces, 10-foot reach and the attack of opportunity it gives, flanking across a big space, one save per spell, and moves that need the whole space. |
| 9 | C: move plus standard action, counter only from a readied action or a feat | Adapted | The game follows the 3.5e action budget with no free counter (option B): move, standard, full attack, 5-foot step, withdraw. Attacks of opportunity are the only reactions. `rules.test.ts` covers the budget. Ready and delay are not built ([combat.md](combat.md), Known gaps). |

## Determinism and test speed

| # | Default | Status | Check |
| --- | --- | --- | --- |
| 10 | D: seeded streams, no retries, and a check that fails on unseeded random calls | Added | Fights use the seeded `Rng` (`src/rules/rng.ts`). `acceptance-data.test.ts` "Q10" fails on `Math.random()`, `Date.now()`, `new Date()` or `performance.now()` in `src/rules`, `src/rpg`, `src/story`, `src/world`, `src/data` or `src/scenario.ts`. No test retries. |
| 11 | D: a stored replay per fight on every push, and bugs become replays | Added (C) | `golden.test.ts` stores one golden result per fight in `FIGHTS` (ghouls and mummy) and fails when a fight has none. Saving a replay from play is not built. |
| 12 | B: the push tests take under 30 s | Added | The `checks` job in `.github/workflows/proto-ts.yml` times `npx vitest run` and fails over 30 s. About 14 s on 2026-12-15. |
| 13 | C: slow tests on every pull request, in parallel | Covered | Win-rate runs (`*.balance.test.ts`) run on each pull request that touches rules or data, and on every push to `main`. Browser jobs run in parallel, 15 minutes at most each ([ci-and-deploy.md](ci-and-deploy.md)). |
| 14 | C: one fight with no graphics in under 1 s | Added | `acceptance-rules.test.ts` "Q14": each fight in `FIGHTS` plays to its end in under 1 s. Many-seed runs: `npx vite-node scripts/balance.ts`. |

## SRD data and content scale

| # | Default | Status | Check |
| --- | --- | --- | --- |
| 15 | C: a script exports `srd.db` to JSON and CI checks it | Does not apply | The game's SRD data is hand-written TypeScript (`src/rpg/srd.ts`, `src/data/bestiary.ts`), checked by tests. `srd.db` is in the private story repo, which public CI cannot read. |
| 16 | D: schema, cross-references and the 3.5e stat block builder | Adapted (C) | Spell, feat, class, race and item ids are TypeScript union types, so `tsc --noEmit` fails on a unit that names one that does not exist. `character.test.ts` checks derived stats. The stat block builder is in the private repo. |
| 17 | D: campaign cast plus a character builder from SRD races, classes and feats | Covered | The new-party screen builds heroes from SRD races, classes, feats and point buy (`character.test.ts`, `browser-prologue.mjs`). Campaign player character names stay out of this public repo ([WORKFLOW.md](WORKFLOW.md)). |
| 18 | B: 15 chapters, 30 units, 150 events | Does not apply | A content goal, not a test. Speed limits in questions 12 and 14 hold as content grows. |

## Story and choices

| # | Default | Status | Check |
| --- | --- | --- | --- |
| 19 | C: a standard story format such as Ink or Yarn | Adapted | The story is YAML in `proto-ts/story/` with its own checker and case runner ([story.md](story.md)). It already gives what Ink would: every reference checked, every branch testable. |
| 20 | C: every scene reachable, no dead ends | Added | `acceptance-data.test.ts` "Q20": every choice and cutscene can be reached from the market (`reachableContent`), with an exact list of exceptions for parts not built yet. The list is empty since the trial floors were built (D-325). Quest dead ends: `questDeadEnds` in `owl-egg.test.ts` and `story-build.test.ts`. |
| 21 | C: every flag read is set, every flag set is read, one list of names | Covered | `validate()` in `story.test.ts`: unknown flags, wrong values, flags nothing uses, flags tested but never changed. Flags are declared once in `story/flags.yaml` and `world/flags.yaml`. |
| 22 | C: side quests change later chapters, with a test per effect | Covered | Cases in `story/tests/*.yaml` (`choice-effects.yaml`, `owl-egg.yaml`); `owl-egg.test.ts`. |
| 23 | C: AI critic notes and a lore check | Does not apply | Writing review is a review step, not a test. The lore is in the private story repo, which CI cannot read. Story text changes wait for the owner's yes ([WORKFLOW.md](WORKFLOW.md)). |

## Environment and enemy AI

| # | Default | Status | Check |
| --- | --- | --- | --- |
| 24 | D: terrain, cover, high ground, objects that change, spells that change terrain | Covered | `rules.test.ts` and `map.test.ts`: cover, high ground, doors, breakable palisade, fire that spreads and burns carpet and straw, Grease and Entangle fields. `third-level.test.ts`: Fireball sets undergrowth on fire (D-338). |
| 25 | D: at least two win paths per map, proved by a bot | Not built | Every fight is won by defeating all foes (`Battle.outcome`). Quests have other paths: the owl egg by lure or fight (`owl-egg.test.ts`), the market dispute by witness or duel (`choice-effects.yaml`). |
| 26 | C: scenario tests, no illegal moves over many seeds, enemy turn under 2 s | Added | `ai.balance.test.ts`: 40 seeds of every fight and field battle play to the end with each creature on its own passable squares (every square of a big creature's space) at every turn and no turn over 2 s. Scenario tests: `class-magic.test.ts`, `mummy.test.ts`, `danger.test.ts`. |

## Save, browser and phone

| # | Default | Status | Check |
| --- | --- | --- | --- |
| 27 | D: save any time, and old saves still load | Added | Autosave and slots: `save.test.ts`, `duel-save.test.ts`. `acceptance-data.test.ts` "Q27" keeps one stored save for each version in `tests/fixtures/save-files/` and loads each as the current version. It fails when `SAVE_VERSION` goes up with no new stored save. |
| 28 | D: pick the engine after both prototypes pass the same tests | Does not apply | Decided: the TypeScript and Phaser game in `proto-ts/` is the game at `/`. The Python game stays at `/classic/`. |
| 29 | B: first load under 15 MB | Added | `scripts/size-budget.mjs` fails when `dist/` is over 15 MB. It runs in the `checks` job and in the Cloudflare build (`tools/build-site.mjs`). |
| 30 | C: frame rate measured by a browser test on each preview | Does not apply | CI's Chromium draws with a software GPU, so its frame rate says nothing about a phone. |
| 31 | D: pad and touch controls, phone and desktop layouts | Covered | `browser-walk.mjs` plays by real touch and keys on a phone and a desktop size; `browser-pad-only.mjs` plays by pad buttons only; `layout.test.ts`, `pad-nav.test.ts`. |

## Deploy and review

| # | Default | Status | Check |
| --- | --- | --- | --- |
| 32 | D: tests pass before a deploy, `main` takes pull requests only | Added (B), Owner | `tools/build-site.mjs` runs the unit tests and the size limit before it builds, so a failure stops the Cloudflare deploy. `SKIP_SITE_TESTS=1` skips the tests for an emergency deploy. Branch protection on `main` is a GitHub setting only the owner can change. |
| 33 | C: preview per pull request, browser test with screenshots | Covered | Cloudflare builds each pull request branch (`Workers Builds: eldoria`). Browser jobs upload screenshots as artifacts. The owner asked for no pictures in pull requests (2026-12-12). |
| 34 | D: separate builder, reviewer, rules and QA agents | Does not apply | A way of working, not a test. See [WORKFLOW.md](WORKFLOW.md). |
| 35 | B: agents merge rules, data and tests; the owner merges story and engine | Adapted | The owner, 2026-12-17: "merge everything". Threads merge their own pull requests once every check passes. |

## How to add an acceptance check

1. Put the test in the area's test file, or in `acceptance-rules.test.ts` (fights and grid) or
   `acceptance-data.test.ts` (source, story data, saves), in a `describe` that starts with the question number.
2. Update the row above in the same pull request.
