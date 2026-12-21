# Encyclopedia

The Encyclopedia is the in-game reference. It explains the d20 rules, the house rules, actions, conditions, terrain,
spells, items, classes, races, monsters, people, places and controls in plain words. Rules and controls are always open.
Monsters, people, places, spells and items stay locked ("???") until the player meets them. Rule pages can show a
fight clip: a small looping map that replays a short scene through the real battle engine. In code and data the
Encyclopedia is called the codex. All paths below are relative to `proto-ts/`.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/src/rpg/codex.ts](../proto-ts/src/rpg/codex.ts) | `CodexEntry`, `CodexCategory`, `CATEGORIES` (tab order), `allEntries`, `entry`, `isOpen`, `visible`, `search`, `linkify`, and the id helpers `classEntryId`, `raceEntryId`, `houseRuleEntryId`, `spellEntryId`, `monsterEntryId`, `npcEntryId`, `placeEntryId`, `terrainEntryId`. |
| [../proto-ts/src/data/codex/index.ts](../proto-ts/src/data/codex/index.ts) | `ENTRIES`: every entry, in list order. |
| [../proto-ts/src/data/codex/rules.ts](../proto-ts/src/data/codex/rules.ts) | `RULES`: core d20 combat rules (`rule.*`). |
| [../proto-ts/src/data/codex/houseRules.ts](../proto-ts/src/data/codex/houseRules.ts) | `HOUSE_RULE_ENTRIES`, made from `HOUSE_RULES` in `src/rules/houseRules.ts` plus an `EXTRA` record per rule id (`house.*`). |
| [../proto-ts/src/data/codex/actions.ts](../proto-ts/src/data/codex/actions.ts) | `ACTIONS` (`action.*`) and `CONDITIONS` (`condition.*`). |
| [../proto-ts/src/data/codex/terrain.ts](../proto-ts/src/data/codex/terrain.ts) | `TERRAIN_ENTRIES` (`terrain.*`). |
| [../proto-ts/src/data/codex/magic.ts](../proto-ts/src/data/codex/magic.ts) | `SPELL_ENTRIES` (`spell.*`) and `ITEM_ENTRIES` (`item.*`). |
| [../proto-ts/src/data/codex/heroes.ts](../proto-ts/src/data/codex/heroes.ts) | `CLASS_ENTRIES` (`class.*`) and `RACE_ENTRIES` (`race.*`). |
| [../proto-ts/src/data/codex/world.ts](../proto-ts/src/data/codex/world.ts) | `MONSTER_ENTRIES`, `PEOPLE_ENTRIES`, `PLACE_ENTRIES` (`monster.*`, `person.*`, `place.*`). |
| [../proto-ts/src/data/codex/controls.ts](../proto-ts/src/data/codex/controls.ts) | `CONTROL_ENTRIES` (`control.*`). |
| [../proto-ts/src/ui/codexView.ts](../proto-ts/src/ui/codexView.ts) | `openCodex(host, session, startId?)`: the Encyclopedia window. |
| [../proto-ts/src/rpg/codexClips.ts](../proto-ts/src/rpg/codexClips.ts) | The fight clip engine: `ClipSpec`, `ClipNote`, `ClipStep`, `ClipRun`, `Beat`, `Mark`, `Tag`, `clipSetup`, `playClip`, `situational`, `threatSquares`, `reachSquares`, `at`, `posKey`. |
| [../proto-ts/src/data/codex/clips.ts](../proto-ts/src/data/codex/clips.ts) | `CLIPS` (30 clips) and `clipFor(entryId)`. |
| [../proto-ts/src/ui/codexClip.ts](../proto-ts/src/ui/codexClip.ts) | `clipPlayer(spec, title)`: draws and plays a clip as SVG. |
| [../proto-ts/scripts/clip-seeds.ts](../proto-ts/scripts/clip-seeds.ts) | Finds a working seed for each clip that fails, and can write it into `clips.ts`. |
| [../proto-ts/tests/codex.test.ts](../proto-ts/tests/codex.test.ts) | Entry data, coverage, search, locks and `linkify`. |
| [../proto-ts/tests/codex-clips.test.ts](../proto-ts/tests/codex-clips.test.ts) | Each clip still shows what its caption says. |

## How it works

### Entries and ids

Every entry is a `CodexEntry` in a TypeScript array. Ids are `<kind>.<slug>` (D-030). Each data file has a small
builder (`rule`, `action`, `condition`, `terrain`, `spell`, `item`, `cls`, `race`, `monster`, `person`, `place`,
`control`) that sets `category` and `locked` for its kind. `body` is a list of short paragraphs (D-031).

| Category | Id prefix | Lock |
| --- | --- | --- |
| `rules` | `rule.`, `house.` | `always-open` |
| `actions`, `conditions`, `terrain` | `action.`, `condition.`, `terrain.` | `always-open` |
| `classes`, `races` | `class.`, `race.` | `always-open` (D-035) |
| `controls` | `control.` | `always-open` |
| `spells`, `items` | `spell.`, `item.` | `on-unlock` |
| `monsters`, `people`, `places` | `monster.`, `person.`, `place.` | `on-unlock` |

Class magic (D-304) has entries for each new spell (`spell.cure-light-wounds`, `spell.cure-moderate-wounds`,
`spell.bless`, `spell.entangle`), each class ability (`action.rage`, `action.smite-evil`, `action.turn-undead`), two
conditions (`condition.fatigued`, `condition.turned`) and four house rules (`house.entangle`, `house.bless`,
`house.rage`, `house.turn`). The barbarian, cleric, paladin and ranger class entries say what each class does in
battle now. Lay on hands, bardic music and favored enemy (D-322 to D-324) add `action.lay-on-hands`,
`action.inspire-courage`, `rule.favored-enemy` and three house rules (`house.lay`, `house.music`, `house.favored`); the
bard, paladin and ranger entries link to them. D-338 replaced `spell.web` and `house.web` with `spell.acid-arrow`
and added `spell.fireball`, `spell.lightning-bolt`, `spell.searing-light` and `spell.cure-serious-wounds`. D-339 added
one entry for each reserve feat (`spell.fiery-burst`, `spell.acidic-splatter`, `spell.storm-bolt`,
`spell.touch-of-healing`). The `acid-arrow` fight clip took the place of the `web` clip.

House rule entries come from `HOUSE_RULES`, so the rule text in the Encyclopedia and in the rules code is the same
text (D-032). The entry adds "What the SRD does:" from the rule's `srd` field. A house rule without an `EXTRA` record
gets the first sentence as its summary and its title as its keyword.

The id helpers turn a game id into an entry id. `npcEntryId` maps three talk spots to places: `forge_cellar` to
`place.theodogre-forge`, `crypt_door` to `place.gravewatch-crypt`, `owl_nest` to `place.owl-roost` (D-184). Other ids
become `person.<slug>`. `placeEntryId` maps `shopping_district`, `eldoria_market` and `market_duel` to `place.market`,
and `gravewatch_approach` to `place.gravewatch-ford` (D-188).

### Unlocks

`GameState.codex` is the list of unlocked ids. It is saved with the game. `Session.unlock(...ids)` adds new ids in one
`Session.update`, so an open Encyclopedia redraws.

| When | Code | Unlocks |
| --- | --- | --- |
| A game starts or loads | `begin` in `src/main.ts` | `placeEntryId(state.world.map)` |
| The party walks to another field map | `src/main.ts` | `placeEntryId(map)` |
| The player talks to an NPC or a talk spot | `talk` in `src/main.ts` | `npcEntryId(npcId)` |
| A dialogue box opens | `openDialogue` in `src/ui/dialogueView.ts` | The NPC's `codex` id from `world/npcs.yaml` |
| A field battle starts | `startBattle` in `src/main.ts` | `person.theodogre` for `market_duel`, else `monsterEntryId(race)` for every foe |
| An arena wave starts | `src/main.ts` | `monsterEntryId(race)` for every foe |

### Where the window opens

- Menu > Encyclopedia (`openCodex(host, s)`).
- The title screen button "Encyclopedia". It uses `scratchSession()`, so only always-open entries show.
- "Learn more" on a tutorial hint (`learnMore` in `src/ui/tutorialView.ts`). It opens at the hint's entry, and only
  when that entry is open.
- "About this place" on the world map (`openWorldMap` in `src/ui/mapView.ts`), when the place entry is open.

`openCodex` fires the tutorial event `codex:opened` itself (D-041).

### The window

1. Tabs: All, then `CATEGORIES` in order. Locked entries show as a disabled "???" row with "not met yet".
2. The search box calls `search(query, unlocked)`. It ranks title exact, title starts with, exact keyword, title
   contains, keyword contains, then summary or body (D-033). Ties sort by title. Enter opens the first result.
3. An entry page shows Back, the title, a "House rule" tag when `houseRule` is set, the summary, the fight clip from
   `clipFor(e.id)`, the body, "SRD: ..." when `srd` is set, and "See also" buttons (locked targets show "???").
4. Each body paragraph goes through `linkify` with the unlocked ids, the page's own id excluded, and one shared
   `linked` set, so each entry links once per page. A link opens that entry.

`linkify` matches entry titles and keywords of 3 or more letters, whole words only, with a plural `s` or `es` or a
plural first word ("attacks of opportunity"). A title beats another entry's keyword with the same words. The longest
match wins (D-034).

### Fight clips

A clip is a `ClipSpec` in `CLIPS`. `clipFor(entryId)` returns the first clip that lists the entry.

1. `playClip(spec)` builds a `GridMap` from `rows`, and a `Battle` from `clipSetup(spec)` and `seed`. `clipSetup`
   gives each unit an initiative 40 above the next, so the units act in list order.
2. `prep` runs once, for a state a fresh battle cannot set (for example a prone hero).
3. The `intro` note becomes the first beat. Then each `script` step runs in order. A `ClipNote` becomes a caption beat.
   A `Command` (the same type the battle UI sends, from `src/rules/battle.ts`) runs through `Battle.exec`. A step
   that the rules refuse throws, so a broken script fails the test.
4. Battle events become beats: steps, attacks, damage, status lines, spells and terrain changes. Log lines that match
   `ROLL_LINE` (saves, Concentration, Strength checks, provoking, doors) become roll beats. `annotate` can rewrite any
   beat.
5. The `outro` text is the last beat. `ClipRun` returns the beats, the battle, every `AttackResult` and every event.
6. `shows(run)` says what the clip must show, for example an attack of opportunity that is not a natural 1 or a
   threat. The seed decides every die, so the same seed always plays the same clip.

`clipPlayer` draws the beats as SVG: terrain squares, unit sprites, marks (threat, path, area, good, num, line) and
tags. It starts at once and loops. Pause, Next and a click on the map control it. "All steps" lists every caption.
With reduced motion (the `reduced-motion` body class or the system setting) each beat lasts 1.3 times longer and
nothing slides.

## Data shape

### Entry

```ts
interface CodexEntry {
  id: string;                 // <kind>.<slug>
  category: CodexCategory;
  title: string;
  summary: string;            // one line
  body: string[];             // one string per paragraph
  keywords: string[];         // search words and link words; plurals match for free
  see?: string[];             // entry ids for "See also"
  srd?: string;               // SRD section name
  houseRule?: string;         // HR-... id, house rule entries only
  locked: 'always-open' | 'on-unlock';
}
```

Example: `rule.flanking` in `src/data/codex/rules.ts` (body cut to its first paragraph).

```ts
  rule({
    id: 'rule.flanking',
    title: 'Flanking',
    summary: 'Two allies on opposite sides of a foe each get +2 on melee attacks against it.',
    body: [
      'When you make a melee attack and an ally threatens the same foe from the opposite side, you flank it. You get +2 on the attack roll.',
      // ...
    ],
    // keywords, see and srd follow
  }),
```

### Fight clip

```ts
interface ClipSpec {
  id: string;
  entries: string[];                 // entry pages that show this clip
  rows: string[];                    // map rows in the LEGEND of src/rules/terrain.ts, 5 to 8 squares wide
  units: Array<{ def: UnitDef; at: Pos }>;   // in turn order
  seed: number;
  prep?: (b: Battle) => void;
  intro: ClipNote;                   // { note, marks?, tags? }
  script: ClipStep[];                // Command | ClipNote
  outro: string;
  annotate?: (beat: Beat, e: BattleEvent | null, b: Battle) => void;
  shows: (run: ClipRun) => boolean;
}
```

Example: the `aoo` clip in `src/data/codex/clips.ts`.

```ts
  {
    id: 'aoo',
    entries: ['rule.aoo', 'rule.threatened'],
    rows: field(7, 4),
    units: [{ def: ghoul(), at: at(2, 1) }, { def: hero('brannoc'), at: at(2, 2) }],
    seed: 2,
    intro: { note: 'The ghoul threatens every square next to it (red).', marks: threat },
    script: [
      END,
      { note: 'Brannoc walks away. Leaving a red square provokes.', marks: threat },
      { t: 'move', to: at(6, 2) },
    ],
    outro: 'Leaving a threatened square gives each foe there one attack of opportunity. A 5-foot step or a withdraw does not.',
    shows: (r) => r.attacks.some((a) => a.aoo && a.attacker === 'ghoul' && plain(a)),
  },
```

The ghoul acts first and ends its turn (`END`). Brannoc then walks away and provokes. The helpers at the top of
`clips.ts` are `hero(id)` (a Haterades hero from `HATERADES`), `rival(id)` (the same hero on the monster side),
`ghoul()`, `beetle()`, `mummy()`, `END`, `field(w, h)` (open ground), `threat` (red threat marks for the heroes'
foes) and `plain(a)` (the d20 was 2 to 18).

## How to add a new entry

1. Pick the data file for the category (see Files). Add the entry with that file's builder, in the place where it
   should show in the list.
2. Use a new id in the form `<kind>.<slug>`. For a game thing, use the id helper's result (for example
   `monsterEntryId('Giant Owl')` is `monster.giant-owl`).
3. Write `title`, a one-line `summary`, short `body` paragraphs in plain words, and `keywords` (the words a player
   types or battle text uses). Add `see` ids and `srd` when they apply.
4. For an `on-unlock` entry, make sure the game unlocks it. A monster unlocks by race when a fight starts. A person
   needs a `codex:` id on its NPC in `world/npcs.yaml`. A place needs a field map id that `placeEntryId` maps to it.
   For anything else, call `session.unlock(id)` where the player meets it.
5. For a new house rule, add the rule to `HOUSE_RULES` in `src/rules/houseRules.ts` and an `EXTRA` record in
   `src/data/codex/houseRules.ts`. Do not write a separate entry.
6. If the entry must always exist, add its id to the `needed` list in `tests/codex.test.ts`.
7. Run `npx vitest run tests/codex.test.ts`.

## How to add a fight clip

1. Add a `ClipSpec` to `CLIPS` in `src/data/codex/clips.ts`. Give it a new `id` and the entry ids it shows on. An entry
   can have only one clip.
2. Draw a small map in `rows` with the `LEGEND` characters (`field(w, h)` gives open ground). List `units` in turn
   order.
3. Write the `intro` note, the `script` (commands and notes) and the `outro`. Put `END` where a unit's turn ends.
4. Write `shows` as a test of the event the clip is about, read from `run.attacks`, `run.events` or `run.beats`. Make
   it strict, so a different roll cannot pass it.
5. Set `seed: 1`, then run `npx vite-node scripts/clip-seeds.ts write` to find and write a seed that passes `shows`.
6. Run `npx vitest run tests/codex-clips.test.ts`.
7. Open the entry in the game (`npm run dev`, Menu > Encyclopedia) and watch the clip on a phone-sized window.

## How to fix a clip after a rule change

A rule change can change the dice or the result of a clip. `tests/codex-clips.test.ts` then fails with the clip id.

1. Run `npx vite-node scripts/clip-seeds.ts`. It lists each failing clip and the first seed from 1 to 19999 that
   passes `shows`.
2. If a seed is found, run `npx vite-node scripts/clip-seeds.ts write`. It replaces `seed: <old>,` after
   `id: '<clip id>'` in `clips.ts`.
3. If no seed is found ("first that works: none"), the script is no longer legal or can no longer show the event.
   Change the map, the units, the script or the captions so the clip matches the new rule. Update the entry text if
   the rule changed.
4. Run `npx vitest run tests/codex-clips.test.ts tests/codex.test.ts`.

## Tests

| File | What it checks |
| --- | --- |
| `tests/codex.test.ts` | At least 60 entries; unique ids and titles; text, keywords and the lock each category needs; `see` ids exist. An entry for every house rule, class, race, terrain, spell, the ghoul and the fire beetle, the story people and places, and a `needed` list of rule, action, condition, spell, item and control ids. The battle speed entry (D-226). Search order, locks, and `linkify`. |
| `tests/codex-clips.test.ts` | For each clip: `shows(playClip(spec))` is true, every `entries` id exists, and no entry has two clips. |

```sh
cd proto-ts
npx vitest run tests/codex.test.ts tests/codex-clips.test.ts
```

Browser script in CI: `scripts/browser-smoke.mjs` opens the Encyclopedia from the menu, searches "Flanking", opens
`rule.flanking`, checks that the clip fits the screen, presses play and next, and checks that the caption changes. It
saves screenshots in portrait and landscape.

## Known gaps

- Nothing calls `session.unlock` for `spell.*` or `item.*` ids. The Spells and Items tabs stay "???" in play. The
  comments in `src/data/codex/magic.ts` say spells open when cast and items when seen.
- `person.haterades`, `person.alco-holic`, `place.eldoria`, `place.guild-hall` and `place.sanctioned-depths` have no
  unlock path in this build.
- `linkify` runs only in `codexView.ts`. Its comment in `src/rpg/codex.ts` says battle logs and dialogue link to the
  Encyclopedia; they do not.
- No test checks that each `codex:` id in `world/npcs.yaml` names an existing entry. All of them exist now.
- The title screen opens the Encyclopedia with a scratch session, so it never shows the player's unlocks.
- `docs/decisions.md` has no row for the fight clips.

## Related

- [combat.md](combat.md): the battle engine and `Command` that the clips run.
- [spells.md](spells.md), [enemies.md](enemies.md), [classes-and-party.md](classes-and-party.md): the game data that
  entries describe.
- [cutscenes-and-dialogue.md](cutscenes-and-dialogue.md): NPC `codex` ids in `world/npcs.yaml`.
- [ui-and-controls.md](ui-and-controls.md): windows, the menu and tutorial hints.
- [saves.md](saves.md): `GameState.codex`.
- [testing.md](testing.md), [ci-and-deploy.md](ci-and-deploy.md).
- Decisions: D-030, D-031, D-032, D-033, D-034, D-035, D-041, D-184, D-188, D-226, D-304, D-322, D-323, D-324.
