# Contributing to FE-ELDORIA

Thanks for helping. This guide covers the TypeScript game in `proto-ts/`, where all new work goes.
Read the [README](README.md) first for how to run the game and the tests.

## Get set up

You need Node.js 22 and npm. Python 3 with numpy and Pillow is only needed for the art scripts.

If you do not have write access to the repo, fork it on GitHub and work in your fork. If you need write
access, ask the repo owner.

```sh
git clone https://github.com/charliemarketplace/FE-ELDORIA.git
cd FE-ELDORIA/proto-ts
npm ci
npm run dev
```

## Branches and pull requests

1. Branch from the newest `main`. Name the branch for the change, for example `fix-mummy-despair`.
   (Branches named `claude/...` are made by Claude Code sessions.)
2. Keep each pull request to one change. Small pull requests merge fast.
3. Before you push, run the checks for what you changed (see the next section). At least run
   `npx tsc --noEmit` and `npm test` in `proto-ts/`.
4. Open a pull request into `main`. Say what a player sees before and after the change, and how you
   tested it.
5. Merge when every check is green. Pull requests merge with a merge commit, not a rebase. Do not
   force-push to `main`.

`main` is the live site. Each merge deploys within a few minutes (see "How deploys work" in the README).
The deploy does not wait for checks, so do not merge a pull request with a red or pending check.

## What runs on a pull request

Three GitHub workflows run on every pull request. All three must pass.

| Workflow | What it checks | When it does work |
| --- | --- | --- |
| `TypeScript game (proto-ts)` (`proto-ts.yml`) | Type check, unit tests, build, browser scripts for the game. | Depends on the files you changed (table below). |
| `Smoke test` (`smoke-test.yml`) | The classic Python game: data loads, content references resolve, engine modules import. | Every push and pull request. |
| `Behaviour tests` (`behaviour-tests.yml`) | The classic Python game: headless playthroughs and state checks. | Every push and pull request. |

Cloudflare also builds each pull request branch and reports it as the `Workers Builds: eldoria` check.
That build does not change the live site. Only a push to `main` does.

The `proto-ts` workflow starts with a `changes` job that reads the changed files and picks the jobs to
run. The `proto-ts result` job always runs and fails if any job that ran failed.

| You changed | Jobs that run |
| --- | --- |
| Only files outside `proto-ts/`, or only `*.md` files in it | None (only the result job). |
| Anything else in `proto-ts/` | Type check and unit tests. |
| `src/`, `story/`, `world/`, `public/`, `index.html`, `vite.config.ts`, `tsconfig.json`, `package.json`, `package-lock.json` or `scripts/browser-*` | Also the build and the browser scripts: smoke, opening, default squad, spellbook, reload, bet loss, cutscene and pad-only (one job), story to the end, owl quest and camp talk, Tutorial Arena, and the phone walk. |
| `src/game/`, `src/ui/`, `src/world/`, `src/rules/`, `src/main.ts`, `public/` and a few build files | Also the desktop walk. |
| `src/rules/`, `src/data/`, the battle, arena, character, SRD or item code in `src/rpg/`, `vite.config.ts`, or `tests/*.balance.test.ts` | Also the win-rate runs (`npm run test:balance`). |
| `.github/workflows/proto-ts.yml` | Everything. |

A change to `tests/` alone runs the type check and unit tests, but not the build or browser scripts.

On a pull request, the browser scripts play fights at Instant battle speed. A push to `main` runs every
job at Normal speed, so a timing fault can still show after a merge.

When a browser job fails, open the run on GitHub. Each browser job uploads its screenshots as an artifact
(`proto-ts-screenshots-<slug>`, where the slug is `smoke`, `story-end`, `owl-camp`, `arena`, `walk-phone` or
`walk-desktop`). See [docs/ci-and-deploy.md](docs/ci-and-deploy.md) for how to read runs with `gh api`.

## Code conventions

- **TypeScript strict mode.** `tsconfig.json` turns on `strict`, `noUnusedLocals` and `noImplicitReturns`.
  The type check covers `src/` and `tests/`.
- **Keep rules apart from drawing.** `src/rules/` and `src/rpg/` hold pure game logic with no Phaser
  imports, so Vitest can test them. Phaser code goes in `src/game/`. HTML menus go in `src/ui/`.
- **Story content is data.** Choices, quests, cutscenes, maps and dialogue live in YAML under `story/`
  and `world/`. Add a story flag to `story/flags.yaml` (or a field flag to `world/flags.yaml`) before you
  use it. `npm run story:check` checks every story reference. `tests/world.test.ts` (in `npm test`) checks
  the field data: dialogue, NPCs, maps and sprite ids.
- **Rolls are seeded.** Use the seeded random number generator in `src/rules/rng.ts`, never
  `Math.random()`, in game logic. A save or a seed must replay the same fight.
- **Follow D&D 3.5e.** Rules follow the 3.5e SRD. A change away from the SRD goes in
  `src/rules/houseRules.ts` with a test in `tests/house-rules.test.ts`.
- **Comments say why.** Explain the reason for a choice, not what the next line does.
- **Log design decisions.** Add a row to `docs/decisions.md` for a choice someone may want to revisit:
  the date, the choice, the reason, the alternatives and where it lives. IDs count up (`D-256`, ...).

## Test conventions

- Put tests in `proto-ts/tests/<area>.test.ts`. Shared helpers are in `tests/helpers.ts`.
- A bug fix comes with a test that fails before the fix.
- Seeded fights: a test that plays a fight passes a fixed seed. `tests/golden.test.ts` plays seed
  20261211 to a recorded state hash. If you change the rules on purpose, update that hash in the same
  pull request and say why.
- Win-rate runs (many seeded auto-battles) go in `tests/*.balance.test.ts`. They stay out of `npm test`
  and run with `npm run test:balance`.
- Encyclopedia fight clips: after a rule change, `npx vite-node scripts/clip-seeds.ts write` finds new
  seeds for clips whose test fails.
- Browser scripts find buttons by test id (`data-testid`). Add a test id to a new button that a script
  needs to press.
- `npx vite-node scripts/simulate.ts [seed] [ghouls|mummy]` prints a full fight log, and
  `npx vite-node scripts/balance.ts [seeds]` prints win counts. Both help when a balance test fails.

## Art and assets

The pixel art comes from Muse, an image model that the repo owner runs through scripts in the private
`dnd-eldoria-story` campaign repo. You do not need Muse to add art. Any PNG in the right format works.

| Art | Committed files | Source and script | Format guide |
| --- | --- | --- | --- |
| Figure sprite sheets and portraits | `proto-ts/public/sprites/<id>.png`, `<id>.json`, `<id>-portrait.png` | `proto-ts/sprites-src/` and `scripts/make_sprites.py` | [`public/sprites/README.md`](proto-ts/public/sprites/README.md) |
| Map tiles | `proto-ts/public/tiles/tiles.png`, `tiles.json`, `terrain.json` | `proto-ts/art-src/tiles/` and `scripts/slice_tiles.py` | [`art-src/tiles/README.md`](proto-ts/art-src/tiles/README.md) |
| Painted maps | `proto-ts/public/maps/` | `proto-ts/maps-src/` and `scripts/paint_maps.py` | [`docs/art-pipeline.md`](docs/art-pipeline.md) |
| Character portraits from the campaign | `proto-ts/public/art/` (not committed) | The private campaign repo | The build lists what is there and skips the rest. |

How the game finds art:

- `vite.config.ts` lists the files in `public/sprites/`, `public/tiles/`, `public/maps/` and `public/art/` when it builds.
  The game loads only files on that list, so adding a file needs no code change. Rebuild or restart
  `npm run dev` to pick it up.
- A figure with no sprite files keeps the look that the code draws (`src/rpg/sprites.ts`,
  `src/rpg/castSprites.ts`). A terrain with no tiles keeps its code-drawn texture.
- Keep pixel art crisp: store frames at the size they show on screen (the sprite guide gives the sizes),
  with a transparent background.

To add a new figure:

1. Add it to `proto-ts/sprites-src/figures.json`.
2. Put `<id>-sheet.png` and `<id>-face.png` in `proto-ts/sprites-src/`, then run
   `python3 scripts/make_sprites.py --only <id>` from `proto-ts/`. Or write the three files in
   `public/sprites/` by hand in the format the sprite guide gives.
3. Use the id in `world/npcs.yaml` or the story data, and run `npm test` (`tests/world.test.ts` checks
   sprite ids).

Only commit art that you made or have the right to share. This repo is public.

## Secrets

Never commit keys, tokens or `.env` files. `.env` is in `.gitignore`. The Muse scripts read their key
from the environment. The Cloudflare token lives only in the repo's GitHub secrets.

## The classic Python game

The Python game (`app/`, `lion_throne.ltproj/`, `main.py`) is kept for `/classic/`. Its two workflows run
on every pull request, so a change there must keep `smoke_test.py` and the behaviour tests green. To edit
its content, read [`CONTENT_GUIDE.md`](CONTENT_GUIDE.md).
