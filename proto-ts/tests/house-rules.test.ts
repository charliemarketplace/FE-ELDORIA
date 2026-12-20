import { describe, expect, it } from 'vitest';
import { HOUSE_RULES } from '../src/rules/houseRules';
import { TERRAIN } from '../src/rules/terrain';
import self from './house-rules.test.ts?raw';
import { cryptMummy } from '../src/rpg/battles';
import { partyUnitDefs, startingBag, suggestedParty } from '../src/rpg/character';
import { campRest, CAMP_HEAL_DC } from '../src/rpg/rest';
import type { GameState } from '../src/rpg/types';
import type { FavoredKind } from '../src/rules/units';
import { MUMMY } from '../src/data/roster';
import { at, beetle, brannoc, ghoul, gorza, hero, ilsabet, OPEN, pell, rigged, tamsin, wren } from './helpers';
import { takeAiTurn } from '../src/rules/ai';

/** One test per house rule. Each test name starts with the rule id. */
describe('house rules', () => {
  it('HR-DOWN: a creature at 0 hit points is down and out of the battle', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }], [15]);
    b.rng.die = () => 1; // longsword 1 + 2 = 3 damage
    b.unit('b').hp = 3;
    b.exec({ t: 'attack', target: 'b', weapon: 0, full: false });
    expect(b.unit('b').hp).toBe(0);
    expect(b.unit('b').down).toBe(true);
    expect(b.outcome()).toBe('haterades');
  });

  it('HR-FIRE: fire spreads to undergrowth on 15+, burns 3 rounds and leaves burnt ground', () => {
    const b = rigged(['.TTT.', '.....'], [{ def: pell, pos: at(0, 1) }, { def: beetle, pos: at(4, 1) }], [1]);
    b.ignite(at(1, 0));
    b.exec({ t: 'end' });
    b.rng.d20 = () => 15;
    b.exec({ t: 'end' }); // round 2 starts: 2,0 catches
    expect(b.field(at(2, 0)).fire).toBeDefined();
    b.rng.d20 = () => 14;
    for (let i = 0; i < 4; i++) b.exec({ t: 'end' }); // rounds 3 and 4
    expect(b.field(at(3, 0)).fire).toBeUndefined();
    expect(b.map.terrainId(at(1, 0))).toBe('ash');
    expect(TERRAIN.bridge.burnsTo).toBe('charredBridge');
    expect(TERRAIN.charredBridge.cost).toBe(2);
  });

  it('HR-GREASE: grease is difficult terrain; entering it on a failed save means prone and stop', () => {
    const b = rigged(OPEN, [{ def: tamsin, pos: at(0, 0) }, { def: brannoc, pos: at(0, 4) }, { def: beetle, pos: at(4, 0) }], [1]);
    b.exec({ t: 'cast', spell: 'grease', at: at(1, 1) });
    b.exec({ t: 'end' });
    while (b.current().id !== 'brannoc') b.exec({ t: 'end' });
    expect(b.enterCost(at(1, 2))).toBe(2);
    b.rng.d20 = () => 1;
    b.exec({ t: 'move', to: at(1, 2) });
    const u = b.unit('brannoc');
    expect(u.prone).toBe(true);
    expect(b.field(u.pos).grease).toBeDefined();
  });

  it('HR-WEB: a web needs anchors on two opposite sides, and moving through it is a Strength or Escape Artist check', () => {
    // A wall 3 squares north and 3 south of (5,3): the web holds. With nothing to hang from, it cannot be cast.
    const map = ['.....#.......', '.............', '.............', '.............', '.............', '.............', '.....#.......'];
    const open = rigged(map.map((r) => r.replace('#', '.')), [{ def: ilsabet, pos: at(0, 0) }, { def: beetle, pos: at(12, 3) }]);
    expect(open.spellArea(open.unit('ilsabet'), 'web', at(5, 3))).toBeNull();
    const b = rigged(map, [{ def: ilsabet, pos: at(0, 0) }, { def: beetle, pos: at(12, 3) }]);
    expect(b.webAnchors(at(5, 3))).toEqual([at(5, 0), at(5, 6)]);
    b.exec({ t: 'cast', spell: 'web', at: at(5, 3) });
    expect(b.enterCost(at(5, 3))).toBe(1); // no extra squares: the check decides how far
    expect(b.hampered(at(5, 3))).toBe(true); // no 5-foot step into web
    b.exec({ t: 'end' });
    const t = b.unit('b');
    const into = [...b.moveOptions(t).values()].find((o) => o.cost > 0 && b.field(o.path[o.path.length - 1]).web)!;
    const from = { ...t.pos };
    b.rng.d20 = () => 14; // Strength 14 + 0 = 14: no 5 points over 10, so the web holds it at the edge
    b.exec({ t: 'move', to: into.path[into.path.length - 1] });
    expect(b.field(t.pos).web).toBeUndefined();
    expect(t.pos).not.toEqual(from);
    expect(b.log.some((l) => l.text === 'B pushes through the web: Strength 14+0 = 14, 0 ft.')).toBe(true);
    // A stuck creature breaks loose with DC 20 Strength (or DC 25 Escape Artist) as a full-round action.
    t.stuck = true;
    b.exec({ t: 'end' });
    b.exec({ t: 'end' });
    b.rng.d20 = () => 20;
    b.exec({ t: 'breakFree' });
    expect(t.stuck).toBe(false);
  });

  it('HR-WALL: a palisade square has hardness 5, 30 hp and AC 3, and breaks into rubble', () => {
    expect(TERRAIN.woodwall.object).toEqual({ hp: 30, hardness: 5, ac: 3, breaksTo: 'rubble' });
    const b = rigged(['.w.'], [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(2, 0) }], [3]);
    b.rng.die = (s) => s;
    b.exec({ t: 'smash', at: at(1, 0), weapon: 0 }); // 3 + 7 = 10 vs AC 3: hit for 10 - 5
    expect(b.objectHp.get('1,0')).toBe(25);
  });

  it('HR-SPLASH: a missed flask lands in the target square, splashes and lights undergrowth', () => {
    const b = rigged(['..T.', '....'], [{ def: pell, pos: at(0, 0) }, { def: ghoul, pos: at(2, 0) }, { def: beetle, pos: at(3, 0) }], [1]);
    b.exec({ t: 'throw', at: at(2, 0) });
    expect(b.log.some((l) => l.text.includes('miss'))).toBe(true);
    expect(b.unit('g').hp).toBe(12);
    expect(b.unit('b').hp).toBe(3);
    expect(b.field(at(2, 0)).fire).toBeDefined();
  });

  it('HR-MUMMY: the crypt mummy is softer on Normal and Story, and SRD on Hard', () => {
    const n = cryptMummy(4, 'normal');
    expect([n.ac, n.damageReduction, n.attacks[0].dmgMod, n.attacks[0].bonus]).toEqual([17, 3, 6, MUMMY.attacks[0].bonus]);
    const st = cryptMummy(4, 'story');
    expect([st.ac, st.damageReduction, st.attacks[0].dmgMod]).toEqual([16, 2, 4]);
    const h = cryptMummy(4, 'hard');
    expect([h.ac, h.damageReduction, h.attacks[0].dmgMod]).toEqual([MUMMY.ac, MUMMY.damageReduction, MUMMY.attacks[0].dmgMod]);
    expect(n.despair).toEqual(MUMMY.despair);
    expect(n.vulnerableToFire).toBe(true);
  });

  it('HR-REST: a camp Heal check at DC 15 heals fully on a success, half the loss on a miss, once between fights', () => {
    const members = suggestedParty();
    const state = { party: { mode: 'custom', members, bag: startingBag(members) }, story: { flags: { gold: 0 } } } as unknown as GameState;
    for (const m of state.party.members) m.hp = 1;
    const r = campRest(state, () => 1);
    expect(r.check!.dc).toBe(CAMP_HEAL_DC);
    expect(r.check!.success).toBe(r.check!.total >= 15);
    const fighter = r.healed[0];
    expect(fighter.gained).toBe(Math.ceil((fighter.max - 1) / 2));
    expect(() => campRest(state, () => 20)).toThrow(/already camped/);
    delete state.campedSinceFight;
    campRest(state, () => 20);
    expect(state.party.members.every((m, i) => m.hp === r.healed[i].max)).toBe(true);
  });

  it('HR-REST: spent spell uses stay spent between fights until a rest prepares them again', () => {
    const members = suggestedParty();
    const state = { party: { mode: 'custom', members, bag: {} }, story: { flags: { gold: 0 } } } as unknown as GameState;
    const wizard = state.party.members.find((m) => m.cls === 'wizard')!;
    const missiles = (): number => partyUnitDefs(state.party).find((d) => d.name === wizard.name)!.spells!.find((s) => s.id === 'magicMissile')!.uses;
    const full = missiles();
    wizard.spentSpells = { magicMissile: 1 };
    expect(missiles()).toBe(full - 1);
    campRest(state, () => 1);
    expect(missiles()).toBe(full);
  });

  it('HR-ENTANGLE: Entangle fills a 20-ft. radius on open ground, holds on a failed save, and tries again each round', () => {
    const map = ['.........', '.........', '.........', '.........', '.........', '.........', '.........'];
    const ranger = { ...wren, spells: [{ id: 'entangle' as const, uses: 1, dc: 13, level: 1, cl: 2 }] };
    const b = rigged(map, [{ def: ranger, pos: at(0, 0) }, { def: beetle, pos: at(5, 3) }]);
    b.rng.d20 = () => 20;
    b.exec({ t: 'cast', spell: 'entangle', at: at(5, 3) });
    expect(b.field(at(5, 0)).entangle).toBeDefined(); // 3 squares from the center: inside 20 ft.
    expect(b.field(at(0, 3)).entangle).toBeUndefined();
    expect(b.enterCost(at(5, 0))).toBe(2);
    expect(b.unit('b').stuck).toBe(false);
    b.rng.d20 = () => 1;
    b.exec({ t: 'end' });
    b.exec({ t: 'end' }); // the next round starts: the plants try again
    expect(b.unit('b').stuck).toBe(true);
    expect(b.unit('b').entangled).toBe(true);
  });

  it('HR-BLESS: Bless lasts until the battle ends', () => {
    const cleric = { ...hero('brother'), spells: [{ id: 'bless' as const, uses: 1, dc: 13, level: 1, cl: 3 }] };
    const b = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: beetle, pos: at(4, 4) }]);
    b.exec({ t: 'cast', spell: 'bless', at: at(0, 0) });
    for (let i = 0; i < 60; i++) b.exec({ t: 'end' }); // 20 rounds
    expect(b.unit('brannoc').blessed).toBe(true);
  });

  it('HR-ENLARGE: Enlarge Person takes the whole turn, works at once on an ally with no save, and needs a 2 x 2 open space', () => {
    const wiz = { ...ilsabet, spells: [{ id: 'enlargePerson' as const, uses: 1, dc: 14, level: 1, cl: 1 }] };
    const map = ['.....', '.....', '.....', '....#'];
    const b = rigged(map, [{ def: wiz, pos: at(0, 0) }, { def: brannoc, pos: at(3, 2) }, { def: beetle, pos: at(0, 3) }]);
    // Down and right from (3,2) is the wall at (4,3); left (2,2) fits.
    expect(b.spellArea(b.unit('ilsabet'), 'enlargePerson', at(3, 2))).toEqual([at(2, 2), at(3, 2), at(2, 3), at(3, 3)]);
    b.exec({ t: 'move', to: at(1, 0) }); // a move action: no full round left (a 5-foot step would leave one)
    expect(b.spellArea(b.unit('ilsabet'), 'enlargePerson', at(3, 2))).not.toBeNull();
    expect(() => b.exec({ t: 'cast', spell: 'enlargePerson', at: at(3, 2) })).toThrow(/full round/);
    const c = rigged(map, [{ def: wiz, pos: at(0, 0) }, { def: brannoc, pos: at(3, 2) }, { def: beetle, pos: at(0, 3) }]);
    c.exec({ t: 'cast', spell: 'enlargePerson', at: at(3, 2) });
    expect(c.unit('brannoc').size).toBe('large');
    expect(c.unit('brannoc').pos).toEqual(at(2, 2));
    expect(c.log.some((l) => l.text.includes('save vs'))).toBe(false);
    expect(c.canStandard(c.unit('ilsabet'))).toBe(false);
  });

  it('HR-SUPPORT: the camp support bonus adds to Bless; only the best friend next to the hero counts', () => {
    const b = rigged(OPEN, [{ def: { ...brannoc, supports: { pell: 1, gorza: 2 } }, pos: at(1, 1) }, { def: pell, pos: at(1, 2) }, { def: gorza, pos: at(0, 1) }, { def: beetle, pos: at(2, 1) }]);
    const u = b.unit('brannoc');
    const plain = b.forecast(u, b.unit('b'), u.attacks[0], false).bonus;
    u.blessed = true;
    const f = b.forecast(u, b.unit('b'), u.attacks[0], false);
    expect(f.mods.filter((m) => m.label === 'Support').map((m) => m.value)).toEqual([2]);
    expect(f.bonus).toBe(plain + 1);
  });

  it('HR-RAGE: once a battle; the lost hit points never take the barbarian below 1; then fatigued', () => {
    const b = rigged(OPEN, [{ def: { ...gorza, rage: { uses: 2, level: 3, conMod: 2 } }, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }]);
    const u = b.unit('gorza');
    b.exec({ t: 'rage' });
    u.hp = 2;
    u.rageRounds = 1;
    b.exec({ t: 'end' });
    while (b.current().id !== 'gorza') b.exec({ t: 'end' });
    expect(u.hp).toBe(1);
    expect(u.fatigued).toBe(true);
    expect(u.rage!.uses).toBe(1);
    expect(b.canRage(u)).toBe(false);
    const f = b.forecast(u, b.unit('b'), u.attacks[0], false);
    expect(f.mods.find((m) => m.label === 'Fatigued')?.value).toBe(-1);
  });

  it('HR-TURN: a turned undead runs from the one who turned it, makes no attack, and cowers if it does not move', () => {
    const map = ['.........', '.........', '.........', '.........', '.........'];
    const cleric = { ...hero('brother'), turnUndead: { uses: 1, level: 3, cha: 0 } };
    const b = rigged(map, [{ def: cleric, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }], [10]);
    b.rng.die = () => 3;
    b.exec({ t: 'turn' });
    const g = b.unit('g');
    expect(g.turnedRounds).toBe(10);
    expect(b.threatensSquare(g, at(0, 0))).toBe(false);
    while (b.current().id !== 'g') b.exec({ t: 'end' });
    const hp = b.unit('brother').hp;
    takeAiTurn(b);
    expect(b.unit('brother').hp).toBe(hp);
    expect(g.pos.x).toBeGreaterThan(1);
    while (b.current().id !== 'g') b.exec({ t: 'end' });
    b.exec({ t: 'end' }); // stays put
    expect(g.cowering).toBe(true);
  });

  it('HR-LAY: lay on hands heals only what was lost, spends up to an undead\'s hit points, and a miss spends nothing', () => {
    const paladin = { ...brannoc, layOnHands: { uses: 10, level: 5, cha: 2 } };
    const b = rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: pell, pos: at(1, 0) }, { def: ghoul, pos: at(0, 1) }], [1, 15]);
    const u = b.unit('brannoc');
    b.unit('pell').hp = b.unit('pell').maxHp - 3;
    b.exec({ t: 'layOnHands', at: at(1, 0) });
    expect(u.layOnHands!.uses).toBe(7);
    b.exec({ t: 'end' });
    while (b.current().id !== 'brannoc') b.exec({ t: 'end' });
    b.exec({ t: 'layOnHands', at: at(0, 1) }); // d20 1: miss
    expect(u.layOnHands!.uses).toBe(7);
    b.exec({ t: 'end' });
    while (b.current().id !== 'brannoc') b.exec({ t: 'end' });
    b.unit('g').hp = 4;
    b.exec({ t: 'layOnHands', at: at(0, 1) }); // d20 15: hit
    expect(b.unit('g').down).toBe(true);
    expect(u.layOnHands!.uses).toBe(3);
  });

  it('HR-MUSIC: every bard can sing; allies within 60 ft. hear it; the song goes on each turn until the bard casts', () => {
    const map = ['..............', '..............'];
    const bard = { ...tamsin, music: { uses: 1, level: 1, bonus: 1 } };
    const b = rigged(map, [{ def: bard, pos: at(0, 0) }, { def: brannoc, pos: at(12, 0) }, { def: pell, pos: at(13, 1) }, { def: beetle, pos: at(6, 1) }]);
    b.exec({ t: 'sing' });
    expect(b.unit('brannoc').courage).toBe(1); // 60 ft.
    expect(b.unit('pell').courage).toBe(0); // 65 ft.
    b.unit('pell').pos = at(11, 1);
    b.exec({ t: 'end' });
    while (b.current().id !== 'tamsin') b.exec({ t: 'end' });
    expect(b.unit('pell').courage).toBe(1); // heard at the start of Tamsin's next turn
    expect(b.unit('tamsin').singing).toBe(true);
    b.exec({ t: 'cast', spell: 'grease', at: at(3, 1) });
    expect(b.unit('tamsin').singing).toBe(false);
  });

  it('HR-FAVORED: each +2 from 5th and 10th level goes to the first favored enemy; the game picks until the player chooses', () => {
    const ranger = (level: number, chosen?: FavoredKind[]) => partyUnitDefs({
      mode: 'custom', bag: {},
      members: [{ ...suggestedParty()[0], cls: 'ranger', level, favoredEnemies: chosen }],
    }).find(() => true)!.favoredEnemies;
    expect(ranger(10)).toEqual([{ kind: 'goblinoid', bonus: 6 }, { kind: 'undead', bonus: 2 }, { kind: 'orc', bonus: 2 }]);
    expect(ranger(5, ['gnoll'])).toEqual([{ kind: 'gnoll', bonus: 4 }, { kind: 'goblinoid', bonus: 2 }]);
  });

  it('every house rule has a test named after it', () => {
    for (const r of HOUSE_RULES) expect(self, r.id).toContain(`it('${r.id}:`);
  });
});
