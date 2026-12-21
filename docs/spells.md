# Spells

Heroes and foes cast spells in battle as a standard action. Arcane casters have Grease, Web and Magic Missile. Clerics, paladins and rangers have Cure Light Wounds, Cure Moderate Wounds, Bless and Entangle (D-295, D-296). These seven are the only battle spells in the code. A caster picks a spell on the action bar, with L and R on the pad, or from the spellbook, then aims it at a square or a foe. In the code, `src/rules/battle.ts` defines the spells (`SPELLS`), finds the squares they cover (`spellArea`) and resolves them (`Battle.cast`). `src/game/spellBook.ts` holds the spell picker data (`SPELL_INFO`, the starred ring, the book's rows). `src/rpg/character.ts` and `src/rpg/srd.ts` decide which hero gets which spell and how many uses.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/src/rules/units.ts](../proto-ts/src/rules/units.ts) | `SpellId` (seven ids), `SpellKnown` (with `cl`, the caster level), `UnitDef.spells`, `UnitDef.concentration`, `Unit.blessed`. |
| [../proto-ts/src/rules/battle.ts](../proto-ts/src/rules/battle.ts) | `SPELLS` (name, range, area), `CURES` (dice and cap), `Field` (grease, web, entangle, fire), `spell`, `spellArea`, `defensiveCast`, `cast`, `cure`, `grabbed`, `entangleRound`, `enter`, `startTurn`, `startRound`, `enterCost`. |
| [../proto-ts/src/rules/ai.ts](../proto-ts/src/rules/ai.ts) | `castSpell` (area spells and Magic Missile), `heal` (cures), `bless`, `castsDefensively`. |
| [../proto-ts/src/game/spellBook.ts](../proto-ts/src/game/spellBook.ts) | `SPELL_INFO`, `RING_CAP`, `knownSpells`, `spellDamage`, `autoStars`, `ringOf`, `toggleStar`, `swapStar`, `noteCast`, `bookTabs`, `bookRows`, `rowValue`, `rowMeta`, `filterSummary`, `cleanPrefs` (D-286). |
| [../proto-ts/src/game/actionBar.ts](../proto-ts/src/game/actionBar.ts) | `heroActs` (spells on the bar, in ring order), `actParts` and `spellEffect` (the bar text for each spell), `ringPlace`. |
| [../proto-ts/src/game/tapPlan.ts](../proto-ts/src/game/tapPlan.ts) | `castPlan`, `castFrom` (walk into range, then cast; also to an ally for a cure), `isCure`, `readyMissile`, the `cast` case of `planCommands` (sets `defensive`). |
| [../proto-ts/src/game/squareMenu.ts](../proto-ts/src/game/squareMenu.ts) | Spellbook and "All spells (N)" items, area spells on an open square, Bless and cures on the hero's own square, cures on an ally (`castItems`). |
| [../proto-ts/src/game/BattleScene.ts](../proto-ts/src/game/BattleScene.ts) | Ring row (`drawRing`), spellbook (`openBook`, `bookMenu`, `bookTab`, `bookKey`), panel text (`writePanel`), field drawing (`drawFields`), spell event playback (`play`), prefs (`prefsOf`, `setPrefs`). |
| [../proto-ts/src/rpg/srd.ts](../proto-ts/src/rpg/srd.ts) | `SPELL_SLOTS` (per class and level), `BATTLE_SPELLS` (which class casts which spell), `DOMAIN_SLOT`, `casterLevel`, `bonusSpells`, `CLASSES[].castingAbility`. |
| [../proto-ts/src/rpg/character.ts](../proto-ts/src/rpg/character.ts) | `castSpells` (uses and DCs for a hero), `ownSpells` (with `premadeDivine`), `abilityKey`, `spellsLeft`, `spentKey`, `restoreSpells`, `SpellUse`, `toUnitDef` (takes spent uses off, adds scrolls), `partyUnitDefs` (shares bag scrolls), `applyBattleResult` (counts spent uses, takes used scrolls from the bag). |
| [../proto-ts/src/rpg/rest.ts](../proto-ts/src/rpg/rest.ts) | Rests bring spells back (`restoreSpells`). `partySpent`, `partyNeedsRest`, `partySpells`, `spellCountText`. |
| [../proto-ts/src/ui/restView.ts](../proto-ts/src/ui/restView.ts) | The rest window's spell list (`rest-spells`). |
| [../proto-ts/src/rpg/items.ts](../proto-ts/src/rpg/items.ts) | Scroll items `scrollGrease` and `scrollWeb`. |
| [../proto-ts/src/rpg/types.ts](../proto-ts/src/rpg/types.ts) | `Character.spellPicker`, `Character.spentSpells`, `SpellPrefs`, `SpellSort`. |
| [../proto-ts/src/rpg/save.ts](../proto-ts/src/rpg/save.ts) | Cleans `spellPicker` on load with `cleanPrefs`, and `spentSpells` in `repair`. |
| [../proto-ts/src/main.ts](../proto-ts/src/main.ts) | `hooks.spellPrefs`: reads and writes each hero's `spellPicker`. |
| [../proto-ts/src/data/roster.ts](../proto-ts/src/data/roster.ts) | Premade casters: Tamsin (Grease), Ilsabet (Magic Missile, Web scroll). |
| [../proto-ts/src/data/codex/magic.ts](../proto-ts/src/data/codex/magic.ts) | Encyclopedia entries `SPELL_ENTRIES` (`spell.grease`, `spell.web`, `spell.magic-missile`, `spell.cure-light-wounds`, `spell.cure-moderate-wounds`, `spell.bless`, `spell.entangle`). |
| [../proto-ts/src/rpg/codex.ts](../proto-ts/src/rpg/codex.ts) | `spellEntryId` (spell id to entry id). |
| [../proto-ts/src/rpg/codexClips.ts](../proto-ts/src/rpg/codexClips.ts) | Fight clips: a spell name map in the `'spell'` event case. |
| [../proto-ts/src/rules/houseRules.ts](../proto-ts/src/rules/houseRules.ts) | HR-GREASE, HR-WEB, HR-FIRE (web burns), HR-REST (spells come back with a rest), HR-ENTANGLE, HR-BLESS. |

## How it works

### The eight spells

| Id | Name | Level, school | Range | Area | Effect |
| --- | --- | --- | --- | --- | --- |
| `grease` | Grease | 1, Conjuration | 30 ft. | 10-ft. square: the aimed square and the squares right, below and below-right (passable only) | Field `grease` for 3 rounds. Reflex save or prone. Difficult terrain (HR-GREASE). |
| `web` | Web | 2, Conjuration | 130 ft. | 20-ft.-radius spread from the top-left corner of the aimed square (`spreadSquares`), passable squares in line of sight of that corner. Only where the web has two opposite anchors (`webAnchors`, HR-WEB) | Field `web` until it burns. Reflex save: entangled on a success, stuck on a failure. Moving through it: one Strength or Escape Artist check a turn, 5 ft. per 5 points over 10 (HR-WEB, D-337). Soft cover against ranged attacks. Burns (HR-FIRE). |
| `magicMissile` | Magic Missile | 1, Evocation | 130 ft. | One foe | Two missiles of 1d4+1 force. No attack roll. Damage reduction does not apply. |
| `cureLightWounds` | Cure Light Wounds | 1, Conjuration | Touch | The caster, or one ally or undead foe next to it (no cover) | Heals 1d8 + caster level (max +5), never above full hit points. On an undead: melee touch attack (base attack + Str) against touch AC, then that much positive energy damage, Will save for half. |
| `cureModerateWounds` | Cure Moderate Wounds | 2, Conjuration | Touch | As Cure Light Wounds | Heals 2d8 + caster level (max +10). Undead as above. |
| `bless` | Bless | 1, Enchantment | 50 ft. | Cast on the caster's own square: the caster and every living ally within 50 ft. in line of sight | `blessed`: +1 morale on attack rolls and on saves against fear (the mummy's despair). Lasts the battle (HR-BLESS). |
| `entangle` | Entangle | 1, Transmutation | 400 ft. | 20-ft.-radius spread, as Web, on passable squares | Field `entangle` for 10 rounds per caster level. Reflex save or held: `entangled` and `stuck` until a DC 20 Strength check (Break free). The plants try again at the start of each round. 2 squares to enter (HR-ENTANGLE). |
| `enlargePerson` | Enlarge Person | 1, Transmutation | Close: 25 ft. + 5 ft. per 2 caster levels (`closeRange`) | The caster or one humanoid ally of Medium or Small size, with a 2 x 2 open space that holds its square (`growSpace`: down-right, left, up, up-left) | Full-round action, works at once, no save (HR-ENLARGE). The ally becomes Large (`enlarged`, D-333): 2 x 2 squares, reach 10 ft., +2 Str, -2 Dex, -1 attack and AC for size, melee weapons and bows one size larger (`largerDice`). 10 rounds per caster level. |

Range and area text live in `SPELLS` (battle.ts). Level, school and role live in `SPELL_INFO` (spellBook.ts). The spell's level for Concentration DCs lives in each `SpellKnown.level`.

### Aiming: `spellArea(u, id, at)`

Spells cast on a creature (Magic Missile, the cures, Enlarge Person, Bless on the caster) take any square of the
creature's space: range and line of effect count to the creature's nearest square, not to the square tapped (D-332,
2026-12-20). A cure reaches all 4 squares of an enlarged ally from next to it. The tap planner aims such a spell at
the creature's top-left square (`aimAt` in `tapPlan.ts`), so a tap on any of its squares gives the same plan, and A on
any of them confirms it (`planAt`). Lay on hands takes any square of the creature too (`canLayOnHands`).

1. `at` must be on the map, within `SPELLS[id].rangeFt` (`distanceFeet`), and in line of sight from the caster (walls and closed doors block).
2. Magic Missile: `at` must hold a foe. The area is `[at]`.
3. Grease, Web and Entangle: `at` must be passable. The area is as in the table above. Web also needs `webAnchors(at)`: from `at`, 4 squares straight or 3 on a diagonal in each of the eight directions, two opposite directions must each reach an anchor (`isWebAnchor` in `terrain.ts`: walls, closed doors, palisades, undergrowth, stone coffins). Else it returns null (SRD: an unanchored web collapses).
4. Cures: `at` is the caster's square, or a square next to it with no cover, holding a living ally or an undead foe. The area is `[at]`.
5. Bless: `at` must be the caster's square. The area is the caster and each living ally within 50 ft. in line of sight.
6. It returns `null` when the spell cannot go there.

### Casting: `Battle.cast(u, id, at, defensive)`

Called from `exec` for `{ t: 'cast', spell, at, defensive? }`.

1. `spell(u, id)` finds a `SpellKnown` with `uses > 0`. Else it throws.
2. `spellArea` must not be null. The caster must have its standard action.
3. The standard action is spent and one use is spent (`s.uses -= 1`). A scroll shows as "(scroll)" in the log.
4. **Casting defensively** (D-229): if `defensive` is true and a foe threatens the caster, there are no attacks of opportunity. The caster makes a Concentration check: d20 + `concentration` (+4 with Combat Casting) vs DC 15 + spell level (`defensiveCast`). A failure loses the spell. The use stays spent.
5. **Casting normally**: every foe that threatens the caster gets an attack of opportunity (`provoke(u, 'casting')`). If the caster goes down, the spell is lost. If it took damage, it makes a Concentration check: d20 + `concentration` vs DC 10 + damage + spell level (D-178). A failure loses the spell.
6. Magic Missile: two calls to `hurt(t, 1d4+1, 'force (Magic Missile)')`. `hurt` applies fire vulnerability only; it never applies DR.
7. A raging caster cannot cast (rage). Cures go to `cure` (a `heal` event, or the touch attack on an undead). Bless sets `blessed` on each unit in the area.
8. Grease, Web and Entangle: each square in the area gets the field (`grease: { rounds: 3, dc }` or `web: { dc }`). Each creature already in the area saves at once: Grease, Reflex or prone; Web, entangled and Reflex or stuck; Entangle, Reflex or held (`grabbed`).
9. Events: `{ kind: 'spell', unit, spell, squares, lost }`, then `{ kind: 'fields' }` and `status` events. A cure sends `{ kind: 'heal', unit, amount }`.

### Fields after the cast

- `enterCost`: grease doubles the cost of a square; entangle makes it at least 2 squares. Web adds nothing.
- `hampered`: a square with grease, plants or web stops a 5-foot step.
- `enter` (each square a walker enters): grease, Reflex save or prone and stop; web, entangled.
- `webStep` (D-337): before each step into, inside or out of web, the walker spends 5 ft. of `webFt`. The first such step in a turn rolls `escapeCheck`: one d20 plus the better of Strength (`strMod`, +1 enlarged, +2 raging) and Escape Artist (`escapeArtist`, else the Dex modifier, -2 entangled, -1 enlarged); `webFt` = 5 ft. per full 5 points over 10. At 0 the walker stops (status "Held by the web"). `webSpent` then closes routes into web and keeps a creature in web where it is for the rest of the turn.
- Entangled (SRD): -2 attack, -2 AC, -2 Reflex, -2 more on ranged attacks, half speed. Casting while entangled: Concentration d20 + `concentration` vs DC 15 + spell level, or the spell is lost.
- `startTurn`: a unit that starts its turn in grease and is not prone saves again or falls prone.
- `startRound`: grease `rounds` go down by 1; at 0 the grease is gone. Fire burns web away; a burnt web frees the unit in it. `entangleRound`: the plants try to hold each unit in the area that is not held, then `rounds` go down by 1; at 0 the plants are gone and free the units they held.
- `breakFree`: a full round; `escapeCheck` against DC 20 Strength or DC 25 Escape Artist in a web, DC 20 for both in Entangle's plants. A success frees the unit (it is no longer entangled unless it stands in web).
- `softBlock`: web on the line gives soft cover against ranged attacks.
- The save DC is `SpellKnown.dc`. `save` rolls d20 + the unit's save. A natural 1 fails; a natural 20 saves.

### Concentration

- There is no spell that the caster must keep up with concentration. "Concentration" in this game is only the Concentration skill check.
- `UnitDef.concentration` is the skill total. For a custom hero `toUnitDef` takes it from the sheet (`derive(c).skills`). Premade heroes set it in `src/data/roster.ts` (Tamsin 7, Ilsabet 7).
- The two checks are in step 4 and step 5 above.

### Uses: between rests (D-292)

- `SpellKnown.uses` counts uses left in this battle.
- A hero's own spells are its cast spells (`castSpells(cls, level, scores)` for a custom hero, `def.spells` for a premade hero) and a premade hero's own scroll (Ilsabet's Web). `ownSpells(c)` lists them at full count.
- Spent uses carry from one battle to the next. `Character.spentSpells` counts the uses spent since the last rest, by spell id, or `scroll:<id>` for a premade hero's own scroll. `toUnitDef` takes them off the full count. A spell with no use left stays in the list with 0 uses, so the spellbook shows "0 left".
- `applyBattleResult` compares each spell entry before and after the battle (the unit keeps its def's order: own spells, then bag scrolls) and adds what was cast to `spentSpells`.
- A rest brings every use back: `campRest` (also on a missed Heal check), `coinRest` and `innRest` call `restoreSpells`, which deletes `spentSpells` (HR-REST). The test hook `window.__eldoria.rest` does too.
- Practice fights use full spells and leave `spentSpells` as it was: the Tutorial Arena (`arenaSetup`, `arenaAftermath`) and the new-game training fight (`battleSetup('training')`, `battleAftermath`), through `SpellUse.practice`. Bag scrolls read there are still used up.
- `spellsLeft(c)` gives each own spell's uses left and full count. The rest window lists them per caster (`partySpells`, `spellCountText`), and the party sheet shows "Magic Missile 1 of 2 left".
- A save keeps `spentSpells`. An old save has none, so its casters load with full spells. `repair` keeps whole positive counts for known spell keys and drops the rest.
- Class abilities (rage, smite evil, turn undead) use the same record, under `ability:<id>` (`abilityKey`). A practice fight does not count them, and a rest brings them back with the spells (D-297).
- `castSpells`: slots per day from `SPELL_SLOTS[cls][spellLevel][level - 1]`, plus `bonusSpells(mod, spellLevel)` from the casting ability, plus one domain slot for a cleric (`DOMAIN_SLOT`). A score below 10 + spell level gives none. When a class has two spells at a level, the second gets one slot and the first the rest; with 1 slot, only the first. So wizards and sorcerers get 1 Grease and the rest Magic Missile (D-047), and clerics and paladins 1 Bless and the rest Cure Light Wounds (D-295). A class with one spell at a level puts every slot into it: bard Grease, Web, Cure Moderate Wounds, ranger Entangle, the ranger's 2nd-level Cure Light Wounds. Sorcerers get Web at level 4 (D-046).
- Paladins and rangers: SRD slots from 4th level (0 slots there, so only a bonus spell from Wis 12 or more), caster level half the class level (`casterLevel`). Clerics: caster level = class level. Divine `SpellKnown` entries carry `cl`.
- DC: `10 + spell level + casting ability modifier`. Magic Missile has `dc: 0`.
- `BATTLE_SPELLS`: wizard and sorcerer cast Magic Missile, Grease and Web; bard casts Grease only; cleric casts Cure Light Wounds and Bless (1st) and Cure Moderate Wounds (2nd); paladin casts Cure Light Wounds and Bless; ranger casts Entangle (1st) and Cure Light Wounds (2nd).
- Premade Haterades: `premadeDivine` gives Brother Durgan (cleric 3) his cleric spells when the party is built (`toUnitDef`, `premadeOverride`). The roster defs in `src/data/roster.ts` stay as they were, so the golden battle does not change.
- Scrolls: `scrollGrease` (DC 11, level 1) and `scrollWeb` (DC 13, level 2) in the party bag. `partyUnitDefs` gives Grease scrolls to the first wizard, sorcerer or bard, and Web scrolls to the first wizard or sorcerer. They become `SpellKnown` entries with `scroll: true`. `applyBattleResult` takes the used ones out of the bag, and a rest does not bring them back. A premade hero's own scroll (Ilsabet's Web) is one of the hero's own spells: once read, it comes back only with a rest. The hero's own spells are cast first, then the bag's scrolls. Scrolls come from shops, and a hero with Scribe Scroll (wizards) can write them at a campfire or the inn: `scribeScroll` in `src/rpg/feats.ts` takes half the shop price in gold (13 gp for Grease, 75 gp for Web) and 1/25 of it in XP (D-309, [feats.md](feats.md)).
- Premade casters have fixed counts in `src/data/roster.ts`: Tamsin Grease 2 (DC 13), Ilsabet Magic Missile 6 and one Web scroll (DC 13).
- Rest (HR-REST): spells are prepared again after any rest, at a campfire, with a rest coin or at the Lantern Inn. A rest window is open to a party that is not hurt when a spell is spent (`partyNeedsRest`).

### The action bar and L and R

- `heroActs(b, u, ring)` lists the weapons first, then each starred spell with uses left (in ring order), then the flask.
- L turns the action. R moves the cursor to the next target the action reaches (D-270). With an attack preview open, L and R step only the actions that reach the target (D-284).
- A hero who cast last turn starts the next turn with the spell on the bar while a use is left (D-257).
- A tap on a foe that no weapon reaches casts Magic Missile when it is ready (`readyMissile`).
- With a cure picked, a tap on the hero casts it on the hero, and a tap on an ally casts it on that ally, after a walk next to it when needed (`castFrom`, D-303). The map marks those allies in green. Bless is cast with a tap on the hero's own square.
- The square menu offers "Cast Bless" and "Cast Cure Light Wounds on yourself" on the hero's square, and "Cast Cure Light Wounds on Brannoc" on an ally's square.
- With a spell picked, a tap on an open square walks there first and keeps the spell (D-257). A foe out of the spell's range: the hero walks to the nearest square in range, then casts (`castFrom`, D-272).
- `planCommands` sets `defensive: true` when Avoid AoO is on and a foe threatens the square the hero casts from.

### The spell picker and spellbook (D-286, D-289)

**Ring.** Each caster has starred spells, at most `RING_CAP` (8). L and R step through them, after the weapons.

- `ringOf(u, prefs)`: the player's own stars that the unit still knows, in their order. With no stars of the player's own (`autoRing`), the starter set from `autoStars`: every spell when the caster has 8 or fewer, else the last 3 cast, the best damage spell, one control spell, one heal or buff spell, then the rest by level.
- `toggleStar` stars or unstars. The first change makes the ring the player's own. Starring into a full ring returns `full: true` and the book asks which star to drop (`swapStar`).
- `noteCast` keeps the last 5 spells cast, newest first (`recent`). `BattleScene.confirm` calls it on every cast.

**Book.** The spellbook lists every known spell, one row per spell (`knownSpells` adds scroll uses to the same row).

- Tabs (`bookTabs`): ★ (starred, in ring order), All, then each spell level the caster has.
- Sorts (`SORTS`): `damage` (Max dmg, default), `level`, `recent`, `name`. Max damage is a sort, never a filter. It counts against the target under the cursor when there is one ("vs target"), else the printed dice ("max") (`spellDamage`, `rowValue`).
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

- `heal`: an ally at half hit points or less, the most hurt first. Cure Moderate Wounds when the ally lost more than its average, else Cure Light Wounds. It casts where it stands, or after one move that provokes nothing.
- `bless`: when Bless reaches 3 or more allies that are not blessed.

`castSpell` in `src/rules/ai.ts`:

1. For Web, then Entangle, then Grease: scan every map square. Keep the area that catches the most foes and no ally. A foe already stuck or in a web does not count (D-337). Web needs 3 or more foes, Entangle and Grease 2 or more.
2. Else Magic Missile on the foe with the least hp in range.
3. Before casting it takes a 5-foot step out of reach when it can (`stepOutOfReach`).
4. It casts defensively when threatened and `defensiveCast(...).pct >= 50` (`castsDefensively`, D-229).

## Data shape

```ts
// src/rules/units.ts
export type SpellId = 'grease' | 'web' | 'magicMissile' | 'cureLightWounds' | 'cureModerateWounds' | 'bless' | 'entangle';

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
}

// src/rules/battle.ts
export const SPELLS: Record<SpellId, { name: string; rangeFt: number; area: string }>;

// src/game/spellBook.ts
export interface SpellInfo {
  level: number;
  school: School;
  role: Role;
  dmg?: { count: number; sides: number; mod: number; hits: number; kind: string };
}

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
// Sorcerer 3: Magic Missile 6/day; Web from a scroll (caster level 3, DC 13). Concentration 6 + Con 1, Combat Casting not used.
fromExport(byName('Ilsabet Marrow'), {
  art: 'ilsabet-marrow', prefersRanged: true, concentration: 7,
  spells: [{ id: 'magicMissile', uses: 6, dc: 0, level: 1 }, { id: 'web', uses: 1, dc: 13, level: 2, scroll: true }],
}),
```

Example: `SPELL_INFO` in `src/game/spellBook.ts`.

```ts
export const SPELL_INFO: Record<SpellId, SpellInfo> = {
  grease: { level: 1, school: 'con', role: 'ctrl' },
  web: { level: 2, school: 'con', role: 'ctrl' },
  magicMissile: { level: 1, school: 'evo', role: 'dmg', dmg: { count: 1, sides: 4, mod: 1, hits: 2, kind: 'force' } },
  cureLightWounds: { level: 1, school: 'con', role: 'heal' },
  cureModerateWounds: { level: 2, school: 'con', role: 'heal' },
  bless: { level: 1, school: 'enc', role: 'buff' },
  entangle: { level: 1, school: 'tra', role: 'ctrl' },
};
```

## How to add a new spell

The example is a new spell id `newSpell`. Work from `proto-ts/`.

**Rules**

1. `src/rules/units.ts`: add `'newSpell'` to `SpellId`.
2. `src/rules/battle.ts`: add `newSpell: { name, rangeFt, area }` to `SPELLS`. `npx tsc --noEmit` fails until every `Record<SpellId, ...>` has the key.
3. `src/rules/battle.ts` `spellArea`: add a branch that returns the squares (or `null`). Single-target spells follow the `magicMissile` branch; area spells follow `grease` or `spreadSquares`.
4. `src/rules/battle.ts` `cast`: add a branch for the effect after the Concentration checks. Damage: use `hurt` (no DR) or `resolve` (attack roll, DR). Saves: use `save(t, 'ref' | 'fort' | 'will', s.dc, what)`. Roll only with `this.rng`. Emit the `spell` event with the squares.
5. If the spell leaves something on the map: add a key to `Field`, keep `setField` deleting empty fields, and handle it in `enterCost`, `enter`, `startTurn`, `startRound` (duration) and `softBlock` as needed. `snapshot()` already includes `fields`.
6. If it departs from the SRD on the grid, add a house rule (see [combat.md](combat.md), "How to add a new house rule").

**Who gets it**

7. A class spell: add it to `BATTLE_SPELLS` in `src/rpg/srd.ts` for each class. `castSpells` in `src/rpg/character.ts` gives one slot to the second spell of a level and the rest to the first. A third spell (Enlarge Person for wizards and sorcerers, D-333) gets one slot when the level has four or more, so the first keeps two. A fourth spell needs a new split rule and a decision row.
8. A premade or monster: add a `SpellKnown` to its `spells` in `src/data/roster.ts` or `src/data/bestiary.ts`. Give it `concentration` if it casts next to foes.
9. A scroll: add a consumable to `ITEMS` in `src/rpg/items.ts`, a field to `UnitGear.scrolls`, the hand-out in `partyUnitDefs`, the bag count in `applyBattleResult`, and the item to a shop stock (`src/rpg/shop.ts`, `src/rpg/tutorialArena.ts`).

**Spell info and UI**

10. `src/game/spellBook.ts`: add `SPELL_INFO.newSpell` with `level`, `school`, `role`, and `dmg` for a damage spell (so Max dmg sorts it).
11. `src/game/actionBar.ts` `spellEffect`: add the bar's effect text (tsc fails without it: the switch covers every `SpellId`).
12. `src/game/BattleScene.ts`: add the panel lines in `writePanel` (the `pl?.kind === 'cast'` block), field drawing in `drawFields`, and the square text in `hoverTile` if it leaves a field.
13. If it hits one foe and no weapon reaches, decide whether `readyMissile` in `src/game/tapPlan.ts` should also pick it.

**Encyclopedia**

14. `src/data/codex/magic.ts`: add a `spell({ id: 'spell.new-spell', title, summary, body, keywords, see, srd })` to `SPELL_ENTRIES`. The id must equal `spellEntryId('newSpell')` (camelCase becomes kebab-case). `tests/codex.test.ts` checks that every `SPELLS` key has an entry in category `spells`.

**AI**

15. `src/rules/ai.ts` `castSpell`: add when the computer casts it. The loop `for (const id of ['web', 'entangle', 'grease'] as const)` covers area spells; Magic Missile has its own branch; cures and Bless have `heal` and `bless`.

**Tests and checks**

16. `tests/rules.test.ts`, `describe('spells and alchemist\'s fire')`: add a rigged test (`rigged` in `tests/helpers.ts`) for the effect, the save at DC, and the duration.
17. `tests/spell-book.test.ts`: the row, the damage, the sort.
18. `tests/tap-plan.test.ts`: aiming and walking into range.
19. Run `npx tsc --noEmit` and `npx vitest run`. If a unit in `SCENARIO_UNITS` gets the spell, `tests/golden.test.ts` will move: read `npx vite-node scripts/simulate.ts`, then update `GOLDEN` and say why. If `tests/codex-clips.test.ts` fails, run `npx vite-node scripts/clip-seeds.ts write`.
20. Run `npm run test:balance` (fights change).
21. Build and run `node scripts/browser-spellbook.mjs http://localhost:4173/ shots/spellbook` against `npx vite preview`.
22. Add a row to `docs/decisions.md`.

## Tests

| File | What it checks |
| --- | --- |
| `tests/rules.test.ts` | Grease (prone, double cost, save at DC, 3 rounds), Web (stuck, DC 20 Strength), Magic Missile (2 missiles, no roll), Concentration when hit (DC 10 + damage + level), casting defensively and Combat Casting (D-229). |
| `tests/web.test.ts` | Web anchors (open ground, one side, corridor, diagonal trees, coffin and door), one check a turn through web, Escape Artist when better, breaking loose at DC 25, entangled Reflex, ranged and casting penalties (D-337). |
| `tests/house-rules.test.ts` | HR-GREASE, HR-WEB, HR-FIRE (web burns), HR-REST (spent uses stay until a rest), HR-ENTANGLE, HR-BLESS. |
| `tests/spell-rest.test.ts` | Spent uses carry to the next battle; a camp, a rest coin and the inn bring them back; Ilsabet's own Web scroll; bag scrolls stay used; the arena and the training fight are practice; save, old save and repair. |
| `tests/spell-book.test.ts` | `knownSpells`, `spellDamage`, `autoStars`, stars and swaps, `heroActs` with a ring, `ringPlace`, tabs, sorts, school filter, summary chip, "All spells" in the foe menu, `cleanPrefs`. |
| `tests/tap-plan.test.ts` | Magic Missile on a foe next to the caster, walk then keep the spell, Magic Missile when no weapon reaches. |
| `tests/character.test.ts` | Bards cast Grease from level 2; a Wis 11 cleric casts Bless and Cure Light Wounds; a Wis 10 cleric casts none. |
| `tests/class-magic.test.ts` | Cures (heal, cap at full, self, undead touch attack and Will half), Bless, Entangle (save, held, cost, duration, the try each round), `castSpells` splits for cleric, paladin and ranger, the AI heals, ally cures in `planTap` and the square menu, the bar text. |
| `tests/codex.test.ts` | Every spell has an Encyclopedia entry. |
| `tests/mummy.test.ts` | Magic Missile ignores the mummy's DR. |

Browser: `scripts/browser-spellbook.mjs` (390x844 phone: open the book from the hero menu, tabs, sort, filter, stars, pick, L step, stars saved). It runs in the CI job "smoke, opening, default squad and spellbook". `scripts/browser-pad-only.mjs` opens the spellbook by pad only (D-289).

```sh
npx vitest run tests/spell-book.test.ts tests/rules.test.ts
```

## Known gaps

- Seven battle spells. Divine casters know only the cure spells, Bless and Entangle. There is no spontaneous cure; clerics already put most slots into cures.
- Caster level is modeled only for divine spells (cure bonus, Entangle's duration). Grease lasts 3 rounds and Magic Missile fires 2 missiles for every arcane caster (caster level 3 values).
- A cure cannot bring back a hero who is down: a downed unit leaves the battle (HR-DOWN).
- Entangle grows on every passable square. The battle maps do not mark which squares have plants.
- Spell resistance and spell immunity are not modeled. Web stays until fire burns it (SRD: 10 minutes per level, longer than any battle). A flaming weapon cannot cut through it, and web gives soft cover (+4 against ranged attacks), not the SRD's cover and total cover.
- `spellDamage` never sets `immune: true`, so the "0 immune" row value never shows. The "vs target" damage is the printed damage.
- Spell Encyclopedia entries are `locked: 'on-unlock'`, but no code calls `unlock` with `spellEntryId`. They do not open when a hero casts.
- Ilsabet's comment in `src/data/roster.ts` says "Combat Casting not used". D-229 made Combat Casting work.
- The file comment at the top of `src/game/spellBook.ts` says "a short ring of starred spells on L and R, and a spellbook behind it". The hold to open it is gone (D-289).
- `BattleScene.writePanel` falls back to Grease text when no spell is current.

## Related

- [combat.md](combat.md), [feats.md](feats.md) (Combat Casting), [classes-and-party.md](classes-and-party.md), [ui-and-controls.md](ui-and-controls.md), [encyclopedia.md](encyclopedia.md), [saves.md](saves.md), [testing.md](testing.md), [README.md](README.md).
- Decisions: D-046, D-047, D-060, D-178, D-229, D-257, D-270, D-272, D-284, D-286, D-289, D-292, D-295, D-296, D-297, D-302, D-303.
