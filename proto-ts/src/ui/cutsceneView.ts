import type { Session } from '../rpg/session';
import type { Look } from '../rpg/types';
import { STAGING_KINDS, type Cutscene, type CutsceneLine } from '../story/types';
import { offered, optionsFor, promptFor, test } from '../story/engine';
import type { World } from '../world/types';
import { h, type Host } from './dom';
import { face } from './portrait';

export interface CutsceneOpts {
  world: World;
  /** Called after the last line, with the battles the cutscene queued (in order). */
  onDone(battles: string[]): void;
}

/** Who speaks a line: an NPC name, or the party member in that story slot. */
export function speakerName(session: Session, world: World, who: string): string {
  if (who.startsWith('party.')) {
    const role = who.slice(6);
    const members = session.state.party.members;
    const m = members.find((c) => c.role === role) ?? members.find((c) => c.hp > 0) ?? members[0];
    return m?.name ?? 'You';
  }
  return world.npcs[who]?.name ?? who;
}

/** How a speaker looks: the NPC's look, or the look of the party member in that slot. */
export function speakerLook(session: Session, world: World, who: string): Look | undefined {
  if (who.startsWith('party.')) {
    const role = who.slice(6);
    const members = session.state.party.members;
    return (members.find((c) => c.role === role) ?? members.find((c) => c.hp > 0) ?? members[0])?.look;
  }
  return world.npcs[who]?.look;
}

/** A line that only moves the characters (it plays in a staged cutscene; the box skips it). */
export const isStaging = (line: CutsceneLine): boolean => STAGING_KINDS.some((k) => k in line);

/**
 * The buttons of a story choice, numbered. Returns null when the choice is not offered now.
 * onPick runs after the session records the pick.
 */
export function choiceButtons(session: Session, id: string, onPick: () => void): { prompt: string; buttons: HTMLElement[] } | null {
  const choice = session.story.choices.find((c) => c.id === id);
  if (!choice || !offered(choice, session.state.story)) return null;
  const list = optionsFor(choice, session.state.story);
  if (!list.length) return null;
  const buttons = list.map((o, n) =>
    h(
      'button.dlg-opt.is-choice',
      {
        'data-testid': `cutscene-choice-${o.id}`,
        onclick: (e: Event) => {
          e.stopPropagation();
          session.choose(choice.id, o.id);
          onPick();
        },
      },
      h('span.dlg-num', {}, String(n + 1)),
      h('span.dlg-opt-text', {}, o.text ?? o.id),
    ),
  );
  return { prompt: promptFor(choice, session.state.story) || choice.title || 'Choose.', buttons };
}

/** The lines that play now, in order, with their conditions checked as the scene goes. */
export function playable(line: CutsceneLine, session: Session): boolean {
  return test(line.when, session.state.story);
}

/**
 * Plays a story cutscene as a panel in the middle of the screen: stage lines in italics, spoken lines
 * with the speaker's face and name, `do` effects applied, and a story choice shown as buttons. Tap to go on.
 * Staging lines (move, camera ...) are skipped here; src/ui/stagedCutscene.ts plays them on the field.
 */
export function openCutscene(host: Host, session: Session, scene: Cutscene, opts: CutsceneOpts): () => void {
  const startBattles = session.state.story.battles.length;
  let i = 0;
  let closed = false;
  const name = h('span.dlg-name', {}, scene.title);
  const chip = h('div.dlg-chip', {}, name);
  const text = h('p.dlg-text', { 'data-testid': 'cutscene-text' });
  const more = h('span.dlg-more', { 'aria-hidden': 'true' }, '▼');
  const choices = h('div.dlg-options', { 'data-testid': 'cutscene-options', role: 'group' });
  // Skip is a small corner button for a tap or Start on the pad (D-287). It is not an answer: A and the d-pad never
  // land on it, so A always goes on to the next line.
  const skip = h(
    'button.cut-skip',
    { type: 'button', tabindex: '-1', 'data-pad': 'off', 'data-testid': 'cutscene-skip', 'aria-label': 'Skip scene', onclick: (e: Event) => (e.stopPropagation(), skipAll()) },
    'Skip ▸▸',
  );
  const box = h('div.dlg-box', { 'data-testid': 'cutscene-box', onclick: () => next() }, chip, text, more, skip);
  const root = h(
    'section.dlg.cutscene',
    { role: 'dialog', 'aria-label': scene.title, 'data-testid': 'cutscene' },
    h('div.dlg-panel', {}, box, choices),
  );
  const speaker = (who: string | null): void => {
    name.textContent = who ? speakerName(session, opts.world, who) : scene.title;
    chip.replaceChildren(...(who ? [face(speakerLook(session, opts.world, who), name.textContent)] : []), name);
  };

  const close = (): void => {
    if (closed) return;
    closed = true;
    root.remove();
    document.removeEventListener('keydown', onKey, true);
    opts.onDone(session.state.story.battles.slice(startBattles));
  };

  const show = (line: CutsceneLine): boolean => {
    choices.replaceChildren();
    if (isStaging(line)) return false;
    if ('stage' in line) {
      speaker(null);
      text.replaceChildren(h('em', {}, line.stage));
    } else if ('say' in line) {
      speaker(line.say.who);
      text.textContent = line.say.text;
    } else if ('do' in line) {
      session.effects(line.do);
      return false;
    } else if ('choice' in line) {
      const c = choiceButtons(session, line.choice, () => {
        choices.replaceChildren();
        next();
      });
      if (!c) return false;
      speaker(null);
      text.textContent = c.prompt;
      choices.append(...c.buttons);
      more.classList.add('hidden');
      skip.classList.add('hidden');
      return true;
    }
    more.classList.remove('hidden');
    skip.classList.remove('hidden');
    return true;
  };

  /** Lines that are choices stop the tap-to-continue; the player must pick. */
  const waitingForChoice = (): boolean => choices.querySelector('[data-testid^="cutscene-choice-"]') !== null;

  const next = (): void => {
    if (closed || waitingForChoice()) return;
    while (i < scene.lines.length) {
      const line = scene.lines[i++];
      if (!playable(line, session)) continue;
      if (show(line)) return;
    }
    close();
  };

  /** Skip jumps to the next choice (choices are never skipped), or to the end. */
  const skipAll = (): void => {
    while (i < scene.lines.length) {
      const line = scene.lines[i];
      if (playable(line, session) && 'choice' in line) {
        next();
        return;
      }
      i++;
      if (playable(line, session) && 'do' in line) session.effects(line.do);
    }
    close();
  };

  const onKey = (e: KeyboardEvent): void => {
    if (closed) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.stopPropagation();
      e.preventDefault();
      next();
    } else if (/^[1-9]$/.test(e.key)) {
      const b = choices.querySelectorAll<HTMLButtonElement>('[data-testid^="cutscene-choice-"]')[Number(e.key) - 1];
      if (b) {
        e.stopPropagation();
        b.click();
      }
    } else if (e.key === 'Escape') {
      e.stopPropagation();
    }
  };
  document.addEventListener('keydown', onKey, true);
  host.root.append(root);
  session.logLine(`Scene: ${scene.title}`);
  next();
  return close;
}
