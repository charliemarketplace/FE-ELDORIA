# Combat

Combat is a turn-based fight on a square grid that follows the D&D 3.5e SRD rules, with a short list of house rules. The player moves heroes and attacks; the computer plays the foes. In the code, the rules core in `proto-ts/src/rules/` holds the whole fight as a `Battle` object with no drawing. `proto-ts/src/game/BattleScene.ts` (Phaser) draws the fight, turns taps and pad presses into `Command` objects, and runs them through `Battle.exec`. A seed and a list of commands rebuild any fight exactly.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/src/rules/battle.ts](../proto-ts/src/rules/battle.ts) | `Battle` class: initiative, action budget, movement, attacks of opportunity, attack rolls, crits, cover, spells, flasks, doors, objects, fire, turns and rounds, `snapshot()`, `hash()`. `Command`, `Budget`, `Field`, `AttackResult`, `Forecast`, `BattleEvent`, `SPELLS`. |
| [../proto-ts/src/rules/units.ts](../proto-ts/src/rules/units.ts) | `UnitDef`, `Unit`, `Attack`, `SpellKnown`, `makeUnit`, `aooLimit` (Combat Reflexes), `drAgainst`, `fromExport` (hero stat blocks from JSON). |
| [../proto-ts/src/rules/grid.ts](../proto-ts/src/rules/grid.ts) | `GridMap`, `distanceSquares` (1-2-1 diagonals), `reachable` (move search), `walkPath` (a drawn route), `lineOfSight`, `hasCover`, `spreadSquares`. |
| [../proto-ts/src/rules/terrain.ts](../proto-ts/src/rules/terrain.ts) | `TERRAIN` table (cost, concealment, cover, high ground, flammable, objects, doors) and the map `LEGEND`. |
| [../proto-ts/src/rules/bonus.ts](../proto-ts/src/rules/bonus.ts) | Typed bonuses and the SRD stacking rule: `bonus`, `stack`, `total`. |
| [../proto-ts/src/rules/dice.ts](../proto-ts/src/rules/dice.ts) | `parseDice`, `rollDice`, `parseCrit`. |
| [../proto-ts/src/rules/rng.ts](../proto-ts/src/rules/rng.ts) | `Rng`: seeded mulberry32. `d20()`, `d100()`, `die()`, `getState()`. |
| [../proto-ts/src/rules/houseRules.ts](../proto-ts/src/rules/houseRules.ts) | `HOUSE_RULES`: every place the game departs from the SRD. |
| [../proto-ts/src/rules/ai.ts](../proto-ts/src/rules/ai.ts) | `takeAiTurn` (one creature's turn as commands) and `autoBattle` (both sides by the computer). |
| [../proto-ts/src/game/BattleScene.ts](../proto-ts/src/game/BattleScene.ts) | The Phaser scene: board, HUD, cursor, previews, event playback, undo, enemy turns. `BattleHooks`, `BattleInit`. |
| [../proto-ts/src/game/tapPlan.ts](../proto-ts/src/game/tapPlan.ts) | What a tap or A press on a square means (`planTap`, `Plan`), and the commands a confirmed plan runs (`planCommands`). Go round (`goRoundPlan`). |
| [../proto-ts/src/game/forecastCard.ts](../proto-ts/src/game/forecastCard.ts) | Two-sided forecast card: `duel`, `bestReply`, `critPct` (D-276). |
| [../proto-ts/src/game/battleUx.ts](../proto-ts/src/game/battleUx.ts) | Pure HUD helpers: `phoneHud`, `deskHud`, `frameUnits`, `flagSquares` (AoO flags), `damagePopup` (D-253). |
| [../proto-ts/src/game/actionBar.ts](../proto-ts/src/game/actionBar.ts) | Action bar: `heroActs`, `nextAct`, `actParts`, `powerPoints`, `backStep` (D-262 B and Esc), `nextTarget` (R). |
| [../proto-ts/src/game/squareMenu.ts](../proto-ts/src/game/squareMenu.ts) | The square menu on A (D-271) and the map menu (D-275, D-277). |
| [../proto-ts/src/game/battleScreens.ts](../proto-ts/src/game/battleScreens.ts) | Units, Status and Equip screens, the roll line (`rollLine`), battle speeds. |
| [../proto-ts/src/scenario.ts](../proto-ts/src/scenario.ts) | `DEFAULT_SEED` (20261211), `FIGHTS` (ghouls, mummy at Gravewatch Ford), `newBattle`. |
| [../proto-ts/src/data/roster.ts](../proto-ts/src/data/roster.ts) | Haterades heroes and SRD monsters (`GHOUL`, `FIRE_BEETLE`, `MUMMY`), `SCENARIO_UNITS`, `MUMMY_UNITS`. |
| [../proto-ts/src/data/codex/rules.ts](../proto-ts/src/data/codex/rules.ts), [actions.ts](../proto-ts/src/data/codex/actions.ts), [houseRules.ts](../proto-ts/src/data/codex/houseRules.ts) | Encyclopedia entries for rules, actions, conditions and house rules. |
| [../proto-ts/tests/helpers.ts](../proto-ts/tests/helpers.ts) | `rigged` (a battle with fixed d20 and d100 rolls), `turnOf`, `at`, `aooLines`, test units. |
| [../proto-ts/scripts/simulate.ts](../proto-ts/scripts/simulate.ts) | Prints one seeded AI fight log and its state hash. |

## How it works

### Units and the battle object

1. A fight starts as `new Battle(map, setup, seed)`. `setup` is a list of `Setup` (`def: UnitDef`, `pos`, optional `hp`).
2. `makeUnit` turns each `UnitDef` into a `Unit`. A unit starts `flatFooted: true`, with no conditions.
3. Heroes come from `toUnitDef` / `partyUnitDefs` in `src/rpg/character.ts` (see [classes-and-party.md](classes-and-party.md)). Foes come from `src/data/roster.ts` and `src/data/bestiary.ts` (see [enemies.md](enemies.md)).
4. The player side has the id `haterades` in the rules core, even for a custom party (D-007). The other side is `monsters`.
5. `Battle.outcome()` returns `'haterades'` when no monster stands, `'monsters'` when no hero stands, else `null`.

### Initiative and turn order

- `rollInitiative`: each unit rolls d20 + `init`. Highest goes first. A tie goes to the higher modifier, then to a second d20 rolled up front, then to setup order.
- The constructor stores the order in `Battle.order` and logs one `Initiative:` line.
- Every unit is flat-footed until its first turn starts (`startTurn` clears `flatFooted`). A flat-footed unit loses its Dex bonus to AC and makes no attacks of opportunity, unless it has Combat Reflexes (SRD, D-308).
- `endTurn` moves `turnIndex` on and skips downed units. After the last unit, `round` goes up and `startRound` runs.

### Action budget

`Battle.budget` is a `Budget` for the current unit. `startTurn` resets it to `{ standard: true, move: true, moved: false, stepped: false, fullRound: false }`.

| Action | Command | Check | Budget change |
| --- | --- | --- | --- |
| Move (one move action) | `{ t: 'move', to, avoid?, path? }` | `canMove` | Uses `move`; if `move` is gone, uses `standard` (double move). Sets `moved`. |
| Double move | two `move` commands | `doubleMoveOptions` | Both actions. |
| 5-foot step | `{ t: 'step', to }` | `canStep`, `stepOptions` | Sets `stepped`. Never provokes. Not into or out of hampered squares. Not after any move. |
| Withdraw | `{ t: 'withdraw', to, avoid? }` | `canWithdraw`, `withdrawOptions` | Full round. Up to 2 x speed. Leaving the start square provokes nothing. |
| Attack (one) | `{ t: 'attack', target, weapon, full: false, power? }` | `canStandard`, `canAttack` | Uses `standard`. |
| Full attack | `{ t: 'attack', ..., full: true }` | `canFullAttack` | Full round. A 5-foot step is still allowed. |
| Cast | `{ t: 'cast', spell, at, defensive? }` | `canStandard`, `spellArea` | Uses `standard`. A reserve feat uses the same command: no attack of opportunity, no Concentration check, no use spent (`useReserve`, D-339). See [spells.md](spells.md). |
| Throw a flask | `{ t: 'throw', at }` | `canThrow` | Uses `standard`. |
| Open or close a door | `{ t: 'door', at }` | `doorAt` | One move action (`useMoveAction`). |
| Smash an object | `{ t: 'smash', at, weapon }` | `smashable` | Uses `standard`. |
| Stand up | `{ t: 'standUp' }` | unit is prone | One move action. Provokes. |
| Break free of plants | `{ t: 'breakFree' }` | unit is stuck | Full round. The better of Strength (d20 + `strMod` vs DC 20) and Escape Artist (d20 + `escapeArtist`, or the Dex modifier, -2 while entangled, vs DC 20) (D-337). Only Entangle's plants hold a unit (D-338). |
| End turn | `{ t: 'end' }` | none | Ends the turn. |

- `routine(u, a, full, power)` gives the attacks of one action. A full attack with a melee weapon uses `UnitDef.fullAttack` (iterative attacks, or a ghoul's bite and two claws). Rapid Shot gives two projectile shots at -2. `fullAttackHelps` is true when the full attack gives more than one attack.
- Speed in squares is `floor(speedFt / 5)`, halved when `entangled` (`speedSquares`).

### Size, space and reach (D-332)

- `UnitDef.size` is `small`, `medium` (unset), `large` or `huge`. `spaceOf(u)` gives the squares a side: 1, 1, 2, 3. `reachOf(u)` gives the natural reach in feet: 5, 5, 10, 15, or `UnitDef.reachFt` for a long creature (dire wolf, owlbear and giant owl: 5).
- `u.pos` is the top-left square of the space. `squaresOf(u)` lists every square. `unitAt(p)` finds the creature whose space holds `p`.
- Distances between creatures count from the nearest squares (`spaceDistance`, `Battle.distFt`). Range, Point Blank Shot, sneak attack range, Bless, the song, turn undead and the turned-undead approach use it.
- Reach (`withinReach`): squares within the reach of any square of the space. SRD exception: 10-foot reach also covers 2 squares diagonally. A creature with natural reach still threatens the squares next to it. Past the squares next to it, a wall on the line blocks the reach (`reachesSquare`).
- Line of effect between two creatures: from any square of one to any square of the other (`losBetween`). A spell, a throw or a shot starts from the square of the caster's space nearest the target (`originFor`).
- Cover: the attacker picks its best square and the target square it sees best; there is cover only when every pair has it (`coverFrom`). Concealment of a big creature: its clearest square (`concealOf`).
- Flanking (`flanks` in grid.ts): for three 1-square creatures, the square opposite, as before. Otherwise a line between the attacker's and the ally's centers must cross opposite borders of the target's space (corners count for both borders).
- A spell area, Grease's or Entangle's save, a splash: a big creature is hit once however many of its squares are in it. Field effects under it (`fieldUnder`) count when any square of its space has them.
- Set-up: a big creature whose set-up square leaves part of its space on a wall or another creature moves to the nearest top-left square where it fits, keeping the set-up square when it can (`placeBig`). Maps made for 1-square creatures need no change.
- Size modifiers to attack and AC are already in each SRD stat block, so the battle adds none for a creature's own size. Enlarge Person adds them (D-333, below).
- The giant crocodiles of trial floor 2 are Huge and long, as the SRD has them: 3 x 3 squares, 10-foot reach (D-335).

### Movement

- `reachable` (grid.ts) finds every square one move reaches. Diagonals cost 1, 2, 1, 2. Difficult terrain costs 2 (3 on a diagonal). No diagonal past the corner of an impassable square. Allies can be passed but not ended on. Foes block.
- A big creature (`MoveRules.size`, D-332) moves as one block: every square of its space must be passable (`spaceFits`), a foe in any of them blocks, an ally in any of them can be passed but not ended on, and the cost to enter is the highest of the new space's squares. It provokes when it leaves a square a foe threatens, as anyone does. Its 5-foot step needs a space with no hampered square.
- `Battle.enterCost` adds field effects: grease doubles the cost, Entangle's plants make it at least 2. A square is `hampered` (no 5-foot step) only when its enter cost is over 1. Fire squares count as hazards when the planner picks a route.
- `walk` moves the unit one square at a time. On each square it leaves, each foe that threatens it gets one attack of opportunity (`provokersAt`). Each foe counts once per mover per turn (`moveAoo`). On each square it enters, `enter` applies fire, grease and Entangle's plants.
- A unit that is paralyzed mid-walk, or stopped on an ally's square, goes back to the last free square (`settle`).
- A player-drawn route (D-261) arrives as `move.path`. `pathReach` checks it with `walkPath` under the same rules.

### Attacks of opportunity

- `threatensSquare(u, p)`: `u` is up, not paralyzed, has a melee attack, and `p` is in its reach (next to it for 5-foot reach), with no wall corner or wall between them. An ogre (10-foot reach) threatens 2 squares out, so walking up to it provokes. `threatensSpace` asks the same for any square of a big creature's space.
- `canAoo(u)`: not down, not flat-footed (Combat Reflexes lifts this), not paralyzed, and `aooUsed < aooLimit(u)`. `aooLimit` is 1, or 1 + Dex bonus with Combat Reflexes. `aooUsed` resets when the unit's own turn starts.
- What provokes: leaving a threatened square (not on a 5-foot step, not the start square of a withdraw), a ranged attack while threatened (`provoke(u, 'shooting in melee')`), casting while threatened unless cast defensively, throwing a flask, standing up.
- An attack of opportunity uses the foe's first melee attack (`aoo`).
- Paralysis from an attack of opportunity stops the rest of the action, and the log says the attack is lost.

**Warn, never auto-avoid.** By default a move takes the shortest route and only warns (`moveRules` with `prefer: 'short'`). The player sees the provoking squares and decides.

- `Settings.avoidAoO` (default `false`, `src/rpg/types.ts`) sets `BattleScene.avoid`. The Avoid AoO button, and Options in the map menu, flip it (`toggleAvoid`). On: `moveOptions(u, true)` keeps the route that provokes the fewest foes (`prefer: 'safe'`), then fewest hazards, then cheapest. When every route provokes, the move is still allowed and flagged.
- With Avoid AoO on, a caster next to a foe casts defensively (D-229, see [spells.md](spells.md)).
- Go round (D-264): when the shortest route provokes and another route to the same square provokes fewer foes, `goRoundPlan` offers it. The button left of Undo (Start on the pad) reads Go round. That route runs as a move with `avoid: true` and its own `path`.
- Warnings: squares on a previewed route where leaving provokes are red (fill, edge and flag) (D-272). `flagSquares` in battleUx.ts picks them (D-089). Confirm reads `Confirm: provokes` (`planProvokes`). The pad line says "Move (provokes)" (D-284).
- The computer's foes always move with `avoid: true`.

### Attack roll

`resolve(u, target, a)` does one attack:

1. `attackBonuses` lists attack modifiers: the weapon bonus, Power Attack (`-a.power`), flanking +2 (type `flanking`), camp support (type `morale`, best adjacent ally from `UnitDef.supports`), higher ground +1 (melee from a `high` square onto a lower one), +4 melee against a helpless (paralyzed) target, -4 melee while prone, -2 while entangled. Class magic (D-296 to D-298, D-323): smite evil (+ Cha bonus), Bless +1 (type `morale`), inspire courage +1 to +3 (type `morale`, so it does not add to Bless), rage +2 melee, fatigued -1, +2 against a turned undead that cowers. Ranged: -2 per full range increment, Point Blank Shot +1 within 30 ft., -4 into melee unless the attacker has Precise Shot.
2. `acBonuses` lists the target's AC: full AC, or flat-footed AC, or helpless AC (AC - Dex - 5). Cover +4 (walls and closed doors, corner method). Soft cover +4 against ranged attacks (creatures on the line). Prone: -4 against melee, +4 against ranged. Entangled -2. Rage -2. Fatigued -1 (not when helpless or flat-footed).
3. `stack` keeps only the best bonus of each type. Untyped, dodge and all penalties stack.
4. Roll d20. A natural 20 hits. A natural 1 misses. Otherwise total >= AC hits.
5. Concealment: if the target's square has `concealment` (undergrowth 20%), a hit rolls d100 and is lost on a roll <= the chance.
6. Crits: a natural roll >= `a.crit.threat` is a threat. A second d20 confirms on 20, or total >= AC, never on 1. A confirmed crit rolls the dice and flat damage `a.crit.mult` times. Undead are never crit.
7. Damage: dice + `flatDamage` (weapon `dmgMod`, Point Blank Shot +1 within 30 ft. on ranged, Power Attack points, doubled two-handed, `strChange` for rage +2 Str modifier or fatigue -1 on a melee or thrown weapon, x1.5 two-handed, the smite damage, and `damageExtras`: favored enemy against a creature of that kind (`favoredBonus`, D-324) and inspire courage (D-323); the log lists them as "incl. favored enemy +2"). Sneak attack dice are added once, not multiplied. A hit deals at least 1.
8. Damage reduction: `drAgainst` subtracts DR from the hit unless the weapon `dmgType` matches `drBypass`. DR can bring the damage to 0. Then no rider effect (paralysis) applies.
9. 0 hp or less: the target is down (HR-DOWN). Ghoul paralysis: Fort save vs `a.paralysis.dc`, or paralyzed for the rolled rounds. Elves are immune (`immuneRace`).
10. Cleave: once per round, after a melee hit drops a foe, a free attack on the adjacent foe with the lowest hp.

**Flanking** (`flanked`): an ally that threatens the target stands exactly opposite the attacker. Melee only.

**Sneak attack** (`sneakApplies`): the attacker has `sneakAttack` dice, the target is not undead, and either the attack is melee and the target is flanked, or the target is denied its Dex (flat-footed or paralyzed). A ranged sneak attack works only within 30 ft.

### Terrain in combat

| Terrain effect | Where | Rule |
| --- | --- | --- |
| Difficult terrain (forest, rubble, hill, grave, charred bridge) | `Terrain.cost` 2 | Double move cost. No 5-foot step into or out of it (`hampered`). |
| Concealment (undergrowth) | `Terrain.concealment` 20 | 20% miss chance on hits against a unit on it. |
| Higher ground (hill) | `Terrain.high` | +1 melee from high onto low ground. |
| Walls and closed doors | `Terrain.blocksSight` | Block line of sight and line of effect. Give cover +4. Block threat across a diagonal corner. |
| Water, walls | `passable: false` | Cannot enter. |
| Flammable squares (undergrowth, bridge) | `flammable`, `burnsTo` | Catch fire (HR-FIRE, HR-SPLASH). |
| Objects (palisade, door) | `object` | Can be smashed (HR-WALL). |

See [battle-maps.md](battle-maps.md) for map layouts and painted maps.

### Conditions

Conditions are fields on `Unit` (units.ts).

| Condition | Field | Effect in battle.ts | Ends |
| --- | --- | --- | --- |
| Flat-footed | `flatFooted` | No Dex to AC (`flatFootedAc`), no AoO, sneak attack applies. | Its first turn starts. |
| Prone | `prone` | -4 melee attack. AC -4 vs melee, +4 vs ranged. No ranged attack except a crossbow. No move or 5-foot step. | `standUp` (move action, provokes). |
| Entangled | `entangled` | -2 attack, -2 AC, -2 Reflex, -2 more on ranged attacks, half speed; casting takes Concentration DC 15 + spell level (D-337). | Set when Entangle's plants hold the unit (`grabbed`). Cleared when it breaks free or the plants run out. |
| Stuck | `stuck` | Cannot move. | `breakFree` (DC 20 Strength or DC 20 Escape Artist, full round), the plants run out, or the unit goes down. |
| Paralyzed (helpless) | `paralyzedRounds` | Cannot act. Threatens nothing. AC = AC - Dex - 5. +4 melee against it. Sneak attack applies. AI picks helpless targets first. | Goes down by 1 at the end of each of its turns. |
| Burning | `burning` | Takes 1d6 fire at the start of its next turn. | After that damage. |
| Acid | `acidRounds` | Melf's Acid Arrow: takes 2d4 acid at the start of each of its turns (D-338). | After `acidRounds` turns (1 per three caster levels, at most 6). |
| Held by plants | `stuck` and `entangled` in an `entangle` field | As stuck. | `breakFree`, or the Entangle runs out (HR-ENTANGLE). |
| Raging | `rageRounds` (and `rageHp`) | +4 Str, +4 Con (`rageHp` = 2 a level, added to hp and max hp), +2 Fort, +2 morale on Will, -2 AC. No spells, no turn undead. | At the start of its own turn when `rageRounds` reaches 0 (`endRage`, HR-RAGE). |
| Fatigued | `fatigued` | -1 attack, -1 melee and thrown damage, -1 AC, -1 Reflex. Cannot rage. | The battle ends. |
| Blessed | `blessed` | +1 morale on attack rolls and on saves against fear. It does not add to inspire courage (both morale): the bigger counts, and the forecast says so. | The battle ends (HR-BLESS). |
| Enlarged | `enlarged` (rounds and what the creature was) | Large: 2 x 2 squares, reach 10 ft.; +1 melee attack and +1 AC lost for Str and Dex, -1 attack and AC for size; melee and thrown damage +1 (x1.5 two-handed); melee weapons and bows deal damage one size larger (`largerDice`); -1 Reflex. | At the start of its own turn when the rounds run out (`shrink`): its own size again in the top-left square of its space. |
| Singing | `singing` | The bard sings inspire courage: at the start of each of its turns every ally within 60 ft. is inspired again (`inspire`). Casting a spell or a scroll stops it. Tag SONG. | The bard casts, goes down, or starts its turn paralyzed (`stopSong`, HR-MUSIC). |
| Inspired | `courage`, `courageBy`, `courageRounds` | +`courage` morale on attack rolls, weapon damage and saves against fear. | 5 rounds (`COURAGE_AFTER`) after no song holds it (`courageBy` unset): counts down at each round start. |
| Turned | `turnedRounds`, `turnedBy`, `cowering` | Threatens nothing, no attacks or spells (`canStandard` and `canFullAttack` are false). The AI flees from `turnedBy`. Ends its turn without moving: `cowering`, +2 to hit it. | After 10 of its own turns, or when `turnedBy` comes within 10 ft. and closer (`approach`, HR-TURN). |
| Down | `down` | Out of the fight (HR-DOWN). | After the battle the RPG layer wakes heroes with 1 hp (D-014). |

Mummy despair (`faceDespair`) is checked at turn start: a unit that sees a foe with `despair` makes one Will save or is paralyzed with fear. It faces each such foe once (`despairFaced`). The save is a fear save, so Bless adds +1, inspire courage its bonus and rage +2 (morale bonuses do not stack: `saveExtra` takes the best).

### Class abilities (D-297, D-298, D-322 to D-324)

| Ability | Command | Who | Rule |
| --- | --- | --- | --- |
| Rage | `{ t: 'rage' }` | Barbarian, `UnitDef.rage` | Free action on its own turn (`canRage`): uses > 0, not raged this battle, not fatigued. Lasts 3 + the new Con modifier rounds. |
| Smite evil | `{ t: 'attack', ..., smite: true }` | Paladin, `UnitDef.smite` | Melee weapon only (`canSmite`). The use is spent. Against an evil foe (`isEvil`: the alignment ends in E) the first attack gets `smite: { hit: cha, dmg: level }` (`smitten`). Against any other foe it does nothing. Cleave drops the smite. |
| Lay on hands | `{ t: 'layOnHands', at }` | Paladin 2+, `UnitDef.layOnHands` (`uses` = hit points left) | Standard action, no attack of opportunity (`canLayOnHands`, `layTargets`). On the paladin or an adjacent hurt ally that is not undead: heals `min(pool, lost)`. On an adjacent undead foe: a melee touch attack (base attack + Str); a hit deals `min(pool, its hp)` positive energy damage; a miss spends nothing (HR-LAY). |
| Inspire courage | `{ t: 'sing' }` | Bard, `UnitDef.music` | Standard action (`canSing`): a use left, not singing, not raging. The bard and every ally within `SONG_FEET` (60) get `courage` = `music.bonus`. The song goes on at no cost; see Singing and Inspired above. `cast` stops it first (`stopSong`). |
| Favored enemy | none (passive) | Ranger, `UnitDef.favoredEnemies` | `favoredKindsOf(target)` gives the target's kind: its type, or for a humanoid its subtype from the race (goblin, hobgoblin, bugbear: goblinoid; kobold: reptilian; orc, half-orc: orc; gnoll; human; elf, half-elf; dwarf; gnome; halfling). The best matching bonus goes on each weapon damage roll. |
| Turn undead | `{ t: 'turn' }` | Cleric, paladin from 4th level, `UnitDef.turnUndead` | Standard action, no attack of opportunity. Undead foes within 60 ft. in line of effect (`turnTargets`), nearest first. Turning check d20 + Cha: most Hit Dice = level + `turningStep(check)` (-4 to +4, as the SRD table). Turning damage 2d6 + level + Cha. An undead with too many Hit Dice is skipped; the turning stops at the first one the damage left cannot cover. Level >= 2 x HD: destroyed. Else turned for `TURN_ROUNDS` (10). |

Uses come from the sheet (`classAbilities` in `src/rpg/character.ts`): rage 1, 2, 3 a day at 1, 4, 8; smite 1, 2, 3 at 1, 5, 10; turn undead 3 + Cha modifier (none when that is 0 or less), at the cleric level or paladin level - 3; lay on hands paladin level x Cha bonus hit points from 2nd level; bardic music bard level a day. Used uses (and lay on hands hit points) stay spent until a rest (`Character.spentSpells`, `ability:<id>`).

### Doors, objects and flasks

- Doors: `door` command on a door square next to the unit. A closed door opens; an open door with nobody in it closes. One move action.
- Smash: a melee attack roll against `object.ac`. Damage minus `hardness`. Hit points per square live in `Battle.objectHp`. At 0 the square turns into `object.breaksTo` (palisade to rubble, door to doorway). HR-WALL sets the palisade values.
- Alchemist's fire (`throwFlask`, `ALCH_FIRE`): range 50 ft., line of sight. It provokes. Against a foe: a ranged touch attack. A direct hit deals 1d6 fire and sets `burning`. Splash: 1 fire damage to every other unit within 5 ft. A miss lands in the target square (HR-SPLASH). The square then ignites (`ignite`) if flammable.
- Fire (`Field.fire`, HR-FIRE): a burning square burns 3 rounds (`FIRE_ROUNDS`). At each round start, each flammable orthogonal neighbour catches on d20 >= 15 (`FIRE_SPREAD_DC`). Fireball and Lightning Bolt light each flammable square in their area (D-338). Entering or starting a turn in fire: 1d6. Vulnerable to fire: +50%.
- Only "alchemist's fire" exists as a flask in battle. `UnitDef.alchemistsFire` counts flasks.

### Chests and the free sweep (D-348)

`new Battle(map, setup, seed, loot)` takes chests (`LootSpot`: id, square, gold, items, `text` for the log). The game
lists them by battle in `src/rpg/loot.ts` (`BATTLE_LOOT`, `lootFor`): two each on the ford, the crypt and the two
fortress maps. The first chests hold early gear, one step above the starting kits: a chain shirt and a longbow at
the ford, a breastplate and a heavy crossbow in the crypt, banded mail in the yard (D-349).

- `open` command: a hero on the chest's square or next to it opens it as a move action (`canOpen`). It works during
  the fight too. The `loot` event draws it open and shows what it held.
- When the last foe falls with loot still on the field (a closed chest or a loot bag), the free sweep begins
  (`sweeping()`, the `sweep` event and banner). `outcome()` stays null, so the heroes keep their turns with no foes
  left. Taking the last loot wins. With nothing left to take, the last foe's fall wins at once.
- `lootTaken()` sums the opened chests and taken bags. `battleAftermath` adds the gold and items after a win and writes
  one result line (`lootLine`).
- The AI (`autoBattle`, the Auto turn button) walks to the nearest chest or bag and takes it during the sweep. It goes
  round the EXIT squares.
- Undo keeps the chests and the purses (`Battle.replay` passes the setup and the chests on).

### Loot bags and EXIT squares (D-354)

- A foe's `Setup.purse` (gold, items, `text`) is what it carries. `src/rpg/purses.ts` (`purseFor`) gives purses to the
  bandits and the fortress goblins, hobgoblins, bugbears and chief; the bandit fights pay no victory gold now, because
  the band's gold is in its purses. Ghouls, beetles, the mummy, the owl and the trial floors carry nothing.
- A downed foe with a purse keeps its body on the field with a loot bag (`bodyLoot()`, ids `body-<unit id>`,
  `carries(u)`). The battle screen tips the body over, turns it gray and hides its HP bar, and draws a sack in the
  square's corner. A downed foe with nothing to take fades out.
- A hero who ends a move, step or withdraw on a bag takes it with no action. The `open` command takes it from the next
  square as a move action (the menu says "Take the loot"). The `loot` event floats "+40 gp" over the hero and fades the
  body.
- `exitSquares` are the squares where the heroes started. During the free sweep they show a green EXIT mark on the map
  and on the overview, which also marks every chest and bag left. A hero who ends a move on one walks off the field,
  and the fight is won with the rest left behind. A hero who already stands on one when the last foe falls does not
  leave until a move ends there.
- The `leave` command is no longer in the hero's menu. The rules still take it, so an older saved fight that used it
  replays.
- A spell or fire that drops a foe now plays its fall: the screen checked only the down mark, which the rules set just
  after the damage event, so such a foe stayed standing at 0 hit points.
### Hidden groups (D-347)

A foe set up with `Setup.pod` starts dormant (`Unit.dormant`, `Unit.pod`). A dormant foe:

- is not in `foesOf` for the heroes, so no attack, spell or forecast can pick it; `seenAt` hides it from the battle
  screen, the minimap and the Units window;
- takes no turns and threatens no square (no attacks of opportunity);
- still counts in `outcome()`: the fight is not won until it is down.

`wakeCheck` wakes a whole pod at once when (a) a member is within `WAKE_SIGHT_FT` (60 ft.) of a hero, in line of
sight, (b) a member is hurt or down, or (c) at the start of a round, after attacks or spells (`noise`), the pod's best
listener makes a Listen check: d20 + `UnitDef.listen` against DC 0, +1 per 2 squares to the nearest noise, +10 when
no line of sight. It runs after each command, at each turn end and at each round start. It rolls dice only when a
pod sleeps and the last round made noise, so a battle without pods replays as before. The `wake` event fades the
foes in with "Ambush!" or "Heard you!". When every foe in view is down and a pod still sleeps, the banner says
"Not over yet".

The AI: a hero on the AI with no foe in view walks toward the hidden groups. When no route on foot reaches a foe,
`approachField` plans through closed doors and the unit opens the door (`openDoor`), for heroes and foes alike.

### House rules

`HOUSE_RULES` in [houseRules.ts](../proto-ts/src/rules/houseRules.ts) lists each departure from the SRD. Each has `id`, `title`, `rule`, `srd`.

| Id | Summary |
| --- | --- |
| HR-DOWN | 0 hp or less is down and out of the fight. |
| HR-FIRE | Spreading fire on the grid (3 rounds, 15+ to spread). |
| HR-GREASE | Grease is difficult terrain; enter or start in it: Reflex save or prone and stop. No Balance checks. |
| HR-WALL | Palisade per 5-ft. square: hardness 5, 30 hp, AC 3. |
| HR-SPLASH | A missed flask lands in the target square; a flask lights a flammable square. |
| HR-MUMMY | The crypt mummy is weaker on Normal and Story (D-262, mummy entry). |
| HR-REST | Rest at a campfire, the inn, or with a rest coin (D-263, rest entry). |
| HR-ENTANGLE | Entangle covers a 20-ft. radius on any open square, holds on a failed Reflex save, and tries again each round. |
| HR-BLESS | Bless lasts the battle. |
| HR-RAGE | Rage once a battle; the lost hit points never take the barbarian below 1; fatigued for the rest of the battle. |
| HR-TURN | Turned undead always flee and never attack; one that does not move cowers. |
| HR-LAY | Lay on hands heals only what was lost; on undead it spends up to the undead's hit points; a miss spends nothing. |
| HR-MUSIC | Every bard can inspire courage; allies within 60 ft. hear it; it goes on until the bard casts, goes down or starts its turn paralyzed. |
| HR-FAVORED | The +2 at 5th and 10th level goes to the first favored enemy; the game picks until the player chooses; weapon damage only. |

The Encyclopedia makes one entry per house rule from the same text (D-032), in `src/data/codex/houseRules.ts`.

### The AI (`src/rules/ai.ts`)

`takeAiTurn(b)` plays the current unit with commands, deterministic for the same state and seed:

1. Down, paralyzed, or the fight is over: `end`.
2. Stuck (held by Entangle's plants): attack a foe in reach, else `breakFree`.
3. Prone: `standUp`.
4. A guard (`guardsWithin`, the mummy) at full hp with no foe within that many squares only attacks what is already in reach (`holdsGround`).
5. Else, class magic first (D-302): rage when a foe is within one move; turn undead when it turns 2 undead or destroys 1 on an average check; `heal` an ally at half hp or less; `layOnHands` on itself or an adjacent ally at half hp or less, else on an adjacent undead the pool can destroy (D-322); `sing` while foes stand when the song reaches 2 or more allies (the bard counts) not yet inspired (D-323); `bless` when it reaches 3 allies. Then `castSpell` (not while singing) (Fireball or Lightning Bolt, then Entangle or Grease, on 2+ foes with no ally in the area; else a reserve feat; else Searing Light on an undead, Magic Missile or Melf's Acid Arrow on the foe with the least hp; D-338, D-339), else `throwFire` (a foe with fire vulnerability or DR, with at most one ally next to it), else `fight`.
6. `fight`: archers (`prefersRanged`) take a 5-foot step out of reach, then shoot. A unit next to a foe attacks (full attack when it helps). Else it moves next to a foe and attacks. It scores squares with `squareScore` (flanking +10, +20 with sneak attack; high ground +3; concealment +2; grease -15; -0.2 per foe hp) minus `pathPenalty` (8 per AoO, plus up to 30 more for a dangerous foe, 5 per fire square). Else it closes in with up to two moves toward the nearest foe (`approachField`, `closer`), or opens a door.
7. Every attack takes the Power Attack points with the best average damage (`bestPower`, D-228). A paladin smites an evil foe while a smite is left.
8. A turned undead (`turnedRounds`) only runs (`flee`): up to two moves that each take it farther from `turnedBy`, by the route with the fewest attacks of opportunity.
9. A caster casts defensively when threatened and the check keeps the spell at least half the time (`castsDefensively`, D-229).
10. Target choice (`pickTarget`): helpless first, then lowest hp, then best expected damage, then id.

`autoBattle(b, maxRounds = 30)` runs `takeAiTurn` until the fight ends. It returns `'draw'` after 30 rounds. The Auto turn button runs `takeAiTurn` for the current hero.

### Forecast and forecast card

- `Battle.forecast(u, target, a, full, power)` returns a `Forecast`: total bonus, AC, roll needed, hit % (after concealment), damage min and max (after DR, with sneak dice), the bonus lists, attacks in the routine, crit text, and the foes the attack provokes. It rolls nothing.
- `forecastCard.ts` `duel` builds the two-sided card (D-276): the hero side and the foe's best reply next turn (`bestReply`: best hit % x average damage). Each `Side` holds hp, damage text, hit %, crit % (`critPct`: threat roll that hits times the confirm), times (x N for a full attack) and hp left after.
- `BattleScene.writePanel` writes the panel lines, warnings and the forecast. Expanded view adds every bonus line (D-257).
- After an attack, the number over the target is the damage dealt, or 0 (`damagePopup`, D-253). The roll line (`rollLine`, D-277) shows the d20.

### Danger area

- `Battle.dangerFrom(u)`: every square foe `u` could hit in melee on its next turn after one move action. Ranged attacks are left out. A prone or stuck foe attacks from its square (D-224).
- The square menu's Danger area shows one foe; the map menu's Danger area shows every foe (`dangerOf = '*'`).
- When a foe can strike 85% or more of the open squares, the area is not painted and the note says so (`dangerEverywhere`, D-238).
- The cursor on a foe outlines its danger squares faintly (D-276).

### Tap and pad plan (`src/game/tapPlan.ts`)

`planTap(b, u, t, o: TapOptions)` turns a tap or A press on square `t` into a `Plan`:

- A foe the chosen weapon reaches: attack from here.
- A foe out of reach: `attackPlan` walks first to the nearest square in reach (a 5-foot step or one move, so the standard action stays), then attacks (D-272). `approachOptions` sorts by distance, then fewer AoO, then a step before a move.
- No weapon reaches: Magic Missile if ready.
- With a spell or flask picked: aim it at `t`, or walk into range first (`castFrom`), or walk to an open square and keep the pick (D-257).
- An open square: door, smash, 5-foot step, move, or double move (`walkPlan`). A drawn route wins when it is legal (D-261).
- Withdraw mode: a withdraw.

`planCommands(b, u, pl, { avoid, full, power })` turns a confirmed plan into commands. `plansFullAttack` makes it a full attack only when the hero did not move and it gives more attacks. `noAttackReason` and `noStepReason` give the panel's one-line reasons.

### How BattleScene drives the battle

1. `main.ts` adds the scene with a `BattleInit`: `battle`, `layout`, `hooks` (`BattleHooks`), `avoidAoO`, `leftHand`, `sideName`, `looks`.
2. `attach(b)` sets `b.onEvent` to push each `BattleEvent` into a queue. `play()` drains the queue and animates each event (`step`, `attack`, `damage`, `status`, `terrain`, `fields`, `spell`, `turn`, `round`).
3. `runUntilPlayer()` runs `takeAiTurn` for each monster turn (and each paralyzed hero turn) until a hero can act.
4. A tap, click or A press calls `planTap` and shows the preview. A second press, or Confirm, calls `confirm()`, which calls `planCommands` and `run()`. `run()` calls `battle.exec` for each command.
5. `afterAction` ends the turn by itself 450 ms after the hero has nothing left to do.
6. Undo: `Battle.undo()` replays the seed and `history` minus the last command, so the dice come out the same. It cannot go back past `turnStart`. The scene calls `hooks.replaced(b)` so the game follows the new object (D-273).
7. The scene never changes unit state itself. Every rule change goes through `exec`.

### Seeded RNG and the golden test

- `Rng` is mulberry32. Same seed, same rolls, on every machine. The battle uses only `this.rng` for dice.
- `Battle.replay(map, setup, seed, commands)` rebuilds the fight. `snapshot()` is stable text of the state: round, turn, rng state, each unit's position, hp, paralysis, down, prone, stuck, the fields, the map, and the log length. `hash()` is FNV-1a of that text.
- `tests/golden.test.ts` plays `newBattle()` (seed 20261211, the ghouls fight at Gravewatch Ford) with `autoBattle` and expects `{ outcome: 'haterades', rounds: 4, hash: '46555e06' }` (D-338). Any change to rules, dice order, the AI, or the scenario units can move it.

## Data shape

```ts
// src/rules/battle.ts
export type Command =
  | { t: 'move'; to: Pos; avoid?: boolean; path?: Pos[] }
  | { t: 'step'; to: Pos }
  | { t: 'withdraw'; to: Pos; avoid?: boolean }
  | { t: 'attack'; target: string; weapon: number; full: boolean; power?: number }
  | { t: 'cast'; spell: SpellId; at: Pos; defensive?: boolean }
  | { t: 'throw'; at: Pos }
  | { t: 'door'; at: Pos }
  | { t: 'smash'; at: Pos; weapon: number }
  | { t: 'standUp' }
  | { t: 'breakFree' }
  | { t: 'end' };
```

`UnitDef` (units.ts) holds the stat block: `hp`, `ac`, `touchAc`, `flatFootedAc`, `dexMod`, `strMod`, `init`, `speedFt`, saves, `feats`, `bab`, `attacks`, `fullAttack`, `sneakAttack`, `damageReduction`, `drBypass`, `vulnerableToFire`, `despair`, `concentration`, `spells`, `alchemistsFire`, AI hints `prefersRanged` and `guardsWithin`.

Example: `GHOUL` in `src/data/roster.ts`.

```ts
export const GHOUL: Omit<UnitDef, 'id' | 'name' | 'short'> = {
  side: 'monsters',
  type: 'undead',
  race: 'Ghoul',
  label: 'Ghoul, CR 1',
  art: 'ghoul',
  hp: 13,
  ac: 14,
  touchAc: 12,
  flatFootedAc: 12,
  dexMod: 2,
  strMod: 1,
  init: 2,
  speedFt: 30,
  fort: 0,
  ref: 2,
  will: 5,
  feats: ['Multiattack'],
  attacks: [{ name: 'Bite', bonus: 2, dice: parseDice('1d6'), dmgMod: 1, crit: parseCrit('x2'), mode: 'melee', paralysis }],
  fullAttack: [
    { name: 'Bite', bonus: 2, dice: parseDice('1d6'), dmgMod: 1, crit: parseCrit('x2'), mode: 'melee', paralysis },
    { name: 'Claw', bonus: 0, dice: parseDice('1d3'), dmgMod: 0, crit: parseCrit('x2'), mode: 'melee', paralysis },
    { name: 'Claw', bonus: 0, dice: parseDice('1d3'), dmgMod: 0, crit: parseCrit('x2'), mode: 'melee', paralysis },
  ],
};
```

`HouseRule` (houseRules.ts): `{ id: string; title: string; rule: string; srd: string }`.

## How to add a new action

1. Add a variant to `Command` in `src/rules/battle.ts`.
2. Add a `canX(u)` check next to `canMove` and `canStandard`. Use `able(u)` and the `budget` flags.
3. Add a `case` to `Battle.exec`. Spend the budget (`useMoveAction`, `budget.standard = false`, or the full-round flags). Call `provoke(u, why)` if the SRD says it provokes. Log with `say`. Emit a `BattleEvent` for anything the scene must draw. Roll only with `this.rng`.
4. If the action leaves new state on a unit or the map, add it to `snapshot()` so the golden hash sees it.
5. Add a `Plan` kind in `src/game/tapPlan.ts`, the case in `planTap` (or the menu) that makes it, and the case in `planCommands`.
6. Offer it in `src/game/squareMenu.ts` (`squareItems`, add a `MenuId`) so the pad can reach it (D-289). A tap only is not enough.
7. Draw the preview text in `BattleScene.writePanel` and handle any new event in `BattleScene.play`.
8. If the computer should use it, add it to `takeAiTurn` in `src/rules/ai.ts`.
9. Add an Encyclopedia entry in `src/data/codex/actions.ts` (`ACTIONS`, id `action.<slug>`). Add the id to the `needed` list in `tests/codex.test.ts` if every build must have it.
10. Add tests in `tests/rules.test.ts` (use `rigged` from `tests/helpers.ts` for fixed rolls) and `tests/tap-plan.test.ts` or `tests/square-menu.test.ts`.
11. Run `npx vitest run`. If `tests/golden.test.ts` fails because the AI now uses the action, read the new log with `npx vite-node scripts/simulate.ts`, then update `GOLDEN` in the same change and say why (CONTRIBUTING.md). Run `npx vite-node scripts/clip-seeds.ts write` if `tests/codex-clips.test.ts` fails.
12. Run `npx tsc --noEmit` and `npm run test:balance`. Log the decision in `docs/decisions.md`.

## How to add a new condition

1. Add a field to `Unit` in `src/rules/units.ts` and its start value in `makeUnit`.
2. Set it in `battle.ts` where it starts (`resolve`, `enter`, `cast`, `startTurn`). Emit a `status` event with a short text.
3. Apply its effects: attack modifiers in `attackBonuses`, AC in `acBonuses`, actions in `canMove`, `canStep`, `canAttack`, `able`, threat in `threatensSquare`, AoO in `canAoo`.
4. End it: in `startTurn`, `endTurn`, `startRound`, or by a command. If a downed unit should lose it, clear it in both places a unit goes down: `down` (used by `hurt`) and the down branch in `resolve`.
5. Add it to `snapshot()` if it can change the outcome of a replay.
6. Teach the AI in `src/rules/ai.ts` (for example `pickTarget` prefers helpless foes, `takeAiTurn` stands up when prone).
7. Show it: `stateOf` in `src/game/battleScreens.ts`, the status list in `BattleScene.refreshHud`, and the token tag in `BattleScene.drawHp`.
8. Add an Encyclopedia entry to `CONDITIONS` in `src/data/codex/actions.ts` (id `condition.<slug>`).
9. Add a rigged test in `tests/rules.test.ts`. Run the checks in step 11 and 12 above.

## How to add a new house rule

1. Write the rule in code with a comment that names the id (for example `// HR-GREASE`).
2. Add a `HouseRule` to `HOUSE_RULES` in `src/rules/houseRules.ts`: `id` (`HR-<NAME>`), `title`, `rule` (what the game does), `srd` (what the SRD says, or why the SRD has no grid rule).
3. Add an `it('HR-<NAME>: ...')` test to `tests/house-rules.test.ts`. The test `every house rule has a test named after it` fails without it.
4. Add an `EXTRA` row in `src/data/codex/houseRules.ts` (`summary`, `keywords`, `see`, `srd`). Without it the entry uses the first sentence of `rule`. `tests/codex.test.ts` checks that each house rule has an entry with `houseRule` set.
5. Run `npx vitest run` and log the decision in `docs/decisions.md`.

## Tests

| File | What it checks |
| --- | --- |
| `tests/rules.test.ts` | Seeded dice, stat blocks, initiative, grid movement, action budget, AoO (incl. Avoid AoO on and off, Combat Reflexes), casting in melee and Concentration, attack rolls (nat 1, nat 20, equal AC, 1-damage minimum), crits, sneak attack, concealment, paralysis, Power Attack, casting defensively, forecast, typed bonuses, cover, high ground, doors, objects, spells, flasks. |
| `tests/house-rules.test.ts` | One test per house rule, plus the guard that every rule has a test. |
| `tests/class-abilities.test.ts` | Lay on hands (pool, heal, self, reach, undead hit and miss, no AoO), inspire courage (uses, range, morale stacking with Bless, damage, song on, cast stops it, 5 rounds after, down stops it, fear saves), favored enemy (kinds, levels, choosing, damage and log), the records between battles, the square menu and the AI. |
| `tests/class-magic.test.ts` | Rage (hp, to hit, damage, AC, end, fatigue), smite evil (evil and not evil, melee only), turn undead (turn, destroy, too strong, flee, cower, approach), alignments, the AI with class magic, the square menu and bar items. |
| `tests/third-level.test.ts` | Fireball, Lightning Bolt, evasion, Searing Light, Cure Serious Wounds, the AI's Fireball (D-338); each reserve feat (D-339). |
| `tests/loot-bags.test.ts` | Loot bags: no purse ends the fight, a bag on the body, taking it by a step or from the next square, EXIT squares, the AI, undo, the old Leave command, who carries what. |
| `tests/loot.test.ts` | The free sweep: when it starts, open and leave, undo, the AI opening every chest, the chests of each battle, the result line and the gold and items after a win (D-348). |
| `tests/hidden-groups.test.ts` | Dormant foes: hidden, no turns, no threat, still counted; waking by sight, hurt and Listen; the AI opens doors to search; no extra dice without pods (D-347). |
| `tests/golden.test.ts` | Seed 20261211 AI-vs-AI ghouls fight ends in the recorded outcome, rounds and hash. |
| `tests/power-attack.test.ts` | Power Attack on the bar and in the forecast (D-274). |
| `tests/danger.test.ts` | `dangerFrom`: one move plus one square, walls, downed and paralyzed foes. |
| `tests/forecast-card.test.ts` | `critPct`, `duel`, no reply from a downed foe. |
| `tests/tap-plan.test.ts`, `tests/approach-side.test.ts`, `tests/go-round.test.ts` | `planTap`, walk-then-attack, Go round. |
| `tests/square-menu.test.ts`, `tests/back-step.test.ts`, `tests/next-target.test.ts` | Square menu, B and Esc order, R target order. |
| `tests/battle-ux.test.ts`, `tests/battle-screens.test.ts`, `tests/damage-popup.test.ts` | HUD geometry, map menu screens, damage popup. |
| `tests/mummy.test.ts` | DR, fire vulnerability, despair, the guard AI, the flask throw. |
| `tests/codex-clips.test.ts` | Each Encyclopedia fight clip still shows what its caption says. |
| `tests/*.balance.test.ts` | Win rates over many seeds. Not in the default run (D-244). |

Commands, from `proto-ts/`:

```sh
npx vitest run                         # unit tests (default run)
npx vitest run tests/rules.test.ts     # one file
npm run test:balance                   # win-rate runs
npx tsc --noEmit                       # type check
npx vite-node scripts/simulate.ts 20261211 ghouls   # print one fight log and its hash
```

CI (`.github/workflows/proto-ts.yml`) runs the type check and unit tests on every change under `proto-ts/`, and the balance runs when `src/rules` or `src/data` change. Browser scripts that play fights: `scripts/browser-smoke.mjs` (one attack by the pad), `scripts/browser-walk.mjs` (fights by real input, D-171), `scripts/browser-pad-only.mjs` (a fight by the pad only, D-289), `scripts/browser-duel-reload.mjs` (undo then win, D-273). See [testing.md](testing.md) and [ci-and-deploy.md](ci-and-deploy.md).

## Known gaps

- No dying, stable or dead states: 0 hp is down (HR-DOWN).
- No charge, grapple, trip, bull rush, disarm, ready, delay, total defense, fighting defensively, aid another or coup de grace.
- No reach weapons (a longspear's 10 ft.). No squeezing: a big creature never moves through a space narrower than it (SRD: it can, at half speed and -4).
- Size grapple and Hide modifiers are not modeled; the battle has no grapple or Hide.
- Cover gives +4 AC only. The SRD +2 on Reflex saves from cover is not modeled.
- Concealment comes only from the target's terrain. No total concealment, no darkness.
- Entangled casters make no Concentration check to cast.
- `snapshot()` leaves out `entangled`, `burning`, `acidRounds`, `flatFooted`, `aooUsed`, `objectHp` and the class magic fields (`rageRounds`, `fatigued`, `blessed`, `turnedRounds` and the rest), so the golden hash does not see them directly.
- A turned undead never fights back, even when it is cornered (HR-TURN). Rebuke and command undead (evil clerics) are not modeled.
- Rage and fatigue do not change a bow's damage; the sheet does not say which bows are composite. Weapon Finesse is not checked against the rage Str bonus.
- Smite evil works only on the first attack of a full attack and does not combine with Power Attack on the action bar.
- Lay on hands always spends what the heal or the undead needs; the player cannot choose fewer points.
- An ally who walks into song range is inspired only at the start of the bard's next turn. Deafness and silence are not modeled.
- Favored enemy does not add to skills or to Survival when tracking.
- `src/data/roster.ts` says "Combat Casting not used" for Ilsabet. D-229 made Combat Casting work.
- `BattleScene.onKey` comment says keyboard B opens the spellbook "as holding L or R does on the pad". D-289 removed the hold.
- `scripts/simulate.ts` and the golden test comment use `npx vite-node`, which is not in `package.json` devDependencies.

## Related

- [spells.md](spells.md), [feats.md](feats.md), [enemies.md](enemies.md), [classes-and-party.md](classes-and-party.md), [battle-maps.md](battle-maps.md), [ui-and-controls.md](ui-and-controls.md), [encyclopedia.md](encyclopedia.md), [testing.md](testing.md), [saves.md](saves.md), [README.md](README.md).
- Decisions: D-007, D-010, D-014, D-032, D-089, D-156, D-178, D-224, D-228, D-229, D-238, D-244, D-253, D-254, D-257, D-261, D-262 (B and Esc), D-264 (Go round), D-271, D-272, D-273, D-274, D-276, D-277, D-284, D-289, D-290, D-296, D-297, D-298, D-299, D-302, D-303, D-322, D-323, D-324.
