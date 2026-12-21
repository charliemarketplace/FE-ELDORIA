# Story engine, flags, choices and quests

The story engine keeps track of what the player did and what happens next. It holds story flags (gold, the market
case, the crypt door), quest states, and queues of cutscenes, choices, battles and battle-map actions. Writers add
choices, quests, cutscenes and battle-map triggers as YAML in `proto-ts/story/` without code changes. A pure
TypeScript engine (`src/story/engine.ts`) tests conditions and applies effects. A checker (`src/story/validate.ts`)
and given/when/then cases (`story/tests/*.yaml`) run in `npm run story:check`. The Journal shows the main quest, side
quests, the choices made and the people met. The end screen sums up the run.

The writer's guide is [../proto-ts/story/README.md](../proto-ts/story/README.md). It gives the full condition and
effect syntax, the speakers and the staging lines. This doc explains how the code uses that data and what is wired
into play. All paths below are relative to `proto-ts/` unless a link says otherwise.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/story/flags.yaml](../proto-ts/story/flags.yaml) | Every story flag: `type` (`bool`, `int`, `enum`), `default`, `values`, `about`. |
| [../proto-ts/world/flags.yaml](../proto-ts/world/flags.yaml) | Field flags in the same format: `ford_cleared`, `north_road_chest`, `end_shown`, `owl_hen`, `owl_egg`, `owl_bait`, `owl_tamsin`, `owl_ledge` (D-061, D-192). |
| [../proto-ts/story/choices.yaml](../proto-ts/story/choices.yaml) | Player choices with options, effects and `short_term` / `long_term` text. |
| [../proto-ts/story/quests.yaml](../proto-ts/story/quests.yaml) | The main quest (`main_story`) and the side quests. |
| [../proto-ts/story/cutscenes/](../proto-ts/story/cutscenes/) | One cutscene per file. See [cutscenes-and-dialogue.md](cutscenes-and-dialogue.md). |
| [../proto-ts/story/maps/](../proto-ts/story/maps/) | One story battle map per file, with triggers. See [battle-maps.md](battle-maps.md). |
| [../proto-ts/story/tests/](../proto-ts/story/tests/) | Given/when/then cases: `choice-effects.yaml`, `main-quest.yaml`, `build-fixes.yaml`, `owl-egg.yaml`. |
| [../proto-ts/src/story/types.ts](../proto-ts/src/story/types.ts) | `Condition`, `FlagTest`, `Effect`, `SkillCheck`, `FlagDef`, `Choice`, `ChoiceOption`, `Quest`, `QuestGoal`, `QuestStatus`, `StoryState`, `Story`, `MapTrigger`, `TriggerEvent`, `MAP_ACTIONS`. |
| [../proto-ts/src/story/load.ts](../proto-ts/src/story/load.ts) | `buildStory(files)` and `storyTests(files)`. |
| [../proto-ts/src/story/engine.ts](../proto-ts/src/story/engine.ts) | `newState`, `test`, `apply`, `refreshQuests`, `fillDefaults`, `currentGoal`, `offered`, `promptFor`, `optionsFor`, `sceneLines`, `sceneSpeakers`, `choose`, `fire`. |
| [../proto-ts/src/story/queue.ts](../proto-ts/src/story/queue.ts) | `nextQueued`, `offerScene`, `waitingQueued`, `shownMarks`, `marksForOldSave`: the queued cutscene or choice to show next (D-310). |
| [../proto-ts/src/story/validate.ts](../proto-ts/src/story/validate.ts) | `validate(story, { fieldFlags })`: one line per problem. |
| [../proto-ts/src/story/cases.ts](../proto-ts/src/story/cases.ts) | `StoryCase` and `runCase`: the given/when/then runner. |
| [../proto-ts/src/world/load.ts](../proto-ts/src/world/load.ts) | `withWorldFlags` (adds the field flags to the story) and `ensureWorldFlags`. |
| [../proto-ts/src/world/validate.ts](../proto-ts/src/world/validate.ts) | `validateWorld`: story references inside `world/` data (dialogue choices, effects, conditions). |
| [../proto-ts/src/world/reach.ts](../proto-ts/src/world/reach.ts) | `reachableContent`, `battlesReachable`, `questDeadEnds`: what a player can reach from the market. |
| [../proto-ts/src/rpg/session.ts](../proto-ts/src/rpg/session.ts) | `Session.effects`, `Session.choose`, `Session.d20`, `partyTags`, `newGameState`. |
| [../proto-ts/src/rpg/journal.ts](../proto-ts/src/rpg/journal.ts) | `mainQuests`, `questsByStatus`, `questLine`, `choicesForJournal`, `choiceRows`, `madeFromLog`, `choicesMade`, `standingWord`, `standingRows`, `logEntries`. |
| [../proto-ts/src/ui/journalView.ts](../proto-ts/src/ui/journalView.ts) | `openJournal`: tabs Quests, Choices made, People. |
| [../proto-ts/src/rpg/aftermath.ts](../proto-ts/src/rpg/aftermath.ts) | `battleAftermath`: XP, gold, bonds and the `battle_won` / `battle_lost` story events after a field battle. `replaceState`, `betLines`. |
| [../proto-ts/src/rpg/battles.ts](../proto-ts/src/rpg/battles.ts) | `FIELD_BATTLES` (with `storyMap`, `zones`, `foeGroups`), `storyEventsFor`, `openFieldBattle` (fires `battle_start`). |
| [../proto-ts/src/rpg/battleStory.ts](../proto-ts/src/rpg/battleStory.ts) | `watchBattle`, `battleStoryEvents`, `battleStoryStep`, `mapActionNotes`: the `round_start`, `foe_defeated` and `unit_enters_zone` events during a fight (D-312). |
| [../proto-ts/src/rpg/ending.ts](../proto-ts/src/rpg/ending.ts) | `fieldBeat`, `endScreenDue`, `endReached`, `endSummary`, `owlLine`, `closestPair`, `CODE_CUTSCENES`. |
| [../proto-ts/src/ui/endView.ts](../proto-ts/src/ui/endView.ts) | `openEnd`: the end-of-build screen. |
| [../proto-ts/tests/story.test.ts](../proto-ts/tests/story.test.ts) | `npm run story:check`: the checker plus every `story/tests` case. |

## How it works

### Load

1. `src/main.ts` loads every `../story/**/*.yaml` text with `import.meta.glob` and calls `buildStory`. Files that end
   in `flags.yaml`, `choices.yaml` and `quests.yaml` hold lists. Files under `cutscenes/` and `maps/` hold one item
   each. Files under `tests/` are skipped. Other files (`story/camp/*.yaml`) are parsed and ignored.
2. `withWorldFlags(story, world)` adds the field flags from `world/flags.yaml`, so a new game has their defaults.
3. A new game calls `newGameState`, which calls `newState(story, partyTags(party), partySkills(party))`: every flag
   at its default, every quest `hidden`, then `refreshQuests`.
4. A loaded game calls `ensureWorldFlags` and `fillDefaults(story, state.story)` in `begin`. New flags get their
   defaults and new quests start `hidden`, so old saves keep working (D-133). `repair` in `src/rpg/save.ts` adds
   missing queue lists. It sets missing `shown` marks to the end of each queue, and rebuilds a missing `made` list
   from the log's `Choice:` lines.

### Story state

`StoryState` lives in `GameState.story` and is saved with the game.

| Field | Meaning |
| --- | --- |
| `flags` | Flag id to value. Story flags and field flags share this map. Party gold is the `gold` flag (D-005). |
| `quests` | Quest id to `hidden`, `available`, `active`, `done` or `failed`. |
| `party` | Party tags for `party_has`: `mode:<mode>`, `class:<id>`, `race:<id>`, `role:<role>`. `Session.update` rebuilds them with `partyTags`. |
| `skills` | Best party bonus per skill, for `check` effects. `Session.update` rebuilds it with `partySkills`. Two names come from feats: `tracking` (best Survival of a hero with Track, absent without one) and `endurance` (best Con modifier, +4 for a hero with Endurance), D-307. |
| `cutscenes`, `offers`, `battles`, `mapActions` | Queues that effects push to. They only grow. |
| `shown` | `{ cutscenes, offers }`: how many entries of each queue the player has seen. The entries after the marks wait to show (D-310). |
| `made` | `[{ choice, option }]`: every choice the player made, oldest first. The Journal reads it (D-313). |

### Conditions

`test(cond, state)` in `engine.ts` reads a `Condition`:

- `{ flag, is | not | gte | lte | in }`: every key given must hold. `gte` and `lte` need an int flag.
- `{ quest, is }`: the quest has that status.
- `{ party_has: "<tag>" }`: the party has the tag.
- `{ all: [...] }`, `{ any: [...] }`, `{ none: [...] }`.
- No condition means true.

Dialogue adds `{ memory }`, `{ seen }` and `{ here }` (D-062). See [cutscenes-and-dialogue.md](cutscenes-and-dialogue.md).

### Effects

`apply(story, state, effects, d20)` runs effects in order. Each effect object has one key.

| Effect | What `apply` does |
| --- | --- |
| `set: { flag: value }` | Sets the flags. |
| `add: { flag: n }` | Adds `n` to int flags. A minus number takes away. |
| `quest: { id: status }` | Sets the status. When the status changes to `done` it runs the quest's `on_done`; to `failed`, its `on_fail`. |
| `cutscene: id` | Pushes the id to `state.cutscenes`. |
| `offer: id` | Pushes the id to `state.offers`. The choice shows to the player at the next moment in "Queued cutscenes and choices". |
| `battle: id` | Pushes the id to `state.battles`. |
| `map: action` | Pushes the action to `state.mapActions`. It must be in `MAP_ACTIONS`. |
| `check: { skill, dc, on_success, on_fail }` | Rolls `d20() + state.skills[skill]`. A total of `dc` or more runs `on_success`, else `on_fail`. |

After the list, `apply` calls `refreshQuests`. A hidden quest with `main: true` becomes `active` (D-132). A hidden
quest whose `unlock_when` now holds becomes `available`.

In the game, the d20 is `Session.d20()`. It comes from the run seed and a saved roll counter, so a save replays the
same rolls (D-009). `Session.effects` and `Session.choose` both run inside `Session.update`, so every view redraws.
`choose` adds `{ choice, option }` to `state.made`, which the Journal reads. `Session.choose` also writes the log line
`Choice: <choice> → <option>`.

### Choices

1. A choice is offered while its `when` holds (`offered`). Its options are the ones whose `when` holds
   (`optionsFor`). The prompt is the first of `prompts` whose `when` holds, else `prompt` (`promptFor`).
2. A choice reaches the player in three ways: a dialogue node with `choice: <id>` (D-063), a cutscene line
   `choice: <id>`, or an `offer: <id>` effect. See [cutscenes-and-dialogue.md](cutscenes-and-dialogue.md).
3. `choose(story, state, choiceId, optionId, d20)` throws when the choice or the option is not on offer now. Else it
   adds the pick to `state.made` and applies the option's `effects`.

### Queued cutscenes and choices

`cutscene` and `offer` effects only queue. `nextQueued(story, state)` in `src/story/queue.ts` gives the next entry
after the `shown` marks and moves the mark on: cutscenes first, then choices, each in queue order. It skips (and
counts as seen) a cutscene whose `when` fails now, and a choice that is not offered now or has no options now. A choice
plays as a scene with one `choice` line (`offerScene`), so the player picks it in the cutscene panel and the pick goes
through `Session.choose`.

`playQueued` in `src/main.ts` plays the next entry when a dialogue box closes, when a scene ends, when the field takes
input again (after a battle's result window, for example), and when a battle is built, before the fight starts, for
what its `battle_start` triggers queued (D-311). An entry that a trigger queues during a fight waits for the field.
[cutscenes-and-dialogue.md](cutscenes-and-dialogue.md) gives the details.

### Quests and the main quest

- Every quest starts `hidden`. `unlock_when` makes it `available`. Effects (`quest: { id: active }`) set any status.
- `main_story` has `main: true`. It is never hidden, takes no `unlock_when` and cannot be `later` (the checker
  enforces all three, D-131).
- `goals` list the steps in story order. `currentGoal` returns the last goal whose `when` holds. The first goal takes
  no `when`, so a quest with goals always has one. A goal may test a field flag such as `ford_cleared` (D-134).
- The main quest goals in this build: `meet_saldana`, `search_forge`, `forge_empty`, `show_contract`, `honor_duel`,
  `to_the_ford`, `answer_saldana`, `answer_saldana_after_owl`, `chapter_done`, `chapter_done_after_owl`,
  `crypt_done`, `crypt_done_after_owl`, `trials_going`, `rank_d` (D-135, D-210, D-325). Each `*_after_owl` goal is the
  same step once the owl egg quest is done. It comes right after its pair, so it wins when both hold. The
  `chapter_done` and `crypt_done` goals send the party to Lyra for floor 1 of the trials. `trials_going` holds for
  floors 2 to 5, and `rank_d` is the end of this build.
- `later: true` marks a quest whose content is not in this build. Its unlock rules still run. The Journal leaves it
  out while it is `available`, and lists it under "Promises" once a choice makes it active (D-157, D-316).

### Battles and triggers

A story map in `story/maps/` has `triggers`. `fire(story, state, mapId, event, d20, opts)` runs every trigger of that
map for the event, in file order. It skips a trigger whose `round` or `target` does not match, whose `once` id is in
`opts.fired`, or whose `when` fails.

A field battle uses the triggers of the story map that its `FIELD_BATTLES` entry names in `storyMap`. In this build
that is `market_duel` and `gravewatch_crypt`. The game fires every event kind (D-312):

| Event | Where it fires | Options |
| --- | --- | --- |
| `battle_start` | `openFieldBattle` in `src/rpg/battles.ts`, before the battle is built. Map actions queued here go to `startFieldBattle` (D-118). Cutscenes and choices queued here play before the fight. | |
| `round_start` | `battleStoryStep` in `src/rpg/battleStory.ts`, once for each new round, round 1 too. A fight that runs several rounds between two checks fires each round in order. | `round` |
| `foe_defeated` | `battleStoryStep`, once for each foe that goes down (its unit id), and once for each group in `FieldBattle.foeGroups` when its last member is down (the group id). | `target` |
| `unit_enters_zone` | `battleStoryStep`, when a hero steps onto a square of a zone in `FieldBattle.zones` from outside it. | `target` |
| `battle_won`, `battle_lost` | `battleAftermath` in `src/rpg/aftermath.ts`. | |

During a fight the battle scene calls `BattleHooks.story` with each HUD refresh. `main.ts` passes the battle to
`battleStoryStep` with a watch (`watchBattle`) that remembers the last round, the foes and groups already down, the
zone each hero stands in and the `once` triggers that ran. A call with no change fires nothing. `endBattle` makes one
last call before the aftermath, so the last foe down fires before `battle_won`.

Map actions that reach a fight in progress show as a toast when `mapActionNotes` has a line for them. Only
`saldana_ends_duel` has one: at the start of round 8 of the market fight (`saldana_stops_it`) the player reads that
this is the last round. The fight's own rule still ends it (`DuelBattle` in `src/rpg/arenas.ts`), so auto-battles and
balance runs, which run no story, end the same way.

A flag to set on a win goes in a `battle_won` trigger or in the field trigger's `on_win` (`world/maps`). The old
`FieldBattle.winFlag` field is gone: no code read it, and `gravewatch_approach.yaml`'s `on_win` sets `ford_cleared`.

`battleAftermath` works on a copy of the state, through a `Session` with no listeners, and returns a new state that
`main.ts` copies in with `replaceState` (D-153). The order is fixed, because story dice use the run's roll counter:

1. Release the held battle (`releaseBattle`). Copy hit points and used items back.
2. On a win: count the victory, give `xpEach` to every hero, fallen ones too (D-180), and grow camp bonds.
3. Downed heroes wake with 1 HP (D-014). After the market bet the whole party heals (D-283).
4. Run the story events (`battle_won` or `battle_lost`).
5. On a win: the battle's gold, the field trigger's `on_win` effects (`afterBattle` in `src/world/field.ts`), the
   level-up line.
6. One log line.

### The end of this build

`afterOverlays` in `src/main.ts` asks `fieldBeat(state)` each time the field takes input again.

1. After the ford is won (`ford_cleared`) and before the crypt is cleared, while `crypt_door` is `none`, the beat is
   the `crypt_door` cutscene. It plays only on `gravewatch_approach` (`CRYPT_MAP`, D-163). On other maps there is no beat.
2. Else `endScreenDue(flags)` decides. The `ford` screen is due once when `crypt_door` is `later`. The `crypt` screen
   is due once when `crypt_cleared` is true. The `trials` screen is due once when `guild_rank` is D or higher (floor 5
   of the trials sets it), and it comes before the crypt scene check. It ends Act 1. The `fortress` screen is due once
   when `mamama_counsel` is true (the clan hall scene at the end of Act 2 sets it), and it comes first. It is the end
   of this build (D-342). `end_shown` remembers which screen showed.
3. `openEnd` calls `endReached`, which sets `end_shown`. Only the `trials` screen sets every main quest to `done`
   through a quest effect, so `on_done` runs (D-187). The `ford` and `crypt` screens are "story so far" stops: they
   point to Lyra, and the main quest stays active (D-325).
4. `endSummary` builds the lines from the flags: the Theodogre case, the bet, the axe, Saldana's job, the lost boy,
   the ford, the crypt, `owlLine` and `closestPair` (D-212).

### The Journal

`openJournal` has three tabs. It redraws on every session change.

| Tab | Source |
| --- | --- |
| Quests | `mainQuests` on top with a "Goal:" line (D-136). Then `questsByStatus` groups side quests: Active, Available, Done, Failed, Promises. Done and failed quests show "Outcome:" with the last goal (D-216) and hide branch notes (D-081). |
| Choices made | `choicesForJournal(state, story)` reads `state.story.made` (D-313). A state with no list falls back to the `Choice:` log lines (`madeFromLog`). |
| People | `standingRows` from `GameState.npcs`, with `standingWord` (-3 hostile, -2 and -1 cold, 0 neutral, 1 warm, 2 friendly, 3 devoted, D-076). |

`questLine` shows a branch note only when it starts with `<flag> is <value>:` (or `is N or more:`, `is N or less:`)
and the flag matches. It cuts the prefix. Notes in any other form always show (D-075).

### What the checkers enforce

`validate(story, { fieldFlags })` returns one line per problem:

- Unknown flag, quest, quest status, cutscene, choice, map or map action anywhere in a condition or an effect.
- A value that does not fit its flag type or enum values. `gte`, `lte` and `add` on a flag that is not an int.
- An effect object with more or fewer than one key. Duplicate ids of choices, quests, cutscenes, maps, options,
  goals and triggers.
- A choice with no options; an option with no effects; an option without `short_term` and `long_term`.
- Main quest rules (above). A goal with no text. A first goal with a `when`.
- Cutscene rules: speakers in the cast, known line kinds, staging lines only with `staged: true`.
- A story flag that no choice, quest, cutscene or map uses.
- A condition that tests a story flag that no story effect changes. Field flags are exempt (D-134).

`validateWorld` (in `tests/world.test.ts`, not in `npm run story:check`) checks the same references inside `world/`
data, and refuses a field flag id that is also a story flag. `questDeadEnds` (in `tests/owl-egg.test.ts`) refuses a
quest that a player can open but no reachable effect can finish, unless it is `later`.

### Content that is data only in this build

The checkers and the story tests cover this content, but no path in the game reaches it.

| Content | Why it is not reachable |
| --- | --- |
| Quests `hellforge`, `pact_in_the_steel`, `the_admirer`, `rivals_no_more`, `bad_blood` | `later: true`. |
| Map actions `show_next_arc`, `cure_paralysis_party`, `show_enemy_intent`, `mephits_hold_position`, `end_trial_early` | The trial floors queue them, but no code reads them. The mephits hold their ground through `guardsWithin`, and a hero on the exit ends a floor through `TrialBattle`, so the fight plays as the action says. |

The trial floors are in play since D-325 (lore fixes: D-326): see "The guild trials" below. Act 2 is in play since
D-340: see "Act 2: The Stolen Fortress" below. The quests in play are `main_story`, `theodogre_forge`, `giant_owl_egg`,
`return_to_saldana` and `stolen_fortress`. The choices in play are `market_dispute`, `duel_terms`, `axe_sale`,
`lost_boy`, `saldana_job`, `crypt_door`, `sponsorship`, `evening_before_trials`, `second_croc`, `crypt_strategy`,
`warn_haterades`, `whereza_guest` and `goblin_chief`.

### The guild trials (D-325)

Lyra Keswick (`world/dialogue/lyra.yaml`) opens the trials once the ford is clear. She offers `sponsorship` first (the
Arcane Eye; the entry fee comes in purple ink, see The Admirer below), then `evening_before_trials`, then one floor at a
time. Each floor is a `FIELD_BATTLES` entry with its own grid (`src/data/depths.ts`) and a `TrialBattle`
(`src/rpg/trials.ts`): it is won when every foe is down, or when a standing hero reaches the exit square.

| Floor | Battle and story map | Goal | Foes |
| --- | --- | --- | --- |
| 1 | `storm_cavern` | Reach the far exit. | Storm (air) elementals, dire rats. |
| 2 | `fungal_mire` | Fell the first crocodile; then the exit opens. | Two giant crocodiles (softer on Story and Normal). `second_croc` comes before the fight; the bounty closes at round 5. |
| 3 | `frozen_hall` | Reach the north exit, or clear the hall. | Ice mephits that hold their ground. |
| 4 | `ember_rift` | Cross the ash to the exit. | Thoqquas. |
| 5 | `sandstorm_crypt` | Reach the True Exit, or fell the mummy commander. | The commander, sleeping mummies, a ghoul battalion behind Gate B. `crypt_strategy` comes before the fight. |

Each floor adds its XP to the story flag `xp`. `battleAftermath` pays any `xp` that no hero has had yet to every hero,
and keeps the total paid in `GameState.storyXpPaid`. Floor 5 sets `guild_rank: D`, and the rank D end screen follows.

The Admirer: the purple figure is Saldana's agent. The story hints it (the purple ink on the fee slip, a figure in a
purple-trimmed cloak at the True Exit) and never says it. See the writers' comment on `the_admirer` in
`story/quests.yaml`.

### Act 2: The Stolen Fortress (D-340)

With rank D, Lyra Keswick (`world/dialogue/lyra.yaml`, node `rank_d`) gives the rank C job for the old fortress and a
scry tag: field flag `fortress_job`, quest `stolen_fortress` active. A party that rushed for the boy at rank F already
has the quest active; its first goal sends it to the trials, and the trail stays shut until rank D.

| Step | Where | What it reads and sets |
| --- | --- | --- |
| Whereza asks to come | `world/dialogue/lost_boy.yaml` node `come_along`, choice `whereza_guest` | Only when `lost_boy` is `helped` or `rushed`. `whereza: joined` puts him in both fights as a guest (D-341). |
| The goblin trail | `world/maps/north_road.yaml`, object `fortress_trail` on the west exit | Blocks the exit until `guild_rank` is D or higher and `fortress_job` is true. |
| The dying goblin | `world/dialogue/dying_goblin.yaml` on `world/maps/fortress_road.yaml` | Water: `dying_goblin: talked`, `supply_door: true`, and where Whoseya is (`mother_clock`). |
| The way in | `fortress_gate.yaml`, `supply_door.yaml` | `fortress_entry: gate` or `supply`, then the battle `fortress_yard`. |
| The yard | story map `fortress_yard` | `enter_by_supply_door`, `whereza_joins` at the start. A hero on the cracked ring: `scry_tags` +1 and `throw_scry_tag`. Won: `fortress_yard: true`, cutscene `fortress_yard_taken`. |
| The cells | cutscene `fortress_yard_taken` | The scry tag if nobody threw it. `mother_clock` 1 or less: `whoseya: freed`. `lost_boy` ignored: the party searches every cell. |
| The keep | `keep_door.yaml`, story map `fortress_keep` | `keep_alerted` when `lost_boy` is `ignored`. Won: cutscene `keep_taken`. |
| The chief | cutscene `keep_taken`, choice `goblin_chief` | `whoseya: freed` if she was in the keep. `slay`: 300 gp. `take`: 100 gp and cutscene `chief_questioned`. Then `mamama_hall`. |
| The clan hall | cutscene `mamama_hall` | `mamama_counsel: true`, `guild_rank: C`, `stolen_fortress: done`. The `fortress` end screen follows. |

The maps, foes and the guest are in `src/data/fortress.ts` and `src/rpg/fortress.ts`; see
[battle-maps.md](battle-maps.md). Reveal plan clues 7 (the watch) and 9 ("Later") are in `mamama_hall`.

## Data shape

### Flag

```ts
interface FlagDef { type: 'bool' | 'int' | 'enum'; default: Value; values?: string[]; about: string }
```

```yaml
# story/flags.yaml, flag crypt_door
  crypt_door:      { type: enum, values: [none, entered, later, resting], default: none, about: "What the party did at the crypt door across Gravewatch Ford: not there yet, went in, left it for later, or went to rest first." }
```

### Choice

```ts
interface Choice { id; title; source; when?: Condition; prompt; prompts?: Array<{ when; text }>; options: ChoiceOption[] }
interface ChoiceOption { id; text; when?: Condition; effects: Effect[]; short_term: string; long_term: string }
```

```yaml
# story/choices.yaml, choice crypt_door (two of its three options)
  - id: crypt_door
    title: "The crypt door"
    source: "Invented for the game from the prototype's second fight: the mummy in the graveyard at Gravewatch Ford (src/scenario.ts)"
    when: { all: [ { flag: ford_cleared, is: true }, { flag: crypt_cleared, is: false } ] }
    prompt: "A crypt door stands open in the graveyard across Gravewatch Ford. A mummy walks inside. It is the hardest fight on this side of the river."
    options:
      - id: face_it
        text: "Go into the crypt and face what is inside."
        effects:
          - set: { crypt_door: entered }
          - battle: gravewatch_crypt
        short_term: "A hard fight against a mummy. ..."
        long_term: "A win puts the dead of Gravewatch to rest. A loss sends the party back to the riverbank, and the door stays open for another try."
      - id: later
        text: "Leave it for now."
        when: { flag: crypt_door, not: later }
        effects:
          - set: { crypt_door: later }
        short_term: "The party stays on the riverbank. The crypt door stays open, so you can come back to it."
        long_term: "This is the end of the story so far. You can keep exploring and face the crypt later."
```

(`short_term` of `face_it` is cut here.)

### Quest

```ts
interface Quest {
  id; title; source; summary;
  main?: boolean; goals?: QuestGoal[]; unlock_when?: Condition; branches?: string[];
  on_done?: Effect[]; on_fail?: Effect[]; later?: boolean;
}
interface QuestGoal { id: string; when?: Condition; text: string }
```

```yaml
# story/quests.yaml, quest return_to_saldana (the whole entry)
  - id: return_to_saldana
    title: "Return to Saldana"
    source: "story/key-decision-points.md, Decision 2 option 3"
    unlock_when: { flag: saldana_job, is: refused }
    summary: "The party can go back to Saldana's audience hall and take the job after all."
    on_done:
      - set: { saldana_job: waiting }
```

### Story test case

```ts
// src/story/cases.ts
interface StoryCase {
  name: string;
  given?: { flags?; quests?; party?: string[]; skills?; rolls?: number[] };
  when?: Array<{ choose: 'choice.option' } | { event: { map; on; round?; target? } } | { quest: { id: status } }>;
  then: { flags?; quests?; offered?; not_offered?; options?; cutscenes?; offers?; battles?; map_actions?;
          goals?: Record<string, string>; speakers?: Record<string, string[]>; error?: string };
}
```

```yaml
# story/tests/choice-effects.yaml, the first case
  - name: "A second witness opens the zone of truth"
    when:
      - choose: market_dispute.second_witness
    then:
      flags: { theodogre_case: witnessed, saldana_favor: 1 }
      cutscenes: [zone_of_truth]
      offered: [duel_terms]
```

`runCase` starts from `newState`, applies `given`, refreshes quests, runs the `when` steps, then compares each `then`
key. `flags` and `quests` compare only the keys listed. `cutscenes`, `offers`, `battles` and `map_actions` compare the
whole queue. A `check` takes its d20 from `given.rolls` in order; a case that runs out of rolls fails. The cases run on
the story with the field flags (`withWorldFlags`), as the game does.

## How to add a new flag

1. Decide where the flag lives. Put it in `story/flags.yaml` when a choice, quest, cutscene or story map uses it. Put
   it in `world/flags.yaml` when only `world/` data (dialogue, field triggers, chests) sets it (D-061, D-192). The
   story checker counts only story files as users, and refuses a story flag that a condition tests but no story
   effect changes.
2. Add one line: `<id>: { type, default, about }`, plus `values` for an enum. Use a new id. `validateWorld` refuses an
   id that is in both files.
3. Use the flag in a condition or an effect.
4. If code reads the flag, read it from `state.story.flags`. Old saves get the default from `fillDefaults` and
   `ensureWorldFlags`.
5. Run `npm run story:check` and `npx vitest run tests/world.test.ts`.

## How to add a new choice

1. Add an entry under `choices:` in `story/choices.yaml`: `id`, `title`, `source`, `prompt`, and `options`. Add `when`
   if the choice is offered only at some story points.
2. Give each option an `id`, `text`, at least one effect, `short_term` and `long_term`. The player reads the two texts
   behind "What could this lead to?" in a dialogue, so write what the player sees, in plain words.
3. Offer the choice: add `choice: <id>` to a dialogue node in `world/dialogue/`, with `after` entries per option id,
   or add a `choice: <id>` line to a cutscene, or queue it with an `offer: <id>` effect (it shows as its own panel at
   the next moment in "Queued cutscenes and choices").
4. Add cases to `story/tests/choice-effects.yaml` (or a new file in `story/tests/`) for each option.
5. Run `npm run story:check`, `npx vitest run tests/world.test.ts tests/dialogue.test.ts`.

## How to add a new quest

1. Add an entry under `quests:` in `story/quests.yaml`: `id`, `title`, `source`, `summary`.
2. Open it with `unlock_when`, or with a `quest: { <id>: active }` effect in a choice or a dialogue option.
3. Add `goals` (first goal without `when`) so the Journal shows a current goal. Add `branches` notes in the form
   `<flag> is <value>: <text>` so they show only when they apply.
4. Give the player a way to finish it: an effect that sets `done` or `failed`. Add `on_done` or `on_fail` effects for
   the rewards. If the content is not built yet, add `later: true`. `questDeadEnds` fails otherwise.
5. For a main quest goal, add a `story/tests` case with `then: { goals: { main_story: <goal id> } }`.
   `tests/main-quest.test.ts` requires one case per goal.
6. Run `npm run story:check` and `npx vitest run tests/owl-egg.test.ts tests/story-build.test.ts tests/journal.test.ts`.

## How to add a story test case

1. Open a file in `story/tests/` (or make a new `.yaml` file there). Cases go in a top-level `tests:` list.
2. Write `name`. Add `given` only for what differs from a new game. Add `rolls` when a step rolls a check.
3. List the `when` steps: `choose: <choice>.<option>`, `event: { map, on, round, target }` or `quest: { <id>: <status> }`.
4. Write `then` with only the keys the case is about. Use `error: <text>` to test that a step must fail.
5. Run `npm run story:check`. Each case is one Vitest test, named by `name`.

## Tests

| File | What it checks |
| --- | --- |
| `tests/story.test.ts` | `npm run story:check`. `validate` on the real story returns no problems. Every case in `story/tests/` passes. |
| `tests/main-quest.test.ts` | The main quest is active in a new game and in an old save; goals move on with the story; one case per goal. |
| `tests/journal.test.ts` | `questsByStatus`, branch notes, `choicesMade`, standing words and rows, `logEntries`. |
| `tests/story-queue.test.ts` | On a small story with no YAML (runs without the yaml package): `nextQueued`, a queued choice and its pick, in-battle events (`battleStoryEvents`, `battleStoryStep`, `mapActionNotes`), `state.made` and `choicesForJournal`, save repair of `shown` and `made`. |
| `tests/story-queue-data.test.ts` | On the real story: every trigger of a story map tied to a field battle can fire and names a real foe, zone or group; no `winFlag`; the market fight's round 8 warning; a played crypt fight fires every round and the mummy down; trial-floor triggers queue `second_croc` and `the_true_exit`; an old save gets `made` from its log. |
| `tests/story-build.test.ts` | Story fixes: Tamsin's lines after the duel, the Zone of Truth per party mode, Oriel's price, the forge search, quests with no content filed as `later`, and more. |
| `tests/owl-egg.test.ts` | The owl egg quest through dialogue and the field, and `questDeadEnds(story, world)` is empty. |
| `tests/react.test.ts` | The main quest names Hesper after the ford; the end screen owl line and closest pair, in order; people remember the owl job. |
| `tests/aftermath.test.ts` | `battleAftermath`: XP for fallen heroes, gold once per win, 1 HP wake, the level-up line, the bet with Theodogre and its story dice. |
| `tests/dialogue.test.ts` | Story choices made through dialogue give the same results as `story/tests`. |
| `tests/world.test.ts` | `validateWorld` on the real data and on broken data. |

```sh
cd proto-ts
npm run story:check
npx vitest run tests/main-quest.test.ts tests/journal.test.ts tests/story-build.test.ts tests/owl-egg.test.ts tests/world.test.ts
```

Browser scripts in CI: `scripts/browser-story-end.mjs` plays the story to the end screen. `scripts/browser-walk.mjs`
plays the market case and the bet by real input. `scripts/browser-bet-loss.mjs` loses the bet and checks the story
goes on. `scripts/browser-owl-camp.mjs` plays the owl egg quest.

## Known gaps

- A cutscene or a choice that a trigger queues during a fight shows only after the fight. The fight does not stop
  for it, so the trial choices (`second_croc`, `crypt_strategy`) are offered at `battle_start` (D-325).
- The battle AI never walks to a floor exit. Auto-battles and win-rate tests win a trial floor only by force.
- The story checker counts a flag as used only by story files. A story flag that only `world/` data uses fails the
  check; it must be a field flag.
- `npm run story:check` does not run `validateWorld`. A broken reference in `world/` data passes it and fails
  `tests/world.test.ts`.
- `blessing_coordination` is set when the bet is won, but no code reads it. The flag's `about` text describes a
  feature that is not built.
- An old save (before 2026-12-15) gets its choices made back from the log, which keeps only the last 200 lines. A
  choice whose log line had already dropped off stays missing from the Journal of that save.
- `source` and `location` fields are writer notes. No code reads them, and some point to campaign files that are not in
  this repo (for example `story/key-decision-points.md`).
- Painted maps for the five trial floors do not exist yet. They draw from tiles only.

## Related

- [cutscenes-and-dialogue.md](cutscenes-and-dialogue.md): how choices and effects reach the player.
- [battle-maps.md](battle-maps.md): story maps, triggers and `FIELD_BATTLES`.
- [field-map.md](field-map.md): field flags, field triggers, gates.
- [saves.md](saves.md): `GameState`, `repair`, old saves.
- [encyclopedia.md](encyclopedia.md), [testing.md](testing.md), [ci-and-deploy.md](ci-and-deploy.md).
- Decisions: D-005, D-009, D-014, D-061, D-062, D-063, D-075, D-076, D-081, D-118, D-131 to D-137, D-153, D-157,
  D-163, D-180, D-187, D-190, D-192, D-210, D-212, D-216, D-283, D-310 to D-314.
