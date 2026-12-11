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
- `cutscenes/*.yaml`: one cutscene per file. Lines are `stage`, `say`, `do` (effects) or `choice`.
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
- offer: second_croc                      # show a choice now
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

## Map triggers

A trigger runs its `do` effects on a battle event: `battle_start`, `round_start`
(with `round` for one round only), `unit_enters_zone` and `foe_defeated` (with `target`),
`battle_won` and `battle_lost`. Add `once: true` to run it once per battle.
Triggers run in file order.

A test in `tests/` can check a quest's current goal with `then: { goals: { main_story: to_the_ford } }`.

## Check your change

```
npm run story:check
```

The checker fails when a file points at a flag, quest, cutscene, choice, map or map action that does not exist,
when a value does not fit its flag, when an option has no effect, when a flag is never used,
and when a condition tests a flag that no effect ever changes. Then it runs every test in `tests/`.
