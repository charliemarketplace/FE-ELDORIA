/**
 * Dialogue box at the bottom of the screen: a portrait chip, the line typing on, and numbered options.
 * The talk itself runs in src/world/dialogue.ts; this view only draws it and passes taps back.
 */
import type { Session } from '../rpg/session';
import { startDialogue, type DialogueRun, type NodeView } from '../world/dialogue';
import { loadWorld } from '../world/load';
import type { Look } from '../rpg/types';
import type { World } from '../world/types';
import { clear, h, type Host } from './dom';
import { keyEchoes } from './uiText';

export interface DialogueHooks {
  /** Open a shop (shop id). Called after the box closes. */
  shop?(shopId: string): void;
  /** Open the respec view (view id). Called after the box closes. */
  respec?(viewId: string): void;
  /** A story effect queued a cutscene (story state cutscenes list). Called after the box closes. */
  cutscene?(cutsceneId: string): void;
  /** A story effect queued a battle (story state battles list). Called after the box closes, after any cutscene. */
  battle?(battleId: string): void;
  /** The box closed (always called last). */
  closed?(): void;
}

export interface DialogueOpts {
  world?: World;
  /** Field map id where the talk happens; defaults to session.state.world.map. */
  place?: string;
}

const TYPE_MS = 22;

const initials = (name: string): string =>
  name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

function chip(name: string, look: Look | undefined): HTMLElement {
  return h(
    'div.dlg-chip',
    {},
    h(`span.dlg-face.shape-${look?.shape ?? 'circle'}`, { style: `--npc:${look?.color ?? '#888'}`, 'aria-hidden': 'true' }, initials(name)),
    h('span.dlg-name', {}, name),
  );
}

/**
 * Talk with an NPC. Story choices go through session.choose, effects through session.effects,
 * memory through src/world/dialogue.ts. Returns a function that closes the box.
 */
export function openDialogue(host: Host, session: Session, npcId: string, hooks: DialogueHooks = {}, opts: DialogueOpts = {}): () => void {
  const world = opts.world ?? loadWorld();
  const place = opts.place ?? session.state.world.map;
  const def = world.npcs[npcId];
  const story = session.state.story;
  const startCut = story.cutscenes.length;
  const startBattles = story.battles.length;
  const run: DialogueRun = startDialogue(world, session.story, session.state, npcId, place, {
    effects: (e) => session.effects(e),
    choose: (c, o) => session.choose(c, o),
    changed: () => session.update(() => {}),
  });
  if (def?.codex) session.unlock(def.codex);
  session.update(() => {});

  const text = h('p.dlg-text', { 'data-testid': 'dialogue-text', 'aria-live': 'polite' });
  const more = h('span.dlg-more', { 'aria-hidden': 'true' }, '▼');
  const box = h('div.dlg-box', { 'data-testid': 'dialogue-box', onclick: () => advance() }, chip(def?.name ?? npcId, def?.look), text, more);
  const opts$ = h('div.dlg-options', { 'data-testid': 'dialogue-options', role: 'group', 'aria-label': 'Answers' });
  const root = h('section.dlg', { role: 'dialog', 'aria-label': `Talking with ${def?.name ?? npcId}`, 'data-testid': 'dialogue' }, box, opts$);
  host.root.append(root);

  let node: NodeView | null = run.node;
  let line = 0;
  let typed = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  let closed = false;
  const instant = (): boolean => session.state.settings.reducedMotion;

  const stopTyping = (): void => {
    if (timer) clearInterval(timer);
    timer = null;
  };

  const showLine = (): void => {
    stopTyping();
    clear(opts$);
    const full = node?.lines[line] ?? '';
    if (instant() || !full) {
      typed = full.length;
      text.textContent = full;
      return lineDone();
    }
    typed = 0;
    text.textContent = '';
    more.classList.add('hidden');
    timer = setInterval(() => {
      typed = Math.min(full.length, typed + 2);
      text.textContent = full.slice(0, typed);
      if (typed >= full.length) {
        stopTyping();
        lineDone();
      }
    }, TYPE_MS);
  };

  const lineDone = (): void => {
    const last = !node || line >= node.lines.length - 1;
    more.classList.toggle('hidden', last);
    if (last) showOptions();
  };

  /** Tap on the box: finish the line, or go to the next one. */
  const advance = (): void => {
    if (!node) return;
    const full = node.lines[line] ?? '';
    if (timer) {
      stopTyping();
      typed = full.length;
      text.textContent = full;
      return lineDone();
    }
    if (line < node.lines.length - 1) {
      line += 1;
      showLine();
    }
  };

  const showOptions = (): void => {
    if (!node || opts$.childElementCount) return;
    // The first option gets focus. When the options show during a key press (reduced motion: the talk opens with
    // its options already there), the browser sends that Enter to the focused option. Ignore that echo.
    const shownAt = performance.now();
    if (node.choiceTitle) opts$.append(h('div.dlg-choice-title', {}, node.choiceTitle));
    for (const o of node.options) {
      const optButton = h(
        `button.dlg-opt${o.choice ? '.is-choice' : ''}`,
        { 'data-testid': `dialogue-option-${o.index + 1}`, onclick: (e: Event) => { e.stopPropagation(); if ((e as MouseEvent).detail === 0 && keyEchoes(shownAt, performance.now())) return; pick(o.index); } },
        h('span.dlg-num', { 'aria-hidden': 'true' }, String(o.index + 1)),
        h('span.dlg-opt-body', {}, h('span.dlg-opt-text', {}, o.text), o.choice?.hint ? h('span.dlg-hint', {}, o.choice.hint) : null),
      );
      if (!o.choice) {
        opts$.append(optButton);
        continue;
      }
      // What a choice leads to stays hidden until the player asks, one choice at a time (no spoilers by default).
      const c = o.choice;
      const outcome = h(
        'div.dlg-outcome.hidden',
        { id: `dlg-outcome-${o.index + 1}`, 'data-testid': `dialogue-outcome-${o.index + 1}` },
        c.shortTerm ? h('p', {}, h('b', {}, 'Right away: '), c.shortTerm) : null,
        c.longTerm ? h('p', {}, h('b', {}, 'Later: '), c.longTerm) : null,
      );
      const toggle = h(
        'button.dlg-lead',
        {
          type: 'button',
          'aria-expanded': 'false',
          'aria-controls': `dlg-outcome-${o.index + 1}`,
          'aria-label': 'What could this lead to?',
          title: 'What could this lead to?',
          'data-testid': `dialogue-lead-${o.index + 1}`,
          onclick: (e: Event) => {
            e.stopPropagation();
            const open = outcome.classList.toggle('hidden') === false;
            toggle.setAttribute('aria-expanded', String(open));
            toggle.classList.toggle('open', open);
          },
        },
        h('span.dlg-lead-icon', { 'aria-hidden': 'true' }, '?'),
        h('span.dlg-lead-text', {}, 'What could this lead to?'),
      );
      opts$.append(h('div.dlg-opt-wrap', {}, h('div.dlg-opt-row', {}, optButton, toggle), outcome));
    }
    (opts$.querySelector('button.dlg-opt') as HTMLButtonElement | null)?.focus({ preventScroll: true });
  };

  const pick = (i: number): void => {
    if (!node || closed) return;
    node = run.choose(i);
    if (!node) return close();
    line = 0;
    showLine();
  };

  const onKey = (e: KeyboardEvent): void => {
    if (closed) return;
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && opts$.childElementCount) {
      const opt = node?.options[n - 1];
      if (opt) {
        e.preventDefault();
        e.stopPropagation();
        pick(opt.index);
      }
    } else if ((e.key === ' ' || e.key === 'Enter') && !opts$.childElementCount) {
      e.preventDefault();
      e.stopPropagation();
      advance();
    } else if (e.key === 'Escape') {
      // Stop here: the field listens on window, and Esc there opens the menu.
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === ' ' || e.key === 'Enter') {
      // Enter or Space on a focused option clicks it; the field must not act on the same key.
      e.stopPropagation();
    }
  };
  document.addEventListener('keydown', onKey);

  function close(): void {
    if (closed) return;
    closed = true;
    stopTyping();
    run.end();
    document.removeEventListener('keydown', onKey);
    root.remove();
    const st = session.state.story;
    for (const id of st.cutscenes.slice(startCut)) hooks.cutscene?.(id);
    for (const id of st.battles.slice(startBattles)) hooks.battle?.(id);
    if (run.opens?.shop) hooks.shop?.(run.opens.shop);
    if (run.opens?.respec) hooks.respec?.(run.opens.respec);
    hooks.closed?.();
  }

  showLine();
  return close;
}

/** A sign or a note in the same box (no options but Close). Returns a close function. */
export function openNote(host: Host, title: string, body: string, onClose?: () => void): () => void {
  let done = false;
  // Enter opens a sign on desktop; the same key press then reaches the focused Close button. Ignore that echo.
  const openedAt = performance.now();
  const echo = (e: Event): boolean => (!(e instanceof MouseEvent) || e.detail === 0) && keyEchoes(openedAt, performance.now());
  const tapClose = (e: Event): void => {
    if (!echo(e)) close();
  };
  const close = (): void => {
    if (done) return;
    done = true;
    document.removeEventListener('keydown', onKey);
    root.remove();
    onClose?.();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ' || e.key === '1') {
      e.preventDefault();
      if (echo(e)) return;
      e.stopPropagation();
      close();
    }
  };
  const root = h(
    'section.dlg',
    { role: 'dialog', 'aria-label': title, 'data-testid': 'note' },
    h('div.dlg-box', { onclick: tapClose }, h('div.dlg-chip', {}, h('span.dlg-name', {}, title)), h('p.dlg-text', { 'data-testid': 'note-text' }, body)),
    h('div.dlg-options', {}, h('button.dlg-opt', { 'data-testid': 'note-close', onclick: tapClose }, h('span.dlg-num', {}, '1'), h('span.dlg-opt-text', {}, 'Close'))),
  );
  host.root.append(root);
  document.addEventListener('keydown', onKey);
  (root.querySelector('button') as HTMLButtonElement | null)?.focus({ preventScroll: true });
  return close;
}
