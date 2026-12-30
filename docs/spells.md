# Spells

Heroes and foes cast spells in battle as a standard action. Wizards and sorcerers have Magic Missile, Grease, Enlarge Person, Melf's Acid Arrow, Fireball and Lightning Bolt. Bards have Grease and Cure Serious Wounds. Clerics, paladins and rangers have Cure Light Wounds, Cure Moderate Wounds, Cure Serious Wounds, Bless, Entangle and Searing Light (D-295, D-296, D-333, D-338). These twelve are the only battle spells in the code. Web is gone: Melf's Acid Arrow took its place (D-338). Four reserve feats (Fiery Burst, Acidic Splatter, Storm Bolt, Touch of Healing) use the same spell list in battle and never spend a use (D-339). A caster picks a spell on the action bar, with L and R on the pad, or from the spellbook, then aims it at a square or a foe. In the code, `src/rules/battle.ts` defines the spells (`SPELLS`), finds the squares they cover (`spellArea`) and resolves them (`Battle.cast`). `src/game/spellBook.ts` holds the spell picker data (`SPELL_INFO`, the starred ring, the book's rows). `src/rpg/character.ts` and `src/rpg/srd.ts` decide which hero gets which spell and how many uses.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/src/rules/units.ts](../proto-ts/src/rules/units.ts) | `SpellId` (twelve spells and the four `ReserveId` values), `SpellKnown` (with `cl`, the caster level, and `reserve`), `SpellKind`, `SPELL_KIND`, `RESERVE`, `isReserve`, `reservePower`, `casterLevelOf`, `UnitDef.spells`, `UnitDef.concentration`, `UnitDef.evasion`, `Unit.blessed`, `Unit.acidRounds`. |
| [../proto-ts/src/rules/battle.ts](../proto-ts/src/rules/battle.ts) | `SPELLS` (name, range, area), `CURES` (dice and cap), `closeRange`, `mediumRange`, `Field` (grease, entangle, fire), `spell`, `spellArea`, `boltLine`, `defensiveCast`, `cast`, `rangedTouch`, `blast`, `useReserve`, `cure`, `grabbed`, `entangleRound`, `enter`, `startTurn`, `startRound`, `enterCost`, `ignite`. |
| [../proto-ts/src/rules/ai.ts](../proto-ts/src/rules/ai.ts) | `castSpell` (area spells, reserve feats, one-foe spells), `heal` (cures), `bless`, `castsDefensively`. |
| [../proto-ts/src/game/spellBook.ts](../proto-ts/src/game/spellBook.ts) | `SPELL_INFO`, `RING_CAP`, `knownSpells`, `scaledDice`, `spellDamage`, `autoStars`, `ringOf`, `toggleStar`, `swapStar`, `noteCast`, `bookTabs`, `bookRows`, `tabLabel` (the Reserve tab), `rowValue`, `rowMeta`, `filterSummary`, `cleanPrefs` (D-286). |
| [../proto-ts/src/game/actionBar.ts](../proto-ts/src/game/actionBar.ts) | `heroActs` (spells on the bar, in ring order), `actParts` and `spellEffect` (the bar text for each spell; "at will" for a reserve feat), `ringPlace`. |
| [../proto-ts/src/game/tapPlan.ts](../proto-ts/src/game/tapPlan.ts) | `castPlan`, `castFrom` (walk into range, then cast; also to an ally for a cure), `isCure` (the cures and Touch of Healing), `readyMissile`, the `cast` case of `planCommands` (sets `defensive`). |
| [../proto-ts/src/game/squareMenu.ts](../proto-ts/src/game/squareMenu.ts) | Spellbook and "All spells (N)" items, area spells on an open square, Bless and cures on the hero's own square, cures on an ally (`castItems`). |
| [../proto-ts/src/game/BattleScene.ts](../proto-ts/src/game/BattleScene.ts) | Ring row (`drawRing`), spellbook (`openBook`, `bookMenu`, `bookTab`, `bookKey`), panel text (`writePanel`), field drawing (`drawFields`), spell event playback (`play`), prefs (`prefsOf`, `setPrefs`). |
| [../proto-ts/src/rpg/srd.ts](../proto-ts/src/rpg/srd.ts) | `SPELL_SLOTS` (per class and spell level 1 to 3), `BATTLE_SPELLS` (which class casts which spell), `DOMAIN_SLOT`, `casterLevel`, `bonusSpells`, `CLASSES[].castingAbility`, the reserve feats in `FEATS` (`req.spellLevel`, `req.spellKind`). |
| [../proto-ts/src/rpg/character.ts](../proto-ts/src/rpg/character.ts) | `castSpells` (uses, DCs and caster levels for a hero), `ownSpells` (with `premadeDivine`), `abilityKey`, `spellsLeft`, `spentKey`, `restoreSpells`, `SpellUse`, `featProblem` (reserve feat prerequisites), `hasEvasion`, `reserveSpells`, `toUnitDef` (takes spent uses off, adds scrolls, then reserve feats), `partyUnitDefs` (shares bag scrolls), `applyBattleResult` (counts spent uses, takes used scrolls from the bag). |
| [../proto-ts/src/rpg/rest.ts](../proto-ts/src/rpg/rest.ts) | Rests bring spells back (`restoreSpells`). `partySpent`, `partyNeedsRest`, `partySpells`, `spellCountText`. |
| [../proto-ts/src/ui/restView.ts](../proto-ts/src/ui/restView.ts) | The rest window's spell list (`rest-spells`). |
| [../proto-ts/src/rpg/items.ts](../proto-ts/src/rpg/items.ts) | Scroll items `scrollGrease` and `scrollAcidArrow` (D-338). |
| [../proto-ts/src/rpg/types.ts](../proto-ts/src/rpg/types.ts) | `Character.spellPicker`, `Character.spentSpells`, `SpellPrefs`, `SpellSort`. |
| [../proto-ts/src/rpg/save.ts](../proto-ts/src/rpg/save.ts) | Cleans `spellPicker` on load with `cleanPrefs`, and `spentSpells` in `repair`. `repair` turns `scrollWeb` in the bag into `scrollAcidArrow` (D-338). |
| [../proto-ts/src/main.ts](../proto-ts/src/main.ts) | `hooks.spellPrefs`: reads and writes each hero's `spellPicker`. |
| [../proto-ts/src/data/roster.ts](../proto-ts/src/data/roster.ts) | Premade casters: Tamsin (Grease), Ilsabet (Magic Missile, Melf's Acid Arrow scroll). |
| [../proto-ts/src/data/codex/magic.ts](../proto-ts/src/data/codex/magic.ts) | Encyclopedia entries `SPELL_ENTRIES`: one `spell.*` entry per `SPELLS` key, for example `spell.grease`, `spell.acid-arrow`, `spell.fireball`, `spell.lightning-bolt`, `spell.searing-light`, `spell.cure-serious-wounds`, and one per reserve feat (`spell.fiery-burst`, `spell.acidic-splatter`, `spell.storm-bolt`, `spell.touch-of-healing`). |
| [../proto-ts/src/rpg/codex.ts](../proto-ts/src/rpg/codex.ts) | `spellEntryId` (spell id to entry id). |
| [../proto-ts/src/rpg/codexClips.ts](../proto-ts/src/rpg/codexClips.ts) | Fight clips: a spell name map in the `'spell'` event case. |
| [../proto-ts/src/rules/houseRules.ts](../proto-ts/src/rules/houseRules.ts) | HR-GREASE, HR-FIRE, HR-REST (spells come back with a rest), HR-ENTANGLE, HR-BLESS, HR-ENLARGE. |

## How it works

### The twelve spells

| Id | Name | Level, school | Range | Area | Effect |
| --- | --- | --- | --- | --- | --- |
| `grease` | Grease | 1, Conjuration | 30 ft. | 10-ft. square: the aimed square and the squares right, below and below-right (passable only) | Field `grease` for 3 rounds. Reflex save or prone. Difficult terrain (HR-GREASE). |
| `magicMissile` | Magic Missile | 1, Evocation | 130 ft. | One foe | Two missiles of 1d4+1 force. No attack roll. Damage reduction does not apply. |
| `cureLightWounds` | Cure Light Wounds | 1, Conjuration | Touch | The caster, or one ally or undead foe next to it (no cover) | Heals 1d8 + caster level (max +5), never above full hit points. On an undead: melee touch attack (base attack + Str) against touch AC, then that much positive energy damage, Will save for half. |
| `cureModerateWounds` | Cure Moderate Wounds | 2, Conjuration | Touch | As Cure Light Wounds | Heals 2d8 + caster level (max +10). Undead as above. |
| `bless` | Bless | 1, Enchantment | 50 ft. | Cast on the caster's own square: the caster and every living ally within 50 ft. in line of sight | `blessed`: +1 morale on attack rolls and on saves against fear (the mummy's despair). Lasts the battle (HR-BLESS). |
| `entangle` | Entangle | 1, Transmutation | 400 ft. | 20-ft.-radius spread from the top-left corner of the aimed square (`spreadSquares`), passable squares in line of sight of that corner | Field `entangle` for 10 rounds per caster level. Reflex save or held: `entangled` and `stuck` until a DC 20 Strength or DC 20 Escape Artist check (Break free). The plants try again at the start of each round. 2 squares to enter (HR-ENTANGLE). |
| `enlargePerson` | Enlarge Person | 1, Transmutation | Close: 25 ft. + 5 ft. per 2 caster levels (`closeRange`) | The caster or one humanoid ally of Medium or Small size, with a 2 x 2 open space that holds its square (`growSpace`: down-right, left, up, up-left) | Full-round action, works at once, no save (HR-ENLARGE). The ally becomes Large (`enlarged`, D-333): 2 x 2 squares, reach 10 ft., +2 Str, -2 Dex, -1 attack and AC for size, melee weapons and bows one size larger (`largerDice`). 10 rounds per caster level. |
| `acidArrow` | Melf's Acid Arrow | 2, Conjuration (acid) | 400 ft. (SRD long range, cut to 400 ft. as Entangle) | One foe | Ranged touch attack (`rangedTouch`: d20 + base attack + Dex vs touch AC, with the ranged attack changes such as -4 into melee). A hit: 2d4 acid, then 2d4 acid at the start of each of the target's next turns, for 1 round per three caster levels, at most 6 (`Unit.acidRounds`). A miss: nothing (D-338). |
| `fireball` | Fireball | 3, Evocation (fire) | 400 ft. (SRD long range, cut) | 20-ft.-radius spread, as Entangle | 1d6 fire per caster level (max 10d6) to every creature in the area, allies and the caster too. Reflex save for half (`blast`); evasion: none on a save. Each flammable square in the area catches fire (`ignite`) (D-338). |
| `lightningBolt` | Lightning Bolt | 3, Evocation (electricity) | 120 ft. | A 120-ft. line from the caster through the aimed square, stopped by the first wall or closed door (`boltLine`) | 1d6 electricity per caster level (max 10d6) to every creature on the line, allies too, not the caster. Reflex save for half; evasion: none on a save. Each flammable square on the line catches fire (D-338). |
| `cureSeriousWounds` | Cure Serious Wounds | 3, Conjuration | Touch | As Cure Light Wounds | Heals 3d8 + caster level (max +15). Undead as Cure Light Wounds (D-338). |
| `searingLight` | Searing Light | 3, Evocation | Medium: 100 ft. + 10 ft. per caster level (`mediumRange`) | One foe | Ray: ranged touch attack. A hit: 1d8 per two caster levels (max 5d8), or 1d6 per caster level (max 10d6) on an undead (D-338). |

Range and area text live in `SPELLS` (battle.ts). Level, school and role live in `SPELL_INFO` (spellBook.ts). The spell's level for Concentration DCs lives in each `SpellKnown.level`. The caster level that the dice and durations use is `casterLevelOf(spells, s)`: `SpellKnown.cl` (1 when unset), +1 with the reserve feat of the spell's kind (D-339). The reserve feats are in "Reserve feats" below.

### Scrolls and potions (D-344)

Bag scrolls go into battle as spell entries with `scroll: true`; they cast like the spell (they provoke, Concentration
applies) at the scroll's own level, caster level and DC (`SCROLLS` in `src/rpg/items.ts`). There is one scroll for
each of the twelve spells.

Potions are spell entries with `potion: true` and a `PotionId` as the spell id: `potionCureLight` (CL 1),
`potionCureModerate` (CL 3), `potionCureSerious` (CL 5) and `potionEnlarge` (CL 5) (`POTIONS` in
`src/rules/units.ts`). `spellArea` lets a hero aim a potion only at its own space. `Battle.drink` resolves it: a
standard action (Enlarge Person too) that provokes attacks of opportunity, then the cure or the enlargement at the
potion's caster level. It is not casting, so a rage, a song or plants do not stop it and damage does not spoil it.
A potion is not in the spellbook (`knownSpells` leaves it out) and never on the ring: `heroActs` puts each potion the hero
carries on the action bar after the spells (icon ⚗). The AI does not drink potions.

### Aiming: `spellArea(u, id, at)`

Spells cast on a creature (Magic Missile, Melf's Acid Arrow, Searing Light, the cures, Enlarge Person, Bless on the caster, and the reserve feats Acidic Splatter, Storm Bolt and Touch of Healing) take any square of the
creature's space: range and line of effect count to the creature's nearest square, not to the square tapped (D-332,
2026-12-20). A cure reaches all 4 squares of an enlarged ally from next to it. The tap planner aims such a spell at
the creature's top-left square (`aimAt` in `tapPlan.ts`), so a tap on any of its squares gives the same plan, and A on
any of them confirms it (`planAt`). Lay on hands takes any square of the creature too (`canLayOnHands`).

1. `at` must be on the map, within the range (`SPELLS[id].rangeFt`; `closeRange` for Enlarge Person, `mediumRange` for Searing Light), and in line of sight from the caster (walls and closed doors block).
2. Magic Missile, Melf's Acid Arrow, Searing Light, Acidic Splatter and Storm Bolt: `at` must hold a foe. The area is `[at]`.
3. Lightning Bolt: the area is `boltLine(u, at)`. The line starts at the centre of the caster's space and runs toward the centre of `at`, sampled every tenth of a square. It leaves out the caster's own squares and stops at the edge of the map, at a wall or closed door, or past 120 ft. An aim inside the caster's own space gives no line, so it returns null.
4. Grease, Entangle, Fireball and Fiery Burst: `at` must be passable. Grease is the 10-ft. square in the table. Entangle and Fireball are a 20-ft.-radius spread, Fiery Burst a 5-ft.-radius burst (`spreadSquares`): passable squares in line of sight of the corner of `at`.
5. Cures: `at` is the caster's square, or a square next to it with no cover, holding a living ally or an undead foe. The area is `[at]`.
6. Touch of Healing: `at` holds the caster, or an ally next to it with no cover, that is not undead and is below half its full hit points. The area is `[at]`.
7. Bless: `at` must be the caster's square. The area is the caster and each living ally within 50 ft. in line of sight.
8. It returns `null` when the spell cannot go there.

### Casting: `Battle.cast(u, id, at, defensive)`

Called from `exec` for `{ t: 'cast', spell, at, defensive? }`.

1. `spell(u, id)` finds a `SpellKnown` with `uses > 0`. For a reserve feat it also needs `reservePower(u.spells, id).level > 0`. Else it throws. A reserve feat then goes to `useReserve` (see "Reserve feats"), and steps 2 to 11 do not apply.
2. `spellArea` must not be null. The caster must have its standard action.
3. The standard action is spent and one use is spent (`s.uses -= 1`). A scroll shows as "(scroll)" in the log.
4. **Casting defensively** (D-229): if `defensive` is true and a foe threatens the caster, there are no attacks of opportunity. The caster makes a Concentration check: d20 + `concentration` (+4 with Combat Casting) vs DC 15 + spell level (`defensiveCast`). A failure loses the spell. The use stays spent.
5. **Casting normally**: every foe that threatens the caster gets an attack of opportunity (`provoke(u, 'casting')`). If the caster goes down, the spell is lost. If it took damage, it makes a Concentration check: d20 + `concentration` vs DC 10 + damage + spell level (D-178). A failure loses the spell.
6. Magic Missile: two calls to `hurt(t, 1d4+1, 'force (Magic Missile)')`. `hurt` applies fire vulnerability only; it never applies DR.
7. A raging caster cannot cast (rage). Cures go to `cure` (a `heal` event, or the touch attack on an undead). Bless sets `blessed` on each unit in the area.
8. Melf's Acid Arrow and Searing Light: `rangedTouch(u, t, name)` rolls d20 + base attack + Dex against touch AC, with the ranged attack bonuses and penalties of `attackBonuses` and `acBonuses`. A natural 20 hits, a natural 1 misses. No range increment penalty. On a hit: Melf's Acid Arrow deals 2d4 acid and sets `t.acidRounds` to `min(6, floor(cl / 3))` when that is more than it has; Searing Light deals its dice (table above). `startTurn` deals 2d4 acid and takes 1 off `acidRounds` while it is above 0 (D-338).
9. Fireball and Lightning Bolt: each living creature in the area (`unitsIn`; for Lightning Bolt not the caster) takes `blast(t, 1d6 x min(10, cl), dc, ...)`: one damage roll, a Reflex save for half (at least 1), and no damage on a save for a creature with `evasion`. Then `ignite` on each square of the area, and a `fields` event (D-338).
10. Grease and Entangle: each square in the area gets the field (`grease: { rounds: 3, dc }` or `entangle: { rounds: 10 x cl, dc }`). Each creature already in the area saves at once: Grease, Reflex or prone; Entangle, Reflex or held (`grabbed`).
11. Events: `{ kind: 'spell', unit, spell, squares, lost }`, then `{ kind: 'fields' }` and `status` events. A cure sends `{ kind: 'heal', unit, amount }`.

### Fields after the cast

- `enterCost`: grease doubles the cost of a square; entangle makes it at least 2 squares.
- `hampered`: a square whose `enterCost` is over 1 (difficult terrain, grease, plants) stops a 5-foot step.
- `enter` (each square a walker enters): fire, 1d6; grease, Reflex save or prone and stop; plants, Reflex save or held.
- Entangled (SRD): -2 attack, -2 AC, -2 Reflex, -2 more on ranged attacks, half speed. Casting while entangled: Concentration d20 + `concentration` vs DC 15 + spell level, or the spell is lost.
- `startTurn`: a unit with `acidRounds` takes 2d4 acid. A unit that starts its turn in grease and is not prone saves again or falls prone.
- `startRound`: grease `rounds` go down by 1; at 0 the grease is gone. Fire spreads and burns out (HR-FIRE). `entangleRound`: the plants try to hold each unit in the area that is not held, then `rounds` go down by 1; at 0 the plants are gone and free the units they held.
- `breakFree`: a full round; `escapeCheck` against DC 20 Strength or DC 20 Escape Artist (the better bonus: `strMod`, +1 enlarged, +2 raging; or `escapeArtist`, else the Dex modifier, -2 entangled, -1 enlarged). A success frees the unit from Entangle's plants. Only the plants hold a unit (D-338).
- The save DC is `SpellKnown.dc`. `save` rolls d20 + the unit's save. A natural 1 fails; a natural 20 saves.

### Concentration

- There is no spell that the caster must keep up with concentration. "Concentration" in this game is only the Concentration skill check.
- `UnitDef.concentration` is the skill total. For a custom hero `toUnitDef` takes it from the sheet (`derive(c).skills`). Premade heroes set it in `src/data/roster.ts` (Tamsin 7, Ilsabet 7).
- The two checks are in step 4 and step 5 above.

### Uses: between rests (D-292)

- `SpellKnown.uses` counts uses left in this battle.
- A hero's own spells are its cast spells (`castSpells(cls, level, scores)` for a custom hero, `def.spells` for a premade hero) and a premade hero's own scroll (Ilsabet's Melf's Acid Arrow). `ownSpells(c)` lists them at full count. Reserve feats are not own spells: they have no count and never go into `spentSpells`.
- Spent uses carry from one battle to the next. `Character.spentSpells` counts the uses spent since the last rest, by spell id, or `scroll:<id>` for a premade hero's own scroll. `toUnitDef` takes them off the full count. A spell with no use left stays in the list with 0 uses, so the spellbook shows "0 left".
- `applyBattleResult` compares each spell entry before and after the battle (the unit keeps its def's order: own spells, then bag scrolls, then reserve feats) and adds what was cast to `spentSpells`. A reserve entry keeps `uses: 1`, so it counts nothing.
- A rest brings every use back: `campRest` (also on a missed Heal check), `coinRest` and `innRest` call `restoreSpells`, which deletes `spentSpells` (HR-REST). The test hook `window.__eldoria.rest` does too.
- Practice fights use full spells and leave `spentSpells` as it was: the Tutorial Arena (`arenaSetup`, `arenaAftermath`) and the new-game training fight (`battleSetup('training')`, `battleAftermath`), through `SpellUse.practice`. Bag scrolls read there are still used up.
- `spellsLeft(c)` gives each own spell's uses left and full count. The rest window lists them per caster (`partySpells`, `spellCountText`), and the party sheet shows "Magic Missile 1 of 2 left".
- A save keeps `spentSpells`. An old save has none, so its casters load with full spells. `repair` keeps whole positive counts for known spell keys and drops the rest, so a spent `web` key from before D-338 is dropped.
- Class abilities (rage, smite evil, turn undead) use the same record, under `ability:<id>` (`abilityKey`). A practice fight does not count them, and a rest brings them back with the spells (D-297).
- `castSpells`: slots per day from `SPELL_SLOTS[cls][spellLevel][level - 1]` for spell levels 1 to 3, plus `bonusSpells(mod, spellLevel)` from the casting ability, plus one domain slot for a cleric (`DOMAIN_SLOT`). A score below 10 + spell level gives none. A class with no 3rd-level row (paladin, ranger) gets no 3rd-level spell.
  - 1st level: with two spells, the second gets one slot and the first the rest; with 1 slot, only the first. So wizards and sorcerers get 1 Grease and the rest Magic Missile (D-047), and clerics and paladins 1 Bless and the rest Cure Light Wounds (D-295). With four slots or more, wizards and sorcerers also get 1 Enlarge Person (D-333).
  - 2nd and 3rd level: with two spells, the second gets one slot once there are two or more, and the first gets the rest; with 1 slot, only the first (D-338). So a wizard 5 with Int 16 (two 3rd-level slots) gets Fireball 1 and Lightning Bolt 1, and with Int 13 only Fireball 1. A sorcerer 6 with Cha 16 gets Fireball 3 and Lightning Bolt 1. A cleric 5 with Wis 14 (one slot and the domain slot) gets Cure Serious Wounds 1 and Searing Light 1.
  - A class with one spell at a level puts every slot into it: bard Grease and Cure Serious Wounds, wizard and sorcerer Melf's Acid Arrow, cleric Cure Moderate Wounds, ranger Entangle, the ranger's 2nd-level Cure Light Wounds. Sorcerers get Melf's Acid Arrow at level 4 (D-046) and 3rd-level spells at 6. Wizards and clerics get 3rd-level spells at 5. Bards get Cure Serious Wounds at 8, or at 7 with Cha 16 (a bonus spell on 0 slots).
  - Every `SpellKnown` from `castSpells` carries `cl`, the caster level (`casterLevel`): cure bonuses, durations and the dice of the damage spells grow with it (D-338).
- Paladins and rangers: SRD slots from 4th level (0 slots there, so only a bonus spell from Wis 12 or more), caster level half the class level (`casterLevel`). Clerics, wizards, sorcerers and bards: caster level = class level.
- DC: `10 + spell level + casting ability modifier`. Magic Missile has `dc: 0`.
- `BATTLE_SPELLS`: wizard and sorcerer cast Magic Missile, Grease and Enlarge Person (1st), Melf's Acid Arrow (2nd), Fireball and Lightning Bolt (3rd); bard casts Grease (1st) and Cure Serious Wounds (3rd); cleric casts Cure Light Wounds and Bless (1st), Cure Moderate Wounds (2nd), Cure Serious Wounds and Searing Light (3rd); paladin casts Cure Light Wounds and Bless; ranger casts Entangle (1st) and Cure Light Wounds (2nd) (D-338).
- Premade Haterades: `premadeDivine` gives Brother Durgan (cleric 3) his cleric spells when the party is built (`toUnitDef`, `premadeOverride`). The roster defs in `src/data/roster.ts` stay as they were, so the golden battle does not change.
- Scrolls: `scrollGrease` (DC 11, level 1, 25 gp) and `scrollAcidArrow` (level 2, caster level 3, 150 gp, D-338) in the party bag. `partyUnitDefs` gives Grease scrolls to the first wizard, sorcerer or bard, and Melf's Acid Arrow scrolls to the first wizard or sorcerer. They become `SpellKnown` entries with `scroll: true`. `applyBattleResult` takes the used ones out of the bag, and a rest does not bring them back. A premade hero's own scroll (Ilsabet's Melf's Acid Arrow) is one of the hero's own spells: once read, it comes back only with a rest. The hero's own spells are cast first, then the bag's scrolls. Scrolls come from shops, and a hero with Scribe Scroll (wizards) can write them at a campfire or the inn: `scribeScroll` in `src/rpg/feats.ts` takes half the shop price in gold (13 gp for Grease, 75 gp for Melf's Acid Arrow) and 1/25 of it in XP (D-309, [feats.md](feats.md)). An old save's `scrollWeb` becomes `scrollAcidArrow` in `repair` (D-338).
- Premade casters have fixed counts in `src/data/roster.ts`: Tamsin Grease 2 (DC 13), Ilsabet Magic Missile 6 and one Melf's Acid Arrow scroll (caster level 3).
- Rest (HR-REST): spells are prepared again after any rest, at a campfire, with a rest coin or at the Lantern Inn. A rest window is open to a party that is not hurt when a spell is spent (`partyNeedsRest`).

### Reserve feats (D-339)

Reserve feats come from Complete Mage (Fiery Burst, Acidic Splatter, Storm Bolt) and Complete Champion (Touch of Healing). They are not SRD content, so the game's text is its own summary. A hero picks one as a feat ([feats.md](feats.md)). Each needs the ability to cast 2nd-level spells and a battle spell of its kind (`req.spellLevel`, `req.spellKind` in `featProblem`).

- In battle a reserve feat is a `SpellId` (`ReserveId`): `fieryBurst`, `acidicSplatter`, `stormBolt`, `touchOfHealing`. `RESERVE` gives each one its feat name and its kind. `SPELL_KIND` gives the kind of each spell: `acidArrow` acid, `fireball` fire, `lightningBolt` electricity, the three cures healing.
- `reserveSpells(feats)` makes one `SpellKnown` for each reserve feat the hero has: `{ id, uses: 1, dc: 0, level: 0, reserve: true }`. `toUnitDef` puts them after the bag scrolls, for custom and premade heroes.
- `reservePower(spells, id)` is the level and DC of the caster's highest spell of the feat's kind that has a use left. Scrolls and reserve entries do not count. Level 0 means the feat cannot be used now, and `Battle.spell` returns nothing for it.
- `Battle.cast` sends a reserve feat to `useReserve(u, id, at)`: a standard action, no attack of opportunity, no Concentration check (a supernatural ability). No use is spent, and the spell it draws on stays unspent. The log says "uses Fiery Burst (from a level 3 spell held ready)".
- `casterLevelOf(spells, s)`: a spell of the feat's kind gets +1 caster level while the caster has the feat.

| Id | Feat | Kind | Range | Area | Effect (power = level of the spell held) |
| --- | --- | --- | --- | --- | --- |
| `fieryBurst` | Fiery Burst | fire | 30 ft. | 5-ft.-radius burst from the corner of the aimed square | `power`d6 fire to each living creature in the area, allies too, Reflex half (`blast`, evasion applies), at the held spell's DC. |
| `acidicSplatter` | Acidic Splatter | acid | 30 ft. | One foe | Ranged touch attack (`rangedTouch`). A hit: `power`d6 acid. |
| `stormBolt` | Storm Bolt | electricity | 30 ft. | One foe | `power`d6 electricity, Reflex half (`blast`, evasion applies), at the held spell's DC. No attack roll. |
| `touchOfHealing` | Touch of Healing | healing | Touch | The caster, or an ally next to it with no cover, not undead, below half its full hit points | Heals `power` hit points, but not above half its full hit points. |

In the spellbook the reserve feats are level 0 and have their own tab, "Reserve" (`tabLabel`). `knownSpells` gives a reserve row `uses` 1 while `power` is above 0, else 0, and `power` the held spell's level. `rowMeta` writes "Reserve Evo · 3–18 · level 3 spell held · at will", or "Reserve · no matching spell left". The action bar writes the name with "· at will" and the ✧ icon (`actParts`), and the ring row writes "Reserve · level 3 spell held · at will".

### The action bar and L and R

- `heroActs(b, u, ring)` lists the weapons first, then each starred spell with uses left (in ring order), then the flask.
- L turns the action. R moves the cursor to the next target the action reaches (D-270). With an attack preview open, L and R step only the actions that reach the target (D-284).
- A hero who cast last turn starts the next turn with the spell on the bar while a use is left (D-257).
- A tap on a foe that no weapon reaches casts Magic Missile when it is ready (`readyMissile`). Other one-foe spells (Melf's Acid Arrow, Searing Light, Acidic Splatter, Storm Bolt) need the spell picked first.
- With a cure or Touch of Healing picked, a tap on the hero casts it on the hero, and a tap on an ally casts it on that ally, after a walk next to it when needed (`castFrom`, D-303). The map marks those allies in green. Bless is cast with a tap on the hero's own square.
- The square menu offers "Cast Bless" and "Cast Cure Light Wounds on yourself" on the hero's square, and "Cast Cure Light Wounds on Brannoc" on an ally's square.
- With a spell picked, a tap on an open square walks there first and keeps the spell (D-257). A foe out of the spell's range: the hero walks to the nearest square in range, then casts (`castFrom`, D-272).
- `planCommands` sets `defensive: true` when Avoid AoO is on and a foe threatens the square the hero casts from.

### The spell picker and spellbook (D-286, D-289)

**Since D-359 the book is the action book.** Stars cover every action, not only spells, and the starred list is what
L steps through for every hero. `src/game/actionBook.ts` holds it:

- Keys (`actKey`): a spell or potion keeps its id, a weapon is `w-<name>` with `-power` or `-smite`, an ability
  `a-rage`, `a-turn`, `a-sing`, `a-lay`, the fire flask `flask`. `allActs` lists every action the hero can use now:
  weapons and their settings, abilities with uses (`abilityActs`), spells, potions, the flask.
- Starter stars by class group (`autoActionKeys`, `FIGHT_ROLE`, D-358), at most 8: martial: the weapons, Power
  Attack on the first melee weapon, Rage, the flask; arcane: the spells (the D-286 starter set), then the first weapon
  and the flask; cleric and half casters: two weapons, Smite evil, Power Attack, the abilities, the spells, the flask;
  bard: two weapons (and Power Attack), Inspire courage, the spells, the flask. A weapon's Power Attack and Smite
  settings follow that weapon, so L reaches them before the next weapon. Potions stay off L (Start, the hero's menu).
- `starKeys` gives the starred keys in L order. Stars saved before D-359 hold only spells and have no `v`: they keep
  the hero's weapons in front, as L had them. The first star changed in the book writes `v: 2` and the whole list.
- `ringActs` gives the actions L steps through (every action when nothing starred can be used). `toggleActStar` and
  `swapActStar` replace `toggleStar` and `swapStar` in the book; `starredSpells` gives the starred spells for the
  menus that offer spells by square.
- The book (`actRows`, `actTabs`, `tabRows`, `actValue`): tabs ★, All, Weapons, Abilities, Spells by level (Reserve
  first), Items. Weapons show their damage, so Max dmg sorts them with the spells. The school filter shows only spells.
- An ability in hand (`BattleScene.abilityOn`) previews at once on the hero, or for Lay on hands on the ally or
  undead under the cursor (`previewAbility`); A uses it and the weapon under it is back on the bar.

The rest of this section describes the D-286 spell ring, which still sets the spells' starter order and data.

**Ring.** Each caster has starred spells, at most `RING_CAP` (8). L and R step through them, after the weapons.

- `ringOf(u, prefs)`: the player's own stars that the unit still knows, in their order. With no stars of the player's own (`autoRing`), the starter set from `autoStars`: every spell when the caster has 8 or fewer, else the last 3 cast, the best damage spell, one control spell, one heal or buff spell, then the rest by level.
- `toggleStar` stars or unstars. The first change makes the ring the player's own. Starring into a full ring returns `full: true` and the book asks which star to drop (`swapStar`).
- `noteCast` keeps the last 5 spells cast, newest first (`recent`). `BattleScene.confirm` calls it on every cast.

**Book.** The spellbook lists every known spell, one row per spell (`knownSpells` adds scroll uses to the same row).

- Tabs (`bookTabs`): ★ (starred, in ring order), All, then each spell level the caster has. Level 0 is the Reserve tab (D-339).
- Sorts (`SORTS`): `damage` (Max dmg, default), `level`, `recent`, `name`. Max damage is a sort, never a filter. It counts against the target under the cursor when there is one ("vs target"), else the printed dice ("max") (`spellDamage`, `rowValue`). For a spell with `SpellInfo.scales`, `scaledDice` grows the dice with the row's `cl`, or for a reserve feat with its `power`: Fireball and Lightning Bolt min(10, cl)d6, Searing Light min(5, floor(cl / 2))d8, at least 1d8 (min(10, cl)d6 against an undead target), Melf's Acid Arrow 2d4 for 1 + min(6, floor(cl / 3)) hits, a reserve feat `power`d6 (D-338, D-339).
- School filter: several schools may be on (`SCHOOLS`). Filters narrow the book only, never the ring.
- `rowMeta` writes the line under a row: "L1 Evo · 4–10 · 2 left".
- A pick goes back to the forecast with that spell, aimed at the same square.

**Opening the book** (D-289: no hold on L or R):

- A on the hero's own square, then Spellbook.
- A on a foe, then "All spells (N)". It shows only when a castable spell is off the ring (`offRing` in squareMenu.ts).
- A tap on the spell name in the ring row (`ring-name`).
- Keyboard B (`BattleScene.onKey`).

**Inside the book:** the cross moves the row cursor; L and R step the level tabs (`bookTab`); Start opens a short menu: Star, Sort, Filter by school, Clear the filters, Close (`bookMenu`).

**Saved on the hero.** Stars, tab, sort, schools and recent casts are saved as `Character.spellPicker` (`SpellPrefs`). `main.ts` passes `hooks.spellPrefs` to the scene, keyed by unit id. `BattleScene.setPrefs` writes through it. `save.ts` runs `cleanPrefs` on load and drops unknown ids and values. Older saves load without it.

### The AI

Called before weapons, in this order (D-302): turn undead, `heal`, `bless`, `castSpell`.

- `heal`: an ally at half hit points or less, the most hurt first. The biggest cure (Cure Serious Wounds, then Cure Moderate Wounds, then Cure Light Wounds) whose average heal (with `casterLevelOf`) the ally's lost hit points cover, else the smallest cure it has. It casts where it stands, or after one move that provokes nothing.
- `bless`: when Bless reaches 3 or more allies that are not blessed.

`castSpell` in `src/rules/ai.ts`:

1. For Fireball, then Lightning Bolt, then Entangle, then Grease: scan every map square. Keep the area that catches the most foes and no ally, with 2 foes or more. For Entangle and Grease a foe already stuck does not count (D-338).
2. Else a reserve feat (D-339), with no step first: Storm Bolt, then Acidic Splatter, on the foe with the least hp it reaches; then Fiery Burst on the first square whose burst catches a foe and no ally.
3. Else, in this order, Searing Light, Magic Missile, Melf's Acid Arrow on the foe with the least hp in range. Searing Light picks only an undead while the caster also has Magic Missile.
4. Before an area spell of step 1 or a spell of step 3 it takes a 5-foot step out of reach when it can (`stepOutOfReach`).
5. It casts defensively when threatened and `defensiveCast(...).pct >= 50` (`castsDefensively`, D-229).

## Data shape

```ts
// src/rules/units.ts
export type SpellId =
  | 'grease' | 'magicMissile' | 'cureLightWounds' | 'cureModerateWounds' | 'bless' | 'entangle' | 'enlargePerson' | 'acidArrow'
  | 'fireball' | 'lightningBolt' | 'cureSeriousWounds' | 'searingLight'
  | ReserveId;

export type ReserveId = 'fieryBurst' | 'acidicSplatter' | 'stormBolt' | 'touchOfHealing';

export interface SpellKnown {
  id: SpellId;
  /** Uses left in this battle (spells per day, or scrolls carried). */
  uses: number;
  /** Save DC for spells that allow one. */
  dc: number;
  /** Spell level, for Concentration DCs. */
  level: number;
  /** A scroll: same rules as casting (it provokes) but its own count. */
  scroll?: boolean;
  /** Caster level, for spells whose effect grows with it (cure bonus, Entangle's duration). Unset: 1. */
  cl?: number;
  /** A reserve feat (D-339): never spends a use; it works while a matching spell has uses left. */
  reserve?: boolean;
}

export type SpellKind = 'fire' | 'acid' | 'electricity' | 'healing';
export const SPELL_KIND: Partial<Record<SpellId, SpellKind>>;
export const RESERVE: Record<ReserveId, { feat: string; kind: SpellKind }>;
export function reservePower(spells: SpellKnown[] | undefined, id: ReserveId): { level: number; dc: number };
export function casterLevelOf(spells: SpellKnown[] | undefined, s: SpellKnown): number;

// src/rules/battle.ts
export const SPELLS: Record<SpellId, { name: string; rangeFt: number; area: string }>;
export const CURES: Partial<Record<SpellId, { count: number; sides: number; cap: number }>>;
export const mediumRange: (cl: number) => number; // 100 ft. + 10 ft. a caster level

// src/game/spellBook.ts
export interface SpellInfo {
  level: number;
  school: School;
  role: Role;
  /** Damage spells: dice per hit and how many hits (Magic Missile: 2 missiles at caster level 3). */
  dmg?: { count: number; sides: number; mod: number; hits: number; kind: string };
  /** The dice grow with the caster level or, for a reserve feat, with the level of the spell held (spellDamage). */
  scales?: boolean;
}

export interface BookSpell {
  id: SpellId;
  name: string;
  level: number;
  school: School;
  role: Role;
  /** Uses left in this battle, spells and scrolls together. A reserve feat: 1 while it can be used, else 0. */
  uses: number;
  scroll: boolean;
  /** Caster level of the spell (dice that grow with it). */
  cl: number;
  /** A reserve feat (D-339): the level of the spell it draws on now (0: none held). */
  power?: number;
}

export function spellDamage(id: SpellId, t?: Pick<Unit, 'type'> | null, cl = 1, power = 0): Damage | null;

// src/game/actionBar.ts
export function spellEffect(id: SpellId, cl: number, power = 0): string;

// src/rpg/types.ts
export interface SpellPrefs {
  stars?: string[];
  tab?: string;
  schools?: string[];
  sort?: SpellSort;
  recent?: string[];
}
```

Example: Ilsabet Marrow in `src/data/roster.ts` (`HATERADES`).

```ts
// Sorcerer 3: Magic Missile 6/day; Melf's Acid Arrow from a scroll (caster level 3; Web until D-338). Concentration 6 + Con 1, Combat Casting not used.
fromExport(byName('Ilsabet Marrow'), {
  art: 'ilsabet-marrow', prefersRanged: true, concentration: 7,
  spells: [{ id: 'magicMissile', uses: 6, dc: 0, level: 1 }, { id: 'acidArrow', uses: 1, dc: 13, level: 2, cl: 3, scroll: true }],
}),
```

Example: part of `SPELL_INFO` in `src/game/spellBook.ts`.

```ts
export const SPELL_INFO: Record<SpellId, SpellInfo> = {
  grease: { level: 1, school: 'con', role: 'ctrl' },
  magicMissile: { level: 1, school: 'evo', role: 'dmg', dmg: { count: 1, sides: 4, mod: 1, hits: 2, kind: 'force' } },
  acidArrow: { level: 2, school: 'con', role: 'dmg', dmg: { count: 2, sides: 4, mod: 0, hits: 1, kind: 'acid' }, scales: true },
  fireball: { level: 3, school: 'evo', role: 'dmg', dmg: { count: 1, sides: 6, mod: 0, hits: 1, kind: 'fire' }, scales: true },
  cureSeriousWounds: { level: 3, school: 'con', role: 'heal' },
  // Reserve feats (D-339): level 0 in the book (their own tab); the power is the level of the spell held.
  fieryBurst: { level: 0, school: 'evo', role: 'dmg', dmg: { count: 1, sides: 6, mod: 0, hits: 1, kind: 'fire' }, scales: true },
  touchOfHealing: { level: 0, school: 'con', role: 'heal' },
  // ... one entry for each SpellId
};
```

Example: a reserve entry from `reserveSpells(['Storm Bolt'])` in `src/rpg/character.ts`.

```ts
{ id: 'stormBolt', uses: 1, dc: 0, level: 0, reserve: true }
```

## How to add a new spell

The example is a new spell id `newSpell`. Work from `proto-ts/`.

**Rules**

1. `src/rules/units.ts`: add `'newSpell'` to `SpellId`.
2. `src/rules/battle.ts`: add `newSpell: { name, rangeFt, area }` to `SPELLS`. `npx tsc --noEmit` fails until every `Record<SpellId, ...>` has the key.
3. `src/rules/battle.ts` `spellArea`: add a branch that returns the squares (or `null`). Single-target spells join the `oneFoe` list; area spells follow `grease`, `spreadSquares` (Entangle, Fireball) or `boltLine` (Lightning Bolt). A spell with a range that grows uses a range function, as `closeRange` and `mediumRange`.
4. `src/rules/battle.ts` `cast`: add a branch for the effect after the Concentration checks. Damage: use `hurt` (no DR), `rangedTouch` then `hurt` (ray or ranged touch), `blast` (Reflex half, evasion) or `resolve` (weapon attack roll, DR). Use `casterLevelOf(u.spells, s)` for the caster level. Saves: use `save(t, 'ref' | 'fort' | 'will', s.dc, what)`. Roll only with `this.rng`. Emit the `spell` event with the squares.
5. If the spell leaves something on the map: add a key to `Field`, keep `setField` deleting empty fields, and handle it in `enterCost`, `enter`, `startTurn` and `startRound` (duration) as needed. An effect that stays on a creature (as `acidRounds`) is a field on `Unit`, set in `makeUnit` and handled in `startTurn`. `snapshot()` already includes `fields`.
6. If it departs from the SRD on the grid, add a house rule (see [combat.md](combat.md), "How to add a new house rule").

**Who gets it**

7. A class spell: add it to `BATTLE_SPELLS` in `src/rpg/srd.ts` for each class, and a row to `SPELL_SLOTS` if the spell level is new for the class. `castSpells` in `src/rpg/character.ts` gives one slot to the second spell of a level and the rest to the first. At 1st level a third spell (Enlarge Person for wizards and sorcerers, D-333) gets one slot when the level has four or more, so the first keeps two. At 2nd and 3rd level `castSpells` reads only two spells (D-338). A spell beyond that needs a new split rule and a decision row. A spell level above 3 needs a new row type in `SPELL_SLOTS` and `BATTLE_SPELLS` and a change to `castSpells`.
8. A premade or monster: add a `SpellKnown` to its `spells` in `src/data/roster.ts` or `src/data/bestiary.ts`. Give it `concentration` if it casts next to foes.
9. A scroll: add a consumable to `ITEMS` in `src/rpg/items.ts`, a field to `UnitGear.scrolls`, the scroll entry in `toUnitDef`, the hand-out in `partyUnitDefs`, the bag count in `applyBattleResult`, and the item to a shop stock (`src/rpg/shop.ts`, `src/rpg/tutorialArena.ts`). Add it to `SCROLLS` in `src/rpg/feats.ts` if Scribe Scroll should write it.
10. A spell with an energy kind that a reserve feat reads: add it to `SPELL_KIND` in `src/rules/units.ts` (D-339).

**Spell info and UI**

11. `src/game/spellBook.ts`: add `SPELL_INFO.newSpell` with `level`, `school`, `role`, and `dmg` for a damage spell (so Max dmg sorts it). Set `scales: true` and add a branch to `scaledDice` when the dice grow with the caster level.
12. `src/game/actionBar.ts` `spellEffect`: add the bar's effect text (tsc fails without it: the switch covers every `SpellId`). Add the reach to `actParts` when it is not `SPELLS[id].rangeFt`.
13. `src/game/BattleScene.ts`: add the panel lines in `writePanel` (the `pl?.kind === 'cast'` block), field drawing in `drawFields`, and the square text in `hoverTile` if it leaves a field.
14. If it hits one foe and no weapon reaches, decide whether `readyMissile` in `src/game/tapPlan.ts` should also pick it.

**Encyclopedia**

15. `src/data/codex/magic.ts`: add a `spell({ id: 'spell.new-spell', title, summary, body, keywords, see, srd })` to `SPELL_ENTRIES`. The id must equal `spellEntryId('newSpell')` (camelCase becomes kebab-case). `tests/codex.test.ts` checks that every `SPELLS` key has an entry in category `spells`.

**AI**

16. `src/rules/ai.ts` `castSpell`: add when the computer casts it. The loop `for (const id of ['fireball', 'lightningBolt', 'entangle', 'grease'] as const)` covers area spells; the loop over `['stormBolt', 'acidicSplatter']` and the Fiery Burst branch cover reserve feats; the loop over `['searingLight', 'magicMissile', 'acidArrow']` covers one-foe spells; cures and Bless have `heal` and `bless`.

**Tests and checks**

17. `tests/rules.test.ts`, `describe('spells and alchemist\'s fire')`: add a rigged test (`rigged` in `tests/helpers.ts`) for the effect, the save at DC, and the duration.
18. `tests/spell-book.test.ts`: the row, the damage, the sort.
19. `tests/tap-plan.test.ts`: aiming and walking into range.
20. Run `npx tsc --noEmit` and `npx vitest run`. If a unit in `SCENARIO_UNITS` gets the spell, `tests/golden.test.ts` will move: read `npx vite-node scripts/simulate.ts`, then update `GOLDEN` and say why. If `tests/codex-clips.test.ts` fails, run `npx vite-node scripts/clip-seeds.ts write`.
21. Run `npm run test:balance` (fights change).
22. Build and run `node scripts/browser-spellbook.mjs http://localhost:4173/ shots/spellbook` against `npx vite preview`.
23. Add a row to `docs/decisions.md`.

## Tests

| File | What it checks |
| --- | --- |
| `tests/rules.test.ts` | Grease (prone, double cost, save at DC, 3 rounds), Melf's Acid Arrow (ranged touch hit: 2d4 now and 2d4 at the start of the target's next turn; a miss deals nothing), Magic Missile (2 missiles, no roll), Concentration when hit (DC 10 + damage + level), casting defensively and Combat Casting (D-229). |
| `tests/third-level.test.ts` | 3rd-level slots for wizard, sorcerer, cleric and bard; Fireball (Reflex half, allies too, undergrowth catches fire); Lightning Bolt (the line and the wall); evasion; the AI's Fireball; Searing Light; Cure Serious Wounds (D-338). Each reserve feat, a scroll does not power one, the +1 caster level, the feat prerequisites, the reserve entries in `toUnitDef` (D-339). Old saves: Web scrolls become Melf's Acid Arrow scrolls, a spent Web use is dropped. |
| `tests/house-rules.test.ts` | HR-GREASE, HR-FIRE, HR-REST (spent uses stay until a rest), HR-ENTANGLE, HR-BLESS, HR-ENLARGE. |
| `tests/spell-rest.test.ts` | Spent uses carry to the next battle; a camp, a rest coin and the inn bring them back; Ilsabet's own Melf's Acid Arrow scroll; bag scrolls stay used; the arena and the training fight are practice; save, old save and repair. |
| `tests/spell-book.test.ts` | `knownSpells`, `spellDamage`, `autoStars`, stars and swaps, `heroActs` with a ring, `ringPlace`, tabs, sorts, school filter, summary chip, "All spells" in the foe menu, `cleanPrefs`. |
| `tests/tap-plan.test.ts` | Magic Missile on a foe next to the caster, walk then keep the spell, Magic Missile when no weapon reaches. |
| `tests/character.test.ts` | Bards cast Grease from level 2; a Wis 11 cleric casts Bless and Cure Light Wounds; a Wis 10 cleric casts none. |
| `tests/class-magic.test.ts` | Cures (heal, cap at full, self, undead touch attack and Will half), Bless, Entangle (save, held, cost, duration, the try each round), `castSpells` splits for cleric, paladin and ranger, the AI heals, ally cures in `planTap` and the square menu, the bar text. |
| `tests/codex.test.ts` | Every spell has an Encyclopedia entry. |
| `tests/mummy.test.ts` | Magic Missile ignores the mummy's DR. |

Browser: `scripts/browser-spellbook.mjs` (390x844 phone: open the book from the hero menu, tabs, sort, filter, stars, pick, L step, stars saved). It runs in the CI job "smoke, opening, default squad and spellbook". `scripts/browser-pad-only.mjs` opens the spellbook by pad only (D-289).

```sh
npx vitest run tests/spell-book.test.ts tests/rules.test.ts tests/third-level.test.ts
```

## Known gaps

- Twelve battle spells and four reserve feats. Divine casters know only the cure spells, Bless, Entangle and Searing Light. There is no spontaneous cure; clerics already put most slots into cures. Web is not in the game (D-338).
- Grease lasts 3 rounds and Magic Missile fires 2 missiles for every caster (caster level 3 values). The other spells use the caster level (`cl`). Spells in `src/data/roster.ts` with no `cl` (Tamsin's Grease) count as caster level 1.
- A cure cannot bring back a hero who is down: a downed unit leaves the battle (HR-DOWN).
- Entangle grows on every passable square. The battle maps do not mark which squares have plants.
- Spell resistance and spell immunity are not modeled.
- Fireball and Melf's Acid Arrow have a range of 400 ft., not the SRD's 400 ft. + 40 ft. per level (D-338). Fireball and Lightning Bolt set flammable squares on fire, but do not melt metals or break objects.
- Reserve feats are not SRD (Complete Mage, Complete Champion). Only the battle spells in `SPELL_KIND` power them (D-339).
- `spellDamage` never sets `immune: true`, so the "0 immune" row value never shows. The "vs target" damage is the printed damage.
- Spell Encyclopedia entries are `locked: 'on-unlock'`, but no code calls `unlock` with `spellEntryId`. They do not open when a hero casts.
- Ilsabet's comment in `src/data/roster.ts` says "Combat Casting not used". D-229 made Combat Casting work.
- The file comment at the top of `src/game/spellBook.ts` says "a short ring of starred spells on L and R, and a spellbook behind it". The hold to open it is gone (D-289).
- `BattleScene.writePanel` falls back to Grease text when no spell is current.

## Related

- [combat.md](combat.md), [feats.md](feats.md) (Combat Casting), [classes-and-party.md](classes-and-party.md), [ui-and-controls.md](ui-and-controls.md), [encyclopedia.md](encyclopedia.md), [saves.md](saves.md), [testing.md](testing.md), [README.md](README.md).
- Decisions: D-046, D-047, D-060, D-178, D-229, D-257, D-270, D-272, D-284, D-286, D-289, D-292, D-295, D-296, D-297, D-302, D-303, D-332, D-333, D-338, D-339.
