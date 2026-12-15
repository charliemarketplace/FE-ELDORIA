# Feats

Feats are SRD 3.5e feats that a hero picks at levels 1, 3, 6 and 9, plus fighter bonus feats and class feats. The list lives in one table in `src/rpg/srd.ts`. The character code checks prerequisites and fills empty picks. Some feats change the hero sheet (AC, saves, hit points, attack bonus). Other feats change the battle rules in `src/rules/battle.ts` and `src/rules/units.ts`. Every check uses the feat name as a plain string, so the name in `FEATS` must match the name in the rules code exactly.

## Files

| Path | What |
|---|---|
| [../proto-ts/src/rpg/srd.ts](../proto-ts/src/rpg/srd.ts) | `FeatDef`, `FEATS` (the feats a hero can pick), `AUTO_FEATS` (class feats given for free) |
| [../proto-ts/src/rpg/character.ts](../proto-ts/src/rpg/character.ts) | `featPicks`, `autoFeats`, `featBase`, `featDef`, `featProblem`, `allFeats`, `derive` (sheet effects), `FEAT_PRIORITY`, `autoFeatPicks`, `validBuild`, `featsAtLevel`, `levelUp`, `toUnitDef` |
| [../proto-ts/src/rpg/respec.ts](../proto-ts/src/rpg/respec.ts) | `Build`, `previewRespec`, `respec`, `respecCost`, `SHRINE` (rebuild a hero, feats included) |
| [../proto-ts/src/rpg/prologue.ts](../proto-ts/src/rpg/prologue.ts) | `DEFAULT_SQUAD`: the feats of the quick-start party, by level (D-282) |
| [../proto-ts/src/ui/featPicker.ts](../proto-ts/src/ui/featPicker.ts) | `featPicker`, `FeatOption`: the in-window feat list with "Pick for me" (D-258) |
| [../proto-ts/src/ui/partyView.ts](../proto-ts/src/ui/partyView.ts) | Level-up panel: one `featPicker` (`party-level-feat`), then `levelUp` |
| [../proto-ts/src/ui/prologueView.ts](../proto-ts/src/ui/prologueView.ts) | Opening level 1 to 3: one `featPicker` per feat slot (`level-<hero>-feat-<level>-<slot>`) |
| [../proto-ts/src/ui/creatorView.ts](../proto-ts/src/ui/creatorView.ts) | Hero creator and respec: feat buttons (`creator-feat-<slug>`) and "Pick feats for me" (`creator-auto-feats`) |
| [../proto-ts/src/ui/respecView.ts](../proto-ts/src/ui/respecView.ts) | The shrine window; opens the creator for a rebuild |
| [../proto-ts/src/rules/units.ts](../proto-ts/src/rules/units.ts) | `aooLimit` (Combat Reflexes); `fromExport` adds Rapid Shot to a premade Ranger 2+ |
| [../proto-ts/src/rules/battle.ts](../proto-ts/src/rules/battle.ts) | Battle feat checks: Rapid Shot in `routine`, `powerAttackMax`, `bestPower`, `flatDamage`, `attackBonuses`, `defensiveCast`, Cleave in `resolve` |
| [../proto-ts/src/game/actionBar.ts](../proto-ts/src/game/actionBar.ts) | Power Attack variant of a weapon act; `powerPoints` |
| [../proto-ts/src/rules/ai.ts](../proto-ts/src/rules/ai.ts) | Foes pick Power Attack points with `bestPower` |
| [../proto-ts/src/data/codex/actions.ts](../proto-ts/src/data/codex/actions.ts) | Codex entry `action.power-attack` |
| [../proto-ts/world/dialogue/owl_nest.yaml](../proto-ts/world/dialogue/owl_nest.yaml) | Spot check at the owl nest, where Alertness helps (D-231) |

## How it works

### The feat list

| Feat | Type | Prerequisite | Effect | Where the code reads it |
|---|---|---|---|---|
| Power Attack | combat | Str 13 | Takes points off melee attack rolls and adds them to damage (x2 two-handed) | `Battle.powerAttackMax`, `attackBonuses`, `flatDamage`, `bestPower` |
| Cleave | combat | Power Attack | One free melee attack on another adjacent foe after a melee hit drops a foe, once per round | `Battle.resolve` (`cleaveUsed`) |
| Dodge | combat | Dex 13 | +1 AC and touch AC | `derive` |
| Improved Initiative | combat | none | +4 initiative | `derive` |
| Toughness | general | none | +3 hit points | `hpFor` in character.ts |
| Weapon Focus | combat, per weapon | BAB +1 | +1 to hit with the named weapon | `weaponAttacks` in character.ts |
| Weapon Finesse | combat | BAB +1 | Dex instead of Str to hit with finesse weapons, if Dex is higher | `weaponAttacks` in character.ts |
| Point Blank Shot | combat | none | +1 to hit and +1 damage with ranged attacks within 30 ft. | `Battle.attackBonuses`, `flatDamage` |
| Precise Shot | combat | Point Blank Shot | No -4 for shooting into melee | `Battle.attackBonuses` |
| Rapid Shot | combat | Point Blank Shot, Dex 13 | One extra projectile shot in a full attack, all shots at -2 | `Battle.routine` |
| Combat Reflexes | combat | none | 1 + Dex bonus attacks of opportunity per round | `aooLimit` in units.ts |
| Combat Casting | general | spellcaster | +4 on the Concentration check to cast defensively (D-229) | `Battle.defensiveCast` |
| Great Fortitude | general | none | +2 Fortitude | `derive` |
| Lightning Reflexes | general | none | +2 Reflex | `derive` |
| Iron Will | general | none | +2 Will | `derive` |
| Alertness | general | none | +2 Listen and Spot | `derive` skills; Spot check at the owl nest (D-231) |

"combat" means `FeatDef.combat` is true. Only combat feats fill a fighter bonus slot.

### Feat picks

`featPicks(c)` returns the number of picks for the hero's level:

| Source | Picks |
|---|---|
| General | 1 at level 1, +1 at 3, 6 and 9 (`1 + floor(level / 3)`) |
| Human | +1 general |
| Fighter | Bonus combat feats at levels 1, 2, 4, 6, 8 and 10 |
| Wizard | +1 general at levels 5 and 10 (D-055: SRD metamagic and item creation feats do not exist here) |

`featsAtLevel(c, level)` is the number of new picks on reaching that level. `AUTO_FEATS` gives class feats that do not use a pick: Ranger gets Track at 1, Rapid Shot at 2 and Endurance at 3; Wizard gets Scribe Scroll at 1. `allFeats(c)` returns the picked feats plus these class feats. `derive` uses `allFeats`, and `toUnitDef` sends `Sheet.feats` to the battle as `UnitDef.feats`.

### Prerequisites

`featProblem(c, name, have)` returns a plain reason or `null`. It checks, in order:

1. The name is in `FEATS`. A per-weapon feat must be written `Name (weapon)`, with the weapon name of an `ITEMS` weapon in lower case, for example `Weapon Focus (longsword)`.
2. The hero does not already have the feat.
3. The ability score after racial changes (`racialScores`) meets `req.min`.
4. The hero has `req.feat` in `have`.
5. The base attack bonus at the current level meets `req.bab`.
6. The class has a casting ability when `req.casterOnly` is set.

Prerequisites use the hero's current level, not the level when the feat was taken (D-051). `validBuild` also checks the feat count and that fighter bonus picks are combat feats.

### Automatic picks

`autoFeatPicks(c, start, count)` fills the empty slots from `FEAT_PRIORITY` for the class. It skips feats that fail `featProblem`. In the list, `(*)` stands for the hero's melee weapon and `(+)` for the ranged weapon. A fighter keeps general slots for non-combat feats only up to its general pick count. `newCharacter` uses `autoFeatPicks` when no feats are given.

### Where the player picks feats

| Screen | Code | Notes |
|---|---|---|
| New game, opening level 1 to 3 | `prologueView.ts` | One `featPicker` per slot. A fighter bonus slot shows only combat feats. |
| Level up in the party window | `partyView.ts` `levelPanel` | One `featPicker`. `levelUp(c, { ability, feats })` checks the pick with `featProblem` and fills the rest with `autoFeatPicks`. |
| Hero creator and respec | `creatorView.ts` | All feats as buttons, per-weapon feats once per equipped weapon. "Pick feats for me" clears the choice back to `autoFeatPicks`. A race or class change also resets feats. |

`featPicker` and the level-up picker hide per-weapon feats. Weapon Focus is picked only in the creator or by `autoFeatPicks`.

### Respec

The shrine is the Stillwater Font on map `eldoria_market` (D-042). `respec(session, charId, b)` rebuilds a hero from a `Build`. `previewRespec` uses `b.feats`, or `autoFeatPicks` when it is missing, and refuses a build that fails `validBuild`. The first rebuild of each hero is free; later rebuilds cost `COST_PER_LEVEL` (50) gp x level (D-109).

### Battle feats in detail

| Feat | Rule in battle |
|---|---|
| Power Attack | `powerAttackMax` is the BAB for a melee attack, 0 otherwise. The action bar adds a Power variant of the weapon act; `powerPoints` takes the full BAB (D-274). The forecast and the attack use those points. Foes pick points with `bestPower`, which takes the trade with the most average damage (D-228). |
| Cleave | After `resolve` downs a foe with a melee attack, the attacker swings at another adjacent foe. `cleaveUsed` allows this once per round and clears at the start of the unit's turn. |
| Point Blank Shot | `attackBonuses` adds +1 to hit and `flatDamage` adds +1 damage when the target is 30 ft. or closer. |
| Precise Shot | `attackBonuses` leaves out the -4 "Into melee" penalty. |
| Rapid Shot | `routine` adds one projectile shot at -2 and puts -2 on every shot of the full attack. |
| Combat Reflexes | `aooLimit` is 1 + Dex bonus. A flat-footed unit still makes no attacks of opportunity (`canAoo`). |
| Combat Casting | With Avoid AoO on, a caster next to a foe casts defensively: Concentration against DC 15 + spell level. `defensiveCast` adds +4 and the log says "(Combat Casting +4)" (D-229). |

## Data shape

`FeatDef` in `src/rpg/srd.ts`:

```ts
export interface FeatDef {
  name: string;
  text: string;
  /** Counts as a fighter bonus feat. */
  combat?: boolean;
  req?: { ability?: Ability; min?: number; feat?: string; bab?: number; casterOnly?: boolean };
  /** Weapon Focus and the like: one per weapon, written "Weapon Focus (longsword)". */
  perWeapon?: boolean;
  /** Used by the battle right now. */
  inBattle?: boolean;
}
```

Example: the Rapid Shot entry in `FEATS`, `src/rpg/srd.ts`:

```ts
{ name: 'Rapid Shot', text: 'One extra arrow or bolt in a full attack; every shot at -2.', combat: true, req: { feat: 'Point Blank Shot', ability: 'dex', min: 13 }, inBattle: true },
```

A hero stores feats as names in `Character.feats`, for example `['Weapon Focus (longsword)', 'Power Attack', 'Improved Initiative', 'Combat Reflexes', 'Point Blank Shot']` (Puncho in `tests/prologue.test.ts`). Class feats from `AUTO_FEATS` are not stored.

## How to add a new feat

1. Add a `FeatDef` to `FEATS` in `src/rpg/srd.ts`. Set `combat: true` if a fighter can take it as a bonus feat. Set `req` from the SRD. Set `perWeapon: true` if it names one weapon.
2. Make the feat do something:
   - Sheet effect: read `feats.includes('<Name>')` in `derive`, `hpFor` or `weaponAttacks` in `src/rpg/character.ts`, and add it as a labeled `Part` so the sheet shows it.
   - Battle effect: read `u.feats.includes('<Name>')` in `src/rules/battle.ts` (attack bonuses in `attackBonuses`, damage in `flatDamage`, attacks in `routine`) or in `src/rules/units.ts`. Log the effect with `say` so the battle log names the feat.
   - Field effect: read it where the skill or check is made, as Alertness does for Spot (D-231).
3. If a class should get it for free, add it to `AUTO_FEATS`. If the automatic picker should take it, add it to `FEAT_PRIORITY` for each class that wants it.
4. If the feat adds a choice in battle (like Power Attack), add the act to `heroActs` in `src/game/actionBar.ts` and teach `src/rules/ai.ts` to use it.
5. Add a test that fails when the feat breaks: a row in "each feat changes the number it should, by the SRD amount" in `tests/character.test.ts` for a sheet feat, or a battle test in `tests/rules.test.ts` (D-230).
6. Add a decision row in `docs/decisions.md` for any rule choice that differs from the SRD.
7. Run `npx tsc --noEmit` and `npx vitest run`.

## Tests

| File | What it checks |
|---|---|
| `tests/character.test.ts` | Each sheet feat changes its number by the SRD amount (Dodge, Weapon Finesse, Great Fortitude, Lightning Reflexes, Iron Will, Alertness); `newCharacter` auto-picks legal feats; level up gives a feat at 6; Toughness HP; rangers gain Rapid Shot at 2 |
| `tests/rules.test.ts` | Combat Reflexes attack-of-opportunity count; Point Blank Shot to hit and damage; Cleave; Power Attack (D-228); casting defensively and Combat Casting (D-229) |
| `tests/power-attack.test.ts` | The action bar and forecast for Power Attack (D-274) |
| `tests/respec.test.ts` | Rebuild cost, point-buy check, premade to custom build |
| `tests/prologue.test.ts` | Default squad feats (D-282) |

Commands, from `proto-ts/`:

```sh
npx vitest run
npx tsc --noEmit
```

Browser scripts in the CI smoke job (`.github/workflows/proto-ts.yml`): `scripts/browser-prologue.mjs` and `scripts/browser-default-squad.mjs`. The default-squad script checks the squad's feats and picks Cleave for Puncho at level 4 with `party-level-feat`.

## Known gaps

- `FeatDef.inBattle` is read by no code.
- The Power Attack text in `FEATS` says "pick it with the Weapon button under More". The More button is gone; Power Attack is an act on the action bar (D-274).
- The level-up panel lists all legal feats, combat or not, and `levelUp` does not check fighter bonus slots. A fighter at level 4 can take a general feat that `validBuild` then reports as wrong.
- The level-up panel takes one feat. When a level gives two picks (fighter 6), `autoFeatPicks` fills the second.
- Per-weapon feats (Weapon Focus) are not in the level-up or opening pickers.
- Track, Endurance and Scribe Scroll have no effect in play.
- Premade heroes keep feats from their export, some of which are not in `FEATS` (for example "Spell Focus (enchantment)"). They have no effect. Save loading checks only that `feats` is an array.
- Bestiary feats such as Weapon Focus (bite) are text; the bonus is already in the attack.
- Combat Reflexes does not let a flat-footed unit make attacks of opportunity (SRD allows it).
- D-060 says Combat Casting does nothing in battle. D-229 replaced it, but D-060 has no note.

## Related

- [README.md](README.md), [WORKFLOW.md](WORKFLOW.md)
- [combat.md](combat.md): attacks of opportunity, Avoid AoO, forecast, full attack
- [spells.md](spells.md): casting defensively, Concentration
- [classes-and-party.md](classes-and-party.md): races, classes, level up, creator
- [enemies.md](enemies.md), [saves.md](saves.md), [testing.md](testing.md), [ci-and-deploy.md](ci-and-deploy.md)
- Decisions: D-042, D-051, D-055, D-060, D-109, D-228, D-229, D-230, D-231, D-258, D-274, D-282
