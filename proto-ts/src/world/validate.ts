/**
 * World checker: every map, NPC, object, exit, trigger and dialogue node points at something real,
 * sits on a square the party can reach, and every talk can end. Returns one line per problem.
 */
import { MAP_ACTIONS, QUEST_STATUSES, type Condition, type Effect, type FlagDef, type Story, type Value } from '../story/types';
import { key, legendOf, parseField, reachable, squaresApart, walkable } from './field';
import { KNOWN, OBJECT_KINDS, REGION_KINDS, TERRAINS, type DialogueCondition, type DialogueTree, type Pos, type World } from './types';
import { TEXT_VARS } from './dialogue';
import { SKILLS } from '../rpg/srd';
import { spritePixels } from '../rpg/sprites';

export { KNOWN };

const FACING_SET = new Set(['up', 'down', 'left', 'right']);
const SHAPES = new Set(['circle', 'diamond', 'square', 'hex']);

export function validateWorld(world: World, story: Story, known: typeof KNOWN = KNOWN): string[] {
  const errors: string[] = [];
  const err = (where: string, msg: string): void => {
    errors.push(`${where}: ${msg}`);
  };
  for (const id of Object.keys(world.flags)) if (story.flags[id]) err(`world flag ${id}`, 'already a story flag; pick another id');
  const flags: Record<string, FlagDef> = { ...story.flags, ...world.flags };
  const questIds = new Set(story.quests.map((q) => q.id));
  const choiceIds = new Set(story.choices.map((c) => c.id));
  const cutsceneIds = new Set(story.cutscenes.map((c) => c.id));
  const battleIds = new Set([...known.battles, ...story.maps.map((m) => m.id)]);
  const mapIds = new Set(Object.keys(world.maps));

  const checkValue = (where: string, flag: string, v: Value): void => {
    const def = flags[flag];
    if (!def) return err(where, `unknown flag "${flag}"`);
    if (def.type === 'bool' && typeof v !== 'boolean') err(where, `flag "${flag}" needs true or false, got ${JSON.stringify(v)}`);
    if (def.type === 'int' && !Number.isInteger(v)) err(where, `flag "${flag}" needs a whole number, got ${JSON.stringify(v)}`);
    if (def.type === 'enum' && !def.values?.includes(String(v))) err(where, `flag "${flag}" has no value "${v}"`);
  };

  const checkCond = (where: string, c: DialogueCondition | undefined, tree?: DialogueTree): void => {
    if (!c) return;
    if (typeof c !== 'object') return err(where, 'condition must be a map');
    if ('all' in c) return c.all.forEach((x) => checkCond(where, x, tree));
    if ('any' in c) return c.any.forEach((x) => checkCond(where, x, tree));
    if ('none' in c) return c.none.forEach((x) => checkCond(where, x, tree));
    if ('memory' in c) {
      if (!tree) return err(where, 'memory tests work only in dialogue');
      if (!['met', 'standing', 'lastPlace'].includes(c.memory)) return err(where, `unknown memory "${c.memory}"`);
      if (c.memory === 'lastPlace') for (const v of [c.is, c.not, ...(c.in ?? [])]) if (v !== undefined && !mapIds.has(String(v))) err(where, `unknown map "${v}"`);
      return;
    }
    if ('seen' in c) {
      if (!tree) return err(where, 'seen tests work only in dialogue');
      const nodeId = c.seen.split('.')[0];
      if (!tree.nodes.some((n) => n.id === nodeId)) err(where, `seen: unknown node "${c.seen}"`);
      return;
    }
    if ('here' in c) {
      if (!mapIds.has(c.here)) err(where, `here: unknown map "${c.here}"`);
      return;
    }
    const sc = c as Condition;
    if ('quest' in sc) {
      if (!questIds.has(sc.quest)) err(where, `unknown quest "${sc.quest}"`);
      if (!QUEST_STATUSES.includes(sc.is)) err(where, `unknown quest status "${sc.is}"`);
      return;
    }
    if ('party_has' in sc) return;
    if (!('flag' in sc)) return err(where, 'condition has no flag, quest, party_has, memory, seen, here, all, any or none');
    const def = flags[sc.flag];
    if (!def) return err(where, `unknown flag "${sc.flag}"`);
    for (const v of [sc.is, sc.not, ...(sc.in ?? [])]) if (v !== undefined) checkValue(where, sc.flag, v);
    if ((sc.gte !== undefined || sc.lte !== undefined) && def.type !== 'int') err(where, `gte/lte need an int flag, "${sc.flag}" is ${def.type}`);
  };

  const checkEffects = (where: string, effects: Effect[] | undefined): void => {
    if (effects === undefined) return;
    if (!Array.isArray(effects)) return err(where, 'effects must be a list');
    for (const e of effects) {
      const keys = Object.keys(e);
      if (keys.length !== 1) { err(where, `an effect needs exactly one key, got ${keys.join(', ') || 'none'}`); continue; }
      if ('set' in e) for (const [k, v] of Object.entries(e.set)) checkValue(where, k, v);
      else if ('add' in e) for (const [k, n] of Object.entries(e.add)) {
        if (flags[k]?.type !== 'int') err(where, `add needs an int flag, "${k}" is ${flags[k]?.type ?? 'unknown'}`);
        if (!Number.isInteger(n)) err(where, `add ${k} needs a whole number`);
      }
      else if ('quest' in e) for (const [q, s] of Object.entries(e.quest)) {
        if (!questIds.has(q)) err(where, `unknown quest "${q}"`);
        if (!QUEST_STATUSES.includes(s)) err(where, `unknown quest status "${s}"`);
      }
      else if ('cutscene' in e) { if (!cutsceneIds.has(e.cutscene)) err(where, `unknown cutscene "${e.cutscene}"`); }
      else if ('offer' in e) { if (!choiceIds.has(e.offer)) err(where, `unknown choice "${e.offer}"`); }
      else if ('battle' in e) { if (!battleIds.has(e.battle)) err(where, `unknown battle "${e.battle}"`); }
      else if ('map' in e) { if (!(MAP_ACTIONS as readonly string[]).includes(e.map)) err(where, `unknown map action "${e.map}"`); }
      else if ('check' in e) {
        checkEffects(`${where} (check success)`, e.check.on_success);
        checkEffects(`${where} (check fail)`, e.check.on_fail);
      }
      else err(where, `unknown effect "${keys[0]}"`);
    }
  };

  const checkOpens = (where: string, o: { shop?: string; respec?: string } | undefined): void => {
    if (!o) return;
    if (o.shop !== undefined && !known.shops.includes(o.shop)) err(where, `unknown shop "${o.shop}"`);
    if (o.respec !== undefined && !known.respec.includes(o.respec)) err(where, `unknown respec view "${o.respec}"`);
  };

  // ---- NPC registry
  for (const [id, n] of Object.entries(world.npcs)) {
    const w = `npc ${id}`;
    if (!n.name) err(w, 'needs a name');
    if (!n.look?.color) err(w, 'needs look.color');
    if (n.look && !SHAPES.has(n.look.shape)) err(w, `unknown shape "${n.look.shape}"`);
    const sheets = typeof __SPRITE_FILES__ === 'undefined' ? [] : __SPRITE_FILES__;
    if (n.look?.sprite !== undefined && !spritePixels(n.look.sprite).length && !sheets.includes(`${n.look.sprite}.json`)) err(w, `unknown sprite "${n.look.sprite}"`);
    if (!mapIds.has(n.home)) err(w, `home "${n.home}" is not a field map`);
    if (!n.codex) err(w, 'needs a codex id');
    if (!world.dialogues[id]) err(w, 'has no dialogue tree');
  }

  // ---- maps
  for (const map of Object.values(world.maps)) {
    const mw = `map ${map.id}`;
    if (!map.title) err(mw, 'needs a title');
    if (!map.tiles.length) { err(mw, 'has no tiles'); continue; }
    const width = map.tiles[0].length;
    map.tiles.forEach((row, y) => {
      if (row.length !== width) err(mw, `row ${y} is ${row.length} wide, row 0 is ${width}`);
    });
    const f = parseField(map);
    const legendChars = new Set(Object.keys(legendOf(map)));
    map.tiles.forEach((row, y) => [...row].forEach((ch, x) => {
      if (!legendChars.has(ch)) err(mw, `square ${x},${y} has "${ch}", which is not in the legend`);
    }));
    for (const t of Object.values(map.legend ?? {})) if (!TERRAINS.includes(t)) err(mw, `legend has unknown terrain "${t}"`);

    const ids = new Set<string>();
    const blockers = new Set<string>();
    const place = (kind: string, p: Pos & { id: string }): void => {
      const w = `${mw} ${kind} ${p.id}`;
      if (!p.id) err(`${mw} ${kind}`, 'needs an id');
      if (ids.has(p.id)) err(w, 'duplicate id on this map');
      ids.add(p.id);
      if (!Number.isInteger(p.x) || !Number.isInteger(p.y) || p.x < 0 || p.y < 0 || p.x >= f.w || p.y >= f.h) err(w, `square ${p.x},${p.y} is outside the map`);
      else if (!walkable(f, p.x, p.y)) err(w, `square ${p.x},${p.y} is not walkable terrain`);
    };
    map.spawns.forEach((s) => { place('spawn', s); if (!FACING_SET.has(s.facing)) err(`${mw} spawn ${s.id}`, `unknown facing "${s.facing}"`); });
    map.exits.forEach((e) => place('exit', e));
    map.npcs.forEach((n) => { place('npc', n); blockers.add(key(n.x, n.y)); });
    map.objects.forEach((o) => { place('object', o); blockers.add(key(o.x, o.y)); });
    map.triggers.forEach((t) => place('trigger', t));
    if (!map.spawns.length) err(mw, 'needs at least one spawn');

    const busy = new Set([...blockers]);
    // A spawn may share a square with a blocker that has a `when` (a barred gate): the way in is shut while it stands.
    const alwaysThere = new Set([...map.npcs.filter((n) => !n.when), ...map.objects.filter((o) => !o.when)].map((p) => key(p.x, p.y)));
    for (const s of map.spawns) {
      if (alwaysThere.has(key(s.x, s.y))) err(`${mw} spawn ${s.id}`, 'stands on an NPC or object');
      if (map.exits.some((e) => e.x === s.x && e.y === s.y)) err(`${mw} spawn ${s.id}`, 'stands on an exit (the party would bounce)');
      if (map.triggers.some((t) => t.x === s.x && t.y === s.y)) err(`${mw} spawn ${s.id}`, 'stands on a battle trigger');
    }
    for (const e of [...map.exits, ...map.triggers]) if (busy.has(key(e.x, e.y))) err(`${mw} ${e.id}`, 'an NPC or object stands on it');

    for (const e of map.exits) {
      const target = world.maps[e.to];
      if (!target) { err(`${mw} exit ${e.id}`, `leads to unknown map "${e.to}"`); continue; }
      const s = target.spawns.find((x) => x.id === e.spawn);
      if (!s) { err(`${mw} exit ${e.id}`, `map ${e.to} has no spawn "${e.spawn}"`); continue; }
      if (!walkable(parseField(target), s.x, s.y)) err(`${mw} exit ${e.id}`, `spawn ${e.to}.${e.spawn} is not walkable`);
    }

    // Reachability from the first spawn, with every NPC and object that always stands (no `when`). A blocker with a
    // `when` (the barred south gate) comes and goes with the story, so it may close a way for a while.
    if (map.spawns[0]) {
      const always = new Set([...map.npcs.filter((n) => !n.when), ...map.objects.filter((o) => !o.when)].map((p) => key(p.x, p.y)));
      const reach = reachable(f, map.spawns[0], always);
      const nextTo = (p: Pos) => [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dx, dy]) => reach.has(key(p.x + dx, p.y + dy)));
      for (const n of map.npcs) if (!nextTo(n)) err(`${mw} npc ${n.id}`, 'cannot be reached on foot from the first spawn');
      for (const o of map.objects) if (!nextTo(o)) err(`${mw} object ${o.id}`, 'cannot be reached on foot from the first spawn');
      for (const e of map.exits) if (!reach.has(key(e.x, e.y))) err(`${mw} exit ${e.id}`, 'cannot be reached on foot from the first spawn');
      for (const t of map.triggers) if (!reach.has(key(t.x, t.y))) err(`${mw} trigger ${t.id}`, 'cannot be reached on foot from the first spawn');
      for (const s of map.spawns) if (!reach.has(key(s.x, s.y))) err(`${mw} spawn ${s.id}`, 'cannot be reached on foot from the first spawn');
    }

    for (const n of map.npcs) {
      const w = `${mw} npc ${n.id}`;
      if (!world.npcs[n.npc]) err(w, `unknown npc "${n.npc}" (add it to world/npcs.yaml)`);
      if (!world.dialogues[n.dialogue ?? n.npc]) err(w, `no dialogue tree "${n.dialogue ?? n.npc}"`);
      if (n.facing && !FACING_SET.has(n.facing)) err(w, `unknown facing "${n.facing}"`);
      checkCond(w, n.when);
    }
    for (const o of map.objects) {
      const w = `${mw} object ${o.id}`;
      if (!OBJECT_KINDS.includes(o.kind)) err(w, `unknown kind "${o.kind}"`);
      if (!o.name) err(w, 'needs a name');
      checkCond(w, o.when);
      if (o.kind === 'sign' && !o.text) err(w, 'a sign needs text');
      if (o.kind === 'chest') {
        if (!o.flag) err(w, 'a chest needs a flag that marks it opened');
        else if (flags[o.flag]?.type !== 'bool') err(w, `chest flag "${o.flag}" must be a bool flag`);
        if (!o.loot) err(w, 'a chest needs loot');
        if (o.loot?.gold !== undefined && !Number.isInteger(o.loot.gold)) err(w, 'loot gold needs a whole number');
      }
      if (o.kind === 'shop' && !known.shops.includes(o.ref ?? '')) err(w, `unknown shop "${o.ref}"`);
      if (o.kind === 'shrine' && !known.respec.includes(o.ref ?? '')) err(w, `unknown respec view "${o.ref}"`);
    }
    for (const t of map.triggers) {
      const w = `${mw} trigger ${t.id}`;
      if (!battleIds.has(t.battle)) err(w, `unknown battle "${t.battle}"`);
      checkCond(w, t.when);
      checkEffects(`${w} on_win`, t.on_win);
      if (t.near !== undefined) {
        // A roaming foe group (D-355): a figure, fought once, and out of range of every way onto the map.
        const sheets = typeof __SPRITE_FILES__ === 'undefined' ? [] : __SPRITE_FILES__;
        if (!t.foe) err(w, 'a roaming group needs a foe figure');
        else if (!spritePixels(t.foe).length && !sheets.includes(`${t.foe}.json`)) err(w, `unknown foe figure "${t.foe}"`);
        if (!t.once) err(w, 'a roaming group needs once: true');
        if (!Number.isInteger(t.near) || t.near < 1) err(w, 'near needs a whole number of squares, 1 or more');
        for (const p of [...map.spawns, ...map.exits]) if (squaresApart(t, p) <= t.near) err(w, `is within ${t.near} squares of ${p.id}, so the party would arrive in its range`);
      }
    }
  }

  // ---- dialogue
  for (const tree of Object.values(world.dialogues)) {
    const tw = `dialogue ${tree.id}`;
    if (!world.npcs[tree.npc]) err(tw, `unknown npc "${tree.npc}"`);
    const nodeIds = new Set<string>();
    for (const n of tree.nodes) {
      if (nodeIds.has(n.id)) err(tw, `duplicate node "${n.id}"`);
      nodeIds.add(n.id);
    }
    const roots = tree.nodes.filter((n) => n.root);
    if (!roots.some((n) => !n.when && !n.once)) err(tw, 'needs a root node with no when and no once, so a talk can always start');
    const gotos = (n: (typeof tree.nodes)[number]): string[] => [
      ...(n.options ?? []).filter((o) => o.goto && !o.end && !o.opens).map((o) => o.goto!),
      ...Object.values(n.after ?? {}).filter((o) => o.goto && !o.end && !o.opens).map((o) => o.goto!),
    ];
    for (const n of tree.nodes) {
      const w = `${tw} node ${n.id}`;
      if (!Array.isArray(n.lines) || !n.lines.length) err(w, 'needs at least one line');
      checkCond(w, n.when, tree);
      (n.lines ?? []).forEach((l, i) => {
        if (typeof l !== 'string') checkCond(`${w} line ${i + 1}`, l.when, tree);
        const text = typeof l === 'string' ? l : l.text;
        for (const m of String(text ?? '').matchAll(/\{([a-zA-Z_0-9]+)\}/g)) {
          if (m[1] !== 'name' && m[1] !== 'lastPlace' && !(m[1] in TEXT_VARS)) err(`${w} line ${i + 1}`, `unknown {${m[1]}} (known: name, lastPlace, ${Object.keys(TEXT_VARS).join(', ')})`);
        }
      });
      if (n.choice !== undefined) {
        const c = story.choices.find((x) => x.id === n.choice);
        if (!c) err(w, `unknown choice "${n.choice}"`);
        for (const [opt, f] of Object.entries(n.after ?? {})) {
          if (opt !== '_' && c && !c.options.some((o) => o.id === opt)) err(w, `after: choice ${n.choice} has no option "${opt}"`);
          checkEffects(`${w} after ${opt}`, f.effects);
          checkOpens(`${w} after ${opt}`, f.opens);
        }
      } else if (n.after) err(w, 'after needs a choice');
      (n.options ?? []).forEach((o, i) => {
        const ow = `${w} option ${i + 1}`;
        if (!o.text) err(ow, 'needs text');
        if (o.once && !o.id) err(ow, 'a once option needs an id');
        checkCond(ow, o.when, tree);
        checkEffects(ow, o.effects);
        checkOpens(ow, o.opens);
        // The player reads the skill and DC in the option text: they must match the check it rolls.
        for (const e of o.effects ?? []) {
          if (!('check' in e)) continue;
          const sk = SKILLS[e.check.skill];
          if (!sk) err(ow, `check uses unknown skill "${e.check.skill}"`);
          else if (!o.text?.includes(`(${sk.name} check, DC ${e.check.dc})`)) err(ow, `text must say "(${sk.name} check, DC ${e.check.dc})", the check it rolls`);
        }
        if (o.standing !== undefined && !Number.isInteger(o.standing)) err(ow, 'standing needs a whole number');
      });
      for (const g of gotos(n)) if (!nodeIds.has(g)) err(w, `goto unknown node "${g}"`);
    }
    // Every node must be able to reach an end: an option that ends (no goto, end or opens), an empty
    // option list (the runner adds Goodbye), a choice option with no goto, or a goto to such a node.
    const canEnd = new Set<string>();
    for (let changed = true; changed; ) {
      changed = false;
      for (const n of tree.nodes) {
        if (canEnd.has(n.id)) continue;
        const opts = n.options ?? [];
        const plainEnds = opts.some((o) => !o.goto || o.end || o.opens);
        const choiceDef = story.choices.find((c) => c.id === n.choice);
        const choiceEnds = !!choiceDef && choiceDef.options.some((o) => {
          const f = n.after?.[o.id] ?? n.after?._ ?? { end: true };
          return !f.goto || f.end || f.opens;
        });
        const empty = !opts.length && n.choice === undefined;
        const viaGoto = gotos(n).some((g) => canEnd.has(g));
        if (plainEnds || choiceEnds || empty || viaGoto) {
          canEnd.add(n.id);
          changed = true;
        }
      }
    }
    for (const n of tree.nodes) if (!canEnd.has(n.id)) err(`${tw} node ${n.id}`, 'loops: no option ever ends the talk');
    // Nodes nobody can reach are probably a typo.
    const linked = new Set(tree.nodes.flatMap((n) => gotos(n)));
    for (const n of tree.nodes) if (!n.root && !linked.has(n.id)) err(`${tw} node ${n.id}`, 'is not a root and no option goes to it');
  }

  // Staged cutscenes play on a field map: the map exists and every square a line names is one a character can stand on.
  for (const cs of story.cutscenes) {
    if (!cs.staged || !cs.map) continue;
    const where = `cutscene ${cs.id}`;
    const map = world.maps[cs.map];
    if (!map) {
      err(where, `unknown map "${cs.map}"`);
      continue;
    }
    const f = parseField(map);
    const stand = (sq: [number, number], what: string): void => {
      if (!walkable(f, sq[0], sq[1])) err(where, `${what} [${sq.join(', ')}] is not a square a character can stand on in ${cs.map}`);
    };
    for (const e of cs.enter ?? []) stand(e.at, `enter ${e.who}`);
    for (const line of cs.lines) {
      if ('move' in line) for (const sq of line.move.path ?? (line.move.to ? [line.move.to] : [])) stand(sq, `move ${line.move.who}`);
      if ('camera' in line && typeof line.camera.to !== 'string') {
        const [x, y] = line.camera.to;
        if (x >= f.w || y >= f.h) err(where, `camera [${x}, ${y}] is off ${cs.map}`);
      }
    }
  }
  // ---- region map (D-351): one point per field map, and a road wherever two field maps share an exit.
  if (world.region.points.length) {
    const r = world.region;
    const pts = new Map<string, (typeof r.points)[number]>();
    for (const p of r.points) {
      const w = `region point ${p.id}`;
      if (pts.has(p.id)) err(w, 'is listed twice');
      pts.set(p.id, p);
      const map = world.maps[p.id];
      if (!map) { err(w, 'is not a field map id'); continue; }
      if (!REGION_KINDS.includes(p.kind)) err(w, `unknown kind "${p.kind}"`);
      if (!(p.x >= 0 && p.x <= r.w && p.y >= 0 && p.y <= r.h)) err(w, `${p.x},${p.y} is off the ${r.w} x ${r.h} drawing`);
      if (!map.spawns.some((s) => s.id === p.spawn)) err(w, `map ${p.id} has no spawn "${p.spawn}"`);
    }
    for (const id of mapIds) if (!pts.has(id)) err(`map ${id}`, 'has no point on the region map (world/region.yaml)');
    const pair = (a: string, b: string): string => [a, b].sort().join(' and ');
    const roads = new Set<string>();
    for (const road of r.roads) {
      const w = `region road ${road.a} to ${road.b}`;
      if (!pts.has(road.a) || !pts.has(road.b)) err(w, 'joins a point that is not on the region map');
      if (roads.has(pair(road.a, road.b))) err(w, 'is listed twice');
      roads.add(pair(road.a, road.b));
    }
    const exits = new Set<string>();
    for (const map of Object.values(world.maps)) for (const e of map.exits) if (e.to !== map.id) exits.add(pair(map.id, e.to));
    for (const k of exits) if (!roads.has(k)) err(`region map`, `the field maps ${k} share an exit but have no road`);
    for (const k of roads) if (!exits.has(k)) err(`region map`, `the road between ${k} has no exit on the field`);
  }
  return errors;
}
