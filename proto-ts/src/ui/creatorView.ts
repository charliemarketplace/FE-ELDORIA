/**
 * The hero creator: a step wizard (Race, Class, Scores, Skills and feats, Look and name, Role, Review).
 * Used for new heroes and, with `existing`, for a rebuild at the respec shrine (point buy only, same level).
 * Styles in src/ui/characters.css.
 */
import {
  autoFeatPicks, autoRanks, hateradesForSeed, randomHaterades, freshName, heroId, HERO_NAMES, defaultLook, defaultRole, derive, featDef, featPicks, featProblem, isClassSkill, labelOf, maxRanks, newCharacter,
  pointBuyCost, proficiencyProblem, racialScores, rollAbilities, sameName, sessionD6, sgn, skillPointsSpent, skillPointsTotal, slug, suggestedScores, validBuild, abilityMod,
} from '../rpg/character';
import { ITEMS, STARTING_KITS } from '../rpg/items';
import { toBagLine, type Build } from '../rpg/respec';
import type { Session } from '../rpg/session';
import { ABILITY_NAMES, CLASSES, FEATS, POINT_BUY_BUDGET, POINT_BUY_COST, RACES, SKILLS, START_LEVEL, babFor } from '../rpg/srd';
import { Rng } from '../rules/rng';
import { ABILITIES, type Abilities, type Ability, type Character, type ClassId, type Equipment, type Look, type Party, type PartyRole, type Prologue, type RaceId, type Recruit } from '../rpg/types';
import { clear, h, openWindow, type Host } from './dom';
import { DEFAULT_SQUAD, PARTY_SIZE, recruitProblems, startPrologue, SUGGESTED_RECRUITS } from '../rpg/prologue';
import { spriteDef, spriteSvg, SPRITES } from '../rpg/sprites';
import { sheetView, token } from './partyView';

export interface CreatorOpts {
  onDone(c: Character, build: Build): void;
  /** Rebuild this hero (respec): keeps name, level, XP and gear; point buy only. */
  existing?: Character;
  title?: string;
  /** Preset for a new hero's party role (and its usual class). */
  role?: PartyRole;
  /** Level for a new hero (default 3). */
  level?: number;
  /** Ids already used in the party, so a new hero gets a fresh one. */
  takenIds?: string[];
  /** Names already used in the party: the suggested name skips them and a repeat is refused. */
  takenNames?: string[];
  /** Dice for "Roll 4d6" when there is no session yet. */
  d6?: () => number;
  onClose?: () => void;
}

const STEPS = ['Race', 'Class', 'Scores', 'Skills', 'Look', 'Role', 'Review'] as const;
const STEP_TITLES: Record<(typeof STEPS)[number], string> = {
  Race: 'Choose a race', Class: 'Choose a class', Scores: 'Ability scores', Skills: 'Skills and feats', Look: 'Look and name', Role: 'Role in the party', Review: 'Review',
};

const COLORS = ['#4f86c6', '#c0503c', '#6bbf59', '#e0b84a', '#8a6fe0', '#c46fc4', '#3fb8b0', '#e07f3c'];
const SHAPES: Look['shape'][] = ['circle', 'diamond', 'square', 'hex'];

const ROLE_TEXT: Record<PartyRole, { name: string; text: string; cls: ClassId }> = {
  lead: { name: 'Lead', text: 'Speaks for the party and stands in front. Best for a fighter, barbarian or paladin.', cls: 'fighter' },
  scout: { name: 'Scout', text: 'Goes first, finds traps and sneaks. Best for a rogue or ranger.', cls: 'rogue' },
  caster: { name: 'Caster', text: 'Knows magic and lore. Best for a wizard, sorcerer or bard.', cls: 'wizard' },
  healer: { name: 'Healer', text: 'Tends wounds and knows the gods. Best for a cleric or paladin.', cls: 'cleric' },
};
export const roleClass = (r: PartyRole): ClassId => ROLE_TEXT[r].cls;
export const roleName = (r: PartyRole): string => ROLE_TEXT[r].name;

const NAMES = HERO_NAMES;

const abilityShort = (a: Ability): string => a.toUpperCase();

interface Draft {
  name: string;
  race: RaceId;
  cls: ClassId;
  base: Abilities;
  method: 'pointBuy' | 'rolled';
  /** Rolled values, in roll order (for display). */
  pool: number[] | null;
  increases: Ability[];
  ranks: Record<string, number> | null;
  feats: string[] | null;
  look: Look;
  role: PartyRole;
}

/** Open the creator. Returns a close function. */
export function openCreator(host: Host, session: Session | null, opts: CreatorOpts): () => void {
  const ex = opts.existing;
  const level = ex?.level ?? opts.level ?? START_LEVEL;
  const respecMode = !!ex;
  const startRole = ex?.role ?? opts.role ?? 'lead';
  const startCls = ex?.cls ?? roleClass(startRole);
  const startRace: RaceId = ex?.race ?? 'human';
  const steps = Math.floor(level / 4);
  let nameIdx = 0;
  const d: Draft = {
    name: ex?.name ?? freshName(startRace, opts.takenNames ?? []),
    race: startRace,
    cls: startCls,
    base: ex && ex.method === 'pointBuy' && level < 4 ? { ...ex.base } : suggestedScores(startCls),
    method: 'pointBuy',
    pool: null,
    increases: Array.from({ length: steps }, () => CLASSES[startCls].keyAbilities[0]),
    ranks: null,
    feats: null,
    look: ex ? { ...ex.look } : defaultLook(startRole),
    role: startRole,
  };
  let step = 0;
  const fallback = new Rng(0x5eed);
  const d6 = opts.d6 ?? (session ? sessionD6(session) : () => fallback.die(6));

  const { body, close } = openWindow(host, { title: opts.title ?? (respecMode ? `Rebuild ${ex!.name}` : 'New hero'), id: 'creator', wide: true, onClose: opts.onClose });
  body.classList.add('ch-body');
  const nav = h('nav.ch-steps', { 'aria-label': 'Steps', 'data-testid': 'creator-steps' });
  const main = h('div.ch-step', { 'data-testid': 'creator-main' });
  const foot = h('div.row.ch-foot');
  body.append(nav, main, foot);

  /** Gear the draft keeps: a rebuild keeps what the new class can use (the rest goes to the bag); a new hero gets the class kit. */
  const equipment = (): Equipment => {
    if (!ex) return { ...STARTING_KITS[d.cls].equipment };
    const out: Equipment = {};
    for (const [slot, itemId] of Object.entries(ex.equipment) as Array<[keyof Equipment, string | undefined]>) {
      if (itemId && ITEMS[itemId] && !proficiencyProblem({ cls: d.cls, race: d.race }, ITEMS[itemId])) out[slot] = itemId;
    }
    return out;
  };
  const toBag = (): string[] => (ex ? Object.values(ex.equipment).filter((i): i is string => !!i && !Object.values(equipment()).includes(i)) : []);
  const finalBase = (): Abilities => {
    const b = { ...d.base };
    for (const a of d.increases) b[a] += 1;
    return b;
  };
  const shell = () => ({ cls: d.cls, race: d.race, level, base: finalBase(), equipment: equipment(), increases: steps ? [...d.increases] : undefined });
  const ranks = (): Record<string, number> => d.ranks ?? autoRanks(shell());
  const feats = (): string[] => d.feats ?? autoFeatPicks(shell());
  const id = (): string => {
    if (ex) return ex.id;
    return heroId(d.name, opts.takenIds ?? []);
  };
  const draftChar = (): Character => {
    const c = newCharacter({
      id: id(), name: d.name.trim() || 'Hero', race: d.race, cls: d.cls, level, base: finalBase(), method: respecMode ? 'pointBuy' : d.method,
      ranks: ranks(), feats: feats(), equipment: equipment(), look: d.look, role: d.role, xp: ex?.xp, increases: steps ? [...d.increases] : undefined,
    });
    if (ex) c.respecs = ex.respecs;
    return c;
  };
  const build = (): Build => ({ race: d.race, cls: d.cls, base: { ...d.base }, ranks: ranks(), feats: feats(), increases: [...d.increases], look: { ...d.look }, role: d.role });
  const problems = (): string[] => {
    const c = draftChar();
    const out = validBuild(level >= 4 && d.method === 'pointBuy' ? { ...c, method: 'premade' } : c);
    if (d.method === 'pointBuy' && pointBuyCost(d.base) > POINT_BUY_BUDGET) out.unshift(`The scores cost ${pointBuyCost(d.base)} points; the budget is ${POINT_BUY_BUDGET}.`);
    if (!d.name.trim()) out.unshift('The hero needs a name.');
    else if (!ex && (opts.takenNames ?? []).some((n) => sameName(n, d.name))) out.unshift(`Another hero in the party is already called ${d.name.trim()}. Pick another name.`);
    return [...new Set(out)];
  };
  /** Race or class changed: skills and feats go back to automatic picks. */
  const resetPicks = (): void => {
    d.ranks = null;
    d.feats = null;
  };

  const card = (sel: boolean, testid: string, onclick: () => void, ...kids: Array<Node | string | null>): HTMLElement =>
    h(`button.ch-card${sel ? '.on' : ''}`, { 'data-testid': testid, 'aria-pressed': sel ? 'true' : 'false', onclick }, ...kids);

  // ---------------------------------------------------------------- steps

  const raceStep = (): void => {
    const grid = h('div.ch-cards');
    for (const r of Object.values(RACES)) {
      const adj = ABILITIES.filter((a) => r.adj[a]).map((a) => `${sgn(r.adj[a]!)} ${abilityShort(a)}`).join(', ') || 'No ability changes';
      grid.append(card(d.race === r.id, `creator-race-${r.id}`, () => {
        d.race = r.id;
        if (!ex && Object.values(NAMES).flat().includes(d.name)) d.name = freshName(d.race, opts.takenNames ?? []);
        resetPicks();
        render();
        showChosen();
      }, h('b', {}, r.name), h('span.tag', {}, `${adj} · ${r.size} · ${r.speed} ft.`), h('p', {}, r.summary), h('p.ch-battle', {}, `In battle: ${r.inBattle}`),
      d.race === r.id ? h('ul.ch-list', {}, ...r.traits.map((t) => h('li', {}, t)), h('li', {}, `Favored class: ${r.favoredClass === 'any' ? 'any' : CLASSES[r.favoredClass].name}`)) : null));
    }
    main.append(grid);
  };

  const classStep = (): void => {
    const grid = h('div.ch-cards');
    for (const c of Object.values(CLASSES)) {
      const saves = c.goodSaves.map((s) => ({ fort: 'Fort', ref: 'Reflex', will: 'Will' })[s]).join(' and ');
      const bab = { good: 'full', average: '3/4', poor: '1/2' }[c.bab];
      grid.append(card(d.cls === c.id, `creator-class-${c.id}`, () => {
        if (d.cls !== c.id && !ex) d.base = suggestedScores(c.id);
        d.cls = c.id;
        resetPicks();
        render();
        showChosen();
      }, h('b', {}, c.name), h('span.tag', {}, `d${c.hitDie} HP · ${bab} attack · good ${saves}`), h('p', {}, c.summary), h('p.ch-battle', {}, `In battle: ${c.inBattle}`),
      d.cls === c.id ? h('ul.ch-list', {}, ...Object.entries(c.features).filter(([l]) => Number(l) <= level).flatMap(([l, fs]) => fs.map((f) => h('li', {}, `Level ${l}: ${f}`)))) : null));
    }
    main.append(grid);
  };

  const scoresStep = (): void => {
    const final = racialScores({ base: finalBase(), race: d.race });
    if (!respecMode) {
      main.append(h('div.row.ch-tabs', { role: 'tablist' },
        h(`button${d.method === 'pointBuy' ? '.on' : ''}`, { role: 'tab', 'aria-selected': d.method === 'pointBuy' ? 'true' : 'false', 'data-testid': 'creator-method-pointBuy', onclick: () => {
          d.method = 'pointBuy';
          d.base = suggestedScores(d.cls);
          d.pool = null;
          resetPicks();
          render();
        } }, 'Point buy (25)'),
        h(`button${d.method === 'rolled' ? '.on' : ''}`, { role: 'tab', 'aria-selected': d.method === 'rolled' ? 'true' : 'false', 'data-testid': 'creator-method-rolled', onclick: () => {
          d.method = 'rolled';
          if (!d.pool) roll();
          render();
        } }, 'Roll 4d6'),
      ));
    } else {
      main.append(h('p.dim', {}, 'The Stillwater Font rebuilds with point buy: 25 points.'));
    }
    if (d.method === 'pointBuy') {
      const left = POINT_BUY_BUDGET - pointBuyCost(d.base);
      main.append(h('p', { 'data-testid': 'creator-points' }, h('b', { class: left < 0 ? 'bad' : 'gold' }, `${left}`), ` of ${POINT_BUY_BUDGET} points left. Scores go from 8 to 18; high scores cost more.`));
      if (left === 0) main.append(h('p.ch-note', { 'data-testid': 'creator-points-spent' }, `All ${POINT_BUY_BUDGET} points are spent. Lower a score to free points, then raise another.`));
      if (left < 0) main.append(h('p.bad', { 'data-testid': 'creator-points-over' }, `The scores cost ${-left} more points than you have. Lower a score.`));
      main.append(h('button', { 'data-testid': 'creator-suggest-scores', onclick: () => { d.base = suggestedScores(d.cls); resetPicks(); render(); } }, `Suggested for a ${CLASSES[d.cls].name.toLowerCase()}`));
    } else {
      main.append(h('p', {}, `Rolled: ${d.pool?.join(', ')}. Each is the best three of four d6. Use the arrows to swap scores between abilities.`),
        h('div.row', {},
          h('button', { 'data-testid': 'creator-roll', onclick: () => { roll(); render(); } }, 'Roll again'),
          h('button', { 'data-testid': 'creator-sort', onclick: () => { sortForClass(); render(); } }, `Best for a ${CLASSES[d.cls].name.toLowerCase()}`)));
    }
    const table = h('div.ch-scores', { 'data-testid': 'creator-scores' });
    ABILITIES.forEach((a, i) => {
      const v = d.base[a];
      const key = CLASSES[d.cls].keyAbilities.includes(a);
      const controls = d.method === 'pointBuy'
        ? [
          h('button.ch-pm', { 'aria-label': `Lower ${ABILITY_NAMES[a]}`, 'data-testid': `creator-minus-${a}`, disabled: v <= 8, onclick: () => { d.base[a] -= 1; resetPicks(); render(); } }, '−'),
          h('b.ch-score', {}, String(v)),
          h('button.ch-pm', { 'aria-label': `Raise ${ABILITY_NAMES[a]}`, 'data-testid': `creator-plus-${a}`, disabled: v >= 18 || POINT_BUY_COST[v + 1] - POINT_BUY_COST[v] > POINT_BUY_BUDGET - pointBuyCost(d.base),
            onclick: () => { d.base[a] += 1; resetPicks(); render(); } }, '+'),
        ]
        : [
          h('button.ch-pm', { 'aria-label': `Swap ${ABILITY_NAMES[a]} with the one above`, 'data-testid': `creator-up-${a}`, disabled: i === 0, onclick: () => { swap(a, ABILITIES[i - 1]); render(); } }, '▲'),
          h('b.ch-score', {}, String(v)),
          h('button.ch-pm', { 'aria-label': `Swap ${ABILITY_NAMES[a]} with the one below`, 'data-testid': `creator-down-${a}`, disabled: i === 5, onclick: () => { swap(a, ABILITIES[i + 1]); render(); } }, '▼'),
        ];
      const racial = RACES[d.race].adj[a] ?? 0;
      table.append(h(`div.ch-score-row${key ? '.key' : ''}`, {},
        h('span.ch-score-name', {}, ABILITY_NAMES[a], key ? h('span.tag', {}, 'key') : null),
        h('span.row', {}, ...controls),
        h('span.dim', {}, d.method === 'pointBuy' ? `${POINT_BUY_COST[v] ?? '?'} pt` : ''),
        h('span', {}, racial ? `${sgn(racial)} ${RACES[d.race].name}` : ''),
        h('b', {}, `= ${final[a]} (${sgn(abilityMod(final[a]))})`),
      ));
    });
    main.append(table);
    if (steps > 0) {
      main.append(h('h4', {}, `Level ${level}: raise ${steps} abilit${steps === 1 ? 'y' : 'ies'} by 1`));
      d.increases.forEach((cur, i) => {
        main.append(h('select', { 'data-testid': `creator-increase-${i}`, 'aria-label': `Ability increase ${i + 1}`, onchange: (e: Event) => {
          d.increases[i] = (e.target as HTMLSelectElement).value as Ability;
          resetPicks();
          render();
        } }, ...ABILITIES.map((a) => h('option', { value: a, selected: a === cur }, ABILITY_NAMES[a]))));
      });
    }
  };

  const roll = (): void => {
    d.pool = rollAbilities(d6);
    d.base = Object.fromEntries(ABILITIES.map((a, i) => [a, d.pool![i]])) as Abilities;
    resetPicks();
  };
  const swap = (a: Ability, b: Ability): void => {
    [d.base[a], d.base[b]] = [d.base[b], d.base[a]];
    resetPicks();
  };
  const sortForClass = (): void => {
    const vals = ABILITIES.map((a) => d.base[a]).sort((x, y) => y - x);
    const keys = CLASSES[d.cls].keyAbilities;
    const sugg = suggestedScores(d.cls);
    const order = [...keys, ...ABILITIES.filter((a) => !keys.includes(a)).sort((x, y) => sugg[y] - sugg[x])];
    order.forEach((a, i) => { d.base[a] = vals[i]; });
    resetPicks();
  };

  const skillsStep = (): void => {
    const sim = { ...shell(), ranks: ranks() };
    const total = skillPointsTotal(sim);
    const spent = skillPointsSpent({ cls: d.cls, ranks: sim.ranks });
    main.append(h('p', { 'data-testid': 'creator-skill-points' }, h('b', { class: spent > total ? 'bad' : 'gold' }, `${total - spent}`), ` of ${total} skill points left. Class skills cost 1 point a rank, up to ${level + 3} ranks.`),
      h('button', { 'data-testid': 'creator-auto-skills', onclick: () => { d.ranks = null; render(); } }, 'Pick skills for me'));
    const list = h('div.ch-skill-edit');
    for (const sk of CLASSES[d.cls].classSkills) {
      const r = sim.ranks[sk] ?? 0;
      list.append(h('div.ch-score-row', {}, h('span.ch-score-name', {}, SKILLS[sk].name),
        h('span.row', {},
          h('button.ch-pm', { 'aria-label': `Fewer ranks in ${SKILLS[sk].name}`, 'data-testid': `creator-skill-minus-${sk}`, disabled: r <= 0, onclick: () => {
            d.ranks = { ...ranks(), [sk]: r - 1 };
            if (d.ranks[sk] <= 0) delete d.ranks[sk];
            render();
          } }, '−'),
          h('b.ch-score', {}, String(r)),
          h('button.ch-pm', { 'aria-label': `More ranks in ${SKILLS[sk].name}`, 'data-testid': `creator-skill-plus-${sk}`, disabled: r >= maxRanks(d.cls, level, sk) || spent >= total, onclick: () => {
            d.ranks = { ...ranks(), [sk]: r + 1 };
            render();
          } }, '+')),
        h('span.dim', {}, SKILLS[sk].ability.toUpperCase())));
    }
    const cross = Object.keys(sim.ranks).filter((sk) => !isClassSkill(d.cls, sk));
    if (cross.length) list.append(h('p.dim', {}, `Cross-class ranks kept: ${cross.map((sk) => `${SKILLS[sk]?.name ?? sk} ${sim.ranks[sk]}`).join(', ')}.`));
    main.append(list);

    // Feats
    const picks = featPicks(sim);
    const chosen = feats();
    const max = picks.general + picks.combat;
    main.append(h('h4', {}, `Feats: ${chosen.length} of ${max}`),
      h('p.dim', {}, picks.combat ? `${picks.combat} of these are fighter bonus feats and must be combat feats.` : 'Feats come at levels 1, 3, 6 and 9 (humans get one more).'),
      h('button', { 'data-testid': 'creator-auto-feats', onclick: () => { d.feats = null; render(); } }, 'Pick feats for me'));
    const eq = equipment();
    const weapons = [eq.weapon, eq.ranged].filter((x): x is string => !!x).map((w) => ITEMS[w].name.toLowerCase());
    const names = FEATS.flatMap((f) => (f.perWeapon ? weapons.map((w) => `${f.name} (${w})`) : [f.name]));
    const grid = h('div.ch-feats');
    const given = derive(draftChar()).feats.filter((f) => !chosen.includes(f));
    for (const name of names) {
      const on = chosen.includes(name);
      const others = chosen.filter((f) => f !== name);
      const why = featProblem(sim, name, [...others, ...given]);
      const full = !on && chosen.length >= max;
      grid.append(h(`button.ch-feat${on ? '.on' : ''}`, {
        'data-testid': `creator-feat-${slug(name)}`, 'aria-pressed': on ? 'true' : 'false', disabled: !on && (!!why || full),
        onclick: () => {
          d.feats = on ? others.filter((f) => featDef(f)?.req?.feat !== featDef(name)?.name) : [...chosen, name];
          render();
        },
      }, h('b', {}, name), h('span.dim', {}, featDef(name)?.text ?? ''), !on && why ? h('span.bad', {}, why) : null));
    }
    main.append(grid);
  };

  const lookStep = (): void => {
    const input = h('input.ch-name', { type: 'text', value: d.name, maxlength: 32, 'aria-label': 'Hero name', 'data-testid': 'creator-name', disabled: respecMode,
      oninput: (e: Event) => { d.name = (e.target as HTMLInputElement).value; preview.replaceChildren(token({ look: d.look, name: d.name }, 72), h('b', {}, d.name || '…')); } }) as HTMLInputElement;
    const preview = h('div.ch-look-preview', { 'data-testid': 'creator-look-preview' }, token({ look: d.look, name: d.name }, 72), h('b', {}, d.name));
    main.append(preview, h('label.col', {}, 'Name', input));
    if (!respecMode) {
      main.append(h('button', { 'data-testid': 'creator-suggest-name', onclick: () => {
        const list = NAMES[d.race];
        const taken = opts.takenNames ?? [];
        for (let k = 0; k < list.length; k++) {
          nameIdx = (nameIdx + 1) % list.length;
          if (!taken.some((n) => sameName(n, list[nameIdx]))) break;
        }
        d.name = list[nameIdx];
        render();
      } }, 'Suggest a name'));
    } else main.append(h('p.dim', {}, 'A rebuilt hero keeps the same name.'));
    main.append(h('h4', {}, 'Token colour'), h('div.row', {}, ...COLORS.map((c) => h(`button.ch-swatch${d.look.color === c ? '.on' : ''}`, {
      style: `--c:${c}`, 'aria-label': `Colour ${c}`, 'aria-pressed': d.look.color === c ? 'true' : 'false', 'data-testid': `creator-color-${c.slice(1)}`,
      onclick: () => { d.look = { ...d.look, color: c }; render(); },
    }))));
    main.append(h('h4', {}, 'Token shape'), h('div.row', {}, ...SHAPES.map((s) => h(`button.ch-shape-pick${d.look.shape === s ? '.on' : ''}`, {
      'aria-label': `Shape ${s}`, 'aria-pressed': d.look.shape === s ? 'true' : 'false', 'data-testid': `creator-shape-${s}`,
      onclick: () => { d.look = { ...d.look, shape: s, art: undefined }; render(); },
    }, token({ look: { color: d.look.color, shape: s }, name: s }, 32)))));
  };

  const roleStep = (): void => {
    main.append(h('p', {}, 'The story asks the party\'s lead, scout, caster or healer to speak or act. Pick who this hero is.'));
    const grid = h('div.ch-cards');
    for (const r of Object.keys(ROLE_TEXT) as PartyRole[]) {
      grid.append(card(d.role === r, `creator-role-${r}`, () => { d.role = r; render(); }, h('b', {}, ROLE_TEXT[r].name), h('p', {}, ROLE_TEXT[r].text)));
    }
    main.append(grid);
    if (defaultRole(d.cls) !== d.role) main.append(h('p.dim', {}, `A ${CLASSES[d.cls].name.toLowerCase()} is usually the ${defaultRole(d.cls)}. Any choice works.`));
  };

  const reviewStep = (): void => {
    const c = draftChar();
    const p = problems();
    if (p.length) main.append(h('div.ch-problems', { role: 'alert', 'data-testid': 'creator-problems' }, h('b', {}, 'Fix these first:'), h('ul.ch-list', {}, ...p.map((x) => h('li', {}, x)))));
    const info = session ? session.state.settings.uiMode === 'informative' : true;
    main.append(sheetView(c, derive(c), info));
    main.append(h('p.dim', {}, `Base attack ${sgn(babFor(CLASSES[d.cls].bab, level))} at level ${level}. Gear: ${Object.values(c.equipment).filter(Boolean).map((i) => ITEMS[i!].name).join(', ') || 'none'}.`));
    const moved = toBag();
    if (moved.length) main.append(h('p.ch-note', { 'data-testid': 'creator-to-bag' }, `A ${CLASSES[d.cls].name.toLowerCase()} cannot use some of this gear. ${toBagLine(moved)}`));
  };

  // ---------------------------------------------------------------- frame

  /** Scroll the chosen card (class or race) into view: Wizard is the last of nine tall cards. */
  const showChosen = (): void => {
    const on = main.querySelector<HTMLElement>('.ch-card.on');
    if (on && typeof on.scrollIntoView === 'function') on.scrollIntoView({ block: 'nearest' });
  };

  const render = (): void => {
    clear(nav);
    nav.append(h('span.ch-stepcount', { 'data-testid': 'creator-step-count' }, `Step ${step + 1} of ${STEPS.length}`));
    STEPS.forEach((s, i) => nav.append(h(`button.ch-stepbtn${i === step ? '.on' : ''}`, { 'data-testid': `creator-step-${i}`, 'aria-current': i === step ? 'step' : undefined,
      'aria-label': `Step ${i + 1} of ${STEPS.length}: ${STEP_TITLES[s]}`, onclick: () => go(i) }, `${i + 1}. ${s}`)));
    clear(main);
    main.append(h('h3', {}, STEP_TITLES[STEPS[step]]), h('p.dim.ch-sum', { 'data-testid': 'creator-summary' }, `${d.name || 'Hero'}: ${labelOf({ race: d.race, cls: d.cls, level })}`));
    [raceStep, classStep, scoresStep, skillsStep, lookStep, roleStep, reviewStep][step]();
    nav.querySelector<HTMLElement>('.ch-stepbtn.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    clear(foot);
    const last = step === STEPS.length - 1;
    const bad = last ? problems() : [];
    foot.append(
      h('button', { 'data-testid': 'creator-back', disabled: step === 0, onclick: () => go(step - 1) }, 'Back'),
      last
        ? h('button.primary', { 'data-testid': 'creator-done', disabled: bad.length > 0, onclick: () => {
          const c = draftChar();
          const b = build();
          close();
          opts.onDone(c, b);
        } }, respecMode ? 'Rebuild' : 'Done')
        : h('button.primary', { 'data-testid': 'creator-next', onclick: () => go(step + 1) }, `Next: ${STEPS[step + 1]}`),
    );
  };
  /** Change step: start at the top, then bring the chosen card into view. */
  const go = (i: number): void => {
    step = Math.max(0, Math.min(STEPS.length - 1, i));
    render();
    body.scrollTop = 0;
    showChosen();
  };
  render();
  return close;
}

// ------------------------------------------------------------------ new party

export interface NewPartyOpts {
  /**
   * The party to start with. `prologue` is set for the player's own party: the training fight and class choice come
   * next. `squad` is set for the default squad (src/rpg/prologue.ts DEFAULT_SQUAD): the game starts at once with it.
   */
  onDone(start: { party: Party; prologue?: Prologue; squad?: true }): void;
  onClose?: () => void;
  /** The new run's seed. The Haterades pick comes from it (D-315); with none, the pick is random. */
  seed?: number;
}

/**
 * Start a new party (decision D-241): four heroes, each a figure and a name, who pick classes after a training fight
 * with the Haterades. The Haterades are rivals in the story. "Play as the Haterades" keeps the premade party.
 */
export function openNewParty(host: Host, _session: Session | null | undefined, opts: NewPartyOpts): () => void {
  const picks: Array<Recruit | null> = Array.from({ length: PARTY_SIZE }, () => null);
  let active = 0;
  const { body, close } = openWindow(host, { title: 'New party', id: 'newparty', wide: true, onClose: opts.onClose });
  body.classList.add('ch-body');

  const finish = (start: { party: Party; prologue?: Prologue; squad?: true }): void => {
    close();
    opts.onDone(start);
  };
  const taken = (except: number): string[] => picks.filter((p, i): p is Recruit => !!p && i !== except).map((p) => p.name);

  const choose = (): void => {
    clear(body);
    const names = DEFAULT_SQUAD.recruits.map((r) => r.name);
    const classes = DEFAULT_SQUAD.classes.map((c) => CLASSES[c].name.toLowerCase());
    body.append(h('p', {}, 'Who goes to Gravewatch Ford?'), h('div.ch-cards.ch-big', {},
      h('button.ch-card.np-default', { 'data-testid': 'newparty-default', onclick: () => finish({ ...startPrologue(DEFAULT_SQUAD.recruits), squad: true }) },
        h('b', {}, `${DEFAULT_SQUAD.name} (quick start, level ${START_LEVEL})`),
        h('div.np-watchers', { 'aria-hidden': 'true' }, ...DEFAULT_SQUAD.recruits.map((r) => token({ look: lookFor(r.sprite), name: r.name }, 40))),
        h('p', {}, `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}: a ${classes[0]}, two ${classes[1]}s and a ${classes[3]}, with their classes and feats already picked. The game starts in the market. In the story the Haterades are your rivals.`)),
      h('button.ch-card', { 'data-testid': 'newparty-custom', onclick: custom },
        h('b', {}, 'Make my party (4 heroes)'),
        h('p', {}, 'Pick a figure and a name for each hero. First you play a short training fight with the Haterades. Then your heroes pick their classes. In the story the Haterades are your rivals.')),
      h('button.ch-card', { 'data-testid': 'newparty-haterades', onclick: () => finish({ party: { mode: 'haterades', members: opts.seed === undefined ? randomHaterades() : hateradesForSeed(opts.seed), bag: {} } }) },
        h('b', {}, 'Play as the Haterades (premade, level 3)'),
        h('p', {}, 'Four ready-made heroes from the Eldoria campaign, picked at random from the seven Haterades: two fighters, a rogue, a ranger, a cleric, a bard and a sorcerer.')),
    ));
    (body.querySelector('[data-testid="newparty-default"]') as HTMLElement | null)?.focus();
  };

  const custom = (): void => {
    clear(body);
    const filled = picks.filter((p): p is Recruit => !!p);
    const problems = filled.length === PARTY_SIZE ? recruitProblems(filled) : [];
    const cur = picks[active];

    const slots = h('div.np-slots', { role: 'tablist', 'aria-label': 'Heroes', 'data-testid': 'newparty-slots' });
    picks.forEach((p, i) => {
      slots.append(h(`button.np-slot${i === active ? '.on' : ''}`, {
        role: 'tab', 'aria-selected': i === active ? 'true' : 'false', 'data-testid': `newparty-slot-${i}`,
        onclick: () => { active = i; custom(); },
      }, p ? token({ look: lookFor(p.sprite), name: p.name }, 48) : h('span.ch-token.ch-empty', { style: '--s:48px', 'aria-hidden': 'true' }),
      h('span.np-slot-name', {}, p?.name || `Hero ${i + 1}`)));
    });

    const grid = h('div.np-figures', { role: 'radiogroup', 'aria-label': `Figure for hero ${active + 1}`, 'data-testid': 'newparty-figures' });
    for (const f of SPRITES) {
      const on = cur?.sprite === f.id;
      grid.append(h(`button.np-figure${on ? '.on' : ''}`, {
        role: 'radio', 'aria-checked': on ? 'true' : 'false', 'aria-label': f.label, title: f.label, 'data-testid': `newparty-figure-${f.id}`,
        onclick: () => {
          const name = cur?.name || freshName(f.race, taken(active));
          picks[active] = { name, sprite: f.id };
          custom();
        },
      }, h('img', { src: spriteSvg(f.id), alt: '', width: 48, height: 48 }), h('span', {}, RACES[f.race].name)));
    }

    const input = h('input.ch-name', {
      type: 'text', value: cur?.name ?? '', maxlength: 32, 'aria-label': `Name of hero ${active + 1}`, 'data-testid': 'newparty-name', disabled: !cur,
      placeholder: cur ? '' : 'Pick a figure first',
      oninput: (e: Event) => {
        if (!picks[active]) return;
        picks[active] = { ...picks[active]!, name: (e.target as HTMLInputElement).value };
        slots.querySelectorAll('.np-slot-name')[active].textContent = picks[active]!.name || `Hero ${active + 1}`;
        refreshStart();
      },
    }) as HTMLInputElement;
    const suggest = h('button', { 'data-testid': 'newparty-suggest-name', disabled: !cur, onclick: () => {
      if (!cur) return;
      const race = spriteDef(cur.sprite)!.race;
      const list = HERO_NAMES[race].filter((n) => !taken(active).some((t) => sameName(t, n)));
      const at = list.findIndex((n) => sameName(n, cur.name));
      picks[active] = { ...cur, name: list[(at + 1) % list.length] ?? freshName(race, taken(active)) };
      custom();
    } }, 'Suggest a name');

    const start = h('button.primary', { 'data-testid': 'newparty-start', onclick: () => {
      const all = picks.filter((p): p is Recruit => !!p);
      if (all.length < PARTY_SIZE || recruitProblems(all).length) return;
      finish(startPrologue(all));
    } });
    const why = h('p.bad', { role: 'alert', 'data-testid': 'newparty-problems' });
    const refreshStart = (): void => {
      const all = picks.filter((p): p is Recruit => !!p);
      const bad = all.length === PARTY_SIZE ? recruitProblems(all) : [];
      (start as HTMLButtonElement).disabled = all.length < PARTY_SIZE || bad.length > 0;
      start.textContent = all.length < PARTY_SIZE ? `Start (${all.length} of ${PARTY_SIZE} heroes)` : 'Start: training fight';
      why.textContent = bad[0] ?? '';
    };

    body.append(
      h('p.dim', { 'data-testid': 'newparty-hint' }, 'Tap a hero, pick a figure and type a name. Classes come after the training fight.'),
      slots,
      h('h4', {}, `Hero ${active + 1}: figure`),
      grid,
      h('label.col', {}, `Hero ${active + 1}: name`, input),
      h('div.row', {},
        suggest,
        h('button', { 'data-testid': 'newparty-suggested', disabled: filled.length >= PARTY_SIZE, onclick: () => {
          const names = picks.filter((p): p is Recruit => !!p).map((p) => p.name);
          picks.forEach((p, i) => {
            if (p) return;
            const s = SUGGESTED_RECRUITS[i];
            const name = freshName(spriteDef(s.sprite)!.race, names, s.name);
            picks[i] = { ...s, name };
            names.push(name);
          });
          custom();
        } }, filled.length ? 'Fill empty heroes' : 'Pick for me'),
        h('button', { 'data-testid': 'newparty-back', onclick: choose }, 'Back')),
      why,
      start,
    );
    refreshStart();
    if (problems.length) why.textContent = problems[0];
  };

  choose();
  return close;
}

/** The look of a hero made from a figure: the figure, on its clothes colour. */
export function lookFor(sprite: string): Look {
  return { color: spriteDef(sprite)?.clothes ?? '#888888', shape: 'circle', sprite };
}
