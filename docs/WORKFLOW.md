# How the work gets done

This doc tells a new session, or a new orchestrator, how work on Eldoria is split, which environment and which
kind of session can do each job, where records live, and how to hand off. It is built from the working notes of
about 30 earlier task threads (2026-12-10 to 2026-12-15) and from the environment and session lists.
A copy is kept at `/mnt/project-files/WORKFLOW.md` for sessions that do not have the repo.

For the game systems themselves, read the [docs index](README.md).

## Repos

| Repo | Visibility | What it holds |
| --- | --- | --- |
| `charliemarketplace/FE-ELDORIA` | Public | The game. TypeScript game in `proto-ts/`; classic Python game at the top level. Docs in `docs/`. `main` deploys to the live site. |
| `charliemarketplace/dnd-eldoria-story` | Private | The D&D campaign: diary, lore, NPC registry, Roll20 tools, the SRD database (`tools/srd.db.gz`), the 3.5e stat block builder (`roll20/npcs/build.py`), and the Muse image tool (`tools/muse_image.py`). |

Rules for the public repo:

- Never commit campaign player character names or private campaign art. Art in `proto-ts/public/art/` stays
  uncommitted (D-090, D-124). One player character name reached `main`'s history in commit 21916ac before it was
  removed; the current tree has none.
- Never commit keys, tokens or `.env` files.

## Kinds of session

| Kind | Where it runs | Use it for | Cannot do |
| --- | --- | --- | --- |
| Project chat (the orchestrator) | Anthropic cloud, the project's own environment | Talk to the owner, route each ask to a thread, keep the task list, pass reports on. | Post inside a thread. It starts threads and sends them notes. |
| Project thread | Anthropic cloud, the project's own environment | Code, tests, pull requests, merges, reviews, research pages, docs. One task per thread. | Run Muse (no key, no route to openrouter.ai). Open the live site (proxy 403). Download CI artifact zips (the blob host is refused). |
| Subagent (Agent tool) | Inside a thread's container | Parallel reading, review, research and writing. Examples: 4 test reviewers (test trim, D-243), 4 UI research agents, 3 story reviewers, 5 doc writers (this docs set). | Post to the owner. Its brief is all it knows: write the brief so it stands alone. |
| Owner's Claude Code session in the Eldoria environment | Anthropic cloud, environment "Eldoria (FE + story)" | Muse art: sprites, portraits, tile sheets, painted maps. Pushes art to a branch. | Nothing found. The owner starts these sessions; a project thread cannot start one. |

Known owner sessions for art (from the session list, 2026-12-15):

| Session title | Started | What it did |
| --- | --- | --- |
| FE-ELDORIA game sprites | 2026-12-11 | Muse sprites and portraits, the Whereza slide, and the painted maps for the crypt and the shallows (PR 91, commit 39a927c). Still running on 2026-12-15. |
| Eldoria tileset generation | 2026-12-12 | 16 Muse tile sheets in two rounds (commits 5be2d18 and 620fa7d), merged into PR 49. |
| Muse tile sheets for FE-ELDORIA | 2026-12-12 | Child of the tileset session. Pushed 4 sheets (road16-1, road16-2, build16-1, build16-2) to `claude/pensive-lovelace-x8essv`. |

The orchestrator can send a message to the owner's sessions. The art session is the place to ask for new art.

## Environments

| Environment | Id | Network | Holds | Use |
| --- | --- | --- | --- | --- |
| Eldoria (FE + story) | `env_01NsRMHXW9H6WqE2b9SPJ96C` | Limited: `openrouter.ai` only, plus package managers and MCP servers. | Environment variable `muse_img` (the Muse key). Repos: FE-ELDORIA and one more. No setup script. | Muse art. Made 2026-12-11 by Claude so the Muse tool could reach openrouter.ai. |
| Default | `env_012r4BwZfPjVQaJTDJqcqf4X` | Trusted network access. | No Muse key. | General Claude Code work. |
| Default Cloud Environment | `env_01MWfvxYc36Mtifh1kPddQUC` | Not recorded. | No Muse key. | General Claude Code work. |
| The project's own environment | (not in the list) | Proxy. GitHub REST through `gh api` works. | No Muse key. | Every thread that the project chat starts. |

`tools/muse_image.py` reads `MUSE_IMG` or `OPENROUTER_API_KEY` and matches the name without case, so `muse_img`
works. Never ask for a key in chat. Never write a key in a file, a commit, a doc or a note.

## Which job goes where

| Job | Where | How | Notes |
| --- | --- | --- | --- |
| Game code, rules, UI | Project thread | Branch `claude/<topic>` from newest `main`, PR, CI, merge. | Read the system doc first. |
| Story text and data | Project thread | YAML in `proto-ts/story/` and `proto-ts/world/`. | Game text changes wait for the owner's yes (story review, 2026-12-15). |
| Balance | Project thread | `npx vite-node scripts/balance.ts`, `tests/*.balance.test.ts`. | Record win rates in the decision row. |
| New sprites, portraits, tile sheets, painted maps | Owner's session in the Eldoria environment | `uv run tools/muse_image.py "prompt" -o out.png --claude` from `dnd-eldoria-story`, then the repo's art scripts. | See [art-pipeline.md](art-pipeline.md). Test Muse with one tiny prompt first: on 2026-12-14 it gave 503s and timeouts for about 10 hours. |
| Code-drawn placeholder art | Project thread | `src/rpg/sprites.ts`, `castSprites.ts`, `src/game/art.ts`. | Used when Muse is not reachable (12 hero figures, D-240; Arena creatures, D-290). |
| Screenshots | CI, or a thread with a browser | Browser scripts upload `proto-ts-screenshots-<slug>`. | Save review files under `/mnt/project-files/fe-eldoria/<topic>/`. The owner asked for no pictures in PRs (2026-12-12). |
| Research and plans | Project thread with subagents | Publish a private page or Claude Doc; keep a copy in `/mnt/project-files/fe-eldoria/`. | Examples: UI recommendations, spell picker plan, story review. |
| Rules lookups (SRD 3.5) | Project thread | `dnd-eldoria-story/tools/srd.db.gz` (SQLite, FTS5) or d20srd.org. | Say in the decision row which stat blocks were checked at the source and which came from memory. |

## What worked and what failed in project threads

| Thing | Result | Detail |
| --- | --- | --- |
| `gh api` REST on FE-ELDORIA | Works (2026-12-13 onward) | Read PRs, runs, jobs, checks; merge with `gh api -X PUT repos/.../pulls/N/merge`. GraphQL and `gh pr` are refused. On 2026-12-11 and 2026-12-13 the GitHub API attach was refused in some threads; attach the repo with push access first. |
| Merge by Claude | Works since 2026-12-12 | Threads merged PRs 80, 82, 83 and 86 through `gh api` after all checks passed. GitHub shows the owner's account as the merger, because the thread acts with the owner's GitHub access. On 2026-12-11 one merge was refused by the safety check; the owner pressed Merge. |
| `npm ci` of the project's packages | Needs the owner's yes | Installing what a project's files list needs the owner's yes in their own words. The owner said yes once (2026-12-11 02:26 UTC, D-006). Without it, threads used global `tsc` and `bun test`; Phaser and `yaml` are then missing, so compare against a baseline of errors. CI runs the real checks. |
| Playwright's own Chromium download | Blocked | The download host is not reachable. |
| Headless Chromium from `@sparticuz/chromium` | Works with the owner's yes | D-008. Refused by the safety check when the owner had not said yes in that thread. |
| Browser checks without a local browser | Use CI | Each browser job runs on GitHub and uploads screenshots. |
| CI artifact zip download | Blocked | The download redirects to a blob host that the proxy refuses (HTTP 403). |
| CI job log download | Works (2026-12-16) | `gh api repos/.../actions/jobs/<id>/logs`. A browser script can print screenshots into the log as base64 lines and a thread decodes them (`PRINT_SHOTS`, D-321). |
| Live site | Not reachable from a thread | Confirm a deploy by the `Workers Builds: eldoria` check on the merge commit. |
| `Workers Builds` red on a merge commit | Push again to `main` | 2026-12-29: PR 132's merge commit failed `Workers Builds` while the PR head with the same tree passed and the GitHub unit job on the merge commit passed. The build log is on Cloudflare, which a thread cannot open. The site keeps the last good deploy until the next push to `main` builds. A re-run from a thread is refused (403), so the next merged PR redeploys. |
| Muse from a project thread | Not possible | No key and no route. Hand art to the owner's Eldoria session. |
| Kenney and other art downloads | Blocked in some threads | Code-drawn figures were used instead (PR 42). |
| Python behaviour tests | Flaky | `tools/test_playthrough.py` fails now and then with a TypeError. It is the classic game and not related to `proto-ts`. A rerun from a thread was refused (403); the next push passes. |

## Where records live

| Record | Place | Rule |
| --- | --- | --- |
| Design and code decisions | `docs/decisions.md` in the repo | One row per decision: date, choice, reason, alternatives, where. Read the highest ID before you add one, and add one. IDs D-262 to D-264 were used twice by two threads at the same time. Renumber in your PR if `main` took your number first. |
| System docs | `docs/*.md` in the repo | Update the doc in the same PR that changes the system. |
| Thread working notes | `/mnt/project-files/.task-notes/<thread id>/working-notes.md` | The plan, what was decided, what failed, the next step. No keys, codes or card numbers. |
| Screenshots and review files | `/mnt/project-files/fe-eldoria/<topic>/` | One folder per task. |
| Workflow (this doc) | `docs/WORKFLOW.md` and `/mnt/project-files/WORKFLOW.md` | Keep both the same. |
| Older decision log copy | `/mnt/project-files/fe-eldoria/decisions.md` | Synced with the repo copy on 2026-12-15. The repo copy is the source. |
| Plans, reviews, research | Claude Docs and private pages, plus a copy in the shared folder | Link them from the thread's notes. |

## Branches, pull requests and merges

1. Branch from the newest `main`. Name it `claude/<topic>`.
2. One change per PR. Fill in the PR template (`.github/pull_request_template.md`): what the player sees before and
   after, and how you tested it.
3. Add a decision row for any choice someone may want to revisit, and update the system doc.
4. Subscribe to the PR's activity, so CI results and comments wake the thread.
5. Wait for every check: `proto-ts result`, `smoke-test`, `behaviour-tests` and `Workers Builds: eldoria`.
   `main` deploys on every push and the deploy does not wait for checks.
6. Merge with a merge commit, not a rebase. Never force-push `main`. Never force-push a branch another thread
   pushes to.
7. After the merge, check that `Workers Builds: eldoria` passed on the merge commit.

Merge permission, as recorded:

- The owner, 2026-12-12: "I want you to merge essentially constantly" and "Please stop asking". Threads since then
  merged their own PRs once checks passed, when the owner's ask was to build the feature.
- The orchestrator's rule on 2026-12-15: a game change merges on the owner's yes or when the owner's ask says to
  merge; a docs-only change merges when its checks pass.
- Game text from the story review waits for the owner's yes.

## How to start a thread or a subagent

A new session knows only its brief. Put these in it:

- The owner's own words for the ask (attach the message), and any limit they set.
- The repo, the branch to start from, and the system docs to read first (link the files in `docs/`).
- Decisions already made that bear on the task (IDs from `docs/decisions.md`).
- What not to do: no merge before checks; nothing that needs the owner's yes.
- Where to put results: PR, shared folder path, working notes path.

For a subagent, also say: do not post to the owner, write only the files you are given, check every name against
the code, and report the files you wrote and what you could not check.

Pick the session kind by the job table above. Art goes to the owner's Eldoria session; everything else goes to a
project thread.

## How to pick up a stalled task

1. Read the thread's working notes in `/mnt/project-files/.task-notes/`.
2. Read the PR (`gh api repos/charliemarketplace/FE-ELDORIA/pulls/N`) and its checks.
3. Read `main`'s newest commits. Another thread may have merged over your files or taken your decision number.
4. Check claims in the notes against the code before you act on them.

## Related

- [README.md](README.md): the docs index.
- [ci-and-deploy.md](ci-and-deploy.md), [testing.md](testing.md), [art-pipeline.md](art-pipeline.md).
- [`CONTRIBUTING.md`](../CONTRIBUTING.md): code and test conventions.
