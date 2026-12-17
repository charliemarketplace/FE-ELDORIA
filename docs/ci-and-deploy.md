# CI and deploy

GitHub Actions checks every pull request and every push to `main`. Cloudflare Workers Builds builds the site
from `main` and puts it live. The live site serves the TypeScript game at `/` and the classic Python game at
`/classic/`. This doc says what each workflow does, how the `proto-ts` workflow picks its jobs, how the site
is built and deployed, and how to read CI results from a session.

The [README](../README.md) ("How deploys work") and [CONTRIBUTING.md](../CONTRIBUTING.md) ("What runs on a
pull request") give the short version. This doc builds on both.

## Files

| Path | What it holds |
| --- | --- |
| [../.github/workflows/proto-ts.yml](../.github/workflows/proto-ts.yml) | The TypeScript game: jobs `changes`, `checks`, `browser` (a matrix) and `proto-ts result`. |
| [../.github/workflows/smoke-test.yml](../.github/workflows/smoke-test.yml) | The classic Python game: job `smoke-test`, runs `smoke_test.py`. |
| [../.github/workflows/behaviour-tests.yml](../.github/workflows/behaviour-tests.yml) | The classic Python game: job `behaviour-tests`, runs 13 scripts in `tools/`. |
| [../.github/workflows/deploy.yml](../.github/workflows/deploy.yml) | Manual fallback deploy (`workflow_dispatch` only). Needs the secret `CLOUDFLARE_API_TOKEN`. |
| [../wrangler.jsonc](../wrangler.jsonc) | The Cloudflare Worker: name `eldoria`, `build.command`, `assets.directory`. |
| [../tools/build-site.mjs](../tools/build-site.mjs) | Builds `./site`: the TypeScript game at `/`, `build/web` at `/classic/`, and `build-info.txt`. |
| [../package.json](../package.json) | Root package `eldoria-deploy`: only `wrangler` (scripts `deploy`, `dev`). |
| [../pygbag.ini](../pygbag.ini) | pygbag settings for the classic build. `ignoreDirs` keeps `/proto-ts`, `/tools` and `/node_modules` out of the Python archive. |
| [../proto-ts/scripts/browser-ci.mjs](../proto-ts/scripts/browser-ci.mjs) | `prepareContext()`: the `BATTLE_SPEED` setting for browser scripts. |
| [../cloudflare_review.md](../cloudflare_review.md) | The first Cloudflare research for the classic game, with the dashboard build command it set up. |

## How it works

### Workflows at a glance

| Workflow (file) | Triggers | Check names on a pull request |
| --- | --- | --- |
| `TypeScript game (proto-ts)` (`proto-ts.yml`) | Every `pull_request`. `push` to `main` when `proto-ts/**` or the workflow file changes. `workflow_dispatch`. | `changes`, `checks`, `browser (<matrix name>)`, `proto-ts result` |
| `Smoke test` (`smoke-test.yml`) | Every `push` (any branch) and every `pull_request`. | `smoke-test` |
| `Behaviour tests` (`behaviour-tests.yml`) | Every `push` (any branch) and every `pull_request`. | `behaviour-tests` |
| Deploy fallback (`deploy.yml`) | `workflow_dispatch` only. | None |
| Cloudflare Workers Builds (not a GitHub workflow) | Each push to `main` (build and deploy) and each pull request branch (build only, CONTRIBUTING.md). | `Workers Builds: eldoria` |

### proto-ts.yml, step by step

1. **Concurrency.** Group `proto-ts-<PR number or ref>`. A newer push to the same pull request cancels the older
   run. Runs on `main` are not cancelled (D-248).
2. **`changes` job.** On any event other than `pull_request` it sets every output to `true` and `speed=normal`.
   On a pull request it lists the changed files with
   `gh api "repos/$REPO/pulls/$PR/files?per_page=100" --paginate` and sets the outputs by regular expression
   (D-247):

   | Output | True when a changed file matches |
   | --- | --- |
   | `unit` | Any file under `proto-ts/` that is not `*.md`, or the workflow file. |
   | `browser` | The workflow file, `proto-ts/(src\|story\|world\|public)/`, `proto-ts/index.html`, `vite.config.ts`, `tsconfig.json`, `package.json`, `package-lock.json`, or `proto-ts/scripts/browser-`. |
   | `desktop` | The workflow file, `proto-ts/src/(game\|ui\|world\|rules)/`, `proto-ts/src/main.ts`, `index.html`, `vite.config.ts`, `package(-lock).json`, `proto-ts/public/`, `scripts/browser-walk.mjs` or `scripts/browser-ci.mjs`. Forced `false` when `browser` is `false`. |
   | `balance` | The workflow file, `proto-ts/src/(rules\|data)/`, `proto-ts/src/rpg/(battles\|arenas\|character\|srd\|items).ts`, `proto-ts/tests/*.balance.test.ts`, or `proto-ts/vite.config.ts`. |
   | `speed` | Always `instant` on a pull request. |

3. **`checks` job** (if `unit`). Node 22 with the npm cache, then in `proto-ts/`:
   `npm ci --no-audit --no-fund` with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`, `npx tsc --noEmit`, `npx vitest run` (fails over 30 s, D-320),
   `npm run test:balance` (if `balance`), `npx vite build` and the 15 MB size limit (if `browser`), and upload of `proto-ts/dist` as the
   artifact `proto-ts-dist` (7 days).
4. **`browser` job** (if `browser`, after `checks`). A matrix with `fail-fast: false`, so one failure does not
   stop the others (D-245). Job limit 15 minutes, step limit 10 minutes. Each entry: `npm ci`,
   `npx playwright install --with-deps chromium`, download `proto-ts-dist`, start
   `npx vite preview --port 4173 --strictPort` and wait up to 30 s for it, run the entry's `run` lines, then
   upload `proto-ts/shots` as `proto-ts-screenshots-<slug>` (7 days, always, even on failure).
   The job sets `BATTLE_SPEED` from the `speed` output (D-249).

   | Matrix `name` | `slug` | `desktop` | Scripts |
   | --- | --- | --- | --- |
   | smoke, opening, default squad and spellbook | `smoke` | false | smoke, prologue, default-squad, spellbook |
   | duel reload and bet loss | `duel-bet` | false | duel-reload, bet-loss |
   | cutscene and pad only | `cutscene-pad` | false | cutscene, pad-only |
   | story to the end screen | `story-end` | false | story-end |
   | owl egg quest and camp talk | `owl-camp` | false | owl-camp |
   | tutorial arena (phone) | `arena` | false | arena |
   | walk by real input (phone) | `walk-phone` | false | `WALK_ONLY=phone` walk |
   | walk by real input (desktop) | `walk-desktop` | true | `WALK_ONLY=desktop` walk |

   An entry with `desktop: true` runs only when the `desktop` output is `true`. Otherwise its steps are skipped
   and it prints one line. The phone walk covers the route on that pull request, and the desktop walk runs on
   the next `main` run (D-247).
5. **`proto-ts result` job.** `if: always()`, needs all three jobs. It fails when any needed job's result is
   `failure` or `cancelled`. A skipped job counts as passed. This job is meant to be the one required check for
   the workflow (D-247). Workflow-level path filters were not used, because a required check on a skipped
   workflow waits forever.

A push to `main` runs every job at Normal battle speed, so an animation-timing fault can still show after a
merge (D-249).

### The classic Python workflows

Both use `astral-sh/setup-uv@v3` and run Python 3.12 with `pygame-ce` and `typing-extensions`:
`uv run --no-project --python 3.12 --with pygame-ce --with typing-extensions python <script>`.

- `smoke-test.yml` runs `smoke_test.py`: data loads, content references resolve, engine modules import.
- `behaviour-tests.yml` runs 13 scripts in order: `tools/test_capital_completion.py`,
  `test_alignment_d20_tier.py`, `test_deploy_cap.py`, `test_level_reentry.py`, `test_merchant.py`,
  `test_enemy_pool.py`, `test_conditional_spawn.py`, `test_roam.py`, `test_skill_check.py`,
  `test_dungeon_floor.py`, `test_overworld_gating.py`, `test_playthrough.py`, `test_event_placements.py`.
- `behaviour-tests` fails now and then with a `TypeError` in `tools/test_playthrough.py`. This has nothing to do
  with `proto-ts/`. Run the job again. If it fails again, read the log before you merge.

Both run on every push and every pull request, also when only `proto-ts/` changed. A change to the classic game
must keep both green (CONTRIBUTING.md).

### How the live site is built (Cloudflare Workers Builds)

Cloudflare's Git integration watches the repo. A push to `main` builds and deploys the live site. Cloudflare also
builds each pull request branch and reports the check `Workers Builds: eldoria`. That build does not change the
live site.
The build and deploy commands are set in the Cloudflare dashboard. Only the owner can change them (D-130).

1. The dashboard build command builds the classic game with pygbag into `build/web/`. cloudflare_review.md
   records it as:
   `curl -LsSf https://astral.sh/uv/install.sh | sh && export PATH="$HOME/.local/bin:$PATH" && uvx pygbag --ume_block 0 --template lt.tmpl --build .`
2. The dashboard deploy command is `npx wrangler deploy`.
3. Wrangler reads `wrangler.jsonc` and first runs its `build.command`, `node tools/build-site.mjs`:
   1. In `proto-ts/`, runs `npm ci --no-audit --no-fund` if `node_modules` is missing, with
      `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`.
   2. Runs `npx vitest run` (the unit tests), unless `SKIP_SITE_TESTS=1`. A failing test stops the build here, so
      wrangler uploads nothing (D-320).
   3. Runs `npm run build` (type check, then `vite build`). A type error stops the build here, so wrangler
      uploads nothing.
   4. Runs `node scripts/size-budget.mjs dist 15`: a build over 15 MB stops here (D-320).
   5. Deletes `./site` and copies `proto-ts/dist` into it.
   6. Copies `build/web` into `site/classic/` when `build/web` exists. Without it, `/classic/` is left out.
   7. Writes `site/build-info.txt` with the build time.
4. Wrangler uploads `./site` (`assets.directory`). The Worker has no `main` script, so Cloudflare serves the
   files as static assets.

The live URL is <https://eldoria.carlos-rafael-mercado4.workers.dev/> (README). To see when the live build was
made, open `/build-info.txt` on that host.

To serve only the Python game again: set `assets.directory` to `./build/web` and remove the `build` block in
`wrangler.jsonc` (comment in that file, D-130).

### The deploy does not wait for checks

Cloudflare does not read the GitHub check results. A merge to `main` goes live within minutes, even if a check
fails after the merge. So:

1. Wait until every check on the pull request is green, including `proto-ts result`, `smoke-test` and
   `behaviour-tests`.
2. Merge with a merge commit, not a rebase. Do not force-push to `main` (CONTRIBUTING.md).
3. After the merge, watch the `main` run of `proto-ts.yml`. It runs every job at Normal speed.

### The manual fallback (deploy.yml)

Only the repo owner can run it, because it needs `secrets.CLOUDFLARE_API_TOKEN`. It runs `smoke_test.py` (a
failure stops the deploy), builds pygbag into `build/web`, runs `npm ci` at the root (wrangler), then
`npx wrangler deploy`. Wrangler runs `tools/build-site.mjs` as in the normal path.

### Read CI results from a session

Use REST calls through `gh api`. Set the repo once:

```sh
REPO=charliemarketplace/fe-eldoria
```

| Task | Command |
| --- | --- |
| Newest proto-ts runs for a branch | `gh api "repos/$REPO/actions/workflows/proto-ts.yml/runs?branch=<branch>&per_page=5" --jq '.workflow_runs[] \| [.id, .event, .status, .conclusion, .head_sha[0:7]] \| @tsv'` |
| Jobs of a run | `gh api "repos/$REPO/actions/runs/<run_id>/jobs?per_page=50" --jq '.jobs[] \| [.id, .name, .conclusion] \| @tsv'` |
| Every check on a commit (Cloudflare too) | `gh api "repos/$REPO/commits/<sha>/check-runs?per_page=50" --jq '.check_runs[] \| [.name, .conclusion] \| @tsv'` |
| Artifacts of a run | `gh api "repos/$REPO/actions/runs/<run_id>/artifacts" --jq '.artifacts[] \| [.id, .name, .size_in_bytes, .expired] \| @tsv'` |
| Download one artifact | `mkdir /tmp/ci-shots-<run_id> && gh api "repos/$REPO/actions/artifacts/<artifact_id>/zip" > /tmp/ci-shots-<run_id>/shots.zip` |
| Unpack it | `cd /tmp/ci-shots-<run_id> && unzip -q shots.zip` |

Unpack each artifact in its own new, empty folder. Artifacts are kept 7 days (`retention-days: 7`).

The artifact download answers with a redirect to GitHub's file storage. On 2026-12-15 the network proxy of the
Claude Code cloud session refused that storage host, so the zip came back empty. The list calls in the table
worked. Where the download is refused, read the job log on GitHub, or ask the owner to allow the host or to
download the artifact.

## Data shape

A matrix entry in the `browser` job of
[../.github/workflows/proto-ts.yml](../.github/workflows/proto-ts.yml):

```yaml
- name: owl egg quest and camp talk
  slug: owl-camp
  desktop: false
  run: node scripts/browser-owl-camp.mjs http://localhost:4173/ shots/owl
```

`name` is the check name (`browser (owl egg quest and camp talk)`). `slug` names the artifact
(`proto-ts-screenshots-owl-camp`). `desktop: true` holds the entry until the `desktop` output is `true`. `run` is
run in `proto-ts/` with the preview server on port 4173.

[../wrangler.jsonc](../wrangler.jsonc), whole file without comments:

```jsonc
{
  "name": "eldoria",
  "compatibility_date": "2026-07-15",
  "account_id": "d2c1f6ecabf50c2dadc7ec5aebbd2aa5",
  "build": { "command": "node tools/build-site.mjs" },
  "assets": { "directory": "./site" }
}
```

## How to add a CI job

For a new browser script, add it to the matrix. [testing.md](testing.md) has the steps ("How to add a browser
script to CI"). For any other job in `proto-ts.yml`:

1. Decide which changed files must start it. If an existing output (`unit`, `browser`, `desktop`, `balance`)
   fits, use it.
2. For a new output: add it to `outputs:` of the `changes` job, add `echo <name>=true` to the full-run line, add a
   `<name>=$(has "...")` line with the regular expression, and add `echo "<name>=$<name>"` to the last line that
   writes `$GITHUB_OUTPUT`. Include `$WF` in the expression, so a change to the workflow runs everything.
3. Add the job with `needs: changes` (or `needs: [changes, checks]` if it needs the build artifact
   `proto-ts-dist`) and `if: needs.changes.outputs.<name> == 'true'`.
4. Set `defaults.run.working-directory: proto-ts`, Node 22, and `npm ci --no-audit --no-fund` with
   `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1'`, as the `checks` job does. Set `timeout-minutes`.
5. Add the job to `needs:` of the `proto-ts result` job. Without this, its failure does not fail the workflow.
6. Do not add workflow-level `paths:` filters to `pull_request`. A required check then waits forever on a
   pull request that skips the workflow (D-247).
7. For the classic Python game, add a step to `behaviour-tests.yml` with the same `uv run` line.
8. Add a row to [decisions.md](decisions.md). Update the tables in CONTRIBUTING.md ("What runs on a pull request")
   and in this doc.
9. Open a pull request that touches the workflow file. That runs every job, so you see the new job run.

## Tests

- The workflow checks itself: a change to `.github/workflows/proto-ts.yml` sets every output to `true`.
- `tools/build-site.mjs` has no test. A broken build shows as a failed `Workers Builds: eldoria` check on the
  pull request branch, before the merge.
- `deploy.yml` runs `smoke_test.py` before it deploys.

## Known gaps

- Cloudflare deploys `main` without the GitHub checks. A red check after a merge does not stop the deploy.
- The Cloudflare build and deploy commands live in the dashboard, not in the repo. The repo only records them in
  cloudflare_review.md, dated 2026-07-16.
- The `smoke-test` and `behaviour-tests` workflows run on every push and pull request, also when only
  `proto-ts/` changed.
- `behaviour-tests` fails now and then with a `TypeError` in `tools/test_playthrough.py`.
- The artifact zip download can fail in a cloud session (see "Read CI results from a session").

## Related

- [testing.md](testing.md), [ui-and-controls.md](ui-and-controls.md), [WORKFLOW.md](WORKFLOW.md),
  [README.md](README.md).
- Decisions: D-130, D-166, D-167, D-245, D-246, D-247, D-248, D-249.
