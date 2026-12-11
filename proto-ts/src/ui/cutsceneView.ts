import type { Session } from '../rpg/session';
import type { Cutscene, CutsceneLine } from '../story/types';
import { offered, optionsFor, promptFor, test } from '../story/engine';
import type { World } from '../world/types';
import { h, type Host } from './dom';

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

/** The lines that play now, in order, with their conditions checked as the scene goes. */
export function playable(line: CutsceneLine, session: Session): boolean {
  return test(line.when, session.state.story);
}

/**
 * Plays a story cutscene as a box at the bottom of the screen: stage lines in italics, spoken lines
 * with the speaker's name, `do` effects applied, and a story choice shown as buttons. Tap to go on.
 */
export function openCutscene(host: Host, session: Session, scene: Cutscene, opts: CutsceneOpts): () => void {
  const startBattles = session.state.story.battles.length;
  let i = 0;
  let closed = false;
  const name = h('span.dlg-name', {}, scene.title);
  const text = h('p.dlg-text', { 'data-testid': 'cutscene-text' });
  const more = h('span.dlg-more', { 'aria-hidden': 'true' }, '▼');
  const choices = h('div.dlg-options', { 'data-testid': 'cutscene-options', role: 'group' });
  const box = h('div.dlg-box', { 'data-testid': 'cutscene-box', onclick: () => next() }, h('div.dlg-chip', {}, name), text, more);
  const root = h('section.dlg.cutscene', { role: 'dialog', 'aria-label': scene.title, 'data-testid': 'cutscene' }, box, choices);
  const skip = h('button.dlg-opt', { 'data-testid': 'cutscene-skip', onclick: () => skipAll() }, h('span.dlg-opt-text', {}, 'Skip scene'));

  const close = (): void => {
    if (closed) return;
    closed = true;
    root.remove();
    document.removeEventListener('keydown', onKey, true);
    opts.onDone(session.state.story.battles.slice(startBattles));
  };

  const show = (line: CutsceneLine): boolean => {
    choices.replaceChildren();
    if ('stage' in line) {
      name.textContent = scene.title;
      text.replaceChildren(h('em', {}, line.stage));
    } else if ('say' in line) {
      name.textContent = speakerName(session, opts.world, line.say.who);
      text.textContent = line.say.text;
    } else if ('do' in line) {
      session.effects(line.do);
      return false;
    } else if ('choice' in line) {
      const choice = session.story.choices.find((c) => c.id === line.choice);
      if (!choice || !offered(choice, session.state.story)) return false;
      name.textContent = scene.title;
      text.textContent = promptFor(choice, session.state.story) || choice.title || 'Choose.';
      const list = optionsFor(choice, session.state.story);
      list.forEach((o, n) =>
        choices.append(
          h(
            'button.dlg-opt',
            {
              'data-testid': `cutscene-choice-${o.id}`,
              onclick: (e: Event) => {
                e.stopPropagation();
                session.choose(choice.id, o.id);
                choices.replaceChildren();
                next();
              },
            },
            h('span.dlg-num', {}, String(n + 1)),
            h('span.dlg-opt-text', {}, o.text ?? o.id),
          ),
        ),
      );
      more.classList.add('hidden');
      return list.length > 0;
    }
    more.classList.remove('hidden');
    choices.append(skip);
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
