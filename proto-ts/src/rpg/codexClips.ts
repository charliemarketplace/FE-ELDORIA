/**
 * Encyclopedia fight clips: a few seconds of a real fight that show one rule at work, with labels.
 * Pure TypeScript (no DOM). Each clip is a tiny map, a few units, a seed and a script of battle commands.
 * playClip() runs the script through the real rules engine (src/rules/battle.ts) and turns what happens
 * into beats: one step, roll or status change each, with a caption, labels on the map and highlighted squares.
 * The clips themselves live in src/data/codex/clips.ts; the player is src/ui/codexClip.ts.
 *
 * Because the clips run the real engine, a rule change shows up in the clips too. Each clip says what it must
 * show (`shows`), and a unit test checks that its seed still shows it.
 */
import { AttackResult, Battle, BattleEvent, Command, Setup } from '../rules/battle';
import { Bonus, total } from '../rules/bonus';
import { distanceSquares, GridMap, key, Pos } from '../rules/grid';
import type { TerrainId } from '../rules/terrain';
import type { Side, UnitDef } from '../rules/units';
import { unitFigure } from './castSprites';

/** Highlighted squares or a line on the clip's map. */
export interface Mark {
  /** threat: red edge (a foe threatens it). path: blue. area: a spell's area. good: green. num: a number on the square. line: a dashed line. */
  kind: 'threat' | 'path' | 'area' | 'good' | 'num' | 'line';
  squares?: Pos[];
  from?: Pos;
  to?: Pos;
  label?: string;
}

/** A short label on the map, above a square. */
export interface Tag {
  at: Pos;
  text: string;
  tone: 'hit' | 'miss' | 'info' | 'warn' | 'good';
}

export interface UnitView {
  id: string;
  short: string;
  figure: string;
  side: Side;
  pos: Pos;
  hp: number;
  maxHp: number;
  down: boolean;
  prone: boolean;
  stuck: boolean;
  paralyzed: boolean;
  burning: boolean;
}

export interface FieldView {
  at: Pos;
  grease: boolean;
  web: boolean;
  fire: boolean;
}

/** What the map looks like after a beat. */
export interface FrameView {
  units: UnitView[];
  fields: FieldView[];
  /** Terrain of every square, row by row (doors open, walls break, undergrowth burns). */
  cells: TerrainId[];
}

export interface Beat {
  kind: 'intro' | 'note' | 'step' | 'attack' | 'roll' | 'damage' | 'status' | 'spell' | 'terrain' | 'end';
  frame: FrameView;
  /** One line under the map. */
  text: string;
  tags: Tag[];
  marks: Mark[];
  /** A step: the unit walks from -> to. A melee attack: it lunges toward `to`. */
  actor?: string;
  from?: Pos;
  to?: Pos;
  /** Something flies from -> to (an arrow, a flask, a missile). */
  shot?: { from: Pos; to: Pos };
  /** How long the beat lasts at normal speed. */
  ms: number;
}

/** A pause in the script with a caption and its own marks (they stay until the next note). */
export interface ClipNote {
  note: string;
  marks?: (b: Battle) => Mark[];
  tags?: (b: Battle) => Tag[];
}

export type ClipStep = Command | ClipNote;

export interface ClipSpec {
  id: string;
  /** Encyclopedia entries that show this clip. */
  entries: string[];
  /** Map rows in the src/rules/terrain.ts LEGEND. Keep it small: 5 to 8 squares wide. */
  rows: string[];
  /** Units in turn order: the first acts first. */
  units: Array<{ def: UnitDef; at: Pos }>;
  seed: number;
  /** State the clip starts from that a fresh battle cannot set (a prone hero, a battered wall). */
  prep?: (b: Battle) => void;
  intro: ClipNote;
  script: ClipStep[];
  outro: string;
  /** Rewrites the beat made from one battle event (caption, labels, marks). */
  annotate?: (beat: Beat, e: BattleEvent | null, b: Battle) => void;
  /** What the clip must show. Its seed is picked so this holds; tests/codex-clips.test.ts checks it. */
  shows: (run: ClipRun) => boolean;
}

export interface ClipRun {
  beats: Beat[];
  battle: Battle;
  attacks: AttackResult[];
  events: BattleEvent[];
}

const isNote = (s: ClipStep): s is ClipNote => 'note' in s;

/** Battle setup for a clip: the listed order becomes the initiative order. */
export function clipSetup(spec: ClipSpec): Setup[] {
  const n = spec.units.length;
  // Initiative modifiers 40 apart: no d20 can change the order, so the script knows whose turn it is.
  return spec.units.map((u, i) => ({ def: { ...u.def, init: (n - i) * 40 }, pos: u.at }));
}

/** Short names for the situational modifiers a clip points at. */
const SHORT: Record<string, string> = {
  Flanking: 'Flank',
  'Higher ground': 'High ground',
  'Helpless target': 'Helpless',
  'Into melee': 'Into melee',
  'Point Blank Shot': 'Point blank',
  'Power Attack': 'Power Attack',
};

const sgn = (n: number): string => (n >= 0 ? `+${n}` : `${n}`);

/** The modifiers beyond the weapon's own bonus and the target's base AC: what a clip is usually about. */
export function situational(r: AttackResult): { attack: Bonus[]; ac: Bonus[] } {
  return { attack: r.mods.slice(1), ac: r.acMods.filter((m) => !/^(AC|Touch AC)$/.test(m.label)) };
}

/** The target's base AC when it is flat-footed or helpless (a whole AC, not a modifier). */
const isBaseAc = (m: Bonus): boolean => /^(Flat-footed|Helpless)/.test(m.label);

function attackCaption(r: AttackResult, b: Battle): string {
  const u = b.unit(r.attacker);
  const t = b.unit(r.target);
  const what = r.aoo ? 'attack of opportunity' : r.attack.toLowerCase();
  const bonusV = total(r.mods);
  const sit = situational(r);
  const extras = [
    ...sit.attack.map((m) => `${m.label} ${sgn(m.value)}`),
    ...sit.ac.map((m) => (isBaseAc(m) ? `${t.short} ${m.label.split(' (')[0].toLowerCase()}: AC ${m.value}` : `${m.label} ${sgn(m.value)} AC`)),
  ];
  let out = `${u.short}'s ${what}: ${r.natural} ${sgn(bonusV)} = ${r.total} vs AC ${r.targetAc}`;
  if (extras.length) out += ` (${extras.join(', ')})`;
  // Name the natural 1 or 20 only when it changed the result.
  if (r.natural === 1 && r.total >= r.targetAc) out += '. A natural 1 always misses';
  else if (r.natural === 20 && r.total < r.targetAc) out += '. A natural 20 always hits';
  if (r.missChance && !r.hit) out += `. Hit, but the ${r.missChance.chance}% miss chance rolls ${r.missChance.roll}: miss`;
  else if (!r.hit) out += '. Miss';
  else {
    if (r.critConfirmed) out += '. Critical hit, damage rolled twice';
    if (r.sneak) out += `. Sneak attack +${r.sneak.reduce((s, x) => s + x, 0)}`;
    out += `. Hit for ${r.damage}`;
    if (r.reduced) out += ` (damage reduction stops ${r.reduced})`;
    if (r.downed) out += `. ${t.short} is down`;
    if (r.paralysis?.paralyzed) out += `. Fortitude ${r.paralysis.save} vs DC ${r.paralysis.dc}: paralyzed ${r.paralysis.rounds} rounds`;
    else if (r.paralysis && !r.paralysis.immune) out += `. Fortitude ${r.paralysis.save} vs DC ${r.paralysis.dc}: saved`;
  }
  return `${out}.`;
}

function snapshot(b: Battle): FrameView {
  return {
    units: b.units.map((u) => ({
      id: u.id, short: u.short, figure: unitFigure(u), side: u.side, pos: { ...u.pos },
      hp: Math.max(0, u.hp), maxHp: u.maxHp, down: u.down || u.hp <= 0, prone: u.prone, stuck: u.stuck,
      paralyzed: u.paralyzedRounds > 0, burning: u.burning,
    })),
    fields: [...b.fields.entries()].map(([k, f]) => {
      const [x, y] = k.split(',').map(Number);
      return { at: { x, y }, grease: !!f.grease, web: !!f.web, fire: !!f.fire };
    }),
    cells: [...b.map.squares()].map((p) => b.map.terrainId(p)),
  };
}

/** Log lines worth a beat of their own (rolls the engine does not send as events). */
const ROLL_LINE = /save vs|Concentration|Strength check|throws alchemist's fire|hits the |misses the |gives way|opens the door|closes the door|provokes attacks|cleaves into|Power Attacks/;

/** Run a clip through the rules engine and return its beats. Throws when the script is not legal. */
export function playClip(spec: ClipSpec): ClipRun {
  const map = new GridMap(spec.id, spec.rows);
  const b = new Battle(map, clipSetup(spec), spec.seed);
  spec.prep?.(b);
  const beats: Beat[] = [];
  const attacks: AttackResult[] = [];
  const events: BattleEvent[] = [];
  let marks: Mark[] = [];
  let caption = '';
  let logAt = b.log.length;

  const posOf = (id: string): Pos => ({ ...b.unit(id).pos });
  const unitNamed = (line: string) => b.units.find((u) => line.startsWith(`${u.short} `));
  const push = (beat: Omit<Beat, 'frame' | 'marks'> & { marks?: Mark[] }, e: BattleEvent | null): Beat => {
    const full: Beat = { ...beat, frame: snapshot(b), marks: [...marks, ...(beat.marks ?? [])] };
    spec.annotate?.(full, e, b);
    beats.push(full);
    caption = full.text;
    return full;
  };

  /**
   * Beats for roll lines the log gained since the last look. `before` is the picture to show with them when the
   * event that brought them has already changed the board (an attack has already dealt its damage).
   */
  const flushLog = (before?: FrameView): void => {
    for (; logAt < b.log.length; logAt++) {
      const line = b.log[logAt].text;
      if (!ROLL_LINE.test(line)) continue;
      const u = unitNamed(line);
      const tags: Tag[] = [];
      let shot: Beat['shot'];
      if (u && / save vs /.test(line)) tags.push({ at: posOf(u.id), text: line.includes('saved') ? 'Saved' : 'Failed', tone: line.includes('saved') ? 'good' : 'warn' });
      else if (u && /Concentration/.test(line)) tags.push({ at: posOf(u.id), text: line.includes('keeps') ? 'Keeps spell' : 'Spell lost', tone: line.includes('keeps') ? 'good' : 'warn' });
      else if (u && /provokes/.test(line)) tags.push({ at: posOf(u.id), text: 'Provokes!', tone: 'warn' });
      else if (u && /opens the door|closes the door/.test(line)) tags.push({ at: posOf(u.id), text: line.includes('opens') ? 'Opens' : 'Closes', tone: 'info' });
      else if (u && /throws alchemist's fire/.test(line)) {
        const m = / at (.+?):/.exec(line) ?? / at (\d+,\d+)$/.exec(line);
        const target = m ? b.units.find((x) => x.short === m[1]) : undefined;
        const at = target ? target.pos : m ? { x: Number(m[1].split(',')[0]), y: Number(m[1].split(',')[1]) } : u.pos;
        shot = { from: posOf(u.id), to: { ...at } };
        tags.push({ at: { ...at }, text: line.includes('direct hit') ? 'Direct hit' : 'Miss', tone: line.includes('direct hit') ? 'hit' : 'miss' });
      }
      push({ kind: 'roll', text: /[.!?]$/.test(line) ? line : `${line}.`, tags, shot, ms: shot ? 1500 : 1300 }, null);
      if (before) beats[beats.length - 1].frame = before;
    }
  };

  b.onEvent = (e) => {
    events.push(e);
    flushLog(e.kind === 'attack' ? beats[beats.length - 1]?.frame : undefined);
    switch (e.kind) {
      case 'step':
        push({ kind: 'step', text: caption, tags: [], actor: e.unit, from: { ...e.from }, to: { ...e.to }, ms: 300 }, e);
        break;
      case 'attack': {
        const r = e.result;
        attacks.push(r);
        const u = b.unit(r.attacker);
        const tPos = posOf(r.target);
        const ranged = distanceSquares(u.pos, tPos) > 1;
        const tags: Tag[] = [];
        if (r.aoo) tags.push({ at: posOf(u.id), text: 'AoO!', tone: 'warn' });
        else {
          const sit = situational(r);
          const first = [...sit.attack.filter((m) => m.label !== r.attack), ...sit.ac][0];
          if (first) {
            const text = isBaseAc(first) ? `${first.label.split(' (')[0]} AC ${first.value}` : `${SHORT[first.label] ?? first.label} ${sgn(first.value)}`;
            tags.push({ at: isBaseAc(first) ? tPos : posOf(u.id), text, tone: 'info' });
          }
        }
        const hitText = r.critConfirmed ? `Crit! -${r.damage}` : r.hit ? `-${r.damage}` : 'Miss';
        tags.push({ at: tPos, text: hitText, tone: r.hit ? 'hit' : 'miss' });
        push({
          kind: 'attack', text: attackCaption(r, b), tags, actor: u.id, from: posOf(u.id), to: tPos,
          shot: ranged ? { from: posOf(u.id), to: tPos } : undefined, ms: 2100,
        }, e);
        break;
      }
      case 'damage': {
        const u = b.unit(e.unit);
        push({ kind: 'damage', text: `${u.short} takes ${e.amount} ${e.cause} damage${u.hp <= 0 ? ` and is down` : ''}.`, tags: [{ at: posOf(u.id), text: `-${e.amount}`, tone: 'hit' }], ms: 1200 }, e);
        break;
      }
      case 'status': {
        const u = b.unit(e.unit);
        const last = beats[beats.length - 1];
        // A status right after its save: one beat, the save's caption with the status as the label.
        if (last && last.kind === 'roll' && last.text.startsWith(`${u.short} `) && / save vs |Strength check/.test(last.text)) {
          last.tags = [{ at: posOf(u.id), text: e.text, tone: 'warn' }];
          last.frame = snapshot(b);
          spec.annotate?.(last, e, b);
          break;
        }
        push({ kind: 'status', text: `${u.short}: ${e.text.toLowerCase()}.`, tags: [{ at: posOf(u.id), text: e.text, tone: 'warn' }], ms: 1300 }, e);
        break;
      }
      case 'spell': {
        const u = b.unit(e.unit);
        const name = { grease: 'Grease', web: 'Web', magicMissile: 'Magic Missile' }[e.spell];
        push({
          kind: 'spell', text: e.lost ? `${u.short}'s ${name} is lost.` : `${u.short} casts ${name}.`,
          tags: e.lost ? [{ at: posOf(u.id), text: 'Spell lost', tone: 'miss' }] : [{ at: posOf(u.id), text: name, tone: 'info' }],
          marks: e.lost ? [] : [{ kind: 'area', squares: e.squares }],
          shot: e.spell === 'magicMissile' && e.squares[0] ? { from: posOf(u.id), to: e.squares[0] } : undefined, ms: 1500,
        }, e);
        break;
      }
      case 'fields': {
        const last = beats[beats.length - 1];
        if (last) last.frame = snapshot(b);
        break;
      }
      case 'terrain': {
        const last = beats[beats.length - 1];
        if (last && last.kind === 'roll') last.frame = snapshot(b);
        else push({ kind: 'terrain', text: b.log[b.log.length - 1]?.text ?? '', tags: [], ms: 1000 }, e);
        break;
      }
      default:
        break;
    }
  };

  const note = (n: ClipNote, kind: 'intro' | 'note'): void => {
    marks = n.marks?.(b) ?? [];
    push({ kind, text: n.note, tags: n.tags?.(b) ?? [], ms: kind === 'intro' ? 2600 : 2200 }, null);
  };

  note(spec.intro, 'intro');
  logAt = b.log.length;
  for (const step of spec.script) {
    if (isNote(step)) {
      flushLog();
      note(step, 'note');
      continue;
    }
    b.exec(step);
    flushLog();
  }
  flushLog();
  marks = [];
  push({ kind: 'end', text: spec.outro, tags: [], ms: 3200 }, null);
  b.onEvent = () => {};
  return { beats, battle: b, attacks, events };
}

/** Squares the living foes of `side` threaten, for a red overlay. */
export function threatSquares(b: Battle, side: Side): Pos[] {
  return [...b.threatened(side).keys()].map((k) => {
    const [x, y] = k.split(',').map(Number);
    return { x, y };
  });
}

/** The squares a unit could reach with one move action now, as a green overlay. */
export function reachSquares(b: Battle, id: string): Pos[] {
  return [...b.moveOptions(b.unit(id)).values()].filter((r) => r.cost > 0).map((r) => r.path[r.path.length - 1]);
}

export const at = (x: number, y: number): Pos => ({ x, y });
export const posKey = key;
