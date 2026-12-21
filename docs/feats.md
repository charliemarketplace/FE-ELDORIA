# Feats

Feats are SRD 3.5e feats that a hero picks at levels 1, 3, 6 and 9, plus fighter bonus feats and class feats. The list lives in one table in `src/rpg/srd.ts`. The character code checks prerequisites and fills empty picks. Some feats change the hero sheet (AC, saves, hit points, attack bonus). Other feats change the battle rules in `src/rules/battle.ts` and `src/rules/units.ts`. Three class feats work out of battle: Track, Endurance and Scribe Scroll (`src/rpg/feats.ts`, `partySkills`). Four reserve feats (D-339) come from Complete Mage and Complete Champion, not the SRD: in battle they are extra spell entries that never spend a use. Every check uses the feat name as a plain string, so the name in `FEATS` or `CLASS_FEATS` must match the name in the rules code exactly.

## Files

| Path | What |
|---|---|
| [../proto-ts/src/rpg/srd.ts](../proto-ts/src/rpg/srd.ts) | `FeatDef`, `FEATS` (the feats a hero can pick), `AUTO_FEATS` (class feats given for free), `CLASS_FEATS` (text of the class feats not in `FEATS`) |
| [../proto-ts/src/rpg/character.ts](../proto-ts/src/rpg/character.ts) | `featPicks`, `autoFeats`, `featBase`, `featDef`, `featText`, `focusWeapons`, `featChoices`, `featProblem`, `allFeats`, `derive` (sheet effects), `FEAT_PRIORITY`, `autoFeatPicks`, `validBuild`, `featsAtLevel`, `featSlotsAtLevel`, `levelUp`, `toUnitDef`, `reserveSpells` (reserve feats as battle spell entries, D-339), `partySkills` (story check names `tracking` and `endurance`) |
| [../proto-ts/src/rpg/feats.ts](../proto-ts/src/rpg/feats.ts) | Track: `TRAILS`, `TRACK_DC`, `readTrail`, `foeList`. Scribe Scroll: `SCROLLS`, `minCasterLevel`, `scrollCost`, `scribeChoices`, `scribeScroll` |
| [../proto-ts/src/rpg/battles.ts](../proto-ts/src/rpg/battles.ts) | `openFieldBattle` puts the Track line in the battle log and the game log |
| [../proto-ts/src/ui/restView.ts](../proto-ts/src/ui/restView.ts) | "Scribe a scroll" in the rest window (`rest-scribe`, buttons `rest-scribe-<hero id>-<spell>`) |
| [../proto-ts/src/rpg/respec.ts](../proto-ts/src/rpg/respec.ts) | `Build`, `previewRespec`, `respec`, `respecCost`, `SHRINE` (rebuild a hero, feats included) |
| [../proto-ts/src/rpg/prologue.ts](../proto-ts/src/rpg/prologue.ts) | `DEFAULT_SQUAD`: the feats of the quick-start party, by level (D-282) |
| [../proto-ts/src/ui/featPicker.ts](../proto-ts/src/ui/featPicker.ts) | `featPicker`, `FeatOption`, `featOptions`: the in-window feat list with "Pick for me" (D-258). Each row says "In battle" or "Out of battle" from `FeatDef.inBattle` |
| [../proto-ts/src/ui/partyView.ts](../proto-ts/src/ui/partyView.ts) | Level-up panel: one `featPicker` per new slot (`party-level-feat`, `party-level-feat-2`), then `levelUp`. The sheet in Informative mode lists each feat with its text (`party-feats`) |
| [../proto-ts/src/ui/prologueView.ts](../proto-ts/src/ui/prologueView.ts) | Opening level 1 to 3: one `featPicker` per feat slot (`level-<hero>-feat-<level>-<slot>`) |
| [../proto-ts/src/ui/creatorView.ts](../proto-ts/src/ui/creatorView.ts) | Hero creator and respec: feat buttons (`creator-feat-<slug>`) and "Pick feats for me" (`creator-auto-feats`) |
| [../proto-ts/src/ui/respecView.ts](../proto-ts/src/ui/respecView.ts) | The shrine window; opens the creator for a rebuild |
| [../proto-ts/src/rules/units.ts](../proto-ts/src/rules/units.ts) | `aooLimit` (Combat Reflexes); `fromExport` adds Rapid Shot to a premade Ranger 2+; reserve feats: `ReserveId`, `SpellKind`, `SPELL_KIND`, `RESERVE`, `isReserve`, `reservePower`, `casterLevelOf` (D-339) |
| [../proto-ts/src/rules/battle.ts](../proto-ts/src/rules/battle.ts) | Battle feat checks: Rapid Shot in `routine`, `powerAttackMax`, `bestPower`, `flatDamage`, `attackBonuses`, `defensiveCast`, Cleave in `resolve`, Combat Reflexes in `canAoo`; reserve feats in `spell`, `spellArea`, `useReserve` (D-339) |
| [../proto-ts/src/game/actionBar.ts](../proto-ts/src/game/actionBar.ts) | Power Attack variant of a weapon act; `powerPoints` |
| [../proto-ts/src/rules/ai.ts](../proto-ts/src/rules/ai.ts) | Foes pick Power Attack points with `bestPower`; `castSpell` uses Storm Bolt, Acidic Splatter and Fiery Burst (D-339) |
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
| Combat Reflexes | combat | none | 1 + Dex bonus attacks of opportunity per round, also when flat-footed | `aooLimit` in units.ts, `Battle.canAoo` |
| Combat Casting | general | spellcaster | +4 on the Concentration check to cast defensively (D-229) | `Battle.defensiveCast` |
| Great Fortitude | general | none | +2 Fortitude | `derive` |
| Lightning Reflexes | general | none | +2 Reflex | `derive` |
| Iron Will | general | none | +2 Will | `derive` |
| Alertness | general | none | +2 Listen and Spot | `derive` skills; Spot check at the owl nest (D-231) |
| Fiery Burst | general, reserve | Casts 2nd-level spells; casts a fire spell (Fireball) | While a fire spell has a use left: standard action, 5-ft.-radius burst within 30 ft., 1d6 fire per level of that spell, Reflex half. +1 caster level on fire spells (D-339) | `featProblem` (`req.spellLevel`, `req.spellKind`); `reserveSpells`; `Battle.useReserve`; `casterLevelOf` |
| Acidic Splatter | general, reserve | Casts 2nd-level spells; casts an acid spell (Melf's Acid Arrow) | While an acid spell has a use left: standard action, ranged touch attack on one foe within 30 ft., 1d6 acid per level of that spell. +1 caster level on acid spells (D-339) | As Fiery Burst |
| Storm Bolt | general, reserve | Casts 2nd-level spells; casts an electricity spell (Lightning Bolt) | While an electricity spell has a use left: standard action, one foe within 30 ft., 1d6 electricity per level of that spell, Reflex half. +1 caster level on electricity spells (D-339) | As Fiery Burst |
| Touch of Healing | general, reserve | Casts 2nd-level spells; casts a healing spell (a Cure spell) | While a healing spell has a use left: standard action, the caster or an adjacent ally heals 1 hit point per level of that spell, not above half its full hit points. +1 caster level on healing spells (D-339) | As Fiery Burst |

"combat" means `FeatDef.combat` is true. Only combat feats fill a fighter bonus slot. `FeatDef.inBattle` is true for every feat that changes the battle rules (all but Alertness); the feat picker shows "In battle" or "Out of battle" on each row (D-308). "reserve" marks the reserve feats (D-339). They have no `combat` flag. Their `text` is the game's own summary of the rule, because Complete Mage and Complete Champion are not open content.

Class feats that are not in `FEATS` (a hero cannot pick them; `featProblem` calls them unknown). `CLASS_FEATS` holds their text:

| Feat | Who | Effect | Where the code reads it |
|---|---|---|---|
| Track | Ranger 1 | Before a field battle with a trail, the hero with Track and the best Survival reads it and the battle log names the foes and their count. Story checks named `tracking` use that Survival (D-307). | `readTrail` in feats.ts, `openFieldBattle`, `partySkills` |
| Endurance | Ranger 3 | +4 on Con checks for long effort. Story checks named `endurance` roll d20 + the best Con bonus in the party, +4 for a hero with Endurance (D-307). | `partySkills` |
| Scribe Scroll | Wizard 1 | At a campfire or the inn, write a Grease or Melf's Acid Arrow scroll the hero can cast, for half the shop price in gold and 1/25 of it in XP (D-309). | `scribeChoices`, `scribeScroll` in feats.ts; `openRest` |

### Feat picks

`featPicks(c)` returns the number of picks for the hero's level:

| Source | Picks |
|---|---|
| General | 1 at level 1, +1 at 3, 6 and 9 (`1 + floor(level / 3)`) |
| Human | +1 general |
| Fighter | Bonus combat feats at levels 1, 2, 4, 6, 8 and 10 |
| Wizard | +1 general at levels 5 and 10 (D-055: SRD metamagic and item creation feats do not exist here) |

`featsAtLevel(c, level)` is the number of new picks on reaching that level. `featSlotsAtLevel(c, level)` gives the kind of each new slot, general slots first: `'combat'` is a fighter bonus slot (fighter 6: `['general', 'combat']`). `AUTO_FEATS` gives class feats that do not use a pick: Ranger gets Track at 1, Rapid Shot at 2 and Endurance at 3; Wizard gets Scribe Scroll at 1. `allFeats(c)` returns the picked feats plus these class feats. `derive` uses `allFeats`, and `toUnitDef` sends `Sheet.feats` to the battle as `UnitDef.feats`.

### Prerequisites

`featProblem(c, name, have)` returns a plain reason or `null`. It checks, in order:

1. The name is in `FEATS`. A per-weapon feat must be written `Name (weapon)`, with the weapon name of an `ITEMS` weapon in lower case, for example `Weapon Focus (longsword)`.
2. The hero does not already have the feat.
3. The ability score after racial changes (`racialScores`) meets `req.min`.
4. The hero has `req.feat` in `have`.
5. The base attack bonus at the current level meets `req.bab`.
6. The class has a casting ability when `req.casterOnly` is set.
7. `req.spellLevel` (reserve feats, D-339): `castSpells` for the hero's class, level and scores gives a spell of that level or higher. The reason reads "Fiery Burst needs the ability to cast 2nd-level spells."
8. `req.spellKind` (reserve feats, D-339): `castSpells` gives a spell whose `SPELL_KIND` is that kind. The reason reads "Fiery Burst needs a fire spell you can cast."

Prerequisites use the hero's current level, not the level when the feat was taken (D-051). `validBuild` also checks the feat count and that fighter bonus picks are combat feats: the hero may have at most `featPicks(c).general` non-combat feats. `levelUp` checks the same rule on the new picks, so a legal level-up never gives a build that `validBuild` rejects (D-306).

### Automatic picks

`autoFeatPicks(c, start, count)` fills the empty slots from `FEAT_PRIORITY` for the class. It skips feats that fail `featProblem`. In the list, `(*)` stands for the hero's melee weapon and `(+)` for the ranged weapon. A fighter keeps general slots for non-combat feats only up to its general pick count. `newCharacter` uses `autoFeatPicks` when no feats are given.

### Where the player picks feats

| Screen | Code | Notes |
|---|---|---|
| New game, opening level 1 to 3 | `prologueView.ts` | One `featPicker` per slot (`featSlotsAtLevel`). A fighter bonus slot shows only combat feats. Weapon Focus is listed once for each starting weapon. |
| Level up in the party window | `partyView.ts` `levelPanel` | One `featPicker` per new slot. A fighter bonus slot shows only combat feats. Weapon Focus is listed once for each equipped weapon and each bag weapon the hero is trained with. `levelUp(c, { ability, feats })` checks the picks with `featProblem` and the fighter slot rule, and fills empty slots with `autoFeatPicks`. |
| Hero creator and respec | `creatorView.ts` | All feats as buttons, per-weapon feats once per equipped weapon. "Pick feats for me" clears the choice back to `autoFeatPicks`. A race or class change also resets feats. |

Both pickers get their lists from `featChoices(c, have, { combatOnly, weapons })` and their weapons from `focusWeapons(c, extra)` (D-305). A per-weapon feat is written with the weapon's item name in lower case, for example `Weapon Focus (light crossbow)`, which `weaponAttacks` reads. A slot can use the picks of earlier slots as prerequisites (Power Attack in the first slot, Cleave in the second); a feat picked in a later slot is not offered again. When a pick changes, a later pick that lost its prerequisite goes back to "Pick for me".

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
| Combat Reflexes | `aooLimit` is 1 + Dex bonus. A flat-footed unit with Combat Reflexes can make attacks of opportunity (`canAoo`, SRD, D-308); a flat-footed unit without it makes none. |
| Combat Casting | With Avoid AoO on, a caster next to a foe casts defensively: Concentration against DC 15 + spell level. `defensiveCast` adds +4 and the log says "(Combat Casting +4)" (D-229). |
| Reserve feats | `toUnitDef` adds one `SpellKnown` per reserve feat, after the bag scrolls: `{ id, uses: 1, dc: 0, level: 0, reserve: true }` (`reserveSpells`). `Battle.spell` returns it only while `reservePower` finds an unspent spell of its kind that is not a scroll. The power is that spell's level, and the save DC is that spell's DC. The `cast` command goes to `useReserve`: a standard action with no attack of opportunity and no Concentration check, and no use is spent. `casterLevelOf` adds +1 caster level to spells of the feat's kind. Details in [spells.md](spells.md), "Reserve feats" (D-339). |

### Feats out of battle

**Track** (D-307). `TRAILS` in `feats.ts` lists the field battles whose foes leave a trail. Now only Gravewatch Ford (soft ground: wet mud, DC 10). The crypt mummy lies in its tomb, the owl flies, the market duel is fought in plain sight and the training fight is not the party's, so they have no trail. `openFieldBattle` calls `readTrail(party, battleId, foes)` after it builds the battle. The hero with Track and the best Survival (not down) takes 10 on a Survival check: the SRD lets a hero take 10 when nothing threatens them. DC = `TRACK_DC[ground]` - 1 for every three foes. Size and light are not modelled. With no roll, the battle seed and the run's dice do not change. The line goes to the battle log and the game log, for example:

```
Wren reads the trail in the mud of the riverbank (Track, Survival 10 + 7 = 17 vs DC 8): 5 ghouls and 3 giant fire beetles, 8 foes in all.
```

On a miss: "Wren looks for a trail ... but cannot read it." `partySkills` also gives story checks the name `tracking`: the best Survival of a hero with Track, and no entry without one, so the check rolls d20 + 0.

**Endurance** (D-307). `partySkills` gives story checks the name `endurance`: the best Con modifier in the party, +4 for a hero with Endurance (SRD: +4 on Con checks for running, forced marches and holding breath). Story choices (`story/choices.yaml`) can roll `check: { skill: endurance, dc: ... }`. Field dialogue checks must name a skill in `SKILLS`, so they cannot use it.

**Scribe Scroll** (D-309). A hero with the feat (`allFeats`, so every wizard) can write a scroll of each battle spell that `derive(c).spells` lists with uses (not a scroll) and that has a scroll item: Grease (`scrollGrease`) and Melf's Acid Arrow (`scrollAcidArrow`, D-338). `scrollCost` follows the SRD: base price = spell level x caster level x 25 gp at the minimum caster level (1 for Grease, 3 for Melf's Acid Arrow), which is the shop price. Scribing costs half the base price in gold, rounded up (13 gp, 75 gp), and 1/25 of it in XP (1 XP, 6 XP). The SRD forbids XP spending that costs a level, so a hero needs that much XP above the XP of their level: a new level-3 hero with exactly 3000 XP must win a fight first. `scribeScroll(state, heroId, spell)` takes the gold and XP and adds the scroll to the bag, or throws with the reason. The rest window shows one button per hero and spell, with the reason under a button it cannot use. Scribing does not rest the party and has no limit per night: gold and XP are the limit. The SRD's one day of work is not tracked.

## Data shape

`FeatDef` in `src/rpg/srd.ts`:

```ts
export interface FeatDef {
  name: string;
  text: string;
  /** Counts as a fighter bonus feat. */
  combat?: boolean;
  req?: { ability?: Ability; min?: number; feat?: string; bab?: number; casterOnly?: boolean; spellLevel?: number; spellKind?: SpellKind };
  /** Weapon Focus and the like: one per weapon, written "Weapon Focus (longsword)". */
  perWeapon?: boolean;
  /** Changes the battle rules (attacks, AC, saves, hit points): the feat list marks these "In battle". */
  inBattle?: boolean;
}
```

Example: the Rapid Shot entry in `FEATS`, `src/rpg/srd.ts`:

```ts
{ name: 'Rapid Shot', text: 'One extra arrow or bolt in a full attack; every shot at -2.', combat: true, req: { feat: 'Point Blank Shot', ability: 'dex', min: 13 }, inBattle: true },
```

A hero stores feats as names in `Character.feats`, for example `['Weapon Focus (longsword)', 'Power Attack', 'Improved Initiative', 'Combat Reflexes', 'Point Blank Shot']` (Puncho in `tests/prologue.test.ts`). Class feats from `AUTO_FEATS` are not stored.

## How to add a new feat

1. Add a `FeatDef` to `FEATS` in `src/rpg/srd.ts`. Set `combat: true` if a fighter can take it as a bonus feat. Set `req` from the SRD. Set `perWeapon: true` if it names one weapon. Set `inBattle: true` if it changes the battle rules. A class feat that the hero cannot pick goes in `AUTO_FEATS` and `CLASS_FEATS` instead.
2. Make the feat do something:
   - Sheet effect: read `feats.includes('<Name>')` in `derive`, `hpFor` or `weaponAttacks` in `src/rpg/character.ts`, and add it as a labeled `Part` so the sheet shows it.
   - Battle effect: read `u.feats.includes('<Name>')` in `src/rules/battle.ts` (attack bonuses in `attackBonuses`, damage in `flatDamage`, attacks in `routine`) or in `src/rules/units.ts`. Log the effect with `say` so the battle log names the feat.
   - Field effect: read it where the skill or check is made, as Alertness does for Spot (D-231), or in `src/rpg/feats.ts` (Track, Scribe Scroll).
3. If a class should get it for free, add it to `AUTO_FEATS`. If the automatic picker should take it, add it to `FEAT_PRIORITY` for each class that wants it.
4. If the feat adds a choice in battle (like Power Attack), add the act to `heroActs` in `src/game/actionBar.ts` and teach `src/rules/ai.ts` to use it. A new reserve feat (D-339): set `req: { spellLevel, spellKind }`, add its id to `ReserveId` and `RESERVE` in `src/rules/units.ts` (the feat name must match `FeatDef.name`), give its spells a `SPELL_KIND`, add its effect to `Battle.useReserve`, and follow [spells.md](spells.md), "How to add a new spell", for `SPELLS`, `spellArea`, `SPELL_INFO` (level 0), `spellEffect` and the Encyclopedia entry.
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
| `tests/third-level.test.ts` | Each reserve feat in battle, a scroll does not power a reserve feat, the +1 caster level, the `spellLevel` and `spellKind` prerequisites, the reserve entries in `toUnitDef` (D-339) |
| `tests/feat-gaps.test.ts` | Feat slots at level up and the fighter bonus slot rule (D-306); Weapon Focus choices and its +1 (D-305); feat text and `inBattle`; Track trail reading and the `tracking` check; the `endurance` check (D-307); Scribe Scroll cost, choices and refusals (D-309); Combat Reflexes when flat-footed (D-308) |

Commands, from `proto-ts/`:

```sh
npx vitest run
npx tsc --noEmit
```

Browser scripts in the CI smoke job (`.github/workflows/proto-ts.yml`): `scripts/browser-prologue.mjs` and `scripts/browser-default-squad.mjs`. The default-squad script checks the squad's feats and picks Cleave for Puncho at level 4 with `party-level-feat`.

## Known gaps

- No story choice rolls an `endurance` or `tracking` check yet, so Endurance has no effect in play until one does. Endurance's SRD right to sleep in medium armor does nothing: the game has no fatigue from sleeping in armor.
- Track reads only the Gravewatch Ford trail (`TRAILS`). An undo in that battle rebuilds it from its setup, so the battle log loses the Track line (the game log keeps it).
- Scribe Scroll has no limit per night, and the SRD's day of work is not tracked. Only Grease and Melf's Acid Arrow have scroll items.
- `FEAT_PRIORITY` lists no reserve feat, so "Pick for me" never takes one. The player picks it.
- A reserve feat needs a battle spell of its kind. Fiery Burst needs Fireball (wizard 5, sorcerer 6). Storm Bolt needs Lightning Bolt, which `castSpells` gives only with two or more 3rd-level slots. Only the battle spells in `SPELL_KIND` count.
- The creator lists Weapon Focus only for the equipped weapons; the level-up picker also lists bag weapons.
- Premade heroes keep feats from their export, some of which are not in `FEATS` (for example "Spell Focus (enchantment)"). They have no effect. Save loading checks only that `feats` is an array.
- Bestiary feats such as Weapon Focus (bite) are text; the bonus is already in the attack.

## Related

- [README.md](README.md), [WORKFLOW.md](WORKFLOW.md)
- [combat.md](combat.md): attacks of opportunity, Avoid AoO, forecast, full attack
- [spells.md](spells.md): casting defensively, Concentration
- [classes-and-party.md](classes-and-party.md): races, classes, level up, creator
- [enemies.md](enemies.md), [saves.md](saves.md), [testing.md](testing.md), [ci-and-deploy.md](ci-and-deploy.md)
- Decisions: D-042, D-051, D-055, D-060, D-109, D-228, D-229, D-230, D-231, D-258, D-274, D-282, D-305, D-306, D-307, D-308, D-309
