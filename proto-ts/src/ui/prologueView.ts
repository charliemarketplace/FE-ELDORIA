/**
 * The new-game opening (src/rpg/prologue.ts): the training question, then class choice and level-up for the
 * player's heroes after the training fight. Both windows are modal: the game cannot go on without an answer.
 * Styles in src/ui/characters.css (np-*).
 */
import { allFeats, featChoices, featSlotsAtLevel, focusWeapons, labelOf } from '../rpg/character';
import { assignRoles, heroAtLevel1, heroesFromRecruits, SUGGESTED_CLASSES, TRAINING_HATERADES, type LevelFeats } from '../rpg/prologue';
import type { Session } from '../rpg/session';
import { spriteDef } from '../rpg/sprites';
import { CLASSES, RACES, START_LEVEL } from '../rpg/srd';
import type { Character, ClassId, Recruit } from '../rpg/types';
import { clear, h, openWindow, type Host } from './dom';
import { featOptions, featPicker } from './featPicker';
import { lookFor, roleName } from './creatorView';
import { token } from './partyView';

export interface TrainingOpts {
  /** Play the training fight, with tutorial hints or without. */
  onTrain(hints: boolean): void;
  /** Go straight to class choice. */
  onSkip(): void;
}

/** "Training at the ford": who fights, and the choice to play it with hints, without, or skip it. */
export function openTraining(host: Host, session: Session, opts: TrainingOpts): () => void {
  const { body, close } = openWindow(host, { title: 'Training at the ford', id: 'prologue', modal: true });
  body.classList.add('ch-body');
  const names = session.state.party.members.filter((m) => TRAINING_HATERADES.includes(m.premadeId ?? '')).map((m) => m.name.split(' ')[0]);
  const recruits = session.state.prologue?.recruits ?? [];
  const pick = (fn: () => void) => (): void => {
    close();
    fn();
  };
  body.append(
    h('div.np-watchers', { 'aria-hidden': 'true' }, ...recruits.map((r) => token({ look: lookFor(r.sprite), name: r.name }, 40))),
    h('p', {}, `Eldoria holds its call for adventurers once a year. Miss it, and you wait a year. The city has never once waited for anybody. Your heroes are new to the road. The Haterades, another rank F party, run a practice fight at the ford, and your heroes watch from the bank.`),
    h('p', {}, `You command four of them: ${names.join(', ')}. After the fight your heroes pick their classes. After today the Haterades are your rivals.`),
    h('p.dim', {}, 'The fight uses the d20 rules of D&D 3.5e: move and attack on a grid, roll a d20 to hit, and watch out for attacks of opportunity.'),
    h('div.col.tut-ask-buttons', {},
      h('button.primary', { 'data-testid': 'prologue-hints', onclick: pick(() => opts.onTrain(true)) }, 'Train with hints'),
      h('button', { 'data-testid': 'prologue-nohints', onclick: pick(() => opts.onTrain(false)) }, 'Train without hints'),
      h('button', { 'data-testid': 'prologue-skip', onclick: pick(opts.onSkip) }, 'Skip training: I know d20 games'),
    ),
  );
  (body.querySelector('[data-testid="prologue-hints"]') as HTMLElement | null)?.focus();
  return close;
}

export interface ClassChoiceOpts {
  onDone(heroes: Character[]): void;
}

/** Order of the class buttons: the four role classes first. */
const CLASS_ORDER: ClassId[] = ['fighter', 'rogue', 'wizard', 'cleric', 'barbarian', 'paladin', 'ranger', 'sorcerer', 'bard'];

/** Pick a class for each recruit, then take them to level 3 with a feat choice per new feat. */
export function openClassChoice(host: Host, session: Session, opts: ClassChoiceOpts): () => void {
  const recruits: Recruit[] = session.state.prologue?.recruits ?? [];
  const classes: Array<ClassId | null> = recruits.map(() => null);
  const feats: LevelFeats[] = recruits.map(() => ({}));
  let page: 'classes' | 'level' = 'classes';
  const { body, close, win } = openWindow(host, { title: 'Choose classes', id: 'classes', wide: true, modal: true });
  body.classList.add('ch-body');
  const heading = win.querySelector('h2');

  const who = (r: Recruit, extra?: string): HTMLElement => {
    const race = RACES[spriteDef(r.sprite)!.race].name;
    return h('div.np-who', {}, token({ look: lookFor(r.sprite), name: r.name }, 48), h('div.col', {}, h('b', {}, r.name), h('span.dim', {}, extra ?? race)));
  };

  const classesPage = (): void => {
    const roles = classes.every((c): c is ClassId => !!c) ? assignRoles(classes as ClassId[]) : null;
    body.append(
      h('p', {}, 'Training is done. Pick a class for each hero. The class sets hit points, attacks, skills and spells.'),
      h('div.row', {}, h('button', { 'data-testid': 'classes-suggested', onclick: () => {
        recruits.forEach((_, i) => { classes[i] = classes[i] ?? SUGGESTED_CLASSES[i % SUGGESTED_CLASSES.length]; });
        render();
      } }, 'Suggested classes')),
    );
    recruits.forEach((r, i) => {
      const cur = classes[i];
      const chips = h('div.np-classes', { role: 'radiogroup', 'aria-label': `Class for ${r.name}` }, ...CLASS_ORDER.map((c) => h(`button.np-class${cur === c ? '.on' : ''}`, {
        role: 'radio', 'aria-checked': cur === c ? 'true' : 'false', 'data-testid': `classes-${i}-${c}`,
        onclick: () => { classes[i] = c; feats[i] = {}; render(); },
      }, CLASSES[c].name)));
      body.append(h('section.np-hero', { 'data-testid': `classes-hero-${i}` }, who(r), chips,
        cur ? h('p.dim.np-class-text', {}, `${CLASSES[cur].summary}${roles ? ` Story role: ${roleName(roles[i])}.` : ''}`) : h('p.dim.np-class-text', {}, 'No class yet.')));
    });
    const ready = classes.every((c) => !!c);
    body.append(h('div.row.ch-foot', {}, h('button.primary', { 'data-testid': 'classes-next', disabled: !ready, onclick: () => { page = 'level'; render(); } },
      ready ? 'Next: level up' : `Pick a class for every hero (${classes.filter((c) => !!c).length} of ${recruits.length})`)));
  };

  const levelPage = (): void => {
    const cls = classes as ClassId[];
    const roles = assignRoles(cls);
    body.append(h('p', {}, `The training earned each hero 3,000 XP: enough for level ${START_LEVEL}. Hit points and skills go up by the rules. Pick each new feat, or let the game pick.`));
    recruits.forEach((r, i) => {
      const c1 = heroAtLevel1(r, cls[i], { role: roles[i] });
      const sec = h('section.np-hero', { 'data-testid': `level-hero-${i}` }, who(r, `${labelOf(c1)} → ${START_LEVEL}`),
        h('p.dim', {}, `Feats from level 1: ${allFeats(c1).join(', ') || 'none'}.`));
      // Weapon Focus names one of the hero's starting weapons (D-305).
      const weapons = focusWeapons(c1);
      for (let level = 2; level <= START_LEVEL; level++) {
        const slots = featSlotsAtLevel(c1, level);
        for (let k = 0; k < slots.length; k++) {
          const sim = { ...c1, level };
          const mine = feats[i][level] ?? [];
          // Feats chosen at earlier levels, or in earlier slots of this level, count as prerequisites. Feats chosen in
          // later slots are taken. The slot's own choice stays in its list.
          const before = Object.entries(feats[i]).flatMap(([lv, list]) => (list ?? []).filter((f, j) => !!f && (Number(lv) < level || (Number(lv) === level && j < k))));
          const after = Object.entries(feats[i]).flatMap(([lv, list]) => (list ?? []).filter((f, j) => !!f && (Number(lv) > level || (Number(lv) === level && j > k))));
          const combat = slots[k] === 'combat';
          const legal = featChoices(sim, [...allFeats(sim), ...before], { combatOnly: combat, weapons }).filter((f) => !after.includes(f));
          const id = `level-${i}-feat-${level}-${k}`;
          sec.append(featPicker({
            testid: id,
            label: `Level ${level} feat${combat ? ' (fighter bonus: a combat feat)' : ''}`,
            options: featOptions(legal),
            value: mine[k] ?? '',
            onPick: (name) => {
              const list = [...(feats[i][level] ?? [])];
              list[k] = name;
              feats[i][level] = list;
              render();
              (document.querySelector(`[data-testid="${id}-open"]`) as HTMLElement | null)?.focus();
            },
          }));
        }
      }
      body.append(sec);
    });
    const err = h('p.bad', { role: 'alert', 'data-testid': 'classes-error' });
    body.append(err, h('div.row.ch-foot', {},
      h('button', { 'data-testid': 'classes-back', onclick: () => { page = 'classes'; render(); } }, 'Back'),
      h('button.primary', { 'data-testid': 'classes-done', onclick: () => {
        try {
          const heroes = heroesFromRecruits(recruits, cls, feats);
          close();
          opts.onDone(heroes);
        } catch (e) {
          err.textContent = (e as Error).message;
        }
      } }, `Level up and set out`)));
  };

  const render = (): void => {
    const top = body.scrollTop;
    clear(body);
    if (heading) heading.textContent = page === 'classes' ? 'Choose classes' : `Level up to ${START_LEVEL}`;
    if (page === 'classes') classesPage();
    else levelPage();
    body.scrollTop = top;
  };
  render();
  return close;
}
