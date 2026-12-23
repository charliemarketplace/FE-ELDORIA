# Testing

The game has four kinds of checks. Unit tests (Vitest) check the rules, the game state, the story data and the
pure parts of the UI. Win-rate runs play many seeded fights and check balance bands. Browser scripts
(Playwright) play the built game in headless Chromium by real input or by test hooks. A type check covers
`src/` and `tests/`. This doc says what each kind covers, how to run it, where each kind can run, and how to add
a new check.

The [README](../README.md) lists the commands. [CONTRIBUTING.md](../CONTRIBUTING.md) gives the test conventions
and which checks run on a pull request. This doc builds on both.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/tests/](../proto-ts/tests/) | Unit tests, `<area>.test.ts`, one file per area. |
| [../proto-ts/tests/helpers.ts](../proto-ts/tests/helpers.ts) | Shared helpers: `hero()`, the Haterades (`brannoc`, `gorza`, `pell`, `wren`, `tamsin`, `ilsabet`), `ghoul`, `beetle`, `beetle2`, `OPEN`, `rigged()`, `turnOf()`, `at()`, `aooLines()`. |
| [../proto-ts/tests/raw.d.ts](../proto-ts/tests/raw.d.ts), [../proto-ts/tests/node-fs.d.ts](../proto-ts/tests/node-fs.d.ts) | Types for `?raw` imports and for the two `node:fs` calls tests use. The project has no Node type package. |
| `proto-ts/tests/*.balance.test.ts` | Win-rate runs: `battles`, `duel`, `golden`, `mummy`, `owl-egg`. |
| [../proto-ts/tests/golden.test.ts](../proto-ts/tests/golden.test.ts) | The golden replays: seed 20261211 of each fight in `FIGHTS` to a recorded outcome, round count and state hash. |
| `proto-ts/tests/acceptance-rules.test.ts`, `acceptance-data.test.ts`, `ai.balance.test.ts` | Acceptance checks, one `describe` per question in [acceptance.md](acceptance.md). |
| `proto-ts/tests/fixtures/save-files/` | One stored save for each save version (acceptance question 27). |
| [../proto-ts/scripts/size-budget.mjs](../proto-ts/scripts/size-budget.mjs) | Fails when `dist/` is over 15 MB. |
| [../proto-ts/tests/story.test.ts](../proto-ts/tests/story.test.ts) | Story data checker and the given/when/then cases in `story/tests/*.yaml`. |
| [../proto-ts/tests/story-queue.test.ts](../proto-ts/tests/story-queue.test.ts), [story-queue-data.test.ts](../proto-ts/tests/story-queue-data.test.ts) | Queued cutscenes and choices, in-battle story events, the choices-made list. The first file builds a small story in code and needs no YAML; the second runs the same paths on the real story. |
| [../proto-ts/story/tests/](../proto-ts/story/tests/) | Story cases: `build-fixes.yaml`, `choice-effects.yaml`, `main-quest.yaml`, `owl-egg.yaml`. |
| [../proto-ts/tests/world.test.ts](../proto-ts/tests/world.test.ts) | Field data checker (`validateWorld()`) and field rules. |
| [../proto-ts/tests/house-rules.test.ts](../proto-ts/tests/house-rules.test.ts) | One test per house rule in `src/rules/houseRules.ts`. |
| [../proto-ts/tests/codex-clips.test.ts](../proto-ts/tests/codex-clips.test.ts) | Each Encyclopedia fight clip still shows what its caption says. |
| [../proto-ts/vite.config.ts](../proto-ts/vite.config.ts) | The Vitest `test` block: which files the default run and the `BALANCE` run take. |
| [../proto-ts/package.json](../proto-ts/package.json) | Scripts `test`, `test:balance`, `story:check`, `typecheck`, `build`, `screenshots`. |
| `proto-ts/scripts/browser-*.mjs` | Browser scripts (Playwright). |
| [../proto-ts/scripts/browser-ci.mjs](../proto-ts/scripts/browser-ci.mjs) | `prepareContext()`: stores the `BATTLE_SPEED` setting before each page load. |
| [../proto-ts/scripts/simulate.ts](../proto-ts/scripts/simulate.ts) | Prints one seeded auto-battle log of the prototype fight. |
| [../proto-ts/scripts/balance.ts](../proto-ts/scripts/balance.ts) | Prints win counts and heroes down for each prototype fight over many seeds. |
| [../proto-ts/scripts/clip-seeds.ts](../proto-ts/scripts/clip-seeds.ts) | Finds new seeds for Encyclopedia clips that fail, and writes them with `write`. |
| [../proto-ts/scripts/screenshots.mjs](../proto-ts/scripts/screenshots.mjs), [../proto-ts/scripts/tile-shots.mjs](../proto-ts/scripts/tile-shots.mjs) | Screenshot tools. Not checks. |
| [../.github/workflows/proto-ts.yml](../.github/workflows/proto-ts.yml) | CI that runs all of the above. See [ci-and-deploy.md](ci-and-deploy.md). |

## How it works

### Commands

Run these in `proto-ts/`.

| Command | What runs |
| --- | --- |
| `npx tsc --noEmit` (or `npm run typecheck`) | Type check of `src/` and `tests/` (`tsconfig.json` `include`). |
| `npm test` | `vitest run`: every `tests/**/*.test.ts` except `tests/**/*.balance.test.ts`. |
| `npx vitest run tests/<area>.test.ts` | One file. Add `-t "<test name>"` for one test. |
| `npm run test:balance` | `BALANCE=1 vitest run`: only `tests/**/*.balance.test.ts`. |
| `npm run story:check` | `vitest run tests/story.test.ts`: the story checker and the story cases. |
| `npm run build` | Type check, then `vite build` into `dist/`. Browser scripts need this build. |

The switch between the default run and the balance run is the `test` block in `vite.config.ts`. It reads
`process.env.BALANCE` (D-244).

### Unit tests

- Tests run in Node, with no DOM. Code that a test needs lives in modules with no Phaser and no DOM, for
  example `src/rules/`, `src/rpg/`, `src/game/layout.ts`, `src/game/battleUx.ts`, `src/game/squareMenu.ts`,
  `src/ui/padNav.ts`. CONTRIBUTING.md states the rule for `src/rules/` and `src/rpg/`.
- Fights in tests are seeded. `rigged(rows, setup, d20s, d100s)` in helpers.ts builds a `Battle` on a small text
  map, makes it the first creature's turn, clears flat-footed, and makes `rng.d20` and `rng.d100` return the
  given rolls in order (then 10 and 100). `turnOf(b, id)` ends turns until it is that creature's turn.
- A test may read a source file as text with a `?raw` import. `tests/house-rules.test.ts` reads itself this way
  and fails if a rule in `HOUSE_RULES` has no test whose name starts with the rule id.

### Golden test

`tests/golden.test.ts` plays each fight in `FIGHTS` (seed `DEFAULT_SEED` = 20261211 in `src/scenario.ts`) with
`autoBattle()` and compares `{ outcome, rounds, hash(b.snapshot()) }` with its row in `GOLDEN`. Today the ghouls are
`{ outcome: 'haterades', rounds: 4, hash: '46555e06' }` and the mummy `{ outcome: 'haterades', rounds: 8, hash: 'a7e11e7e' }`.
A new fight needs a row: the test fails when one is missing. A rule change that moves a roll changes the hash. If the
change is on purpose, run `npx vite-node scripts/simulate.ts`, read the log, update `GOLDEN` in the same pull
request and say why.

### Win-rate runs

The five `*.balance.test.ts` files play many seeded auto-battles and check win bands (mummy fights, field battle
seeds, the market duel, the owl roost, and a 15-fight check that no two creatures share a square). They guard
balance, not code paths, so they stay out of `npm test` (D-244). CI runs them only when rules, data, battle,
arena, character, SRD or item code changes, and on every push to `main`. When one fails, use the scripts:

```sh
npx vite-node scripts/simulate.ts [seed] [ghouls|mummy]   # one full fight log and its state hash
npx vite-node scripts/balance.ts [seeds]                  # win counts per prototype fight (default 300 seeds)
```

`vite-node` comes with Vitest. It is not a direct dependency in `package.json`.

### Story checks

`tests/story.test.ts` builds the story from `story/**/*.yaml`, runs `validate()` with the field flags from
`world/flags.yaml`, then runs each case in `story/tests/*.yaml` with `runCase()` (src/story/cases.ts). A case has
`name`, optional `given` (flags, quests, party, skills, rolls), `when` (steps: `choose`, `event`, `quest`) and
`then` (flags, quests, offered, not_offered, options, cutscenes, offers, battles, map_actions, error). The comment
at the top of `story/tests/choice-effects.yaml` explains each key. Field data (`world/**/*.yaml`) is checked by
`validateWorld()` in `tests/world.test.ts`, which `npm test` runs and `npm run story:check` does not.

### Codex clip tests

`tests/codex-clips.test.ts` plays each clip in `src/data/codex/clips.ts` with `playClip()` and checks
`spec.shows(...)`. It also checks that each clip's pages exist and that no page has two clips. A rule change can
make a clip show something else. Fix it with:

```sh
npx vite-node scripts/clip-seeds.ts         # list failing clips and the first seed that works
npx vite-node scripts/clip-seeds.ts write   # write those seeds into clips.ts
```

### House-rule tests

Every change away from the 3.5e SRD is a `HouseRule` in `src/rules/houseRules.ts` with an id such as `HR-DOWN`.
Each has one test in `tests/house-rules.test.ts` named `'<id>: ...'`. The last test in that file fails when a rule
has no test.

### Browser scripts

Each script opens the built game in headless Chromium with Playwright, plays a path, takes screenshots into an
output folder, and exits with code 1 on any failed step or page error (D-167).

| Script | Arguments | What it plays |
| --- | --- | --- |
| `browser-smoke.mjs` | `<url> <out>` | Phone and desktop: title, new game, field, talk, battle and back, one attack by pad. |
| `browser-prologue.mjs` | `<url> <out>` | The new-game opening: figures, training, reload, classes, level up. |
| `browser-default-squad.mjs` | `<url> <out>` | The quick-start squad (D-282) through a fight and a level up. |
| `browser-spellbook.mjs` | `<url> <out>` | The spell picker (D-286, D-289). |
| `browser-duel-reload.mjs` | `<out> [url]` | Market bet, reload mid-fight, Continue, undo, win (D-273). |
| `browser-bet-loss.mjs` | `<out> [url]` | Market bet, lost (D-283). |
| `browser-cutscene.mjs` | `<url> <out>` | Cutscenes with the pad at 390 x 844 (D-287). |
| `browser-pad-only.mjs` | `<url> <out>` | The whole game by pad buttons only (D-289). |
| `browser-story-end.mjs` | `<url> <out>` | Forge search, gate, ford, crypt scene, end screen. |
| `browser-owl-camp.mjs` | `<url> <out>` | Owl egg quest (lure on phone, fight on desktop) and the menu with no Camp tile (D-209, D-350). |
| `browser-arena.mjs` | `<url> <out>` | Tutorial Arena on a phone: shops, two waves, leave, the gate. |
| `browser-hero-panel.mjs` | `<url> <out>` | The battle info panel is in full view in an Arena fight on five screens and a story fight at 390 x 844; the old 100vh canvas box is shown to fail (D-321). |
| `browser-walk.mjs` | `<url> <out>` | The main route by real touch and keyboard input only (D-169 to D-177). |

`browser-duel-reload.mjs` and `browser-bet-loss.mjs` take the output folder first. All the others take the URL
first.

Environment variables:

| Variable | Read by | Effect |
| --- | --- | --- |
| `CHROMIUM_PATH` | every browser script, `screenshots.mjs`, `tile-shots.mjs` | Launch this Chromium binary instead of Playwright's own. |
| `CHROMIUM_ARGS` | every `browser-*.mjs` | Launch flags with `CHROMIUM_PATH`. The default is `--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell`. |
| `BATTLE_SPEED` | `browser-ci.mjs` `prepareContext()` | Writes `battleSpeed` into the `fe-eldoria:settings` local storage key before each page load. `instant` skips fight animations (D-249). |
| `PRINT_SHOTS` | `browser-hero-panel.mjs` | Also print each screenshot to the job log as JPEG base64 lines (`SHOT <name> <i>/<n> <data>`). A job log downloads where the artifact zip does not (D-321). |
| `WALK_ONLY` | `browser-walk.mjs` | `phone` or `desktop`: run one size only. |
| `WALK_SEED` | `browser-walk.mjs` | Run seed. Default 11, which wins both fights on both sizes (D-172). |
| `WALK_LIMIT_S` | `browser-walk.mjs` | Watchdog in seconds. Default 480. |

Run one on your computer (from the README):

```sh
npm run build
npx playwright install chromium     # once
npx vite preview --port 4173 &
node scripts/browser-smoke.mjs http://localhost:4173/ shots
BATTLE_SPEED=instant node scripts/browser-pad-only.mjs http://localhost:4173/ shots/pad
```

Scripts use `window.__eldoria`, `window.__proto` and `window.__world` (D-017) to set up a scene or read state.
`browser-walk.mjs` only reads them and plays by real input. See [ui-and-controls.md](ui-and-controls.md) for
the hooks and the test ids.

### Where each kind of check can run

| Place | Packages | Browser | What runs there |
| --- | --- | --- | --- |
| GitHub Actions CI | `npm ci` with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`. Browser jobs then run `npx playwright install --with-deps chromium`. | Playwright's Chromium. | Everything. This is the normal place for the browser scripts. |
| Your own computer | `npm ci` | `npx playwright install chromium` | Everything. |
| A Claude Code cloud session on this project | `npm ci` of the project packages needed the owner's yes. In the first sessions the packages went into a folder outside the repo, linked in as `node_modules`, so the lockfile stayed unchanged (D-006). | Playwright's own browser download was blocked. Headless Chromium from the npm package `@sparticuz/chromium` worked when the owner allowed it (D-008), through `CHROMIUM_PATH` (D-008 names `/tmp/chromium`). With `CHROMIUM_PATH` set, the scripts pass the `CHROMIUM_ARGS` default flags. Without that yes, no browser runs in the session. | Type check and unit tests after the install. Browser scripts only with the Chromium above. Otherwise push and let CI run them. |

When a browser job fails in CI, read its log, then download its screenshots. Each browser job uploads the
folder `proto-ts/shots` as the artifact `proto-ts-screenshots-<slug>`. The slugs are `smoke`, `story-end`,
`owl-camp`, `arena`, `walk-phone` and `walk-desktop`. [ci-and-deploy.md](ci-and-deploy.md) shows the `gh api`
commands.

### Mutation testing history

No mutation tool is in the repo. Sessions ran planted-bug checks by hand and logged the result:

| Decision | What the run found | What changed |
| --- | --- | --- |
| D-156 | Some rules (equal AC hits, 1-damage minimum, grease save equal to DC) were caught only by the golden hash. | Rigged tests for each in `tests/rules.test.ts`. |
| D-178 | PR 41 check: the only surviving mutation dropped the spell level from the Concentration DC. | A test at spell level 0 and 4. |
| D-230 | A review planted 13 feat bugs. The tests caught 7. | One sharp test per feat that had none. |
| D-243 | Planted-bug run on `main`: 633 one-token changes, 352 caught plus 1 timeout. | Unit tests cut from 715 to 582. Rerun on the smaller suite: all 353 still caught. |
| D-244 | None of the 353 caught bugs needed the multi-seed runs. | Those runs moved to `*.balance.test.ts`. |

D-245 to D-249 then made CI faster: parallel browser jobs, the `changes` job, one trigger per pull request,
Instant speed on pull requests. See [ci-and-deploy.md](ci-and-deploy.md).

## Data shape

A story case (`StoryCase` in [../proto-ts/src/story/cases.ts](../proto-ts/src/story/cases.ts)):

```ts
export interface StoryCase {
  name: string;
  given?: { flags?; quests?; party?: string[]; skills?: Record<string, number>; rolls?: number[] };
  when?: Array<{ choose: string } | { event: { map; on; round?; target? } } | { quest: Record<string, QuestStatus> }>;
  then: { flags?; quests?; offered?: string[]; not_offered?: string[]; options?; cutscenes?: string[]; ... };
}
```

Example, the first case in
[../proto-ts/story/tests/choice-effects.yaml](../proto-ts/story/tests/choice-effects.yaml):

```yaml
  - name: "A second witness opens the zone of truth"
    when:
      - choose: market_dispute.second_witness
    then:
      flags: { theodogre_case: witnessed, saldana_favor: 1 }
      cutscenes: [zone_of_truth]
      offered: [duel_terms]
```

A rigged rules test, from
[../proto-ts/tests/house-rules.test.ts](../proto-ts/tests/house-rules.test.ts) (`HR-DOWN`):

```ts
const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }], [15]);
b.rng.die = () => 1; // longsword 1 + 2 = 3 damage
b.unit('b').hp = 3;
b.exec({ t: 'attack', target: 'b', weapon: 0, full: false });
expect(b.unit('b').hp).toBe(0);
```

## How to add a unit test

1. Find the file for the area in `proto-ts/tests/`. Make `tests/<area>.test.ts` only for a new area.
2. Import from `vitest` and from `src/`. For a fight, use `rigged()`, `at()` and the units in `tests/helpers.ts`,
   and give the d20 rolls the test needs.
3. Test pure code. If the code you want to test calls Phaser or the DOM, move the logic into a module with
   neither, as `squareMenu.ts` and `layout.ts` do.
4. For a table of cases, write one `it()` that loops the rows and names the failing row in the message, not one
   `it()` per row (D-243).
5. For a bug fix, check that the test fails before the fix.
6. For a win-rate run over many seeds, name the file `tests/<area>.balance.test.ts`.
7. For a new house rule, add it to `HOUSE_RULES` and add a test named `'<id>: ...'` in `tests/house-rules.test.ts`.
8. For a story effect, add a case to a file in `story/tests/` instead of TypeScript.
9. If a test needs another `node:fs` call, add it to `tests/node-fs.d.ts`.
10. Run `npx tsc --noEmit` and `npm test` (and `npm run test:balance` for a balance file).

## How to add a browser script to CI

1. Copy the pattern of `scripts/browser-cutscene.mjs`: read `<url> <out>` from `process.argv`, launch Chromium
   with the `CHROMIUM_PATH` and `CHROMIUM_ARGS` line, call `prepareContext(ctx)` from `browser-ci.mjs`, run each
   step in a `step()` wrapper that records `ok` or `FAIL`, take screenshots into `<out>`, and listen for
   `pageerror`.
2. Find controls by `data-testid`. Add test ids to the game where they are missing.
3. End with `process.exit(1)` or `process.exitCode = 1` when any step failed or the page logged an error.
4. Name it `scripts/browser-<name>.mjs`. The `changes` job already runs the browser jobs when a file that matches
   `^proto-ts/scripts/browser-` changes.
5. In `.github/workflows/proto-ts.yml`, add a line to the `run` block of a matrix entry in the `browser` job, or
   add a new entry with `name`, `slug`, `desktop: false` and `run`. Write screenshots under `shots/`, so the
   upload step takes them. A new `slug` gives a new artifact `proto-ts-screenshots-<slug>`.
6. Keep the run under the step limit (10 minutes) and the job limit (15 minutes). Do not set `BATTLE_SPEED` in the
   `run` line. The job sets it from the `changes` job (`instant` on pull requests, `normal` on `main`).
7. Run it on your computer at both speeds if you can. Then push and read the CI result.

## Tests

The test system checks itself in these ways:

- `tests/house-rules.test.ts` fails when a house rule has no test.
- `tests/codex-clips.test.ts` fails when a clip no longer shows its caption.
- `tests/golden.test.ts` fails on any change to the seeded fight.
- The `proto-ts result` job in CI fails when any job that ran failed.

## Known gaps

- No mutation tool or script is in the repo. The planted-bug runs in D-243 cannot be repeated from the repo alone.
- Vitest runs with no DOM. `src/ui/gbaPad.ts`, `src/ui/dom.ts`, the view modules, `BattleScene.ts` and
  `WorldScene.ts` have no unit tests. Only the browser scripts cover them.
- `scripts/*.ts` and `scripts/*.mjs` are outside the `tsconfig.json` `include`, so the type check does not cover
  them.
- `scripts/simulate.ts` and `scripts/balance.ts` play only the prototype fights in `FIGHTS` (`ghouls`, `mummy`).
  They do not play field battles, the market duel or the arena.
- The comment on line 1 of `scripts/simulate.ts` says it also prints win counts over many seeds. It prints one
  fight only.
- `proto-ts/.gitignore` ignores `screenshots/` but not `shots/`, the folder CI and the README examples use. A
  local run leaves `proto-ts/shots/` as untracked files.
- `browser-duel-reload.mjs` and `browser-bet-loss.mjs` take their arguments in the other order from the rest.
- `screenshots.mjs` and `tile-shots.mjs` do not read `CHROMIUM_ARGS`, so they use Playwright's default flags with
  `CHROMIUM_PATH`.

## Related

- [ci-and-deploy.md](ci-and-deploy.md), [ui-and-controls.md](ui-and-controls.md), [combat.md](combat.md),
  [story.md](story.md), [encyclopedia.md](encyclopedia.md), [WORKFLOW.md](WORKFLOW.md), [README.md](README.md).
- Decisions: D-006, D-008, D-017, D-026, D-156, D-166, D-167, D-169 to D-177, D-178, D-209, D-230, D-243 to D-249.
