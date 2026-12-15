# Cutscenes, dialogue and camp talks

This system shows every scripted scene and every conversation in the game. A player talks to a person on the
field map and reads lines in a dialogue box at the bottom of the screen. A cutscene plays a short scene with
narration, spoken lines, effects and one story choice. A staged cutscene plays the same scene on the field map:
the characters walk, the camera pans and the lines show as speech bubbles. Camp talks are short support
conversations between two heroes, opened from the menu. In the code, dialogue is a pure runner
(`src/world/dialogue.ts`) with an HTML view (`src/ui/dialogueView.ts`). Cutscenes are story data
(`story/cutscenes/*.yaml`) that `src/ui/cutsceneView.ts` or `src/ui/stagedCutscene.ts` plays. Camp talks are
YAML files in `story/camp/` that `src/rpg/camp.ts` reads and `src/ui/campView.ts` shows. All three are HTML over
the Phaser canvas (D-003).

All paths below are relative to `proto-ts/` unless a link says otherwise.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/story/cutscenes/](../proto-ts/story/cutscenes/) | One cutscene per YAML file: `crypt-door.yaml`, `zone-of-truth.yaml` (staged), `arcane-eye-callin.yaml`, `the-true-exit.yaml`. |
| [../proto-ts/story/README.md](../proto-ts/story/README.md) | Writer's guide: cutscene lines, speakers, the staging line table. |
| [../proto-ts/src/story/types.ts](../proto-ts/src/story/types.ts) | `Cutscene`, `CutsceneLine`, `STAGING_KINDS`, `Square`, `Facing`. |
| [../proto-ts/src/story/engine.ts](../proto-ts/src/story/engine.ts) | `sceneLines`, `sceneSpeakers`, `apply` (the `cutscene` effect queues an id). |
| [../proto-ts/src/story/validate.ts](../proto-ts/src/story/validate.ts) | Story checker: cutscene speakers, line kinds, staging lines, `enter`. |
| [../proto-ts/src/ui/cutsceneView.ts](../proto-ts/src/ui/cutsceneView.ts) | `openCutscene` (the panel), plus `speakerName`, `speakerLook`, `choiceButtons`, `playable`, `isStaging`, `CutsceneOpts`. |
| [../proto-ts/src/ui/stagedCutscene.ts](../proto-ts/src/ui/stagedCutscene.ts) | `openStagedCutscene` and the `Stage` interface that the field implements. |
| [../proto-ts/src/game/WorldScene.ts](../proto-ts/src/game/WorldScene.ts) | The `stageBegin`, `stageHead`, `stageMove`, `stageFace`, `stageCamera`, `stageFlash`, `stageHurry`, `stageEnd` methods. |
| [../proto-ts/src/main.ts](../proto-ts/src/main.ts) | `playCutscene`, `playScene` (picks staged or panel), `playQueued`, `fieldHooks().talk`, `afterOverlays`, the `__eldoria` test hooks. |
| [../proto-ts/src/story/queue.ts](../proto-ts/src/story/queue.ts) | `nextQueued`, `offerScene`, `waitingQueued`, `shownMarks`, `marksForOldSave`: which queued cutscene or choice shows next (D-310). |
| [../proto-ts/src/rpg/ending.ts](../proto-ts/src/rpg/ending.ts) | `CRYPT_CUTSCENE`, `CODE_CUTSCENES`, `fieldBeat`: the one cutscene that code plays. |
| [../proto-ts/world/dialogue/](../proto-ts/world/dialogue/) | One dialogue tree per NPC (or per placement). The note at the top of `veras.yaml` sums up the format. |
| [../proto-ts/world/npcs.yaml](../proto-ts/world/npcs.yaml) | NPC registry: name, look (colour, shape, sprite), home map, bio, Encyclopedia id. |
| [../proto-ts/src/world/types.ts](../proto-ts/src/world/types.ts) | `DialogueTree`, `DialogueNode`, `DialogueOption`, `ChoiceFollow`, `DialogueCondition`, `MemoryTest`, `Opens`, `NpcDef`, `NpcPlacement`, `KNOWN`. |
| [../proto-ts/src/world/dialogue.ts](../proto-ts/src/world/dialogue.ts) | The runner: `startDialogue`, `DialogueRun`, `treeFor`, `hasNews`, `choiceHint`, `fillText`, `TEXT_VARS`. |
| [../proto-ts/src/world/npcs.ts](../proto-ts/src/world/npcs.ts) | NPC memory: `memoryOf`, `ensureMemory`, `recordMeeting`, `changeStanding` (clamped to -3..3). |
| [../proto-ts/src/world/load.ts](../proto-ts/src/world/load.ts) | `buildWorld`, `loadWorld`, `withWorldFlags`, `ensureWorldFlags`. |
| [../proto-ts/src/world/validate.ts](../proto-ts/src/world/validate.ts) | World checker `validateWorld`: dialogue trees, NPC registry, staged cutscene maps and squares. |
| [../proto-ts/src/ui/dialogueView.ts](../proto-ts/src/ui/dialogueView.ts) | `openDialogue` (the talk box) and `openNote` (signs and notes). `DialogueHooks`. |
| [../proto-ts/src/ui/portrait.ts](../proto-ts/src/ui/portrait.ts) | `face` and `portraitUrl`: the speaker's face in the dialogue box and the cutscene panel. |
| [../proto-ts/src/ui/dialogue.css](../proto-ts/src/ui/dialogue.css) | Styles for the dialogue box, the cutscene panel, the staged bubbles and the Skip button. |
| [../proto-ts/src/ui/gbaPad.ts](../proto-ts/src/ui/gbaPad.ts) | The on-screen pad: A, the d-pad and Start in dialogue and cutscenes (D-287). |
| [../proto-ts/story/camp/](../proto-ts/story/camp/) | Camp talks, one file per pair of heroes, and a `README.md` with the format. |
| [../proto-ts/src/rpg/camp.ts](../proto-ts/src/rpg/camp.ts) | Bonds, support ranks, `parseCampTalks`, `talkProblems`, `campPairs`, `talkLines`, `seeTalk`. |
| [../proto-ts/src/ui/campView.ts](../proto-ts/src/ui/campView.ts) | `openCamp` (the Camp window) and `campTalks` (loads `story/camp/*.yaml`). |
| [../proto-ts/src/ui/camp.css](../proto-ts/src/ui/camp.css) | Camp window styles. |
| [../proto-ts/tests/dialogue.test.ts](../proto-ts/tests/dialogue.test.ts) | Dialogue runs, story choices in conversation, NPC memory, choice hints. |
| [../proto-ts/tests/world.test.ts](../proto-ts/tests/world.test.ts) | Runs `validateWorld` on the real data, and on broken data. |
| [../proto-ts/tests/story.test.ts](../proto-ts/tests/story.test.ts) | `npm run story:check`: the story checker and the `story/tests` cases (cutscene queues and speakers). |
| [../proto-ts/tests/camp.test.ts](../proto-ts/tests/camp.test.ts) | Bonds, ranks, support bonus, talk files, the camp list. |
| [../proto-ts/tests/react.test.ts](../proto-ts/tests/react.test.ts) | NPC lines that react to the owl job, and the camp talk word guard (D-214). |
| [../proto-ts/scripts/browser-cutscene.mjs](../proto-ts/scripts/browser-cutscene.mjs) | Browser check of the panel and the staged scene with the pad at 390x844 (D-287). |

## How it works

### Dialogue: from a tap to a closed box

1. The player bumps an NPC on the field. `WorldScene` pauses and calls the `talk(npcId)` hook. In
   `src/main.ts`, `fieldHooks().talk` unlocks the Encyclopedia entry `npcEntryId(npcId)` and calls
   `openDialogue(host, session, npcId, hooks, { world })`.
2. `openDialogue` calls `startDialogue(world, session.story, session.state, npcId, place, actions)`. The
   `actions` object sends story effects to `session.effects`, story choices to `session.choose`, and memory
   changes to `session.update`. It also unlocks the NPC's `codex` id from `world/npcs.yaml`.
3. The `DialogueRun` constructor calls `ensureWorldFlags`, then `treeFor(world, npcId, mapId)`. The tree id is the
   placement's `dialogue` key on that map, or the NPC id.
4. `pickRoot` takes the first node with `root: true` whose `when` holds. A root with `once: true` is skipped when
   its id is in the NPC's `seen` list. If no root fits, the constructor throws.
5. `recordMeeting` adds 1 to `met` and sets `lastPlace`. It returns the values from before the talk. The
   `memory: met` and `memory: lastPlace` conditions read these old values, so the current talk does not change
   them (D-062).
6. `enter(node)` builds a `NodeView`:
   - Each line is a string, or `{ text, when, once }`. A `once` line shows only the first time the node shows.
     `{name}`, `{lastPlace}` and the `TEXT_VARS` keys (`respec_gp_per_level`, `respec_gp_level3`) are filled in by
     `fillText` (D-162).
   - If the node has `choice: <id>` and that story choice is offered (`offered`), its options come first, from
     `optionsFor`. Each option carries `shortTerm`, `longTerm` and a `choiceHint` (D-063, D-101).
   - Plain `options` come next. An option with `once: true` hides after it is picked once.
   - A node that shows no options (none written, or none whose `when` holds) gets one option, "Goodbye.", that ends the talk.
7. `DialogueRun.choose(index)` runs the pick:
   - A story choice option calls `act.choose(choiceId, optionId)`, then follows `after[optionId]`, else
     `after._`, else ends the talk.
   - A plain option follows its own `goto`, `end`, `effects`, `standing` and `opens`.
   - `standing` goes through `changeStanding` (clamped to -3..3). `opens` (a shop or the respec view) ends the
     talk and is stored in `run.opens`.
8. `dialogueView.ts` types each line on at 2 characters every 22 ms (`TYPE_MS`). With reduced motion the line shows
   at once. A tap on the box, Enter or Space finishes or advances the line. Number keys pick an answer. Esc closes.
   Options ignore a key echo for a short time after they show (`keyEchoes`, D-215).
9. A story choice option shows a "?" button, "What could this lead to?". It shows the `short_term` and
   `long_term` text for that choice only (D-101).
10. `close()` runs the hooks in this order: one `cutscene` hook for each cutscene id that the talk queued, one
    `battle` hook for each battle id that the talk queued, then `shop`, then `respec`, then `closed`. In the game the
    `cutscene` hook calls `playQueued`. The first call plays the queue. The other calls find a scene open and do
    nothing, because the end of each scene plays the next one.

### How a dialogue line leads to a choice, a cutscene or a battle

| What the writer adds | Where | What happens |
| --- | --- | --- |
| `choice: market_dispute` on a node, plus `after:` | `world/dialogue/*.yaml` | The options of the story choice show in the box. `Session.choose` runs the option's effects. `after` picks the next node. |
| `cutscene: zone_of_truth` in a choice option's `effects` | `story/choices.yaml` | `apply` pushes the id to `state.story.cutscenes`. When the box closes, the `cutscene` hook calls `playQueued`, which plays it. |
| `cutscene: <id>` in a plain option's `effects` | `world/dialogue/*.yaml` | The same as above. |
| `battle: market_duel` in a choice option's `effects` | `story/choices.yaml` | `apply` pushes the id to `state.story.battles`. When the box closes, the `battle` hook calls `startBattle`. If a cutscene is open, the id waits in `pendingBattles`. |
| `offer: <choice id>` in any `effects` | Either | `apply` pushes the id to `state.story.offers`. The choice shows as its own panel when the field takes input again, or when the scene that is open ends (see "Queued cutscenes and choices"). |
| `battle: owl_roost` in a plain option's `effects`, or in a `check`'s `on_fail` | `world/dialogue/owl_nest.yaml` | The same as above. A story file cannot name `owl_roost`: the story checker accepts only story map ids in `battle`. The world checker also accepts `KNOWN.battles`. |
| `check: { skill, dc, on_success, on_fail }` in an option's `effects` | Either | `apply` rolls `d20 + state.skills[skill]` with the run's seeded die. The world checker requires the option text to say `(<Skill name> check, DC <n>)` (D-232). |

`startBattle` in `src/main.ts` starts only ids that are keys of `FIELD_BATTLES` in `src/rpg/battles.ts`. Any other id
shows a toast, "There is no battle called ... yet." See [battle-maps.md](battle-maps.md).

### Cutscenes: which view plays a scene

`playScene(scene)` in `src/main.ts` pauses the field and sets `cutsceneOpen`. It plays the staged view only when all
of these hold: the cutscene has `staged: true`, the game is in field mode, the `world` scene is active, and the party
stands on the cutscene's `map`. Otherwise it plays the panel. `playCutscene(id)` finds the cutscene in
`story.cutscenes` and calls `playScene`.

Four things start a scene:

- `playQueued`, for the next queued cutscene or choice (see the next section).
- `afterOverlays`, when nothing is queued and `fieldBeat(state)` in `src/rpg/ending.ts` returns
  `{ kind: 'cutscene', id: 'crypt_door' }`. That is right after Gravewatch Ford is won, on `gravewatch_approach` only
  (D-163).
- `startBattle`, for the scenes that the battle's `battle_start` triggers queued. They play before the fight.
- The test hook `window.__eldoria.cutscene(id)`.

When the scene ends, `onDone(battles)` adds the battles that the scene queued to `pendingBattles`. Then the next
queued cutscene or choice plays, if there is one. When the queue is empty, the first of `pendingBattles` starts. If
there are none, the field resumes (D-019). A scene that plays before a fight ends differently: when the queue is
empty, that fight starts, and a battle that the scene queued does not start (one fight already waits).

### Queued cutscenes and choices

A `cutscene` effect pushes an id to `state.story.cutscenes`. An `offer` effect pushes a choice id to
`state.story.offers`. The lists only grow. `state.story.shown` counts how many entries of each list the player has
seen (D-310). `nextQueued(story, state)` in `src/story/queue.ts` takes the next entry and moves the count on:

1. Cutscenes first, in queue order, then choices, in queue order.
2. A cutscene plays when it exists and its `when` holds now. A choice shows when it is offered now (`offered`) and has
   at least one option now (`optionsFor`). An entry that fails is counted as seen and skipped: the moment it was
   queued for has passed.
3. A choice plays as `offerScene(choice)`: a scene with the choice's title and one `choice` line. So it shows in the
   same panel, with the same keys and pad, as a choice inside a cutscene. The pick goes through `Session.choose`, so
   its effects apply through the story engine and the Journal lists it.

`playQueued()` in `src/main.ts` calls `nextQueued` and plays the result. It does nothing while a scene is open. The
game calls it at these moments (D-311):

| Moment | Where | What it plays |
| --- | --- | --- |
| A dialogue box closes | the `cutscene` hook | What the talk queued. |
| A scene ends | `onDone` in `playScene` | What the scene queued, for example the cutscene of a choice picked in it. |
| The field takes input again (the last window closes, for example the battle result) | `afterOverlays` | What a battle trigger queued during or after the fight, or a window queued. |
| A battle is built | `startBattle` | What its `battle_start` triggers queued. The fight starts when the queue is empty. |

A cutscene or a choice that a trigger queues during a fight (`round_start`, `foe_defeated`, `unit_enters_zone`)
waits until the field is back. The fight itself does not stop for it.

An old save (made before 2026-12-15) has no `shown`. `repair` in `src/rpg/save.ts` counts every entry it already
queued as seen, because the old build played its dialogue cutscenes in the box and never showed an offer.

### The panel (`openCutscene`)

1. Lines play in file order. `playable(line, session)` tests each line's `when` at the moment the line comes up, so
   a `do` line can change what later lines show.
2. `stage` lines show in italics with the scene title as the speaker. `say` lines show the speaker's name and face.
   `do` lines run `session.effects` and show nothing. Staging lines are skipped (`isStaging`).
3. A `choice` line shows the story choice's prompt (`promptFor`) and numbered buttons (`choiceButtons`). The player
   must pick. If the choice is not offered now, or has no options, the line is skipped.
4. A tap on the box, Enter or Space goes on. Number keys pick an answer.
5. Skip is a small corner button, "Skip ▸▸", with `data-pad="off"`. It runs every `do` line up to the next `choice`
   and stops there, or runs to the end. Choices are never skipped (D-019, D-287).

### The staged scene (`openStagedCutscene`)

1. `stage.stageBegin(enter, cast)` pauses the field, stops the camera follow and hides the field controls. It adds a
   token for each `enter` entry that is not on the map. A cast id that matches the first name of a party member who
   is not on the field (a Haterades hero) steps out beside the leader.
2. `stage` lines show as a caption at the top. `say` lines show as a bubble over the speaker's head
   (`stageHead`). If the speaker is not on the map or not on screen, the line shows in the panel with the face.
3. `move` walks the shortest path round walls (`to`) or square by square (`path`). With `wait: false` the next line
   starts at once. When the leader walks, the party follows. `face`, `camera`, `wait` (0 to 5000 ms), `emote`
   (`!`, `?`, `...`, `♪`, `♥`) and `flash` (a CSS colour) do what the README table says.
4. A tap while a walk, pan or wait runs calls `stageHurry`, which ends them at once. A tap while a line waits goes on.
5. A `choice` line shows the panel in the middle. The answers ignore taps for 350 ms (`ARM_MS`), so a tap meant to
   hurry the last line cannot pick an answer. Number keys still pick.
6. Skip sets `skipping`. Walks and pans finish at once, captions, bubbles, waits, emotes and flashes are left out,
   and `do` lines still run, up to the next `choice` or the end.
7. `stageEnd` leaves the leader on the square where the scene left them and saves that square. NPC tokens are
   rebuilt at their map places. The camera follows the leader again.
8. With reduced motion, a step takes 80 ms (not 260 ms), pans take 0 ms and flashes do not show.

### Speakers and portraits

- `say.who` is a cast id or a party slot: `party.lead`, `party.scout`, `party.caster`, `party.healer`, `party.any`.
  `speakerName` gives the slot's party member with that `role`, else the first living member, else the first
  member. A cast id gives `world.npcs[id].name`, else the id itself.
- `face(look, name)` in `src/ui/portrait.ts` draws the face. `lookFigure(look)` gives the figure id from
  `look.sprite` or `look.art`. `portraitUrl` uses `public/sprites/<id>-portrait.png` when the build has that file
  (the Vite define `__SPRITE_FILES__`), else the pixel figure's head from `spriteSvg`. With no figure, the face is
  the look's coloured shape with initials.
- The "!" over an NPC on the field and on the world map comes from `hasNews`: the root the talk would start at is a
  node the party has not seen, or offers a story choice.

### Camp talks

1. A pair of heroes gets +1 bond for each won field battle where both fought, fallen or not (`bondAfterWin`, called
   from `battleAftermath` in `src/rpg/aftermath.ts`), and +1 for each camp talk seen (`seeTalk`).
2. Ranks come at `RANK_AT`: C at 1, B at 3, A at 4 (D-203). In battle, an adjacent ally of rank C or B gives +1
   morale on attack rolls, rank A gives +2; only the best ally counts (`supportBonus`, `supportTable`, D-204).
3. Bonds and seen talks live in `GameState.camp = { bonds, seen }`. Keys are `pairKey(a, b)` of character ids
   (D-201, D-202). `seenKey(pair, rank)` is `<pair>@<rank>`.
4. `campTalks()` loads `story/camp/*.yaml` once with `import.meta.glob` (D-207). `parseCampTalks` throws with the
   file path on a broken file.
5. A talk set with `party: custom` matches heroes the player made by `role` (`lead`, `scout`, `caster`,
   `healer`). A set with `party: haterades` matches premade heroes by `premadeId` (D-205). `{lead}`-style
   placeholders become the heroes' short names (`shortName`).
6. `campPairs` lists every pair. `ready` is the lowest rank reached whose talk is not seen. The list puts ready pairs
   first, then pairs with talks, then by bond (D-206, D-208).
7. The player opens Camp from the menu. The menu tile shows "n talks ready" (`menuBadges` in `src/ui/uiText.ts`, D-218). `openCamp` shows the
   list. "Talk" plays the lines one by one ("Next ▸" or a tap). The last line calls `seeTalk`. "Later" leaves the
   talk unseen.
8. The `camp` object on the field map (a campfire) opens the rest window (`src/ui/restView.ts`), not the camp talks.

## Data shape

### Cutscene

```ts
// src/story/types.ts
interface Cutscene {
  id: string; title: string; source: string; location: string;
  when?: Condition;
  cast: string[];                 // NPC ids; party slots need no entry
  staged?: boolean;               // play on the field map
  map?: string;                   // world/maps id, needed when staged
  enter?: Array<{ who: string; at: Square; facing?: Facing }>;
  lines: CutsceneLine[];          // stage | say | do | choice | move | face | camera | wait | emote | flash
}
```

`source` and `location` are notes for writers. No code reads them.

Example: `story/cutscenes/crypt-door.yaml` (the whole file, comments left out).

```yaml
id: crypt_door
title: "The Crypt Door"
source: "Invented for this build from the prototype's second fight (the mummy at Gravewatch Ford)"
location: gravewatch_ford
cast: [oswin]
lines:
  - stage: "The last ghoul sinks into the river. Across the ford, stone grinds on stone. A crypt door swings open in the graveyard."
  - say: { who: oswin, text: "That door has been shut since my grandfather's day. Something down there is awake." }
  - say: { who: oswin, text: "It is slow, but it is strong, and its dread freezes the bold. Fire hurts it. So does a wizard's bolt." }
  - say: { who: party.lead, text: "We go in now, or we come back for it." }
  - choice: crypt_door
```

Staged lines, from `story/cutscenes/zone-of-truth.yaml` (the first lines of the file):

```yaml
staged: true
map: eldoria_market
lines:
  - camera: { to: saldana, ms: 700 }
  - move: { who: saldana, to: [10, 8], wait: false }
  - move: { who: theodogre, to: [8, 9], wait: false }
  - move: { who: veras, to: [12, 9], wait: false }
  - camera: { to: [10, 9], ms: 900 }
  - move: { who: party.lead, to: [10, 10] }
  - face: { who: saldana, to: down }
```

### Dialogue tree

```ts
// src/world/types.ts
interface DialogueTree { id: string; npc: string; nodes: DialogueNode[] }
interface DialogueNode {
  id: string;
  root?: boolean;            // a talk can start here
  when?: DialogueCondition;  // story Condition, or { memory }, { seen }, { here }
  once?: boolean;            // a root used only while this node is unseen
  lines: DialogueLine[];     // string | { text, when?, once? }
  choice?: string;           // story/choices.yaml id
  after?: Record<string, ChoiceFollow>;   // option id or "_" -> { goto, end, standing, effects, opens }
  options?: DialogueOption[];             // { id?, text, when?, goto?, end?, effects?, standing?, opens?, once? }
}
```

Example: `world/dialogue/crypt_door.yaml` (the whole file, comments left out).

```yaml
id: crypt_door
npc: crypt_door
nodes:
  - id: open
    root: true
    when: { flag: crypt_cleared, is: false }
    lines:
      - "A stone door stands open in the graveyard. Cold air rolls out of the dark."
      - "Something old and wrapped in rags walks the crypt below. Its slow steps never stop."
      - { text: "You left it for later. It is still waiting.", when: { flag: crypt_door, is: later } }
    choice: crypt_door
    after:
      _: { end: true }
    options:
      - { text: "Step back.", end: true }

  - id: quiet
    root: true
    lines:
      - "The crypt is quiet now. Whatever walked here rests."
    options:
      - { text: "Leave it in peace.", end: true }
```

### NPC registry entry

```yaml
# world/npcs.yaml, entry oswin
  - id: oswin
    name: Brother Oswin
    look: { color: "#e8e2c8", shape: diamond, sprite: npc-oswin }
    home: north_road
    bio: "A travelling pilgrim who prays for the dead at Gravewatch Ford."
    codex: person.oswin
```

### Camp talk

```yaml
# story/camp/custom-lead-scout.yaml (rank C only; B and A have the same shape)
id: lead_scout
party: custom
pair: [lead, scout]
C:
  - lead: "You keep vanishing in a fight, {scout}. One blink and you are gone."
  - scout: "That is the job. You stand where they can see you. I stand where they cannot."
  - lead: "Out there, something went for my back, and then it just fell over."
  - scout: "Funny how that happens."
  - lead: "Thank you."
  - scout: "Say it louder next time. Ideally in front of a tavern."
```

## How to add a new cutscene

1. Make `story/cutscenes/<name>.yaml`. Give it `id`, `title`, `source`, `location`, `cast` and `lines`. The loader
   (`buildStory`) reads every file under `cutscenes/`, so no list needs an entry.
2. Put every NPC who speaks in `cast`. Party slots (`party.lead` and so on) need no entry.
3. Make sure each cast id is in `world/npcs.yaml`. Without an entry the panel shows the raw id as the name and a grey
   initials face.
4. End the scene with a `choice: <id>` line if the player must decide something. The choice must exist in
   `story/choices.yaml` (see [story.md](story.md)).
5. Queue the scene. Add `- cutscene: <id>` to any `effects` list: a choice option, a plain dialogue option, a
   cutscene's `do` line, or a battle trigger. The scene plays at the next moment in "Queued cutscenes and choices".
   A trigger at `battle_start` plays it before the fight. A trigger during or after the fight plays it when the field
   is back.
6. To make it a staged scene, add `staged: true`, `map: <world map id>` and, if needed, `enter`. Add staging lines
   from the table in `story/README.md`. Every `to`, `path` and `enter` square must be one a character can stand on.
   The scene still has to read well as text, because it plays as the panel on any other map.
7. Add a case to `story/tests/` that checks the queue, for example `then: { cutscenes: [<id>] }`, and one that
   checks `speakers` if lines have `when` conditions (see `story/tests/build-fixes.yaml`).
8. Run `npm run story:check` and `npx vitest run tests/world.test.ts`. The second one checks the staged map and
   squares.
9. Look at it: run `npm run dev`, start a game, and call `window.__eldoria.cutscene('<id>')` in the browser console.
   Stand on the scene's map to see the staged version.

## How to add dialogue for an NPC

1. Add the NPC to `world/npcs.yaml`: `id`, `name`, `look` (`color`, `shape` of `circle`, `diamond`, `square` or
   `hex`, and a `sprite` id), `home` (a field map id), `bio` and `codex`.
2. Add the Encyclopedia entry that `codex` names (`person.<slug>`) to `PEOPLE_ENTRIES` in
   `src/data/codex/world.ts`. See [encyclopedia.md](encyclopedia.md).
3. Make `world/dialogue/<npc id>.yaml` with `id`, `npc` and `nodes`. The file name sets the id if `id` is missing.
4. Write at least one root node with no `when` and no `once`. The checker requires it, so a talk can always start.
   Put the most specific roots first: the first root whose `when` holds wins.
5. Give every node a way to end: an option with `end: true`, an option with no `goto`, an `opens`, or no options.
   The checker reports a loop. Every node that is not a root needs an option that goes to it.
6. To offer a story choice, set `choice: <choice id>` on a node and add `after` entries keyed by option id, or `_`
   for the rest.
7. If an option rolls a check, write the skill and DC in its text, for example `(Search check, DC 12)`. The checker
   compares it with the `check` effect.
8. Place the NPC on a map: add `{ id, npc, x, y, facing }` to the `npcs` list of `world/maps/<map>.yaml`. Use `when`
   to show it only at some story points, and `dialogue: <tree id>` to use another tree on that map. See
   [field-map.md](field-map.md).
9. Run `npx vitest run tests/world.test.ts tests/dialogue.test.ts` and `npm run story:check`.
10. Add a case to `tests/dialogue.test.ts` that talks to the NPC with the `play` helper and checks the flags and
    memory after the picks.

## How to add a camp talk

1. Make `story/camp/<party>-<a>-<b>.yaml` with `id`, `party` (`custom` or `haterades`), `pair` and the lists `C`, `B`
   and `A`. Each line is one map entry: `speaker: "text"`. The speaker is one of the two pair names.
2. For `party: custom`, the pair names are roles: `lead`, `scout`, `caster`, `healer`. Write for any class in that
   role. For `party: haterades`, the pair names are premade ids (`brannoc`, `gorza`, `pell`, `wren`, `brother`,
   `tamsin`, `ilsabet`).
3. Use `{<pair name>}` for a hero's name, for example `{scout}`.
4. Name no battle, place or foe. The talks can come after the fights in any order, and the format has no conditions
   (D-214). `tests/react.test.ts` rejects ford, crypt, ghoul, mummy, owl, hen, roost, nest and dread.
5. Give each pair one file. `campPairs` uses the first set that matches a pair.
6. Run `npx vitest run tests/camp.test.ts tests/react.test.ts`.

## Tests

| File | What it checks |
| --- | --- |
| `tests/dialogue.test.ts` | Golden runs with fixed picks; story choices through Saldana, the lost boy and Veras match `story/tests`; NPC memory across maps; Oriel's price text; `choiceHint`; `hasNews`; old saves get field flags. |
| `tests/world.test.ts` | `validateWorld` on the real data is empty; broken data gives the expected errors (unknown flags, choices, shops, battles, nodes, loops). |
| `tests/story.test.ts` | The story checker (cutscene speakers, staging lines need `staged: true`) and every `story/tests` case, including `cutscenes` queues and `speakers`. |
| `tests/story-build.test.ts` | The Zone of Truth speakers for each party mode; the forge search spot; the crypt door order after the ford. |
| `tests/camp.test.ts` | Bonds, ranks, support bonus, every talk file (`talkProblems`), the list order, the lowest rank first, `talkLines`. |
| `tests/react.test.ts` | NPC lines about the owl job; camp talks name no battle or foe. |
| `tests/story-queue.test.ts` | `nextQueued` order, skips and marks; a queued choice as a one-line scene and its pick through the engine; save repair of the marks. No YAML, so it runs without the yaml package. |
| `tests/story-queue-data.test.ts` | The same on the real story: a fungal mire trigger queues `second_croc`, a sandstorm crypt win queues `the_true_exit`, an old save counts its queue as seen. |
| `tests/look.test.ts` | Every NPC has a sprite; the Zone of Truth is staged on the market map; the two checkers report wrong staging lines (a `who` not in the cast, a bad `face`, a long `wait`, a square nobody can stand on, staging lines without `staged: true`). |

Run them:

```sh
cd proto-ts
npx vitest run tests/dialogue.test.ts tests/world.test.ts tests/camp.test.ts tests/react.test.ts
npm run story:check
```

Browser scripts in CI (`.github/workflows/proto-ts.yml`):

- `scripts/browser-cutscene.mjs`: the panel (`arcane_eye_callin`, `crypt_door`) and the staged `zone_of_truth` with the
  pad at 390x844. A goes on one line at a time, the cursor never lands on Skip, and Start skips to the choice (D-287).
- `scripts/browser-walk.mjs`: talks and the Zone of Truth by real input on phone and desktop (D-169, D-174).
- `scripts/browser-story-end.mjs`: the story to the end screen, with the crypt door scene.
- `scripts/browser-owl-camp.mjs`: the owl job dialogue and a camp talk (D-209).

## Known gaps

- `cutsceneView.ts` and `stagedCutscene.ts` have no unit tests. Only the browser scripts cover how they play. The data checks are unit tested.
- `onDone` starts only the first queued battle. Other battles queued in the same scene are dropped. A battle that a
  scene queues before a fight (a `battle_start` scene) is dropped too.
- A cutscene or a choice that a trigger queues during a fight waits until the fight is over. There is no way to show
  a scene or a choice in the middle of a fight.
- The queue keeps no order between cutscenes and choices: all waiting cutscenes play before any waiting choice.
- A queued choice shows no "What could this lead to?" button. The dialogue box has one; the panel does not.
- The panel writes `Scene: <choice title>` to the log for a queued choice, as for a cutscene.
- The cast ids `alco_holic` and `professor` (in `arcane_eye_callin`) have no `world/npcs.yaml` entry. The panel shows
  the raw ids as names, with initials faces.
- The staged scene does not check that a `move` path is walkable at run time. Only the world checker checks the
  squares.
- `state.story.cutscenes`, `offers` and `battles` only grow, and are saved with the game. `shown` marks how far the
  player has seen `cutscenes` and `offers`. The dialogue box and the panels still read the new battles with
  `slice(start)`.
- There is no decision row for staged cutscenes in `docs/decisions.md`.
- The comment at the top of `src/rpg/camp.ts` says `GameState.camp` is not declared in `types.ts` and points to
  `camp-decisions.md`. `types.ts` declares `camp` now, and that file is not in the repo.
- Camp talks have no conditions, so a talk cannot react to the story (D-214).

## Related

- [story.md](story.md): flags, choices, quests, conditions and effects that dialogue and cutscenes use.
- [field-map.md](field-map.md): NPC placement, the field scene, and the "!" marker.
- [battle-maps.md](battle-maps.md): `FIELD_BATTLES`, story maps and their triggers.
- [encyclopedia.md](encyclopedia.md): `person.*` and `place.*` entries that a talk unlocks.
- [ui-and-controls.md](ui-and-controls.md): the pad, key echoes and windows.
- [art-pipeline.md](art-pipeline.md): sprites and portraits.
- [testing.md](testing.md), [ci-and-deploy.md](ci-and-deploy.md).
- Decisions: D-003, D-015, D-019, D-062, D-063, D-064, D-101, D-162, D-163, D-174, D-201 to D-209, D-214, D-215,
  D-218, D-232, D-287.
