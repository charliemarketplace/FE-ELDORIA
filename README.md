# FE-ELDORIA

A tactics RPG that runs in the browser, on a phone or a desktop. Fights use D&D 3.5e d20 rules on a
square grid, in the style of the GBA Fire Emblem games. The story comes from the Eldoria D&D campaign:
you make a party of four (or play as the premade Haterades), walk the field, talk to townsfolk, take on
quests, and fight.

The game is written in TypeScript with [Phaser 3](https://phaser.io/). Menus and dialogue are HTML over
the Phaser canvas. The code is in [`proto-ts/`](proto-ts/).

**Reference docs for each game system, and for how the work gets done, are in [`docs/`](docs/README.md).**
Start there before you change a system.

The repo also holds an older Python version of the game, built on the Lex Talionis engine. It is no
longer the main game. See [The classic Python game](#the-classic-python-game).

## Play

- Live build: <https://eldoria.carlos-rafael-mercado4.workers.dev/>. It updates on every push to `main`.
- The classic Python game: the same address with `/classic/` at the end.

Controls:

- **Field:** arrow keys or WASD walk, Space, Enter or E talk and open, Esc or M opens the menu, Shift
  walks faster. Phones get an on-screen game pad.
- **Battle:** the game plays by the pad alone (on a phone) or the keyboard (D-289). Move the cursor to a
  square and press A to preview the move, then A again to go. Put the cursor on a foe and press A for the
  forecast, then A again to attack. L and R step through weapons and spells. End turn takes two taps
  (D-288). A tap or click on a square is a shortcut. The mouse wheel or pinch zooms.
  See [docs/ui-and-controls.md](docs/ui-and-controls.md).
- **Rules:** the in-game Encyclopedia explains each rule.

## Run it on your computer

You need [Node.js](https://nodejs.org/) 22 (the version CI uses) and npm.

```sh
cd proto-ts
npm ci
npm run dev        # http://localhost:5173
```

Useful address options:

| Address | Opens |
| --- | --- |
| `http://localhost:5173/` | The full game, from the title screen. |
| `?seed=123` | A fixed seed for the run, so fights replay the same. |
| `?mode=battle` | One plain battle with no story (the first prototype). |
| `?mode=battle&seed=123&fight=mummy` | That battle with a seed, and the second fight (`ghouls` or `mummy`). |

## Tests and checks

Run these from `proto-ts/`. CI runs the same commands.

```sh
npx tsc --noEmit        # type check (also: npm run typecheck)
npm test                # unit tests (Vitest)
npm run test:balance    # win-rate runs over many seeded fights (slower)
npm run story:check     # only the story data checks (world data is checked in tests/world.test.ts by npm test)
npm run build           # type check, then a static build in dist/
```

The browser scripts in `proto-ts/scripts/browser-*.mjs` play the built game in headless Chromium with
Playwright. To run one:

```sh
npm run build
npx playwright install chromium     # once
npx vite preview --port 4173 &
node scripts/browser-smoke.mjs http://localhost:4173/ shots
```

Set `CHROMIUM_PATH` to use a Chromium binary of your own instead of Playwright's download.
Set `BATTLE_SPEED=instant` to skip fight animations.

[CONTRIBUTING.md](CONTRIBUTING.md) lists which checks run on a pull request.

## Repo layout

| Path | What it holds |
| --- | --- |
| `proto-ts/` | **The game.** TypeScript, Phaser, Vite, Vitest. See [`proto-ts/README.md`](proto-ts/README.md). |
| `proto-ts/src/rules/` | The d20 rules core: dice, grid, movement, attacks, AI. No rendering code. |
| `proto-ts/src/rpg/` | Game state: party, characters, items, shops, saves, journal, encyclopedia. |
| `proto-ts/src/story/` | The story engine that reads `proto-ts/story/`. |
| `proto-ts/src/world/` | Field map logic: camera, dialogue, gates. |
| `proto-ts/src/game/` | Phaser scenes (`BattleScene`, `WorldScene`) and drawing. |
| `proto-ts/src/ui/` | HTML menus, dialogue and windows, with their CSS. |
| `proto-ts/story/` | Story data in YAML: flags, choices, quests, cutscenes, battle maps, camp talks. See [`proto-ts/story/README.md`](proto-ts/story/README.md). |
| `proto-ts/world/` | Field data in YAML: maps, NPCs, dialogue, field flags. |
| `proto-ts/public/` | Committed art: sprite sheets (`sprites/`) and the map tile atlas (`tiles/`). |
| `proto-ts/sprites-src/`, `proto-ts/art-src/` | Source art from Muse that the art scripts turn into `public/`. |
| `proto-ts/tests/` | Unit tests (`*.test.ts`) and win-rate runs (`*.balance.test.ts`). |
| `proto-ts/scripts/` | Browser scripts, simulation and balance tools, art scripts. |
| `docs/` | Reference docs for each game system and the workflow. Index: [`docs/README.md`](docs/README.md). |
| `docs/decisions.md` | The decision log: one row for each design or code decision, with its reason. |
| `proto-ts/maps-src/`, `proto-ts/public/maps/` | Painted battle and field maps: guides, Muse paintings and the built WebP files. See [`docs/art-pipeline.md`](docs/art-pipeline.md). |
| `tools/build-site.mjs` | Builds the folder that Cloudflare serves. |
| `wrangler.jsonc` | Cloudflare Worker settings. |
| `.github/workflows/` | CI. |
| `app/`, `lion_throne.ltproj/`, `main.py`, `smoke_test.py`, `tools/*.py`, `resources/`, `sprites/`, `lt.tmpl` | The classic Python game. |

## How deploys work

The site is a Cloudflare Worker that serves static files. Cloudflare's Git integration watches `main`.
On each push to `main`, Cloudflare:

1. Builds the classic Python game with pygbag into `build/web/`.
2. Runs `npx wrangler deploy`. Wrangler first runs `node tools/build-site.mjs`, which builds `proto-ts/`
   (`npm run build`) into `site/`, and copies `build/web/` into `site/classic/`.
3. Uploads `site/`.

The Cloudflare build does not wait for the GitHub checks. A merge to `main` goes live even if a check
later fails, so wait for green checks before you merge.

`.github/workflows/deploy.yml` is a manual fallback deploy. Only the repo owner can run it, because it
needs the owner's Cloudflare token.

## The classic Python game

The first version of Eldoria was a fork of `lt_web`, a WebAssembly (pygbag) build of the
[Lex Talionis](https://gitlab.com/rainlash/lt-maker) engine. It is still served at `/classic/` and its
tests still run in CI, but new work goes into `proto-ts/`.

Run it on your computer with [uv](https://docs.astral.sh/uv/):

```sh
uvx pygbag --ume_block 0 --template lt.tmpl .     # build and serve at http://localhost:8000
uv run --no-project --python 3.12 --with pygame-ce --with typing-extensions python smoke_test.py
```

These docs are about the classic game only:
[`CONTENT_GUIDE.md`](CONTENT_GUIDE.md), [`AUTHORING_CASE_STUDY.md`](AUTHORING_CASE_STUDY.md),
[`BACKLOG_AUDIT.md`](BACKLOG_AUDIT.md), [`TODO.md`](TODO.md),
[`cloudflare_review.md`](cloudflare_review.md) and the skills in `.claude/skills/`.

Engine changes from upstream: `app/engine/driver.py` (async `run()` that yields to the browser each
frame), `app/engine/sound.py` (missing sound files play as silence), `app/engine/equations.py`
(SAFE-zone movement), dialogue timing fixes and highlighted interactable regions. `?level=<nid>` jumps to a
chapter (`CAPITAL`, `S1`, `S2`, `SHUB`, `S3`, `S4`, `S5`).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).
