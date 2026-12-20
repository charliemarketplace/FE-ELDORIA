/**
 * Encyclopedia fight clips (src/rpg/codexClips.ts): each one a few seconds of a real fight that shows one rule.
 * The units are the game's own (src/data/roster.ts), the rolls come from the seed, and each `shows` says what the
 * clip must show. To pick a new seed after a rules change: `npx vite-node scripts/clip-seeds.ts`.
 *
 * Units are listed in turn order. Monsters go first and end their turn when a clip needs them to be ready
 * (a creature is flat-footed until its first turn and cannot make an attack of opportunity before it).
 */
import { FIRE_BEETLE, GHOUL, HATERADES, monster, MUMMY } from '../roster';
import type { AttackResult, Battle } from '../../rules/battle';
import type { UnitDef } from '../../rules/units';
import { at, ClipSpec, Mark, reachSquares, threatSquares } from '../../rpg/codexClips';

const hero = (id: string, extra: Partial<UnitDef> = {}): UnitDef => {
  const d = HATERADES.find((h) => h.id === id);
  if (!d) throw new Error(`no Haterade ${id}`);
  return { ...d, ...extra };
};
/** A Haterade as a rival on the other side (the Haterades are rivals in the story). */
const rival = (id: string): UnitDef => hero(id, { side: 'monsters' });
const ghoul = (id = 'ghoul', short = 'Ghoul'): UnitDef => monster(GHOUL, id, 'Ghoul', short);
const beetle = (id = 'beetle', short = 'Beetle'): UnitDef => monster(FIRE_BEETLE, id, 'Giant fire beetle', short);
const mummy = (): UnitDef => monster(MUMMY, 'mummy', 'Mummy', 'Mummy');

const END = { t: 'end' } as const;
const field = (w: number, h: number): string[] => Array.from({ length: h }, () => '.'.repeat(w));
const threat = (b: Battle): Mark[] => [{ kind: 'threat', squares: threatSquares(b, 'haterades') }];
/** A roll the clip's point does not get lost in: no natural 1, no critical threat. */
const plain = (a: AttackResult): boolean => a.natural > 1 && a.natural < 19;

export const CLIPS: ClipSpec[] = [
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
  {
    id: 'five-foot-step',
    entries: ['action.five-foot-step'],
    rows: field(7, 4),
    units: [{ def: ghoul(), at: at(2, 1) }, { def: hero('wren'), at: at(2, 2) }],
    seed: 2,
    intro: { note: 'Wren stands next to a ghoul. Walking away would provoke.', marks: threat },
    script: [
      END,
      { note: 'Wren takes a 5-foot step instead. It never provokes.', marks: threat },
      { t: 'step', to: at(2, 3) },
      { note: 'A 5-foot step still allows a full attack: two arrows with Rapid Shot.' },
      { t: 'attack', target: 'ghoul', weapon: 0, full: true },
    ],
    outro: 'A 5-foot step moves one square, never provokes, and leaves time for a full attack.',
    shows: (r) => !r.attacks.some((a) => a.aoo) && r.attacks.filter((a) => a.attacker === 'wren' && plain(a)).length === 2,
  },
  {
    id: 'withdraw',
    entries: ['action.withdraw', 'action.double-move'],
    rows: field(7, 4),
    units: [{ def: ghoul(), at: at(2, 1) }, { def: hero('tamsin'), at: at(2, 2) }],
    seed: 1,
    intro: { note: 'Tamsin is next to a ghoul and wants out.', marks: threat },
    script: [
      END,
      { note: 'Withdraw: a double move, and leaving the first square does not provoke.', marks: threat },
      { t: 'withdraw', to: at(6, 3), avoid: true },
    ],
    outro: 'A withdraw takes the whole turn: up to double speed, and the start square is safe. Other threatened squares still provoke.',
    shows: (r) => !r.attacks.some((a) => a.aoo) && r.battle.unit('tamsin').pos.x === 6,
  },
  {
    id: 'flanking',
    entries: ['rule.flanking'],
    rows: field(7, 3),
    units: [{ def: beetle(), at: at(3, 1) }, { def: hero('brannoc'), at: at(2, 1) }, { def: hero('gorza'), at: at(4, 1) }],
    seed: 1,
    intro: {
      note: 'Brannoc and Gorza stand on opposite sides of the beetle.',
      marks: () => [{ kind: 'line', from: at(2, 1), to: at(4, 1), label: 'Flanking' }],
    },
    script: [END, { t: 'attack', target: 'beetle', weapon: 0, full: false }],
    outro: 'Two allies on opposite sides of a foe flank it: +2 on melee attack rolls.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'brannoc' && a.hit && plain(a) && a.mods.some((m) => m.label === 'Flanking')),
  },
  {
    id: 'sneak-attack',
    entries: ['rule.sneak-attack', 'class.rogue'],
    rows: field(7, 3),
    units: [{ def: beetle(), at: at(3, 1) }, { def: hero('pell'), at: at(2, 1) }, { def: hero('brannoc'), at: at(4, 1) }],
    seed: 1,
    intro: {
      note: 'Pell, a rogue, flanks the beetle with Brannoc.',
      marks: () => [{ kind: 'line', from: at(2, 1), to: at(4, 1), label: 'Flanking' }],
    },
    script: [END, { t: 'attack', target: 'beetle', weapon: 0, full: false }],
    outro: 'A rogue adds sneak attack dice to a hit on a flanked foe, or on a foe that cannot use its Dexterity.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'pell' && a.hit && plain(a) && !!a.sneak),
  },
  {
    id: 'undead',
    entries: ['rule.undead'],
    rows: field(7, 3),
    units: [{ def: ghoul(), at: at(3, 1) }, { def: hero('pell'), at: at(2, 1) }, { def: hero('brannoc'), at: at(4, 1) }],
    seed: 1,
    intro: {
      note: 'Pell flanks a ghoul with Brannoc.',
      marks: () => [{ kind: 'line', from: at(2, 1), to: at(4, 1), label: 'Flanking' }],
    },
    script: [END, { t: 'attack', target: 'ghoul', weapon: 0, full: false }],
    annotate: (beat) => {
      if (beat.kind === 'attack') beat.text += ' No sneak attack: undead have no vital spots.';
    },
    outro: 'Undead take no sneak attack damage and no critical hits. Flanking still gives +2.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'pell' && a.hit && plain(a) && !a.sneak && a.mods.some((m) => m.label === 'Flanking')),
  },
  {
    id: 'cover',
    entries: ['rule.cover', 'terrain.walls'],
    rows: ['.......', '...#...', '.......'],
    units: [{ def: ghoul(), at: at(4, 0) }, { def: hero('wren'), at: at(0, 1) }],
    seed: 2,
    intro: {
      note: 'Wren shoots at a ghoul behind the corner of a wall.',
      marks: () => [{ kind: 'line', from: at(0, 1), to: at(4, 0), label: 'Wall in the way' }],
    },
    script: [END, { t: 'attack', target: 'ghoul', weapon: 0, full: false }],
    outro: 'Cover: when a wall blocks a line from every corner of the shooter\'s square, the target gets +4 AC.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'wren' && plain(a) && a.acMods.some((m) => m.label === 'Cover')),
  },
  {
    id: 'full-attack',
    entries: ['action.full-attack', 'action.full-round'],
    rows: field(6, 4),
    units: [{ def: hero('tamsin'), at: at(2, 2) }, { def: ghoul(), at: at(2, 1) }],
    seed: 2,
    intro: { note: 'The ghoul stands next to Tamsin and does not move this turn.' },
    script: [
      END,
      { note: 'So it makes a full attack: a bite and two claws.' },
      { t: 'attack', target: 'tamsin', weapon: 0, full: true },
    ],
    outro: 'A full attack uses the whole turn. In exchange the creature makes all its attacks; only a 5-foot step is left.',
    shows: (r) => r.attacks.filter((a) => a.attacker === 'ghoul' && plain(a)).length === 3 && r.attacks.some((a) => a.hit && !a.paralysis?.paralyzed),
  },
  {
    id: 'critical-hit',
    entries: ['rule.critical-hit'],
    rows: field(6, 3),
    units: [{ def: rival('gorza'), at: at(3, 1) }, { def: hero('brannoc'), at: at(2, 1) }],
    seed: 70,
    intro: { note: 'Brannoc\'s longsword threatens a critical hit on a natural 19 or 20.' },
    script: [END, { t: 'attack', target: 'gorza', weapon: 0, full: false }],
    outro: 'A threat needs a second roll that hits to confirm. Then the damage dice are rolled twice.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'brannoc' && a.critConfirmed),
  },
  {
    id: 'natural-1',
    entries: ['rule.natural-1-20'],
    rows: field(6, 3),
    units: [{ def: mummy(), at: at(3, 0) }, { def: hero('ilsabet'), at: at(3, 1) }],
    seed: 13,
    intro: { note: 'The mummy slams Ilsabet: +11 to hit against a low AC.' },
    script: [{ t: 'attack', target: 'ilsabet', weapon: 0, full: false }],
    outro: 'A natural 1 always misses and a natural 20 always hits, whatever the bonuses add up to.',
    shows: (r) => r.attacks.some((a) => a.natural === 1 && a.total >= a.targetAc && !a.hit),
  },
  {
    id: 'ghoul-paralysis',
    entries: ['monster.ghoul', 'condition.paralyzed', 'condition.helpless'],
    rows: field(7, 3),
    units: [{ def: ghoul('ghoul1', 'Ghoul A'), at: at(2, 1) }, { def: ghoul('ghoul2', 'Ghoul B'), at: at(4, 2) }, { def: hero('pell'), at: at(3, 1) }],
    seed: 15,
    intro: { note: 'Two ghouls close in on Pell. A ghoul\'s bite can paralyze.' },
    script: [
      { t: 'attack', target: 'pell', weapon: 0, full: false },
      END,
      { note: 'Pell is helpless: no Dexterity to AC, and +4 to melee attacks against Pell.' },
      { t: 'attack', target: 'pell', weapon: 0, full: false },
    ],
    outro: 'A ghoul\'s hit: Fortitude save (DC 12) or paralyzed for 1d4+1 rounds. Elves are immune.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'ghoul1' && !!a.paralysis?.paralyzed)
      && r.attacks.some((a) => a.attacker === 'ghoul2' && a.mods.some((m) => m.label === 'Helpless target') && a.hit),
  },
  {
    id: 'grease',
    entries: ['spell.grease', 'house.grease', 'condition.prone', 'rule.saving-throw'],
    rows: field(7, 4),
    units: [
      { def: ghoul('ghoul1', 'Ghoul A'), at: at(3, 1) }, { def: ghoul('ghoul2', 'Ghoul B'), at: at(4, 1) },
      { def: hero('tamsin'), at: at(0, 2) }, { def: hero('brannoc'), at: at(3, 0) },
    ],
    seed: 1,
    intro: { note: 'Tamsin aims Grease at the two ghouls.' },
    script: [
      END, END,
      { t: 'cast', spell: 'grease', at: at(3, 1) },
      END,
      { note: 'A prone ghoul is easier to hit in melee: -4 to its AC.' },
      { t: 'attack', target: 'ghoul1', weapon: 0, full: false },
    ],
    outro: 'Each creature in the grease makes a Reflex save (d20 + Reflex vs DC 13) or falls prone.',
    shows: (r) => r.events.some((e) => e.kind === 'status' && e.unit === 'ghoul1' && e.text === 'Falls prone')
      && r.attacks.some((a) => a.attacker === 'brannoc' && a.acMods.some((m) => m.label === 'Prone')),
  },
  {
    id: 'alchemists-fire',
    entries: ['item.alchemists-fire', 'house.fire'],
    rows: ['.......', '...TT..', '.......'],
    units: [{ def: ghoul('ghoul1', 'Ghoul A'), at: at(3, 1) }, { def: ghoul('ghoul2', 'Ghoul B'), at: at(4, 1) }, { def: hero('pell'), at: at(0, 1) }],
    seed: 1,
    intro: { note: 'Pell throws a flask of alchemist\'s fire at a ghoul in the undergrowth.' },
    script: [
      END, END,
      { t: 'throw', at: at(3, 1) },
      { note: 'Next round, the ghoul keeps burning, and so does its square.' },
      END,
    ],
    outro: 'A direct hit deals 1d6 fire and 1d6 more next round. Splash deals 1 to creatures next to it. Undergrowth catches fire.',
    shows: (r) => r.events.some((e) => e.kind === 'damage' && e.cause === 'fire (splash)')
      && r.events.some((e) => e.kind === 'damage' && e.cause === 'fire (burning)'),
  },
  {
    id: 'splash-miss',
    entries: ['house.splash'],
    rows: ['.......', '...TT..', '.......'],
    units: [{ def: ghoul('ghoul1', 'Ghoul A'), at: at(3, 1) }, { def: ghoul('ghoul2', 'Ghoul B'), at: at(4, 1) }, { def: hero('pell'), at: at(0, 1) }],
    seed: 4,
    intro: { note: 'Pell throws a flask of alchemist\'s fire at a ghoul in the undergrowth.' },
    script: [END, END, { t: 'throw', at: at(3, 1) }],
    outro: 'House rule: a missed flask still lands in the target square. Everyone there and next to it takes the splash, and the square burns.',
    shows: (r) => r.battle.log.some((l) => /throws alchemist's fire .*miss$/.test(l.text)) && !!r.battle.field(at(3, 1)).fire,
  },
  {
    id: 'web',
    entries: ['spell.web', 'house.web', 'condition.entangled'],
    // Two trees, north and south of the aimed square, hold the web up (D-337).
    rows: ['......T.', '........', '........', '......T.'],
    units: [{ def: ghoul('ghoul1', 'Ghoul A'), at: at(5, 1) }, { def: ghoul('ghoul2', 'Ghoul B'), at: at(6, 2) }, { def: hero('ilsabet'), at: at(0, 3) }],
    seed: 2,
    intro: { note: 'Ilsabet reads a scroll of Web over the two ghouls, strung between two trees.' },
    script: [
      END, END,
      { t: 'cast', spell: 'web', at: at(6, 2) },
      END,
      { note: 'Ghoul A is stuck. Breaking free takes its whole turn: Strength DC 20 or Escape Artist DC 25.' },
      { t: 'breakFree' },
    ],
    outro: 'A web needs something solid on two opposite sides. In it: Reflex save or stuck. Even free, every 5 feet through it takes a Strength or Escape Artist check.',
    shows: (r) => r.events.some((e) => e.kind === 'status' && e.unit === 'ghoul1' && e.text === 'Stuck in web'),
  },
  {
    id: 'concentration',
    entries: ['rule.concentration', 'action.cast'],
    rows: field(7, 4),
    units: [{ def: ghoul('ghoul1', 'Ghoul A'), at: at(2, 1) }, { def: ghoul('ghoul2', 'Ghoul B'), at: at(5, 1) }, { def: hero('ilsabet'), at: at(2, 2) }],
    seed: 2,
    intro: { note: 'Ilsabet casts Magic Missile at Ghoul B, with Ghoul A right next to the caster.', marks: threat },
    script: [END, END, { t: 'cast', spell: 'magicMissile', at: at(5, 1) }],
    outro: 'Casting provokes. Damage while casting means a Concentration check: DC 10 + damage + spell level, or the spell is lost.',
    shows: (r) => r.attacks.some((a) => a.aoo && a.hit && plain(a) && !a.paralysis?.paralyzed) && r.battle.log.some((l) => /Concentration/.test(l.text)),
  },
  {
    id: 'mummy',
    entries: ['monster.mummy', 'spell.magic-missile'],
    rows: field(7, 4),
    units: [{ def: mummy(), at: at(3, 1) }, { def: hero('brannoc'), at: at(3, 2) }, { def: hero('ilsabet'), at: at(0, 3) }],
    seed: 12,
    intro: { note: 'Seeing the mummy calls for a Will save (DC 16) against despair.' },
    script: [
      END,
      { note: 'The mummy\'s damage reduction 5/- takes 5 off every weapon hit.' },
      { t: 'attack', target: 'mummy', weapon: 0, full: false },
      END,
      { note: 'Magic Missile is force, not a weapon: damage reduction does not stop it.' },
      { t: 'cast', spell: 'magicMissile', at: at(3, 1) },
    ],
    outro: 'Weapons lose 5 damage a hit to DR 5/-. Magic Missile and fire get through, and fire deals half again as much.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'brannoc' && a.hit && (a.reduced ?? 0) > 0)
      && r.events.some((e) => e.kind === 'damage' && e.unit === 'mummy' && e.cause.startsWith('force')),
  },
  {
    id: 'breaking',
    entries: ['rule.breaking-objects', 'rule.hardness', 'house.wall'],
    rows: ['.......', '...w...', '.......'],
    units: [{ def: hero('gorza'), at: at(2, 1) }, { def: beetle(), at: at(6, 2) }],
    seed: 4,
    prep: (b) => { b.objectHp.set('3,1', 12); },
    annotate: (beat) => {
      const m = /hits the wooden palisade: (\d+) - hardness 5 = (\d+) \((\d+)\/30 left\)/.exec(beat.text);
      if (m) {
        beat.text = `Gorza hits for ${m[1]}. Hardness takes off 5, so the palisade loses ${m[2]}: ${m[3]} hit points left.`;
        beat.tags = [{ at: at(3, 1), text: `-${m[2]}`, tone: 'hit' }];
      } else if (/gives way/.test(beat.text)) {
        beat.text = 'The palisade gives way and leaves rubble.';
        beat.tags = [{ at: at(3, 1), text: 'Broken', tone: 'warn' }];
      }
    },
    intro: { note: 'Gorza hacks at a battered palisade: 12 of its 30 hit points left, hardness 5.' },
    script: [
      { t: 'smash', at: at(3, 1), weapon: 0 },
      END, END,
      { t: 'smash', at: at(3, 1), weapon: 0 },
    ],
    outro: 'Hardness comes off every hit on an object. At 0 hit points the palisade breaks into rubble you can walk over.',
    shows: (r) => r.battle.map.terrainId(at(3, 1)) === 'rubble' && r.battle.log.filter((l) => /hits the/.test(l.text)).length === 2,
  },
  {
    id: 'doors',
    entries: ['rule.doors'],
    rows: ['#######', '...+...', '#######'],
    units: [{ def: hero('brannoc'), at: at(2, 1) }, { def: beetle(), at: at(6, 1) }],
    seed: 1,
    intro: { note: 'A closed door blocks the way and the view. Brannoc stands next to it.' },
    script: [
      { t: 'door', at: at(3, 1) },
      { note: 'Opening it took Brannoc\'s move action. The standard action can still be a move.' },
      { t: 'move', to: at(5, 1) },
    ],
    outro: 'Opening or closing a door next to you is a move action. A door can also be broken: hardness 5, 15 hit points.',
    shows: (r) => r.battle.map.terrainId(at(3, 1)) === 'doorOpen' && r.battle.unit('brannoc').pos.x === 5,
  },
  {
    id: 'diagonals',
    entries: ['rule.diagonals', 'action.move'],
    rows: field(6, 5),
    units: [{ def: hero('tamsin'), at: at(0, 0) }, { def: beetle(), at: at(5, 0) }],
    seed: 1,
    intro: {
      note: 'Tamsin moves 30 feet diagonally. Diagonals cost 5 feet, then 10, then 5, then 10.',
      marks: () => [
        { kind: 'num', squares: [at(1, 1)], label: '5' }, { kind: 'num', squares: [at(2, 2)], label: '15' },
        { kind: 'num', squares: [at(3, 3)], label: '20' }, { kind: 'num', squares: [at(4, 4)], label: '30' },
      ],
    },
    script: [{ t: 'move', to: at(4, 4) }],
    outro: 'Every second diagonal counts double, so four diagonal squares cost 30 feet, not 20.',
    shows: (r) => r.battle.unit('tamsin').pos.x === 4 && r.battle.unit('tamsin').pos.y === 4,
  },
  {
    id: 'difficult-terrain',
    entries: ['rule.difficult-terrain', 'terrain.undergrowth'],
    rows: ['.TTT...', '.TTT...', '.......'],
    units: [{ def: hero('tamsin'), at: at(0, 0) }, { def: beetle(), at: at(6, 2) }],
    seed: 1,
    intro: {
      note: 'Tamsin has 30 feet of movement. Green: where one move action takes Tamsin.',
      marks: (b) => [{ kind: 'good', squares: reachSquares(b, 'tamsin') }],
    },
    script: [{ t: 'move', to: at(3, 0) }],
    annotate: (beat, e, b) => {
      if (beat.kind === 'step' && beat.to && b.map.terrainId(beat.to) === 'forest') {
        beat.tags = [{ at: beat.to, text: '10 ft', tone: 'info' }];
        beat.text = 'Each undergrowth square costs double: 10 feet.';
      }
    },
    outro: 'Undergrowth, hills, rubble and grave mounds cost double. A 5-foot step cannot enter them.',
    shows: (r) => r.battle.unit('tamsin').pos.x === 3,
  },
  {
    id: 'higher-ground',
    entries: ['rule.higher-ground', 'terrain.hill'],
    rows: ['.......', '..^^...', '.......'],
    units: [{ def: beetle(), at: at(3, 2) }, { def: hero('gorza'), at: at(2, 1) }],
    seed: 2,
    intro: { note: 'Gorza stands on a hill above the beetle.' },
    script: [END, { t: 'attack', target: 'beetle', weapon: 0, full: false }],
    outro: 'Attacking in melee from higher ground gives +1 on the attack roll.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'gorza' && plain(a) && a.mods.some((m) => m.label === 'Higher ground')),
  },
  {
    id: 'concealment',
    entries: ['rule.concealment'],
    rows: ['.......', '...T...', '.......'],
    units: [{ def: ghoul(), at: at(3, 1) }, { def: hero('brannoc'), at: at(2, 1) }],
    seed: 6,
    intro: { note: 'The ghoul stands in undergrowth: 20% concealment.' },
    script: [END, { t: 'attack', target: 'ghoul', weapon: 0, full: false }],
    outro: 'Against concealment, a hit still misses on a d100 roll of 20 or less.',
    shows: (r) => r.attacks.some((a) => !!a.missChance && !a.hit),
  },
  {
    id: 'firing-into-melee',
    entries: ['rule.firing-into-melee'],
    rows: field(7, 4),
    units: [{ def: ghoul(), at: at(4, 1) }, { def: hero('brannoc'), at: at(5, 1) }, { def: hero('pell'), at: at(1, 3) }],
    seed: 1,
    intro: { note: 'Brannoc is in melee with the ghoul. Pell shoots at the ghoul with a sling.' },
    script: [END, END, { t: 'attack', target: 'ghoul', weapon: 1, full: false }],
    outro: 'Shooting at a foe in melee with an ally: -4 to hit, unless the shooter has Precise Shot.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'pell' && plain(a) && a.mods.some((m) => m.label === 'Into melee')),
  },
  {
    id: 'range-increment',
    entries: ['rule.range-increment'],
    rows: field(9, 3),
    units: [{ def: beetle(), at: at(8, 1) }, { def: hero('brannoc'), at: at(0, 1) }],
    seed: 2,
    intro: {
      note: 'Brannoc throws a javelin 40 feet. Its range increment is 30 feet.',
      marks: () => [{ kind: 'num', squares: [at(6, 1)], label: '30' }, { kind: 'line', from: at(0, 1), to: at(8, 1), label: '40 ft' }],
    },
    script: [END, { t: 'attack', target: 'beetle', weapon: 1, full: false }],
    outro: 'Each full range increment past the first gives -2 to hit. Thrown weapons reach 5 increments, others 10.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'brannoc' && plain(a) && a.mods.some((m) => m.label === 'Range')),
  },
  {
    id: 'flat-footed',
    entries: ['rule.flat-footed', 'rule.initiative'],
    rows: field(6, 3),
    units: [{ def: hero('pell'), at: at(2, 1) }, { def: rival('tamsin'), at: at(3, 1) }],
    seed: 2,
    intro: { note: 'Pell won initiative. Tamsin, a rival, has not acted yet, so Tamsin is flat-footed.' },
    script: [{ t: 'attack', target: 'tamsin', weapon: 0, full: false }],
    outro: 'Until its first turn a creature is flat-footed: no Dexterity bonus to AC and no attacks of opportunity. A rogue\'s sneak attack works on it too.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'pell' && a.hit && plain(a) && !a.downed && !!a.sneak && a.acMods.some((m) => m.label === 'Flat-footed')),
  },
  {
    id: 'power-attack',
    entries: ['action.power-attack'],
    rows: field(6, 3),
    units: [{ def: rival('brannoc'), at: at(3, 1) }, { def: hero('gorza'), at: at(2, 1) }],
    seed: 2,
    intro: { note: 'Gorza Power Attacks with a greataxe: 3 off the attack roll.' },
    script: [END, { t: 'attack', target: 'brannoc', weapon: 0, full: false, power: 3 }],
    outro: 'Power Attack trades attack bonus for damage, up to the base attack bonus. Two-handed weapons get double damage.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'gorza' && a.hit && plain(a) && a.mods.some((m) => m.label === 'Power Attack')),
  },
  {
    id: 'stand-up',
    entries: ['action.stand-up'],
    rows: field(6, 4),
    units: [{ def: ghoul(), at: at(2, 1) }, { def: hero('brannoc'), at: at(2, 2) }],
    seed: 2,
    prep: (b) => { b.unit('brannoc').prone = true; },
    intro: { note: 'Brannoc is prone next to a ghoul.', marks: threat },
    script: [
      END,
      { note: 'Standing up is a move action, and it provokes.', marks: threat },
      { t: 'standUp' },
      { note: 'Brannoc\'s standard action is left for an attack.' },
      { t: 'attack', target: 'ghoul', weapon: 0, full: false },
    ],
    outro: 'Standing up from prone takes a move action and provokes attacks of opportunity.',
    shows: (r) => r.attacks.some((a) => a.aoo && a.attacker === 'ghoul' && plain(a) && !a.paralysis?.paralyzed) && r.attacks.some((a) => a.attacker === 'brannoc' && plain(a)),
  },
  {
    id: 'down-and-cleave',
    entries: ['house.down', 'rule.hit-points'],
    rows: field(6, 4),
    units: [{ def: beetle('beetle1', 'Beetle A'), at: at(3, 1) }, { def: beetle('beetle2', 'Beetle B'), at: at(3, 2) }, { def: hero('gorza'), at: at(2, 1) }],
    seed: 1,
    intro: { note: 'Each fire beetle has 4 hit points.' },
    script: [END, END, { t: 'attack', target: 'beetle1', weapon: 0, full: false }],
    outro: 'At 0 hit points a creature is down and out of the fight. Cleave: dropping a foe gives one more attack.',
    shows: (r) => r.attacks.some((a) => a.downed) && r.attacks.some((a) => a.attack.includes('Cleave')),
  },
  {
    id: 'attack-roll',
    entries: ['rule.attack-roll', 'rule.armor-class', 'rule.d20', 'action.standard'],
    rows: field(6, 3),
    units: [{ def: ghoul(), at: at(3, 1) }, { def: hero('brannoc'), at: at(2, 1) }],
    seed: 2,
    intro: { note: 'Brannoc swings a longsword: +7 to hit. The ghoul\'s Armor Class is 14.' },
    script: [END, { t: 'attack', target: 'ghoul', weapon: 0, full: false }],
    outro: 'Attack roll: d20 + attack bonus. It hits when the total meets or beats the target\'s AC.',
    shows: (r) => r.attacks.some((a) => a.attacker === 'brannoc' && a.hit && plain(a)),
  },
];

const BY_ENTRY = new Map<string, ClipSpec>();
for (const c of CLIPS) for (const e of c.entries) if (!BY_ENTRY.has(e)) BY_ENTRY.set(e, c);

/** The clip an Encyclopedia entry shows, if it has one. */
export const clipFor = (entryId: string): ClipSpec | undefined => BY_ENTRY.get(entryId);
