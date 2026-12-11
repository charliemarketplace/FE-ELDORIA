import {
  MAP_ACTIONS,
  QUEST_STATUSES,
  type Condition,
  type CutsceneLine,
  STAGING_KINDS,
  type Effect,
  type FlagDef,
  type Story,
  type Value,
} from './types';

/**
 * Checks that every reference in the story data points at something that
 * exists and that every value fits its flag. Returns one line per problem;
 * an empty list means the data is good.
 */
export function validate(story: Story, opts: { fieldFlags?: Record<string, FlagDef> } = {}): string[] {
  const errors: string[] = [];
  /** Story flags plus the field's own flags (world/flags.yaml), which the field sets and the story may read. */
  const field = opts.fieldFlags ?? {};
  const flags: Record<string, FlagDef> = { ...field, ...story.flags };
  const err = (where: string, msg: string): void => {
    errors.push(`${where}: ${msg}`);
  };
  const questIds = new Set(story.quests.map((q) => q.id));
  const cutsceneIds = new Set(story.cutscenes.map((c) => c.id));
  const mapIds = new Set(story.maps.map((m) => m.id));
  const choiceIds = new Set(story.choices.map((c) => c.id));
  const used = new Set<string>();
  const changed = new Set<string>();
  const tested = new Map<string, string>();

  const checkValue = (where: string, flag: string, v: Value) => {
    const def = flags[flag];
    if (!def) return err(where, `unknown flag "${flag}"`);
    used.add(flag);
    if (def.type === 'bool' && typeof v !== 'boolean') err(where, `flag "${flag}" needs true or false, got ${JSON.stringify(v)}`);
    if (def.type === 'int' && !Number.isInteger(v)) err(where, `flag "${flag}" needs a whole number, got ${JSON.stringify(v)}`);
    if (def.type === 'enum' && !def.values?.includes(String(v))) err(where, `flag "${flag}" has no value "${v}" (values: ${def.values?.join(', ')})`);
  };

  const checkCond = (where: string, c: Condition | undefined): void => {
    if (!c) return;
    if ('all' in c) return c.all.forEach((x) => checkCond(where, x));
    if ('any' in c) return c.any.forEach((x) => checkCond(where, x));
    if ('none' in c) return c.none.forEach((x) => checkCond(where, x));
    if ('quest' in c) {
      if (!questIds.has(c.quest)) err(where, `unknown quest "${c.quest}"`);
      if (!QUEST_STATUSES.includes(c.is)) err(where, `unknown quest status "${c.is}"`);
      return;
    }
    if ('party_has' in c) return;
    if (!('flag' in c)) return err(where, `condition has no flag, quest, party_has, all, any or none`);
    const def = flags[c.flag];
    if (!def) return err(where, `unknown flag "${c.flag}"`);
    used.add(c.flag);
    if (!tested.has(c.flag)) tested.set(c.flag, where);
    for (const v of [c.is, c.not, ...(c.in ?? [])]) if (v !== undefined) checkValue(where, c.flag, v);
    if ((c.gte !== undefined || c.lte !== undefined) && def.type !== 'int') err(where, `gte/lte need an int flag, "${c.flag}" is ${def.type}`);
  };

  const checkEffects = (where: string, effects: Effect[] | undefined): void => {
    if (!Array.isArray(effects)) return err(where, 'effects must be a list');
    for (const e of effects) {
      const keys = Object.keys(e);
      if (keys.length !== 1) { err(where, `an effect needs exactly one key, got ${keys.join(', ') || 'none'}`); continue; }
      if ('set' in e) for (const [k, v] of Object.entries(e.set)) { checkValue(where, k, v); changed.add(k); }
      else if ('add' in e) for (const [k, n] of Object.entries(e.add)) {
        if (flags[k]?.type !== 'int') err(where, `add needs an int flag, "${k}" is ${flags[k]?.type ?? 'unknown'}`);
        else { used.add(k); changed.add(k); }
        if (!Number.isInteger(n)) err(where, `add ${k} needs a whole number`);
      }
      else if ('quest' in e) for (const [q, s] of Object.entries(e.quest)) {
        if (!questIds.has(q)) err(where, `unknown quest "${q}"`);
        if (!QUEST_STATUSES.includes(s)) err(where, `unknown quest status "${s}"`);
      }
      else if ('cutscene' in e) { if (!cutsceneIds.has(e.cutscene)) err(where, `unknown cutscene "${e.cutscene}"`); }
      else if ('offer' in e) { if (!choiceIds.has(e.offer)) err(where, `unknown choice "${e.offer}"`); }
      else if ('battle' in e) { if (!mapIds.has(e.battle)) err(where, `unknown map "${e.battle}"`); }
      else if ('map' in e) { if (!(MAP_ACTIONS as readonly string[]).includes(e.map)) err(where, `unknown map action "${e.map}"`); }
      else if ('check' in e) {
        if (!Number.isInteger(e.check.dc)) err(where, 'check needs a whole-number dc');
        checkEffects(`${where} (check success)`, e.check.on_success);
        checkEffects(`${where} (check fail)`, e.check.on_fail);
      }
      else err(where, `unknown effect "${keys[0]}"`);
    }
  };

  const dup = (kind: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) { if (seen.has(id)) err(kind, `duplicate id "${id}"`); seen.add(id); }
  };
  dup('choices', story.choices.map((c) => c.id));
  dup('quests', story.quests.map((q) => q.id));
  dup('cutscenes', story.cutscenes.map((c) => c.id));
  dup('maps', story.maps.map((m) => m.id));

  for (const [id, def] of Object.entries(story.flags)) {
    if (def.type === 'enum' && !def.values?.length) err(`flag ${id}`, 'enum needs values');
    checkValue(`flag ${id} default`, id, def.default);
  }
  used.clear();

  for (const c of story.choices) {
    checkCond(`choice ${c.id}`, c.when);
    (c.prompts ?? []).forEach((p, i) => {
      checkCond(`choice ${c.id} prompt ${i + 1}`, p.when);
      if (!p.text?.trim()) err(`choice ${c.id} prompt ${i + 1}`, 'needs text');
    });
    if (!c.options?.length) err(`choice ${c.id}`, 'needs at least one option');
    dup(`choice ${c.id} options`, (c.options ?? []).map((o) => o.id));
    for (const o of c.options ?? []) {
      const w = `choice ${c.id}.${o.id}`;
      checkCond(w, o.when);
      if (!o.effects?.length) err(w, 'needs at least one effect, so the choice changes something the game can track');
      checkEffects(w, o.effects ?? []);
      if (!o.short_term || !o.long_term) err(w, 'needs short_term and long_term text');
    }
  }
  for (const q of story.quests) {
    checkCond(`quest ${q.id}`, q.unlock_when);
    if (q.on_done) checkEffects(`quest ${q.id} on_done`, q.on_done);
    if (q.on_fail) checkEffects(`quest ${q.id} on_fail`, q.on_fail);
    if (q.main && !q.goals?.length) err(`quest ${q.id}`, 'a main quest needs goals');
    if (q.main && q.unlock_when) err(`quest ${q.id}`, 'a main quest is active from the start, so it takes no unlock_when');
    if (q.main && q.later) err(`quest ${q.id}`, 'a main quest cannot be later: it is the story of this build');
    dup(`quest ${q.id} goals`, (q.goals ?? []).map((g) => g.id));
    (q.goals ?? []).forEach((g, i) => {
      if (!g.text?.trim()) err(`quest ${q.id} goal ${g.id}`, 'needs text');
      if (i === 0 && g.when) err(`quest ${q.id} goal ${g.id}`, 'the first goal takes no when, so the quest always has a goal');
      checkCond(`quest ${q.id} goal ${g.id}`, g.when);
    });
  }
  for (const cs of story.cutscenes) {
    checkCond(`cutscene ${cs.id}`, cs.when);
    cs.lines.forEach((line: CutsceneLine, i) => {
      const w = `cutscene ${cs.id} line ${i + 1}`;
      checkCond(w, line.when);
      if ('say' in line && !line.say.who.startsWith('party.') && !cs.cast.includes(line.say.who)) err(w, `speaker "${line.say.who}" is not in the cast`);
      if ('do' in line) checkEffects(w, line.do);
      if ('choice' in line && !choiceIds.has(line.choice)) err(w, `unknown choice "${line.choice}"`);
      const actor = (who: string): void => {
        if (!who.startsWith('party.') && !cs.cast.includes(who)) err(w, `"${who}" is not in the cast`);
      };
      const known = ['stage', 'say', 'do', 'choice', ...STAGING_KINDS];
      const kind = Object.keys(line).find((k) => k !== 'when');
      if (!kind || !known.includes(kind)) err(w, `unknown line "${kind}" (use ${known.join(', ')})`);
      if (!cs.staged && STAGING_KINDS.some((k) => k in line)) err(w, `${kind} lines need staged: true`);
      const square = (sq: unknown): boolean => Array.isArray(sq) && sq.length === 2 && sq.every((n) => Number.isInteger(n) && n >= 0);
      if ('move' in line) {
        actor(line.move.who);
        if (!line.move.to === !line.move.path) err(w, 'move takes to or path, not both');
        if (line.move.to && !square(line.move.to)) err(w, 'move to needs [x, y]');
        if (line.move.path && !(line.move.path.length && line.move.path.every(square))) err(w, 'move path needs [[x, y], ...]');
      }
      if ('face' in line) {
        actor(line.face.who);
        if (!['up', 'down', 'left', 'right'].includes(line.face.to)) actor(line.face.to);
      }
      if ('camera' in line && typeof line.camera.to === 'string') actor(line.camera.to);
      if ('camera' in line && typeof line.camera.to !== 'string' && !square(line.camera.to)) err(w, 'camera to needs an actor or [x, y]');
      if ('emote' in line) actor(line.emote.who);
      if ('wait' in line && !(typeof line.wait === 'number' && line.wait >= 0 && line.wait <= 5000)) err(w, 'wait is 0 to 5000 ms');
    });
    if (cs.staged && !cs.map) err(`cutscene ${cs.id}`, 'a staged cutscene needs map');
    for (const e of cs.enter ?? []) if (!cs.cast.includes(e.who)) err(`cutscene ${cs.id}`, `enter: "${e.who}" is not in the cast`);
  }
  for (const m of story.maps) {
    for (const t of m.triggers) {
      const w = `map ${m.id} trigger ${t.id}`;
      checkCond(w, t.when);
      checkEffects(w, t.do);
    }
    dup(`map ${m.id} triggers`, m.triggers.map((t) => t.id));
  }

  for (const id of Object.keys(story.flags)) if (!used.has(id)) err(`flag ${id}`, 'no choice, quest, cutscene or map uses it');
  for (const [id, where] of tested) if (!changed.has(id) && !(id in field && !(id in story.flags))) err(where, `tests flag "${id}", but no effect ever changes it`);
  return errors;
}
