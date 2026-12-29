# Classes and party

The party is the group of heroes the player leads. This system makes heroes (race, class, ability scores, skills,
feats and gear), derives their D&D 3.5e character sheet, gives them XP and levels, and hands them to the battle as
units. It also holds the new-party screen, the new-game opening (the training fight and class choice), the premade
Haterades, items, shops, equip, healing potions, resting and the respec shrine. All rules code is pure TypeScript in
`src/rpg/` with no DOM and no Phaser. The HTML windows are in `src/ui/`.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/src/rpg/types.ts](../proto-ts/src/rpg/types.ts) | `RaceId`, `ClassId`, `Character`, `Party`, `PartyMode`, `Recruit`, `Prologue`, `GameState`. |
| [../proto-ts/src/rpg/srd.ts](../proto-ts/src/rpg/srd.ts) | SRD tables: `RACES`, `CLASSES`, `SKILLS`, `FEATS`, `AUTO_FEATS`, `POINT_BUY_COST`, `POINT_BUY_BUDGET`, `XP_TABLE`, `MAX_LEVEL`, `START_LEVEL`, `SPELL_SLOTS`, `BATTLE_SPELLS`, `STARTING_GOLD`, `babFor`, `saveFor`, `bonusSpells`. |
| [../proto-ts/src/rpg/character.ts](../proto-ts/src/rpg/character.ts) | Point buy, 4d6 rolls, the derived sheet (`derive`), feat and skill rules, automatic picks, `newCharacter`, `validBuild`, `levelUp`, the premade Haterades (`premadeParty`, `randomHaterades`, `hateradesForSeed`), the battle hand-off (`toUnitDef`, `partyUnitDefs`, `applyBattleResult`). |
| [../proto-ts/src/rpg/prologue.ts](../proto-ts/src/rpg/prologue.ts) | The new-game opening: `startPrologue`, `trainingParty`, `heroesFromRecruits`, `finishPrologue`, the default squad (`DEFAULT_SQUAD`, `startWithDefaultSquad`). |
| [../proto-ts/src/rpg/sprites.ts](../proto-ts/src/rpg/sprites.ts) | `SPRITES`: the 12 hero figures. Each figure sets a race. |
| [../proto-ts/src/data/roster.ts](../proto-ts/src/data/roster.ts) | `HATERADES`: the seven premade heroes as `UnitDef`s, made from the JSON files below. Also the story monsters (see [enemies.md](enemies.md)). |
| [../proto-ts/src/data/haterades-l3.json](../proto-ts/src/data/haterades-l3.json) | Exported level-3 stat blocks: Brannoc, Gorza, Pell, Brother Durgan, Wren. |
| [../proto-ts/src/data/haterades-l3-casters.json](../proto-ts/src/data/haterades-l3-casters.json) | Hand-copied level-3 stat blocks: Tamsin, Ilsabet. Same shape. |
| [../proto-ts/src/rules/units.ts](../proto-ts/src/rules/units.ts) | `ExportedNpc` (the JSON shape), `fromExport`, `UnitDef`. |
| [../proto-ts/src/rpg/items.ts](../proto-ts/src/rpg/items.ts) | `ITEMS` (weapons, armor, shields, consumables), `WeaponDef`, `ArmorDef`, `ShieldDef`, `ConsumableDef`, `STARTING_KITS`, `smallDamage`. |
| [../proto-ts/src/rpg/shop.ts](../proto-ts/src/rpg/shop.ts) | `Shop`, `VERAS_STALL`, `buy`, `undoBuy`, `sell`, `equip`, `unequip`, `equipProblem`, `equipChanges`, `drinkPotion`. |
| [../proto-ts/src/rpg/rest.ts](../proto-ts/src/rpg/rest.ts) | `campRest`, `innRest`, `coinRest`, `campBlocked`, `INN_FEE`, `CAMP_HEAL_DC`, `REST_HINT`. |
| [../proto-ts/src/rpg/respec.ts](../proto-ts/src/rpg/respec.ts) | The Stillwater Font: `SHRINE`, `respecCost`, `previewRespec`, `respec`, `atShrine`. |
| [../proto-ts/src/rpg/tutorialArena.ts](../proto-ts/src/rpg/tutorialArena.ts) | `ARENA_SMITH`, `ARENA_ALCHEMIST` (the arena merchants). |
| [../proto-ts/src/ui/creatorView.ts](../proto-ts/src/ui/creatorView.ts) | `openNewParty` (the new-party screen) and `openCreator` (the step wizard, used now only for a respec). |
| [../proto-ts/src/ui/prologueView.ts](../proto-ts/src/ui/prologueView.ts) | `openTraining` (train or skip) and `openClassChoice` (class and feat picks). |
| [../proto-ts/src/ui/partyView.ts](../proto-ts/src/ui/partyView.ts) | `openParty`: sheets, the equip panel, potions, the level-up panel. |
| [../proto-ts/src/ui/featPicker.ts](../proto-ts/src/ui/featPicker.ts) | `featPicker`, the feat list used by class choice and level-up. |
| [../proto-ts/src/ui/shopView.ts](../proto-ts/src/ui/shopView.ts) | `openShop`. |
| [../proto-ts/src/ui/restView.ts](../proto-ts/src/ui/restView.ts) | `openRest` for a campfire or the inn, with "Scribe a scroll" (`rest-scribe`) for a hero with Scribe Scroll. |
| [../proto-ts/src/rpg/feats.ts](../proto-ts/src/rpg/feats.ts) | Track (`readTrail`) and Scribe Scroll (`scribeChoices`, `scribeScroll`, `scrollCost`). |
| [../proto-ts/src/ui/respecView.ts](../proto-ts/src/ui/respecView.ts) | `openRespec`. |
| [../proto-ts/src/data/codex/heroes.ts](../proto-ts/src/data/codex/heroes.ts) | Encyclopedia entries: `CLASS_ENTRIES`, `RACE_ENTRIES`. |
| [../proto-ts/src/main.ts](../proto-ts/src/main.ts) | The flow: `newGame`, `begin`, `runPrologue`, `openClasses`, `openStall`. |
| [../proto-ts/tests/character.test.ts](../proto-ts/tests/character.test.ts), [character-fixes.test.ts](../proto-ts/tests/character-fixes.test.ts), [prologue.test.ts](../proto-ts/tests/prologue.test.ts), [haterades-four.test.ts](../proto-ts/tests/haterades-four.test.ts), [shop.test.ts](../proto-ts/tests/shop.test.ts), [shop-equip.test.ts](../proto-ts/tests/shop-equip.test.ts), [rest.test.ts](../proto-ts/tests/rest.test.ts), [respec.test.ts](../proto-ts/tests/respec.test.ts), [aftermath.test.ts](../proto-ts/tests/aftermath.test.ts) | Unit tests. See [Tests](#tests). |
| [../proto-ts/scripts/browser-prologue.mjs](../proto-ts/scripts/browser-prologue.mjs), [browser-default-squad.mjs](../proto-ts/scripts/browser-default-squad.mjs), [browser-arena.mjs](../proto-ts/scripts/browser-arena.mjs), [browser-story-end.mjs](../proto-ts/scripts/browser-story-end.mjs) | Browser scripts that cover this system in CI. |

## How it works

### Races

`RACES` in `srd.ts` has seven races: `human`, `dwarf`, `elf`, `gnome`, `halfElf`, `halfOrc`, `halfling`. Each
`RaceDef` gives ability changes (`adj`), size, speed, skill bonuses and plain-text traits.

| Race | Ability changes | Size | Speed | Rules the code applies |
| --- | --- | --- | --- | --- |
| Human | none | Medium | 30 | `human: true`: +1 feat at level 1, +1 skill point a level (+4 at level 1). |
| Dwarf | Con +2, Cha -2 | Medium | 20 | `armorDoesNotSlow`: medium and heavy armor do not slow. |
| Elf | Dex +2, Con -2 | Medium | 30 | Listen, Search, Spot +2. Free longsword, rapier, longbow, shortbow (`weapons`). Immune to ghoul paralysis. |
| Gnome | Con +2, Str -2 | Small | 20 | Listen +2, Hide +4. |
| Half-Elf | none | Medium | 30 | Listen, Search, Spot +1. Diplomacy, Gather Information +2. |
| Half-Orc | Str +2, Int -2, Cha -2 | Medium | 30 | none |
| Halfling | Dex +2, Str -2 | Small | 20 | `saveBonus: 1` on all saves. +1 to hit with thrown weapons and the sling. Climb, Jump, Listen, Move Silently +2, Hide +4. |

Small heroes get +1 AC and +1 to hit, and `smallDamage` in `items.ts` lowers their weapon dice. Many traits in the
`traits` list are text only (for example dwarf stability and the +4 AC against giants).

The battle compares `RaceDef.name`, not the id. The ghoul's paralysis has `immuneRace: 'Elf'`, so an elf hero must
keep the name `Elf`.

### Classes

`CLASSES` in `srd.ts` has nine classes: `fighter`, `barbarian`, `rogue`, `ranger`, `cleric`, `wizard`, `sorcerer`,
`bard`, `paladin`. Each `ClassDef` gives the hit die, the BAB progression, the good saves, skill points a level,
class skills, armor and shield training, the weapon group, the casting ability, the class features by level (plain
text) and `keyAbilities` (used for suggested scores).

| Class | Hit die | BAB | Good saves | Skill points | Battle features the code runs |
| --- | --- | --- | --- | --- | --- |
| Barbarian | d12 | good | Fort | 4 | +10 ft speed unless in heavy armor. Uncanny dodge from 2. Rage 1, 2, 3 a day at 1, 4, 8 (D-297). |
| Bard | d6 | average | Ref, Will | 6 | Grease from level 2 (Cha). Cure Serious Wounds from 8, or from 7 with Cha 16 (D-338). Bardic music level times a day: inspire courage +1, +2 at 8, +3 at 14 (D-323, HR-MUSIC). |
| Cleric | d8 | average | Fort, Will | 2 | Cure Light Wounds and Bless, Cure Moderate Wounds from 3, Cure Serious Wounds and Searing Light from 5 (D-338), a Healing domain slot (Wis, D-295). Turn undead 3 + Cha a day (D-298). |
| Fighter | d10 | good | Fort | 2 | Bonus combat feats at 1, 2, 4, 6, 8, 10. |
| Paladin | d10 | good | Fort | 2 | Cha bonus on all saves from 2 (divine grace). Smite evil 1, 2, 3 a day at 1, 5, 10. Lay on hands from 2: level x Cha bonus hit points a day (D-322). Turn undead from 4 as a cleric of level - 3. Cure Light Wounds and Bless from 4 with Wis 12 (D-295, D-298). |
| Ranger | d8 | good | Fort, Ref | 6 | Track at 1 (reads the foes' trail before a field battle), Rapid Shot at 2, Endurance at 3 (`AUTO_FEATS`; see [feats.md](feats.md)). Entangle from 4 with Wis 12, Cure Light Wounds (2nd level) from 8 with Wis 14 (D-296). Evasion from 9 (D-338). Favored enemy: +2 weapon damage against one kind of foe, a second at 5 and a third at 10; the first gets +2 more at 5 and 10 (D-324, HR-FAVORED). |
| Rogue | d6 | average | Ref | 8 | Sneak attack ceil(level / 2) d6. Evasion from 2: no damage on a successful Reflex save against Fireball, Lightning Bolt, Fiery Burst and Storm Bolt (`hasEvasion`, D-338). Uncanny dodge from 4. |
| Sorcerer | d4 | poor | Will | 2 | Magic Missile and Grease, Melf's Acid Arrow from 4, Fireball and Lightning Bolt from 6 (Cha, D-338). |
| Wizard | d4 | poor | Will | 2 | Magic Missile and Grease, Melf's Acid Arrow from 3, Fireball and Lightning Bolt from 5 (Int, D-338). Scribe Scroll at 1 (writes Grease and Melf's Acid Arrow scrolls at a rest point). Bonus feats at 5 and 10. |

Fight groups (`FIGHT_ROLE` in `srd.ts`, D-358) set how the fight controls treat a class. Every group keeps weapons
and spells in one L cycle; potions are items, not spells, for the deck's Weapon and Spells button (`isCastSpell`).

| Group | Classes | Turn starts on | Deck group button |
| --- | --- | --- | --- |
| Martial | fighter, barbarian, rogue | The weapon | Weapon (next weapon) |
| Arcane full caster | wizard, sorcerer | The first starred damage spell with a use left (`openingSpell`) | Weapon on a spell, Spells on a weapon |
| Divine full caster | cleric | The weapon (heals and Bless from the hero and ally menus) | Weapon on a spell, Spells on a weapon |
| Bard (two-thirds arcane) | bard | The weapon | Spells once it has a spell, else Weapon |
| Half caster | paladin, ranger | The weapon | Spells once it has a spell (4th level), else Weapon |

Bardic music runs only inspire courage in battle; the bard's other songs are text. A paladin or
ranger below 4th level, or with Wis below 12, gets a note that says when its first spell comes (`Sheet.notes`). Spells
are in [spells.md](spells.md); rage, smite evil, turn undead, lay on hands, inspire courage and favored enemy in
[combat.md](combat.md).

`classAbilities(cls, level, scores)` gives the daily class abilities for the battle (`Sheet.daily`): `rage` (uses,
level, Con modifier), `smite` (uses, level, Cha bonus, 0 when the modifier is negative), `turnUndead` (3 + Cha
modifier uses, the effective cleric level, the Cha modifier; none when the uses are 0 or less), `layOnHands` (paladin
2+ with a Cha bonus: `uses` is the pool of hit points, level x Cha bonus, `layOnHandsPool`), `music` (bard: uses =
level, `bonus` from `courageBonus`). `ABILITY_IDS` lists them in order. `abilitiesLeft` takes off the uses spent since
the last rest (`Character.spentSpells`, key `abilityKey(id)` = `ability:<id>`; lay on hands counts hit points). The
party sheet shows them in an Abilities row ("Rage 1/day", "Turn undead 0 of 1 left", "Lay on hands 3 of 8 hp left").

Favored enemies (D-324) are not daily. `favoredKinds(c)` gives a ranger's kinds, oldest first: the player's choices
(`Character.favoredEnemies`, optional; older saves lack it) and then the game's pick (`DEFAULT_FAVORED`: goblinoids,
undead, orcs, animals, giants) for the open slots (`favoredCount`: 1, 2 at 5, 3 at 10). `favoredEnemies(c)` adds the
bonus: +2 each, and the first gets +2 more for each slot after it (HR-FAVORED). `toUnitDef` puts it on the unit
(`UnitDef.favoredEnemies`). On the party sheet a ranger has a Favored enemy button (primary while a slot is open). Its
panel lists each slot with its bonus and, for the next open slot, a button per kind (`chooseFavored`; the game's pick
is the primary button). A choice is for good (SRD). The sheet shows a Favored enemy row ("Goblinoids +2").

`babFor` gives BAB: good = level, average = floor(3 x level / 4), poor = floor(level / 2). `saveFor` gives a base
save: good = 2 + floor(level / 2), poor = floor(level / 3).

### Ability scores

`Character.base` holds the scores before racial changes. `racialScores` adds `RaceDef.adj`. `abilityMod(score)` is
floor((score - 10) / 2). `Character.method` says how the scores were made:

- `pointBuy`: `POINT_BUY_COST` (the DMG table, 8 costs 0, 18 costs 16) and a budget of `POINT_BUY_BUDGET` = 25.
  `pointBuyCost` returns Infinity for a score outside 8 to 18. `validPointBuy` checks the budget.
- `rolled`: `rollAbilities(d6)` rolls 4d6 and drops the lowest die, six times. `sessionD6(session)` gives seeded
  d6 rolls from the run seed and `state.rolls`.
- `premade`: a Haterade's stat block.

`suggestedScores(cls)` gives 16, 14 and 13 in the class's `keyAbilities`, 10 in the others and 8 in a dump score.
It spends exactly 25 points. `suggestedBase(race, cls)` uses the scores of the matching hero in the private
`SUGGESTED` list when race and class match (D-012, D-242), else `suggestedScores`.

At levels 4 and 8 one ability goes up by 1. The increase is added into `base`. `Character.increases` keeps the
order, so skill points can use the Int each level had (D-106). Old saves have no `increases` and use today's Int.

### The derived sheet

`derive(c: Character): Sheet` computes the full sheet from the record. Nothing derived is stored on the hero. The
sheet holds `abilities`, `mods`, `hpMax` with `hpParts`, `ac`, `touch`, `flatFooted`, `bab`, `saves`, `init`,
`speed`, `skills`, `attacks`, `spells`, `sneakAttack`, `feats`, `features`, `traits`, `notes`, `armorCheck`. Each
`Stat` has a `total` and the `parts` that make it, so the sheet can show every modifier (Settings, `uiMode`).

Rules in `derive` and its helpers:

- Hit points (`hpFor`): level 1 is the full hit die + Con mod (at least 1). Each later level is ceil((die + 1) / 2)
  + Con mod (at least 1). Toughness adds 3.
- AC = 10 + armor + shield + Dex (capped by the armor's `maxDex`) + 1 for Small + 1 for Dodge.
- Speed: medium or heavy armor drops speed 30 to 20 and 20 to 15, unless the race has `armorDoesNotSlow`.
  Barbarians add 10 unless they wear heavy armor.
- Attacks (`weaponAttacks`): the melee weapon, a thrown version when the melee weapon has a `range`, and the ranged
  weapon. No melee weapon gives an unarmed strike (1d3). Weapon Finesse uses Dex when it is higher. A two-handed
  melee weapon adds 1.5 x Str. Bows take only a Str penalty, crossbows ignore Str, slings and thrown weapons add Str.
  Melee iterative attacks come at BAB 6 and 11.
- Skills: ranks + ability mod + race bonus + Alertness + armor check penalty (twice for Swim).
- Spells (`castSpells`): `SPELL_SLOTS` by class and level, plus `bonusSpells` from the casting ability, plus the
  cleric's domain slot. A score below 10 + spell level gives no spells of that level. With two or more 1st-level
  slots, wizards and sorcerers get one Grease and the rest Magic Missile (D-047), and clerics and paladins one Bless
  and the rest Cure Light Wounds (D-295). At 2nd and 3rd level, with two spells and two or more slots, the second
  spell gets one slot and the first the rest: Fireball and Lightning Bolt, Cure Serious Wounds and Searing Light
  (D-338). Every spell carries the caster level (`cl`).

For a premade hero, `premadeOverride` replaces HP, AC, saves, initiative, speed, attacks, spells and feats with the
numbers of its stat block, so the sheet matches the battle (D-049).

### Skills and feats

- Skill points a level (`skillPointsAtLevel`): max(1, class points + Int mod), +1 for a human, times 4 at level 1.
- A class skill rank costs 1 point, a cross-class rank costs 2 (`skillPointsSpent`).
- Max ranks (`maxRanks`): level + 3 for a class skill, half that for a cross-class skill.
- Feat picks (`featPicks`): general = 1 + floor(level / 3), +1 for a human. Fighters get a combat pick at 1, 2, 4,
  6, 8 and 10. Wizard bonus feats at 5 and 10 count as general picks.
- `FEATS` lists the 16 feats a hero can pick. `FeatDef.req` holds the prerequisites (ability and minimum, a feat,
  BAB, caster only). `featProblem` checks them. A `perWeapon` feat is written `Weapon Focus (longsword)`.
- `AUTO_FEATS` gives class feats that do not use a pick. `allFeats` joins them with the picked ones. `CLASS_FEATS`
  holds the text of the class feats that are not in `FEATS` (Track, Endurance, Scribe Scroll); `featText` reads both
  tables.
- `featChoices(c, have, { combatOnly, weapons })` lists the feats a picker offers, with a `perWeapon` feat once for
  each weapon. `focusWeapons(c, extra)` gives those weapons: the equipped melee and ranged weapons, then bag weapons the
  hero is trained with (D-305).

When the player does not choose, the game picks:

- `autoRanks` fills the class's private `SKILL_PRIORITY` list to half the max ranks, then to the max, then does the
  same for the other class skills (D-108).
- `spreadRanks` spends level-up points one rank at a time, on trained skills with the most room first.
- `autoFeatPicks` walks the class's private `FEAT_PRIORITY` list and takes each feat that passes `featProblem`.
  `(*)` in the list means the melee weapon, `(+)` means the ranged weapon.

Feat rules in battle are in [feats.md](feats.md).

### Levels and XP

`XP_TABLE` is the SRD table: 0, 1000, 3000, 6000, 10000, 15000, 21000, 28000, 36000, 45000. `MAX_LEVEL` is its
length, 10. `xpForLevel(level)` reads it. `canLevelUp(c)` is true when the hero is below the top level and has the
XP for the next one.

New heroes start at `START_LEVEL` = 3 with `xpForLevel(3)` = 3000 XP, to match the level-3 Haterades.

XP comes only from won fights. Every hero in the party gets the full amount, fallen heroes too (D-180). A loss gives
no XP. The amounts are set by hand in `FIELD_BATTLES` in `src/rpg/battles.ts`: Gravewatch Ford 1800, Market Square
fight 1200, Gravewatch Crypt 1500, Owl Roost 1000, training 0. `battleAftermath` in `src/rpg/aftermath.ts` adds them.
The Tutorial Arena gives `ARENA_XP_PER_WAVE` = 100 a wave (D-281). Both list the heroes who can level up.

### Level up

`levelUp(c: Character, choices: LevelChoices): Character` returns a new record. It throws a plain message when the
hero is at `MAX_LEVEL`, when the XP is short, or when a choice is illegal.

1. The level goes up by 1.
2. At a level that divides by 4, `choices.ability` is required. It adds 1 to `base` and to `increases`.
3. Skill points for this level only (`skillPointsAtLevel`, D-107). `choices.skills` adds ranks, else `spreadRanks`.
4. Feats: `featsAtLevel(c, level)` gives the number of new picks, and `featSlotsAtLevel(c, level)` their kinds,
   general slots first (fighter 6: `['general', 'combat']`). `choices.feats` (or `choices.feat`) is checked with
   `featProblem`. A fighter bonus slot takes only a combat feat: `levelUp` throws when the picks hold more non-combat
   feats than the general slots have room for, so `validBuild` never reports a level-up as wrong (D-306). Picks left
   open are filled by `autoFeatPicks`.
5. HP goes up by the change in `derive(...).hpMax`. Current HP keeps its loss.

The Party window (`openParty`, private `levelPanel`) calls `levelUp` with an ability select and one `featPicker` for
each new slot (`party-level-feat`, then `party-level-feat-2`). A fighter bonus slot lists only combat feats. A later
slot can use an earlier slot's pick as a prerequisite (Power Attack, then Cleave). Weapon Focus is in the list once for
each weapon from `focusWeapons`, the party bag included. Class choice in the opening calls `levelUp` through
`heroFromRecruit`.

### Party modes

`Party.mode` is a `PartyMode`:

- `custom`: the player made the party. The Haterades are rivals in the story (D-004, D-241). This is the default.
- `haterades`: the party is premade Haterades. A new game takes `HATERADES_PLAYED` = 4 of the seven, picked
  by `hateradesForSeed(seed)` from the run seed (D-264, D-318), so the same seed gives the same four.

`partyTags` in `src/rpg/session.ts` turns the party into story tags: `mode:<mode>`, `class:<id>`, `race:<id>`,
`role:<role>`. Story conditions read them with `party_has`. `betRivals` in `src/rpg/arenas.ts` reads the mode too.

Each hero may have a `role` (`lead`, `scout`, `caster`, `healer`). Cutscenes fill `party.lead` and the other slots
from these roles. `defaultRole(cls)` gives the usual role of a class. `assignRoles` in `prologue.ts` gives each hero
its class's role, or the first free role, so the story always has all four.

### The new-party screen

`main.ts` `newGame` opens `openNewParty(host, null, { onDone })`. The screen has three cards:

| Card (test id) | What it does |
| --- | --- |
| `newparty-default`: "Puncho's party (quick start, level 3)" | `startPrologue(DEFAULT_SQUAD.recruits)` with `squad: true`. `main.ts` then calls `startWithDefaultSquad(state)`. |
| `newparty-custom`: "Make my party (4 heroes)" | Opens the figure page. |
| `newparty-haterades`: "Play as the Haterades (premade, level 3)" | `{ mode: 'haterades', members: hateradesForSeed(seed), bag: {} }` (`openNewParty` gets the run seed from `newGame`; with none, `randomHaterades()`), with no prologue. |

The figure page has four slots (`PARTY_SIZE` = 4). For each slot the player picks one of the 12 figures in
`SPRITES` and types a name (at most 32 characters). The figure sets the race. "Suggest a name" steps through
`HERO_NAMES` for the race. "Pick for me" (or "Fill empty heroes") fills empty slots from `SUGGESTED_RECRUITS`.
`recruitProblems` refuses a missing figure, an empty name or two equal names (`sameName` ignores case and spaces).
"Start: training fight" calls `startPrologue(recruits)`.

`newGame` then builds the state with `newGameState(story, { seed, party, start })`, copies the stored settings in,
and sets `state.prologue` when there is one.

### The opening (prologue)

The opening runs while `GameState.prologue` is set (D-241, D-242). A reload goes back to the same step.

1. `startPrologue(recruits)` returns the training party and `{ stage: 'training', recruits }`. `trainingParty()` is
   four Haterades in role order: `TRAINING_HATERADES` = brannoc, pell, ilsabet, brother. Its mode is `haterades`.
2. `main.ts` `runPrologue` shows `openTraining`: "Train with hints", "Train without hints" or "Skip training".
   Training starts the field battle `training`: the four Haterades against three fire beetles on the Gravewatch Ford
   map, with 0 XP and 0 gold. A skip sets `stage` to `classes`.
3. After the fight, `endBattle` sets `stage` to `classes` and the result button reads "Choose classes".
4. `openClassChoice` asks for a class for each recruit (`SUGGESTED_CLASSES` fills them as fighter, rogue, wizard,
   cleric), then shows one feat picker for each new feat at levels 2 and 3.
5. `heroesFromRecruits(recruits, classes, feats)` builds each hero:
   `heroAtLevel1` makes a level-1 hero with the figure's race, `suggestedBase`, the class kit, `xpForLevel(3)` XP and
   the look `{ color: figure clothes, shape: 'circle', sprite: figure id }`. `heroFromRecruit` then calls `levelUp`
   for levels 2 and 3 with the chosen feats.
6. `finishPrologue(state, heroes)` makes the party `{ mode: 'custom', members: heroes, bag: startingBag(heroes) }` and
   deletes `prologue`, `camp`, `victories.training` and `pendingBattle`. The training leaves no trace.

### The default squad

`DEFAULT_SQUAD` in `prologue.ts` is the owner's own party (D-282): Puncho (human-1, fighter), Frieren (elf-2,
sorcerer), Fern (human-2, sorcerer) and Clerico (dwarf-1, cleric), with the owner's feat picks. The heroes are built
the same way as any recruit (`defaultSquadHeroes` calls `heroesFromRecruits`). `startWithDefaultSquad(state)` turns
the tutorial off (`declineTutorial`), calls `finishPrologue` and adds the log line "The party sets out". The result
is the same state as making these heroes by hand and skipping the training.

### The premade Haterades and the roster

`src/data/haterades-l3.json` comes from `roll20/npcs/build.py` in the dnd-eldoria-story repo (its `source` field names
the branch and commit). `src/data/haterades-l3-casters.json` is a hand copy of the Tamsin and Ilsabet stat blocks.
Both have the `ExportedNpc` shape from `src/rules/units.ts`.

`HATERADES` in `src/data/roster.ts` makes seven `UnitDef`s with `fromExport(byName(name), extra)`. `fromExport` sets
the id to the lower-case first name (`brannoc`, `gorza`, `pell`, `wren`, `brother`, `tamsin`, `ilsabet`), adds Rapid
Shot for a ranger of level 2 or more, and gives each attack a damage type (`weaponDamageType`). `extra` adds the art
slug, Pell's two alchemist's fire flasks and the cut-down spell lists of Tamsin and Ilsabet.

`premadeParty()` in `character.ts` turns the seven into `Character` records with `method: 'premade'` and
`premadeId` set. Base scores are the stat block scores minus the racial changes. Gear and colours come from the
private `PREMADE_LOOK` table. A premade hero:

- shows its stat block numbers on the sheet (`premadeOverride`) and fights as its `HATERADES` def (`toUnitDef`), plus
  its divine spells (`premadeDivine`: Brother Durgan, cleric 3, casts Cure Light Wounds 3, Bless 1 and Cure Moderate
  Wounds 3) and its class abilities (Durgan turns undead once a day, Cha 6) (D-301);
- cannot change gear (`equipProblem`, D-049);
- adds nothing to `partySkills` (story checks) and rolls the camp Heal check with +0;
- becomes a normal point-buy hero after a respec.

### The battle hand-off

`partyUnitDefs(party)` returns one `UnitDef` for each hero, on side `haterades` (D-007). `toUnitDef` builds a custom
hero's unit from `derive`. Its HP is the current HP (at least 1) and `maxHp` is the sheet maximum (D-011). Unit ids
start with `HERO_ID_PREFIX` = `hero-` so a hero never shares an id with a foe (D-104). Bag consumables are shared out:
alchemist's fire to the scout (else the best Dex); each scroll stack (`SCROLLS`) to the first hero whose class has the
spell in `BATTLE_SPELLS`; potions (`POTION_IDS`) round the party one at a time in party order, with Enlarge Person to
the fighter, barbarian, paladin or ranger first (D-344). `toUnitDef` puts the bag scrolls, then the potions, after the
hero's own spells (`gearSpells`), then the reserve feats (`reserveSpells`, D-339), and sets `evasion` from `hasEvasion`
(D-338).

After a fight, `applyBattleResult(party, units, use)` copies HP back (a downed hero keeps 0), takes used flasks,
scrolls and potions out of the bag, and adds the hero's own spell uses cast to `Character.spentSpells` (D-292). Premade heroes'
own built-in flasks refill each fight and never drain the bag. A premade hero's own scroll (Ilsabet's Melf's Acid Arrow) is one of
the hero's own spells: it comes back only with a rest. A practice fight (`use.practice`: the Tutorial Arena and the
training fight) starts with full spells and counts no own spell use. Class abilities used (rage, smite evil, turn undead, bardic music, and the hit points of lay on hands) count under `ability:<id>` keys in the same record (D-297, D-322, D-323), and a barbarian still raging at the end loses the rage hit points, but not below 1 (HR-RAGE).

### Items and gear

`ITEMS` in `items.ts` is a record of every item by id. The id is also the key in `Party.bag`. Kinds:

- 20 weapons (`WeaponDef`): `category` simple or martial, `hand` light, one, two or ranged, `dmg` (Medium dice),
  `crit`, `mode`, `range`, `price`, `dmgType`, `finesse`, `strDamage`, `crossbow`.
- 9 armors (`ArmorDef`): `armor` light, medium or heavy, `ac`, `maxDex`, `checkPenalty`, `spellFailure`.
- 5 shields (`ShieldDef`).
- 17 consumables (`ConsumableDef`): 4 potions (`POTION_IDS`: Cure Light, Cure Moderate, Cure Serious Wounds and
  Enlarge Person), `alchemistsFire`, and 12 scrolls (`SCROLLS`), one for each battle spell (D-344). A scroll is one cast
  at the SRD minimum caster level for its spell level (1, 3, 5): price `scrollPrice` = 25 gp x level x caster level,
  save DC `scrollDc` = 10 + level + the lowest casting ability bonus (11, 13, 14). A potion's price is 50 gp x level x
  caster level. A potion's id is also its spell id in battle (`PotionId`, `POTIONS` in `src/rules/units.ts`).

`Character.equipment` has four slots: `weapon`, `ranged`, `armor`, `shield`. `slotFor` in `shop.ts` maps an item to
its slot. A weapon with `hand: 'ranged'` (javelin too) goes in `ranged`.

`proficiencyProblem(c, item)` in `character.ts` says why a class cannot use an item: armor not in `ClassDef.armor`,
a shield for a class without `shields`, a weapon outside the class's group and `extraWeapons`. Wizards use only
`WIZARD_WEAPONS`. A race's `weapons` list is always allowed. Equip refuses an item the hero cannot use (D-048).

`STARTING_KITS` gives each class free gear and bag extras. `newCharacter` puts the kit on. `startingBag` adds the
bag extras of every hero for a new custom party. Party gold is the story flag `gold` (D-005), 150 gp at the start
(`story/flags.yaml`).

### Shops

A `Shop` has an `id`, a `name`, a `keeper`, a `stock` list of item ids, an optional `discountFlag` and an optional
`minRank`: the guild rank (`guild_rank`) each item needs. `stockFor(session, shop)` is what the shop sells now (D-344).

| Rank | Consumables added |
| --- | --- |
| F (start) | Potion of Cure Light Wounds, alchemist's fire, the six 1st-level scrolls, Melf's Acid Arrow scroll |
| E (Gravewatch Ford won) | Potions of Cure Moderate Wounds (300 gp) and Enlarge Person (250 gp), Cure Moderate Wounds scroll (150 gp) |
| D (trial floor 5 won) | Potion of Cure Serious Wounds (750 gp), the four 3rd-level scrolls (375 gp) |

| Shop | Where | Stock | Discount |
| --- | --- | --- | --- |
| `VERAS_STALL` (`shop.ts`) | Eldoria Market, field object kind `shop`. `main.ts` `openStall`. | Every item, consumables by rank. | 10 % (`DISCOUNT`) when the flag `veras_relation` is 1 or more. |
| `ARENA_SMITH` (`tutorialArena.ts`) | Tutorial Arena break window. | Every weapon, armor and shield. | None. |
| `ARENA_ALCHEMIST` (`tutorialArena.ts`) | Tutorial Arena break window. | The consumables, by the same rank ladder (`CONSUMABLE_STOCK`, `CONSUMABLE_RANKS`). | None. |

- `buyPrice` rounds up and `sellPrice` is half the list price rounded down (D-052).
- `buy(session, itemId, shop)` takes gold with `session.addGold` and adds the item to the bag. It throws and changes
  nothing when the gold is short or the shop does not stock the item.
- `undoBuy` refunds the full price while the item is still in the bag (the Undo toast, D-111).
- `sell` sells one bag item. A worn item must come off first.

`openShop(host, session, shop)` shows one tab for each item kind in stock, plus Sell. A shop with `runes: true`
(`VERAS_STALL`) also shows the Rune work tab (`runeList`).

### Rune work

Rune work (D-346) is the money sink in place of premade magic weapons. A hero pays to work runes into the weapon in the
melee or ranged slot. Code: `src/rpg/runes.ts`; guild rank: `src/rpg/rank.ts`.

- Steps: +1 enhancement (up to +3), or one effect rune: flaming, frost or shock (+1d6 energy, one per weapon), keen
  (double threat range, slashing or piercing only), bane (+2 to hit and +2d6 + 2 damage against one kind from
  `BANE_KINDS`). An effect rune needs +1 first. There is no masterwork step.
- Price (SRD): `runePrice(B)` = 2,000 gp x B squared for total bonus B (enhancement plus one per effect rune). A step
  pays the difference: 2,000, then 6,000, then 10,000 gp.
- Guild rank caps B: none below D, 1 at D, 2 at C, 3 at B and above (`rankCap`).
- `Character.runes` holds one `WeaponRunes` record per slot with the base item id. `runesFor` returns it only while
  that item is in the slot. Premade heroes keep their gear and take no rune work.
- `buyRune` takes gold with `session.addGold` and throws, changing nothing, when rank, gold or the step is wrong.
- `nameWeapon` sets a name of up to 20 characters. `runedName` shows it, or "Longsword +1, flaming".
- On the sheet, `weaponAttacks` adds an `Enhancement +N` part and +N damage, applies keen (`keenCrit`) and passes
  energy and bane to `Attack.rune`. In battle, `resolve` adds bane dice before damage reduction and energy dice after
  it. Neither is multiplied on a crit. Fire does +50% to a fire-vulnerable foe. `forecast` counts both.

### Equip and potions

`equip(session, charId, itemId)` moves an item from the bag to its slot. The old item goes back to the bag. A
two-handed weapon also puts the shield in the bag. `unequip` puts a slot's item in the bag. `equipChanges` lists the
numbers that would change (AC, melee, ranged, speed, check penalty) and marks worse ones (D-112). The Party window's
equip panel uses all three.

`drinkPotion(session, charId)` heals 1d8 + 1 out of battle, never above the maximum. It uses a seeded roll and
counts one roll in `state.rolls`. In battle, a hero drinks a potion it carries from the spell ring or book: see
[spells.md](spells.md) (D-344).

### Rest

Heroes stay hurt after a fight, and spent spell uses and class abilities used stay spent (D-292, D-297). `rest.ts` (house rule HR-REST, D-263) has
three ways to rest. Each one also prepares spells again (`restoreSpells`), even a camp that misses its Heal check:

| Way | Function | Cost | Result |
| --- | --- | --- | --- |
| Campfire (field object kind `camp`) | `campRest(state, d20)` | Free. One camp between fights. | The best healer (`campHealer`) rolls Heal against `CAMP_HEAL_DC` = 15. Success: full HP. Miss: each hero gets back half the HP lost, rounded up. All spells. |
| Lantern Inn (field object kind `inn`) | `innRest(state)` | `INN_FEE` = 10 gp a hero. | Full HP and all spells. Allows a camp again. |
| Rest coin | `coinRest(state)` | One `rest_coins` flag. | Full HP and all spells. |

`campRest` sets `GameState.campedSinceFight`. `campBlocked` refuses a second camp until a fight ends (won or lost).
`battleAftermath` and `arenaAftermath` delete the mark. `openRest(host, session, place)` is the window. It lists each
caster's spell uses left (`partySpells`), and its buttons work when a hero is hurt or a spell is spent
(`partyNeedsRest`). The first fight that leaves a hero hurt or a spell spent adds `REST_HINT` to the result window
once (`restHintShown`).

The rest window also has "Scribe a scroll" when a hero has Scribe Scroll (wizards, D-309). Scribing does not rest the
party. The rules are in `src/rpg/feats.ts` and [feats.md](feats.md).

### Respec

The Stillwater Font (`SHRINE`, map `eldoria_market`, keeper Oriel the Reshaper, D-042) rebuilds a hero at the same
level: race, class, point-buy scores, ability increases, skills, feats, look and role.

- `respecCost`: the first rebuild of each hero is free, later ones cost `COST_PER_LEVEL` = 50 gp a level (D-109).
- Point buy only, no rolls (D-043).
- `previewRespec(c, build)` checks the build with `validBuild` and throws a plain reason. Gear the new build cannot
  use goes to the bag (D-044). The hero keeps its name, id, level, XP and share of HP.
- `respec(session, charId, build)` charges the gold, replaces the hero and adds a log line.
- A premade hero becomes a custom point-buy hero (`premadeId` is removed).

The shrine object (kind `shrine`) and Oriel's dialogue open `openRespec`. The Party window offers it only while
`atShrine(session)` is true. `openRespec` uses `openCreator` with `existing` set.

## Data shape

`Character` in `src/rpg/types.ts`:

```ts
export interface Character {
  id: string;
  name: string;
  race: RaceId;
  cls: ClassId;
  level: number;
  xp: number;
  /** Ability scores BEFORE racial modifiers (what point buy spent). */
  base: Abilities;
  method: 'pointBuy' | 'rolled' | 'premade';
  ranks: Record<string, number>;
  feats: string[];
  equipment: Equipment;          // { weapon?, ranged?, armor?, shield? } item ids
  role?: PartyRole;              // 'lead' | 'scout' | 'caster' | 'healer'
  look: Look;                    // { color, shape, art?, sprite? }
  hp: number;                    // current HP; the max comes from derive()
  respecs: number;
  premadeId?: string;            // HATERADES id for premade heroes
  increases?: Ability[];         // ability increases at levels 4 and 8, in order
  spellPicker?: SpellPrefs;      // spell picker prefs (D-286)
}

export interface Party {
  mode: PartyMode;               // 'custom' | 'haterades'
  members: Character[];
  bag: Record<string, number>;   // item id -> count, for items not worn
}
```

Example: `DEFAULT_SQUAD` in `src/rpg/prologue.ts`. It is the input that `heroesFromRecruits` turns into four
`Character` records.

```ts
export const DEFAULT_SQUAD: { name: string; recruits: Recruit[]; classes: ClassId[]; feats: LevelFeats[] } = {
  name: "Puncho's party",
  recruits: [
    { name: 'Puncho', sprite: 'human-1' },
    { name: 'Frieren', sprite: 'elf-2' },
    { name: 'Fern', sprite: 'human-2' },
    { name: 'Clerico', sprite: 'dwarf-1' },
  ],
  classes: ['fighter', 'sorcerer', 'sorcerer', 'cleric'],
  feats: [
    { 2: ['Combat Reflexes'], 3: ['Point Blank Shot'] },
    { 3: ['Combat Casting'] },
    { 3: ['Combat Casting'] },
    { 3: ['Power Attack'] },
  ],
};
```

## How to add a new class

1. Add the id to the `ClassId` union in `src/rpg/types.ts`.
2. In `src/rpg/srd.ts`, add a `ClassDef` to `CLASSES` (copy a close class, for example `fighter`) and a price to
   `STARTING_GOLD`. For a battle caster, add rows to `SPELL_SLOTS` and `BATTLE_SPELLS`. For free class feats, add a
   row to `AUTO_FEATS`.
3. In `src/rpg/items.ts`, add a `STARTING_KITS` entry. Use only items the class can use.
4. In `src/rpg/character.ts`, add rows to the private records `SKILL_PRIORITY`, `FEAT_PRIORITY` and `CLASS_ROLE`.
   Check the class-id rules in `derive` (uncanny dodge, divine grace, barbarian speed), `sneakDice`, `featPicks`,
   the `prefersRanged` line in `toUnitDef`, and `BATTLE_SPELLS` (which scrolls the class reads).
5. In `src/ui/prologueView.ts`, add the id to `CLASS_ORDER`, so class choice shows it.
6. In `src/data/codex/heroes.ts`, add a `class.<id>` entry to `CLASS_ENTRIES` (`classEntryId`).
7. In `tests/codex.test.ts`, change the expected class count (9). In `tests/character.test.ts`, add the class to the
   SRD table test.
8. Run `npm run typecheck`. The type check names every `Record<ClassId, ...>` that lacks the new class.
9. Run `npx vitest run` and `npm run test:balance` in `proto-ts/`.

## How to add a new race

1. Add the id to the `RaceId` union in `src/rpg/types.ts`.
2. In `src/rpg/srd.ts`, add a `RaceDef` to `RACES`. The `name` must be unique: premade heroes and the battle match
   races by name.
3. In `src/rpg/character.ts`, add a `HERO_NAMES` row.
4. To make the race pickable on the new-party screen, add a figure with this `race` to `SPRITES` in
   `src/rpg/sprites.ts`. `tests/prologue.test.ts` expects exactly 12 figures: change the test or replace a figure.
   Optional sprite sheets go in `public/sprites/` ([art-pipeline.md](art-pipeline.md)).
5. In `src/data/codex/heroes.ts`, add a `race.<slug>` entry to `RACE_ENTRIES` (`raceEntryId`).
6. In `tests/codex.test.ts`, change the expected race count (7). In `tests/character.test.ts`, update the races test.
7. Run `npm run typecheck`, `npx vitest run` and `npm run test:balance` in `proto-ts/`.

## How to add a new item

1. In `src/rpg/items.ts`, add the item to `WEAPONS` (helper `w`), `ARMORS` (helper `a`), `SHIELDS` (helper `s`) or
   `CONSUMABLES`. The id must be unique in `ITEMS`. A weapon needs an SRD `dmgType`: DR x/type reads it. A model line:
   `w('longsword', 'Longsword', 'martial', 'one', '1d8', '19-20/x2', 15, 'slashing', { text: 'The classic knight\'s sword.' }),`
2. Add the id to `VERAS_STALL.stock` in `src/rpg/shop.ts`. Add it to `ARENA_SMITH.stock` (gear) or
   `ARENA_ALCHEMIST.stock` (consumable) in `src/rpg/tutorialArena.ts`. `tests/tutorial-arena.test.ts` checks that the
   two arena merchants together sell exactly what Veras sells.
3. A new consumable does nothing by itself. Wire its use: out of battle in `src/rpg/shop.ts` and the Party window (as
   `drinkPotion`), or in battle in `partyUnitDefs` and `applyBattleResult` in `src/rpg/character.ts` (as
   `alchemistsFire` and the scrolls) and in the battle rules ([combat.md](combat.md)).
4. An item in a world chest or a story reward uses the same id. `repair` in `src/rpg/save.ts` drops bag ids that are
   not in `ITEMS` on load.
5. Add a test in `tests/shop.test.ts` for the price and stats.
6. Run `npx vitest run` and `npm run test:balance` in `proto-ts/`.

## Tests

Run from `proto-ts/`: `npx vitest run` (all unit tests) or one file, for example
`npx vitest run tests/character.test.ts`. `npm run test:balance` runs the seeded win-rate tests
(`tests/*.balance.test.ts`). `npm run typecheck` runs the type check.

| Test file | What it checks |
| --- | --- |
| `tests/character.test.ts` | Point buy, 4d6, the SRD class table (hit die, BAB, saves, HP), the derived sheet, races, class features in battle, the battle hand-off, the premade party, each feat on the sheet, levels, `applyBattleResult`. |
| `tests/character-fixes.test.ts` | `fillSuggested`, `freshName`, hero ids (`hero-` prefix, old saves), skill points by level Int, automatic skills. |
| `tests/prologue.test.ts` | The 12 figures, the opening, the default squad (D-282), a reload during the opening. |
| `tests/haterades-four.test.ts` | `randomHaterades` gives four different premade heroes and can pick each of the seven (D-264). |
| `tests/seed-confirm.test.ts` | `hateradesForSeed` gives the same four for the same seed (D-318); `skipsPreview` for Confirm moves (D-319). |
| `tests/runes.test.ts` | Rune prices, rank caps, step rules, buying, the sheet, keen, energy and bane in battle, save repair (D-346). |
| `tests/shop.test.ts`, `tests/shop-equip.test.ts` | Items, starting kits, prices, discount, buy, sell, equip rules, `equipChanges`, `undoBuy`, potions. |
| `tests/rest.test.ts` | Inn, rest coin, camp Heal check, one camp between fights, the rest hint, repair of rest marks. |
| `tests/class-magic.test.ts` | `castSpells` for cleric, paladin and ranger, `classAbilities`, a used turn undead stays spent until a rest and the save keeps it. |
| `tests/third-level.test.ts` | 3rd-level slots for wizard, sorcerer, cleric and bard, evasion (D-338); reserve feat prerequisites and the reserve entries `toUnitDef` adds (D-339). |
| `tests/respec.test.ts` | Respec price, preview, gear to the bag, premade to custom, level-4 increases, `atShrine`. |
| `tests/aftermath.test.ts` | XP for every hero after a win, the level-up line, XP for one level after the duel and the ford. |
| `tests/codex.test.ts` | Every class and race has an Encyclopedia entry. |

Browser scripts that run in CI (`.github/workflows/proto-ts.yml`): `scripts/browser-prologue.mjs` (figures, names,
training, reload, class choice), `scripts/browser-default-squad.mjs` (the quick-start card and a level-up),
`scripts/browser-arena.mjs` (arena merchants, equip, potions), `scripts/browser-story-end.mjs` (inn and camp rest).
See [testing.md](testing.md) and [ci-and-deploy.md](ci-and-deploy.md).

## Known gaps

- Bardic music runs only inspire courage. Countersong, fascinate and the other songs are not modeled. Favored enemy
  adds only weapon damage, not the skill bonuses.
- Divine health, the paladin's mount and aura of courage, and the cleric's domain powers are not
  modeled. The domain slot is always a cure (a Healing domain).
- Divine casters get only the battle spells in `BATTLE_SPELLS`; they do not pick or prepare spells.
- Wizard bonus feats at 5 and 10 count as general picks. No metamagic feats exist, and Scribe Scroll (free at wizard
  1) is the only item creation feat.
- Skill ranks at level-up are always picked by the game.
- `openCreator` still has the race, class, point-buy and 4d6 steps for a new hero, but only `openRespec` calls it.
  The `rolled` method cannot be reached in play now. `suggestedParty` and `fillSuggested` are used only by tests.
- The comment on `IncreaseHistory` in `character.ts` says the field is not in `types.ts`. `Character.increases` is
  in `types.ts` now.
- The story flag `xp` ("Story XP given to each party member", `story/flags.yaml`) is never added to `Character.xp`.
- Many race traits (dwarf stability, +4 AC against giants, +2 saves against spells) are text only.
- Equip refuses non-proficient gear. The SRD penalties for non-proficient use are not modelled (D-048).
- `memberProblem` in `save.ts` accepts levels up to 20, but `MAX_LEVEL` is 10.
- A save made with all seven Haterades (before D-264) keeps all seven.

## Related

- [combat.md](combat.md), [spells.md](spells.md), [feats.md](feats.md), [enemies.md](enemies.md),
  [saves.md](saves.md), [story.md](story.md), [cutscenes-and-dialogue.md](cutscenes-and-dialogue.md),
  [ui-and-controls.md](ui-and-controls.md), [art-pipeline.md](art-pipeline.md), [encyclopedia.md](encyclopedia.md),
  [testing.md](testing.md).
- Decisions: D-004, D-005, D-007, D-011, D-012, D-042, D-043, D-044, D-047, D-048, D-049, D-052, D-104, D-106,
  D-107, D-108, D-109, D-111, D-112, D-180, D-241, D-242, D-263, D-264, D-281, D-282, D-295, D-297, D-298, D-301, D-322, D-323, D-324.
