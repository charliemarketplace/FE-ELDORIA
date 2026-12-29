# Enemies

Enemies are the units on side `monsters` in a battle. Each one is a `UnitDef`: an SRD 3.5e stat block cut to what the
battle rules run. This system holds the stat blocks, the challenge rating (CR) of each creature, the Tutorial Arena
waves, the field battles of the story and how they scale with party size and difficulty, the special rules some
monsters carry (paralysis, despair, damage reduction, fire vulnerability, guarding a nest), the AI hooks and the enemy
figures. The battle rules themselves are in [combat.md](combat.md).

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/src/rules/units.ts](../proto-ts/src/rules/units.ts) | `UnitDef`, `Unit`, `Attack`, `Side`, `CreatureType`, `DamageType`, `makeUnit`, `drAgainst`, `drText`. |
| [../proto-ts/src/data/roster.ts](../proto-ts/src/data/roster.ts) | The story monsters: `GHOUL`, `FIRE_BEETLE`, `MUMMY`; the `monster(base, id, name, short)` helper; `SCENARIO_UNITS`, `MUMMY_UNITS`. Also the `HATERADES`. |
| [../proto-ts/src/data/bestiary.ts](../proto-ts/src/data/bestiary.ts) | 13 SRD creatures for the Tutorial Arena, CR 1/4 to 4: `KOBOLD`, `GOBLIN`, `SKELETON`, `HOBGOBLIN`, `ORC`, `WOLF`, `GNOLL`, `BUGBEAR`, `WORG`, `BLACK_BEAR`, `DIRE_WOLF`, `OGRE`, `OWLBEAR`. Type `MonsterBase` (D-290). |
| [../proto-ts/src/rpg/tutorialArena.ts](../proto-ts/src/rpg/tutorialArena.ts) | The Tutorial Arena: map, `ARENA_BESTIARY`, `crValue`, `ARENA_WAVE_PLAN`, `waveBudget`, `waveFoes`, `arenaSetup`, `startArenaWave`, `ArenaRun`, `arenaAftermath`, `waveLine`, the arena merchants. |
| [../proto-ts/src/ui/arenaView.ts](../proto-ts/src/ui/arenaView.ts) | `openArenaBreak`: the window between waves. |
| [../proto-ts/src/rpg/battles.ts](../proto-ts/src/rpg/battles.ts) | Field battles: `FIELD_BATTLES`, the ford foes, `foeCount`, `mummyHp`, `CRYPT_MUMMY`, `cryptMummy`, `foesFor`, `battleSetup`, `startFieldBattle`, `openFieldBattle`, `holdBattle`. |
| [../proto-ts/src/rpg/arenas.ts](../proto-ts/src/rpg/arenas.ts) | Story fights on their own maps: the market bet (`rivalCount`, `betRivals`, `duelSetup`, `judgeDuel`, `DuelBattle`, `startDuel`) and the owl roost (`OWL_ROOST`, `giantOwl`, `owlRoostSetup`, `startOwlRoost`). |
| [../proto-ts/src/data/arenas.ts](../proto-ts/src/data/arenas.ts) | The Market Square map (`MARKET_SQUARE`) and `theodogre(difficulty)`. |
| [../proto-ts/src/data/maps.ts](../proto-ts/src/data/maps.ts) | `GRAVEWATCH_FORD`, the map of the ford, the crypt and the training fight. |
| [../proto-ts/src/rules/ai.ts](../proto-ts/src/rules/ai.ts) | `takeAiTurn` and `autoBattle`: how the computer plays a unit. |
| [../proto-ts/src/rules/battle.ts](../proto-ts/src/rules/battle.ts) | Where the special monster rules run (paralysis, despair, fire vulnerability, DR, undead). |
| [../proto-ts/src/rpg/castSprites.ts](../proto-ts/src/rpg/castSprites.ts) | Enemy figures: `CAST_FIGURES`, `PIXEL_ARTS`, `unitFigure`. |
| [../proto-ts/src/data/codex/world.ts](../proto-ts/src/data/codex/world.ts) | `MONSTER_ENTRIES`: Encyclopedia pages for monsters. |
| [../proto-ts/src/rpg/codex.ts](../proto-ts/src/rpg/codex.ts) | `monsterEntryId(race)`: `monster.<slug of race>`. |
| [../proto-ts/src/world/types.ts](../proto-ts/src/world/types.ts) | `KNOWN.battles`: the battle ids a world map may start. |
| [../proto-ts/src/main.ts](../proto-ts/src/main.ts) | The flow: `startBattle`, `endBattle`, `openArena`, `fightArenaWave`, `endArenaWave`. |
| [../proto-ts/src/scenario.ts](../proto-ts/src/scenario.ts) | The prototype fights (`?fight=mummy`) with the SRD mummy. |

## How it works

### Stat blocks

A creature is a `UnitDef` with `side: 'monsters'`. Most fields copy the SRD stat block: `hp`, `ac`, `touchAc`,
`flatFootedAc`, `init`, `speedFt`, `fort`, `ref`, `will`, `feats`, `bab`, `dexMod`, `strMod`. `race` is the creature
name (for example `Kobold`), `label` is the text in the unit card (`Kobold, CR 1/4`). `attacks` lists the single
attacks. `fullAttack` lists the attacks of a full attack, when it differs (the ghoul's bite and two claws).

`size` and `reachFt` give the SRD space and reach (D-332, [combat.md](combat.md) "Size, space and reach"). Unset size
is Medium. The size modifiers are already in the printed AC and attack bonuses.

| Size | Space | Creatures |
| --- | --- | --- |
| Small | 1 square | kobold, goblin, dire rat, ice mephit, giant fire beetle |
| Medium | 1 square | the rest |
| Large, long (reach 5 ft.) | 2 x 2 squares | dire wolf, owlbear, giant owl |
| Large, tall (reach 10 ft.) | 2 x 2 squares | ogre |
| Huge, long (reach 10 ft.) | 3 x 3 squares | giant crocodile (D-335) |

`bestiary.ts` builds attacks with three private helpers: `atk` (melee), `thrown` and `shot` (projectile). Each one
parses the dice and crit text and sets the SRD damage type (`dmgType`).

`MonsterBase` is `Omit<UnitDef, 'id' | 'name' | 'short'>`. `monster(base, id, name, short)` in `roster.ts` adds the
three names and returns a `UnitDef`. Each unit in one battle needs its own `id`.

Rules that `bestiary.ts` leaves out (its header comment):

- No trip (wolves, worg, dire wolf) and no improved grab (owlbear).
- No light sensitivity, darkvision or scent.

### Special rules

| Field on `UnitDef` or `Attack` | Who has it | What the battle does |
| --- | --- | --- |
| `Attack.paralysis` `{ dc, duration, immuneRace }` | `GHOUL` (DC 12, 1d4+1 rounds, `immuneRace: 'Elf'`) | A hit that does damage forces a Fortitude save. A target whose `race` equals `immuneRace` is immune. No save when DR stops all the damage. |
| `despair` `{ dc, duration }` | `MUMMY` (DC 16, 1d4 rounds) | Each foe that has line of sight makes one Will save (`faceDespair` in `battle.ts`). A failure paralyzes it for the rolled rounds. Each unit faces each mummy once a battle. |
| `damageReduction`, `drBypass` | `MUMMY` (DR 5/-), `SKELETON` (DR 5/bludgeoning), the crypt mummy | `drAgainst` takes the DR off each hit, unless the attack's `dmgType` contains `drBypass`. |
| `vulnerableToFire` | `MUMMY`, the crypt mummy | Damage whose cause starts with `fire` is x1.5 (`hurt` in `battle.ts`). |
| `type: 'undead'` | `GHOUL`, `MUMMY`, `SKELETON` | No critical hits and no sneak attack against it. |
| `guardsWithin` | `MUMMY` (4), `giantOwl` (3) | AI hook: the unit stays and attacks only in reach while it has full HP and no foe is within that many squares. |
| `prefersRanged` | Wren and Ilsabet in `HATERADES`; custom wizards, sorcerers and rangers with a bow (`toUnitDef`) | AI hook: the unit shoots first and keeps out of melee. |
| `alchemistsFire`, `spells` | Haterades as foes | AI hook: the unit throws fire or casts before it fights. |
| `alignment` | Every bestiary and roster creature, the giant owl (D-299) | `isEvil` (the code ends in E) decides if a paladin's smite evil counts. The status line shows "Evil". |
| `hd` | `GHOUL` (2), `MUMMY` (8), `SKELETON` (1) | Hit Dice for turn undead: the most Hit Dice the check allows, the total the turning damage covers, and destruction at half the cleric level or less. Unset counts as 1. |
| `turnedRounds`, `turnedBy`, `cowering` | Any undead a cleric or paladin turns | The AI only runs from `turnedBy` (`flee`). It threatens nothing and makes no attacks (HR-TURN). |

#### Alignments (D-299)

From the SRD stat blocks. Evil (smite evil counts): kobold LE, goblin NE, skeleton NE, hobgoblin LE, orc CE, gnoll CE,
bugbear CE, worg NE, ogre CE, ghoul CE, mummy LE. Not evil: wolf N, black bear N, dire wolf N, owlbear N, giant fire
beetle N, giant owl NG. Theodogre and the Haterades as rivals have no alignment, so a smite against them does
nothing.

### Challenge rating and CR value

Each arena creature has its SRD CR (`ArenaCreature.cr`). `crText` writes it as the SRD does: `1/4`, `1/3`, `1/2`,
`1`, `2`.

`crValue` turns a CR into the budget the creature costs:

```ts
export const crValue = (cr: number): number => (cr >= 1 ? 2 ** ((cr - 1) / 2) : cr);
```

From CR 1 up, each +2 CR doubles the value (the SRD rule that two creatures of one CR make a fight two CRs higher).
Below CR 1 the value is the fraction itself: three CR 1/3 creatures cost the same as one CR 1 creature.

| CR | 1/4 | 1/3 | 1/2 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `crValue` | 0.25 | 0.33 | 0.5 | 1 | 1.41 | 2 | 2.83 | 4 |

### The Tutorial Arena

The Tutorial Arena (D-281) is an open 12 x 10 grass ring (`TUTORIAL_ARENA`) where the party fights waves to practice.
The player opens it from the Menu's Arena tile or the `arena_gate` object in Eldoria Market (object kind `arena`,
D-285). `arenaBlocked` refuses it during the opening, with no party, or with every hero down.

`ARENA_BESTIARY` has 17 creatures in CR order (D-290): kobold, giant fire beetle, goblin, skeleton, hobgoblin, orc,
ghoul, wolf, gnoll, bugbear, worg, black bear, giant owl, dire wolf, ogre, owlbear, mummy. Each entry is an
`ArenaCreature` with `id`, `name`, `plural`, `short` (the token tag), `cr` and `def(partySize, difficulty)`. The
private helper `plain` makes an entry that ignores party size and difficulty. The giant owl uses `giantOwl` with
`guardsWithin` removed, so she attacks at once. The mummy uses `cryptMummy`, so its HP scales as in the crypt.

Each wave has a `WavePlan` from `ARENA_WAVE_PLAN` (budget for four heroes on Normal, CR range of the lead creature,
top CR):

| Wave | Budget | Lead CR | Top CR |
| --- | --- | --- | --- |
| 1 | 2/3 | 1/4 to 1/3 | 1/3 |
| 2 | 1 | 1/4 to 1/2 | 1/2 |
| 3 | 2 | 1/2 to 1 | 1 |
| 4 | 8/3 | 1 | 1 |
| 5 | 2 | 2 to 3 | 3 |
| 6 | 2 x sqrt(2) | 3 to 4 | 4 |
| 7 | 4 | 5 | 5 |
| 8 and up | 4 + (wave - 7) | 4 to 5 | 5 |

`waveBudget` scales the plan: x party size / 4 (size clamped to 1 to 7), x0.6 on Story, x1.4 on Hard.

`waveFoes(wave, partySize, difficulty, runSeed)` picks the creature ids with a seeded `Rng`. The seed is the run seed
XOR the wave number times `0x9e3779b1`, so the same run, wave, size and difficulty always give the same creatures.

1. Pick a lead creature with a CR in the lead range that fits the budget. When none fits, take the strongest that
   fits up to the top CR, else the weakest creature in the bestiary.
2. Pick one more kind (it can be the lead's kind) up to the top CR, strong enough to spend the budget in the squares
   left.
3. Add that kind, then more of the lead, while the budget allows.

A wave has 1 to 8 creatures (one for each square in `ARENA_FOE_SQUARES`) and at most two kinds. `arenaSetup` puts
the standing heroes on `ARENA_HERO_SQUARES` and gives each creature the id `arena_<id><n>` and the tag `<short><n>`.

`openArenaBreak` shows the next wave (`waveLine`), party HP, gold, the arena merchants and the buttons Fight, Party,
Log and Leave. `arenaAftermath` after each wave:

- Win: every hero gets `ARENA_XP_PER_WAVE` = 100 XP, fallen heroes too. The run moves to the next wave.
- Loss: no XP. The run ends. XP already won stays.
- Both: HP carries over with at least 1 HP, used items leave the bag, the camp mark is cleared. No gold and no story
  effects.

The run (`ArenaRun`) lives only in memory in `main.ts`. It is not saved ([saves.md](saves.md)).

### Field battles in the story

`FIELD_BATTLES` in `battles.ts` lists every field battle by id:

| Id | Title | XP each | Gold | Map | Foes | Started by |
| --- | --- | --- | --- | --- | --- | --- |
| `gravewatch_ford` | Gravewatch Ford | 1800 | 300 | `GRAVEWATCH_FORD` | Ghouls and fire beetles, scaled by `foeCount`. | Triggers `ford_w` and `ford_e` in `world/maps/gravewatch_approach.yaml`. |
| `market_duel` | Market Square fight | 1200 | 0 | `MARKET_SQUARE` | Theodogre and some Haterades. | The story map `market_duel` (`story/maps/market-duel.yaml`). |
| `gravewatch_crypt` | Gravewatch Crypt | 1500 | 400 | `GRAVEWATCH_FORD` | One crypt mummy. | The crypt door choice in `story/choices.yaml` (`battle: gravewatch_crypt`). |
| `owl_roost` | Owl Roost | 1000 | 0 | `OWL_ROOST` | The giant owl hen. | `world/dialogue/owl_nest.yaml` and the ledge trigger in `world/maps/owl_roost.yaml`. |
| `training` | Training at the ford | 0 | 0 | `GRAVEWATCH_FORD` | The three fire beetles of the ford. | The new-game opening ([classes-and-party.md](classes-and-party.md)). |

Hidden groups (D-347, [combat.md](combat.md#hidden-groups-d-347)): two goblins sleep behind a door on each fortress
map (one on Story), in the yard's outer cells (`YARD_POD_SQUARES`) and the keep's store room (`KEEP_POD_SQUARES`).
`podOf` in `src/rpg/fortress.ts` builds them. Through the supply door they hold their ground once awake, like the rest
of the yard.

`battleSetup(battleId, party, difficulty)` builds the unit list. The duel and the owl roost have their own setup.
`startFieldBattle` builds the `Battle` on the right map. `openFieldBattle(session, battleId)` fires the story map's
`battle_start` triggers first and draws the battle seed from the session.

#### Gravewatch Ford and foe scaling

The ford has eight foes in a fixed order of threat: ghoul, beetle, ghoul, beetle, ghoul, beetle, ghoul, ghoul.
`foeCount` takes the first N (D-012):

- base = round(8 x party size / 7)
- Story: round(base x 0.6). Hard: base + 2.
- Always 1 to 8.

#### The crypt mummy

The crypt mummy is newly woken and weaker than the SRD mummy (house rule HR-MUMMY, D-262). `cryptMummy(partySize,
difficulty)` starts from `MUMMY` and sets:

| Difficulty | AC | DR | Slam bonus damage | HP (`mummyHp`) |
| --- | --- | --- | --- | --- |
| Story | 16 | 2/- | +4 | 55 x (size / 7)^2 x 0.6, at least 12 |
| Normal | 17 | 3/- | +6 | 55 x (size / 7)^2 x 1.2 (22 for four heroes) |
| Hard | 20 | 5/- | +10 | 55 x size / 7 (31 for four heroes) |

The values are in `CRYPT_MUMMY`. The prototype fight (`?fight=mummy` in `src/scenario.ts`) keeps the SRD `MUMMY`.

#### The market bet with Theodogre

The Market Square fight is a team bet (D-283). Theodogre bets 100 gp. The party may raise it to 150 gp or fight for
pride. The story map `market_duel` pays or takes the bet, so `FIELD_BATTLES.market_duel.gold` is 0.

- Every standing hero fights Theodogre (`theodogre(difficulty)`: 15, 20 or 27 HP, greataxe +4, +6 or +7, AC 15 or 16).
- `rivalCount`: Haterades join him. Heroes - 2 on Normal, heroes - 3 on Story, heroes - 1 on Hard, at least 1.
- `betRivals` takes them in `RIVAL_ORDER` (Tamsin, Gorza, Brannoc, Wren, Pell, Brother Durgan, Ilsabet), with ids
  `rival_<id>`. A party in `haterades` mode meets the Haterades who are not in it.
- Nobody dies: 0 HP means the fighter yields. After `DUEL_ROUNDS` = 8 rounds, `judgeDuel` gives the win to the side
  with the larger share of HP left. A tie goes to Theodogre.

#### The giant owl

`giantOwl(difficulty)` is the SRD giant owl (CR 3), cut to one square with her fly speed (70 ft) used on the ground.
HP 18, 26 or 34. Attacks -2 on Story, +1 on Hard. She has `guardsWithin: 3`: she stays on her nest
(`OWL_NEST_SQUARE`) until a hero comes within 3 squares or she is hurt.

#### Road bandits (D-345)

Three bands wait by the roads: on the North Road after Gravewatch Ford, at Gravewatch Approach from rank D, and on
the Old Fortress road from rank C (`src/rpg/bandits.ts`). The stat blocks are SRD humans with NPC class levels
(`src/data/bandits.ts`): cutthroat and archer (Warrior 1, CR 1/2), thug (Warrior 2, CR 1), hedge witch (Adept 2, CR 1,
Bless and Cure Light Wounds), leader (Warrior 3, CR 2). The archer has `prefersRanged`, so it keeps its distance and
shoots. `BANDS` lists each band most important first with its size for four heroes (6, 10, 12: EL 5.3, 6.8, 7.3);
`banditCount` scales it like the fortress (Story -40 percent, Hard +2). Every bandit fight is on `ROAD_AMBUSH`, with
the band spread over the east half (`AMBUSH_SQUARES`). Measured with both sides on the AI (40 seeds, suggested party at
levels 4, 5 and 6): 40 of 40 won on Story, Normal and Hard, 3 to 6 rounds on Normal.

#### Roaming foe groups (D-355)

Fourteen groups stand on the seven new field maps, two on each (`WILD` in `src/rpg/wild.ts`): gnolls and kobolds at
Reedwater Crossing, dire rats and a giant crocodile in Mirefen Marsh, skeletons and ghouls in the Sealed Ruin, kobolds
and fire beetles in the Old Copper Mine, hobgoblins and orcs at the Hill-Fort Approach, wolves and worgs in Bandit
Woods, skeletons and a black bear in the Empty Hamlet. Sizes are for four heroes (EL 2 to 4) and scale like the bandits
(Story -40 percent, Hard +1; a huge creature always comes alone). Every group fights on `ROAD_AMBUSH`. Kobolds, gnolls
and orcs carry a few coins (`src/rpg/purses.ts`). Measured with both sides on the AI (12 seeds, suggested party at
level 4 for the rank E maps and 5 for the rank D maps): 12 of 12 won on Normal for every group, and on Hard for all but
the worgs (11 of 12). `tests/wild.balance.test.ts` keeps it at 11 of 12 on Normal and 10 of 12 on Hard.

### Enemy AI

Every unit on side `monsters` is played by `takeAiTurn` in `ai.ts`. In order:

1. A down or paralyzed unit ends its turn. A turned undead runs from the one who turned it and ends its turn (D-298).
2. A unit held by Entangle's plants attacks a foe in reach, else tries to break free.
3. A prone unit stands up.
4. A unit for which `holdsGround` is true (see `guardsWithin`) only attacks in reach.
5. Else it casts a spell (`spells`), else throws alchemist's fire (`alchemistsFire`) at a foe that is vulnerable to
   fire or has DR, else fights: it shoots when it has `prefersRanged` or no melee attack, else it moves to the best
   square and attacks, with a full attack when that helps.

To give a new monster a new behaviour, add an optional field to `UnitDef` and a branch in `takeAiTurn` or `fight`.
`autoBattle(b, maxRounds)` lets the AI play both sides. The tests and balance runs use it.

### Enemy figures and the Encyclopedia

`BattleScene` draws each unit with the figure from `unitFigure(u)` in `castSprites.ts`. The lookup order is
`art` (the Haterades), then `id` (`theodogre`), then `race`, then the fallback figure `npc-foe`.

- Creatures are fixed pixel pictures in `PIXEL_ARTS` (for example `ghoul`, `mummy`, `fire-beetle`, `giant-owl`,
  `skeleton`, `wolf`, `owlbear`).
- Humanoids are built from parts in `CAST_FIGURES` (for example `kobold`, `goblin`, `orc`, `bugbear`, `ogre`).
- The private `BY_RACE` record maps a race name to a figure id.
- A PNG in `public/sprites/` with the same id replaces the code figure ([art-pipeline.md](art-pipeline.md)).

When a battle starts, `main.ts` unlocks the Encyclopedia entry `monsterEntryId(u.race)` for each foe. The entries are
in `MONSTER_ENTRIES` in `src/data/codex/world.ts` ([encyclopedia.md](encyclopedia.md)).

## Data shape

`UnitDef` in `src/rules/units.ts` (comments shortened):

```ts
export interface UnitDef {
  supports?: Record<string, number>;
  id: string;
  name: string;
  short: string;
  side: Side;                 // 'haterades' | 'monsters'
  type: CreatureType;         // 'humanoid' | 'undead' | 'vermin' | 'animal' | 'magicalBeast' | 'giant'
  race: string;
  label: string;
  hp: number;
  ac: number;
  touchAc: number;
  flatFootedAc: number;
  dexMod: number;
  strMod: number;
  init: number;
  speedFt: number;
  fort: number;
  ref: number;
  will: number;
  feats: string[];
  bab?: number;
  sneakAttack?: DiceExpr;
  damageReduction?: number;
  drBypass?: DamageType;      // 'bludgeoning' | 'piercing' | 'slashing'
  alignment?: string;         // SRD alignment code, 'LE', 'N' (D-299)
  hd?: number;                // Hit Dice, for turn undead (D-298)
  vulnerableToFire?: boolean;
  despair?: { dc: number; duration: DiceExpr };
  attacks: Attack[];
  fullAttack?: Attack[];
  concentration?: number;
  spells?: SpellKnown[];
  alchemistsFire?: number;
  art?: string;
  prefersRanged?: boolean;
  guardsWithin?: number;
  maxHp?: number;
  rage?: RageAbility;         // barbarian (D-297)
  smite?: SmiteAbility;       // paladin (D-298)
  turnUndead?: TurnAbility;   // cleric or paladin (D-298)
  layOnHands?: LayOnHandsAbility; // paladin 2+ (D-322)
  music?: MusicAbility;       // bard (D-323)
  favoredEnemies?: { kind: FavoredKind; bonus: number }[]; // ranger (D-324)
}
```

Example: `KOBOLD` in `src/data/bestiary.ts`.

```ts
/** SRD Kobold, 1st-level warrior (monsters/kobold.htm). Small humanoid, CR 1/4. */
export const KOBOLD: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Kobold', label: 'Kobold, CR 1/4', alignment: 'LE',
  hp: 4, ac: 15, touchAc: 12, flatFootedAc: 14, dexMod: 1, strMod: -1, init: 1, speedFt: 30,
  fort: 2, ref: 1, will: -1, feats: ['Alertness'], bab: 1,
  attacks: [atk('Spear', 1, '1d6', -1, 'x3', 'piercing', { twoHanded: true }), shot('Sling', 3, '1d3', -1, 'x2', 50, 'bludgeoning')],
};
```

## How to add a new enemy

1. In `src/data/bestiary.ts`, add a `MonsterBase` constant. Copy the numbers from the SRD stat block. Use `atk`,
   `thrown` and `shot` for the attacks and give each attack its SRD damage type. Write a doc comment with the SRD
   page and the CR. Give it the SRD `alignment`, and `hd` when it is undead.
2. Use only rules the battle runs. For a new special rule, add an optional field to `UnitDef` in
   `src/rules/units.ts` and its rule in `src/rules/battle.ts` or `src/rules/ai.ts` ([combat.md](combat.md)).
3. Give it a figure in `src/rpg/castSprites.ts`: a `PixelArt` in `PIXEL_ARTS` (a creature) or a `SpriteDef` in
   `CAST_FIGURES` (a humanoid). Add the race name and figure id to `BY_RACE`.
4. Add an Encyclopedia entry to `MONSTER_ENTRIES` in `src/data/codex/world.ts` with the id `monster.<slug of race>`
   (`monsterEntryId`).
5. Run `npm run typecheck` and `npx vitest run` in `proto-ts/`.

## How to add it to the Arena

1. In `src/rpg/tutorialArena.ts`, import the constant and add a `plain(id, BASE, name, plural, short, cr)` entry to
   `ARENA_BESTIARY`. Keep the list in CR order. For HP that scales with the party, write a `def` function instead,
   as the mummy entry does.
2. Check that the CR fits a wave: a creature only comes when its CR is at or below the wave's top CR
   (`ARENA_WAVE_PLAN`).
3. In `tests/tutorial-arena.test.ts`, change the creature count (17) and the expected CR order.
4. Run `npx vitest run tests/tutorial-arena.test.ts`. The test checks that each creature has a short tag, an
   Encyclopedia entry and a figure that is not `npc-foe`.
5. Run `npm run test:balance` in `proto-ts/`.

## How to put it in a story battle

To add it to an existing battle, change `foesFor` (the ford and the crypt), `owlRoostSetup` or `betRivals`. Keep the
scaling by party size and difficulty. Update `tests/battles.test.ts` and the balance test of that battle.

To make a new field battle:

1. Add a `FieldBattle` row to `FIELD_BATTLES` in `src/rpg/battles.ts`: `id`, `title`, `xpEach`, `gold`. Add
   `storyMap`, `zones`, `foeGroups`, `foundWhere`, `lostLines` or `winHeadline` when you need them.
2. Build the foes. For a fight on `GRAVEWATCH_FORD`, add a branch for the id in `foesFor`. For a fight on a new map,
   write a setup function and a start function like `owlRoostSetup` and `startOwlRoost` in `src/rpg/arenas.ts`, and
   add a branch for the id in `battleSetup` and `startFieldBattle`.
3. Start the battle from the story or the world:
   - A world map trigger or a world dialogue effect `battle: <id>`: add the id to `KNOWN.battles` in
     `src/world/types.ts`, or the world checker rejects it.
   - A story effect `battle: <id>` (a choice or a cutscene): the id must be a story map id in `story/maps/`. Set
     `storyMap` in the `FieldBattle` row to that id, so its triggers fire ([story.md](story.md)): `battle_start`,
     `round_start`, `foe_defeated` (a foe's unit id, or a group in `foeGroups`), `unit_enters_zone` (a zone in
     `zones`), `battle_won` and `battle_lost`.
4. Add result lines in `battleResultLines` when the default lines do not fit.
5. Add a test that the battle builds and scales (as in `tests/battles.test.ts`), and a seeded balance test
   (`tests/*.balance.test.ts`).
6. Run `npm run story:check`, `npx vitest run` and `npm run test:balance` in `proto-ts/`.

## Tests

Run from `proto-ts/`: `npx vitest run` for the unit tests, `npm run test:balance` for the seeded win-rate tests
(`BALANCE=1`).

| Test file | What it checks |
| --- | --- |
| `tests/tutorial-arena.test.ts` | The arena map, the 17 creatures (CR order, Encyclopedia entry, figure), `crValue`, seeded waves, budgets, wave sizes and kinds, setup, a full wave, aftermath, the arena merchants. |
| `tests/battles.test.ts` | Foe scaling, unit placement, downed heroes stay out, an unknown battle id is refused. |
| `tests/mummy.test.ts` | The SRD mummy: DR 5/-, force damage through DR, fire vulnerability, despair and line of sight, holding its ground, the AI fire throw. |
| `tests/house-rules.test.ts` | House rules, the crypt mummy (`cryptMummy`, `mummyHp`) by difficulty among them. |
| `tests/owl-egg.test.ts` | The owl egg quest, `giantOwl` by difficulty and `owlRoostSetup`. |
| `tests/duel.test.ts` | The Market Square map, `duelSetup` (Theodogre and the Haterades, rival order), `theodogre` by difficulty, the duel terms, a seeded replay. |
| `tests/codex.test.ts` | Every roster monster has an Encyclopedia entry. |
| `tests/class-magic.test.ts` | Alignments (goblin, bugbear, skeleton, ghoul, mummy evil; owlbear not), turn undead against ghouls and the mummy, the turned undead's flight. |
| `tests/battles.balance.test.ts`, `tests/mummy.balance.test.ts`, `tests/owl-egg.balance.test.ts`, `tests/duel.balance.test.ts`, `tests/golden.balance.test.ts` | Win rates over many seeds with `autoBattle`. |

Browser scripts that run in CI (`.github/workflows/proto-ts.yml`): `scripts/browser-arena.mjs` (the arena gate,
waves, break window, merchants), `scripts/browser-smoke.mjs` (the ford), `scripts/browser-duel-reload.mjs` and
`scripts/browser-bet-loss.mjs` (the market bet), `scripts/browser-owl-camp.mjs` (the owl roost). See
[testing.md](testing.md).

## Known gaps

- No trip, grapple, flight, darkvision, scent or light sensitivity.
- Turn resistance and evil clerics who rebuke undead are not modeled. No monster casts the new divine spells.
- `giantOwl` has `type: 'vermin'`, though the SRD owl is a magical beast and `CreatureType` has `magicalBeast`. The
  rules only treat `undead` in a special way, so this has no effect in battle now.
- Arena entries made with `plain` do not scale with party size or difficulty. Only the wave budget scales.
- The arena run is not saved. A reload during a run goes back to the field with the XP already won.
- The XP of each field battle is set by hand, not from the SRD encounter table.
- The doc comment on `FieldBattle.xpEach` says "XP given to each hero who stands at the end". The code gives it to
  every hero, fallen heroes too (D-180).
- No bestiary or roster monster has `prefersRanged`. Kobolds and goblins with slings and javelins walk into melee.
- Field battles other than the ford, the crypt and the training use special setup code. A new map needs new code.

## Related

- [combat.md](combat.md), [classes-and-party.md](classes-and-party.md), [battle-maps.md](battle-maps.md),
  [story.md](story.md), [field-map.md](field-map.md), [encyclopedia.md](encyclopedia.md),
  [art-pipeline.md](art-pipeline.md), [saves.md](saves.md), [testing.md](testing.md).
- Decisions: D-007, D-012, D-180, D-262 (HR-MUMMY), D-281, D-283, D-285, D-290, D-298, D-299.
