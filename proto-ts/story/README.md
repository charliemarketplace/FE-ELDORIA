# Story data

The story lives in YAML files in this folder. A writer can change choices, quests,
cutscenes and map events here without changing code. The engine in `src/story/`
reads these files.

## Files

- `flags.yaml`: every story flag, with its type, default and meaning. Add a flag here before you use it.
- `choices.yaml`: player choices. Each option has effects, plus `short_term` and `long_term` text that says what the player sees.
- `quests.yaml`: side stories. A quest starts hidden and becomes available when `unlock_when` holds.
  The quest with `main: true` is the main story: it is active from a new game on (and in old saves), and the
  journal shows it first. Its `goals` list the steps in story order; the journal shows the last goal whose `when` holds.
  A goal may test a field flag from `world/flags.yaml`, such as `ford_cleared`.
- `cutscenes/*.yaml`: one cutscene per file. Lines are `stage`, `say`, `do` (effects) or `choice`. A staged cutscene
  also moves the characters on a field map (see Staged cutscenes).
- `maps/*.yaml`: one map per file: terrain features, foes, win conditions and triggers.
- `tests/*.yaml`: given/when/then tests for choice effects.

## Conditions

Use a condition in `when` (choices, options, cutscene lines, triggers) and `unlock_when` (quests).

```yaml
when: { flag: arcane_eye, is: true }
when: { flag: gold, gte: 100 }
when: { flag: guild_rank, in: [D, C, B, A, S] }
when: { flag: duel_result, not: none }
when: { quest: theodogre_forge, is: done }
when: { party_has: "language:gnollish" }
when:
  all:
    - { flag: crypt_strategy, is: true_exit }
    - any: [ { flag: fame, gte: 2 }, { flag: arcane_eye, is: true } ]
```

`all`, `any` and `none` take a list of conditions.

## Effects

Each effect has one key.

```yaml
- set: { theodogre_case: witnessed }      # set flags
- add: { gold: 125, veras_relation: 1 }   # add to int flags (use a minus number to take away)
- quest: { theodogre_forge: active }      # hidden, available, active, done or failed
- cutscene: zone_of_truth                 # queue a cutscene
- offer: second_croc                      # queue a choice: it shows as its own panel (see docs/story.md)
- battle: market_duel                     # start a map
- map: reveal_exit                        # an action for the battle layer (list in src/story/types.ts, MAP_ACTIONS)
- check:                                  # d20 + party skill bonus against a DC
    skill: appraise
    dc: 15
    on_success: [ { add: { gold: 200 } } ]
    on_fail: [ { add: { gold: 125 } } ]
```

A quest can have `on_done` and `on_fail` effects. They run when the quest gets that status.

## Speakers

A `say` line names a cast member (an NPC id in the cutscene's `cast` list) or a party slot:
`party.lead`, `party.scout`, `party.caster`, `party.healer` or `party.any`.
The game fills a slot from the player's own party.

## Staged cutscenes

A staged cutscene plays on a field map with the characters. Each `say` line shows as a speech bubble over the
speaker's head, and `stage` lines show as a caption at the top. A `choice` shows in the panel in the middle of the
screen. The player taps to go on; a tap during a walk or a camera move ends it at once. **Skip scene** jumps to the
next choice. `story/cutscenes/zone-of-truth.yaml` is a full example.

Add these keys to the cutscene:

```yaml
staged: true
map: eldoria_market          # the field map (world/maps) the scene plays on
enter:                       # optional: cast members who are not standing on the map
  - { who: oswin, at: [6, 8], facing: right }
```

Then add staging lines among the other lines. Squares are `[x, y]`, counted from 0 at the top left of the map.

| Line | What it does |
| --- | --- |
| `move: { who: saldana, to: [10, 8] }` | Walks the shortest way round walls to the square. |
| `move: { who: veras, path: [[13, 8], [12, 8], [12, 9]] }` | Walks square by square along the list. |
| `move: { who: theodogre, to: [8, 9], wait: false }` | Starts the walk and goes on at once, so several people walk together. |
| `face: { who: saldana, to: down }` | Turns `up`, `down`, `left` or `right`, or toward another cast member: `to: theodogre`. |
| `camera: { to: saldana, ms: 700 }` | Pans to a cast member, or to a square: `to: [10, 9]`. `ms` is how long the pan takes (default 600). |
| `wait: 400` | A pause, in milliseconds (0 to 5000). |
| `emote: { who: veras, icon: "!" }` | A small bubble over a head: `!`, `?`, `...`, `♪` or `♥`. |
| `flash: "#e6dcff"` | The screen flashes this colour (a spell, a blow). |

`who` is a cast member or a party slot (`party.lead` and so on). When the party leader walks, the rest of the party
follows. A Haterades hero who is a cast member (`tamsin`, `gorza`) is the party's own hero in that mode, and steps
out beside the leader for the scene if not one of the four on the field. Any line can have a `when`.

When the scene ends, the leader stays where the scene left them, and every NPC goes back to their place on the map.
When the party is on another map, the scene plays as the dialogue panel and the staging lines are skipped, so every
staged cutscene must still read well as text.

The story checker (`npm run story:check`) reports a staging line in a cutscene without `staged: true` and a `who`
that is not in the cast. The world checker (`validateWorld`, run by `tests/world.test.ts` in `npm test`) reports a
map that does not exist and a square that a character cannot stand on.

## Map triggers

A trigger runs its `do` effects on a battle event: `battle_start`, `round_start`
(with `round` for one round only), `unit_enters_zone` and `foe_defeated` (with `target`),
`battle_won` and `battle_lost`. Add `once: true` to run it once per battle.
Triggers run in file order.

The game fires every event for a battle whose `FIELD_BATTLES` entry (`src/rpg/battles.ts`) names the map in
`storyMap`: `market_duel` and `gravewatch_crypt` today. `foe_defeated` takes a foe's unit id or a group id from the
entry's `foeGroups`; `unit_enters_zone` takes a zone id from its `zones`. A `cutscene` or `offer` queued at
`battle_start` plays before the fight; one queued later plays when the field is back. See
[docs/story.md](../../docs/story.md).

A test in `tests/` can check a quest's current goal with `then: { goals: { main_story: to_the_ford } }`.

## Check your change

```
npm run story:check
```

The checker fails when a file points at a flag, quest, cutscene, choice, map or map action that does not exist,
when a value does not fit its flag, when an option has no effect, when a flag is never used,
and when a condition tests a flag that no effect ever changes. Then it runs every test in `tests/`.
