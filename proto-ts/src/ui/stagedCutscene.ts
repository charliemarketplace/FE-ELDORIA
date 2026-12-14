import type { Session } from '../rpg/session';
import type { Cutscene, CutsceneLine, Square } from '../story/types';
import type { World } from '../world/types';
import { choiceButtons, playable, speakerLook, speakerName, type CutsceneOpts } from './cutsceneView';
import { h, type Host } from './dom';
import { face } from './portrait';

/** What a staged cutscene asks of the field (WorldScene implements it). */
export interface Stage {
  stageBegin(enter: Cutscene['enter'], cast: string[]): void;
  /** Page coordinates just over a cast member's head; null when they are not on the map or not on screen. */
  stageHead(who: string): { x: number; y: number } | null;
  stageMove(who: string, to: { to?: Square; path?: Square[] }): Promise<void>;
  stageFace(who: string, to: string): void;
  stageCamera(to: string | Square, ms?: number): Promise<void>;
  stageFlash(color: string): void;
  /** Finish every walk and pan in progress at once. */
  stageHurry(): void;
  stageEnd(): void;
}

const EMOTES = new Set(['!', '?', '...', '♪', '♥']);
/** How long new answers ignore taps and clicks. */
const ARM_MS = 350;

/**
 * Plays a story cutscene on the field: the characters walk and turn, the camera pans, and each spoken line
 * shows as a speech bubble over the speaker's head. Stage lines show as a caption at the top. A story choice
 * shows as the dialogue panel in the middle of the screen. A tap goes on (and ends a walk or pan at once);
 * Skip scene jumps to the next choice or the end. How to write one: story/README.md, "Staged cutscenes".
 */
export function openStagedCutscene(host: Host, session: Session, world: World, stage: Stage, scene: Cutscene, opts: CutsceneOpts): () => void {
  const startBattles = session.state.story.battles.length;
  let i = 0;
  let closed = false;
  /** The line on screen waits for a tap (a bubble or a caption). */
  let waiting = false;
  /** Running the lines (walks, pans, waits): taps hurry them instead of going on. */
  let busy = false;
  /** Skip scene: run every line at once until the next choice. */
  let skipping = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let wake: (() => void) | null = null;
  let bubbleFor: string | null = null;
  let armTimer: ReturnType<typeof setTimeout> | null = null;

  const caption = h('p.stage-caption', { 'data-testid': 'cutscene-text', 'aria-live': 'polite' });
  const bubbleName = h('span.stage-bubble-name');
  const bubbleText = h('span.stage-bubble-text');
  const bubble = h('div.stage-bubble', { 'data-testid': 'cutscene-bubble', 'aria-live': 'polite' }, bubbleName, bubbleText);
  const emote = h('div.stage-emote', { 'aria-hidden': 'true' });
  const tap = h('div.stage-tap', { 'data-testid': 'cutscene-box', onclick: () => onTap() });
  const name = h('span.dlg-name');
  const chip = h('div.dlg-chip', {}, name);
  const text = h('p.dlg-text');
  const choices = h('div.dlg-options', { 'data-testid': 'cutscene-options', role: 'group' });
  const panelBox = h('div.dlg-box', { onclick: () => onTap() }, chip, text);
  const panel = h('div.dlg-panel.stage-panel', {}, panelBox, choices);
  /**
   * The tap target carries the cutscene-box test id, as the box does in the plain cutscene. While a choice shows,
   * the panel's own box carries it instead, so a tap meant to go on lands on the line and never on an answer.
   */
  const boxId = (onPanel: boolean): void => {
    (onPanel ? tap : panelBox).removeAttribute('data-testid');
    (onPanel ? panelBox : tap).setAttribute('data-testid', 'cutscene-box');
  };
  const skip = h(
    'button.stage-skip',
    // Tap or Start on the pad only (D-287): A and the d-pad never put the cursor here, so A always goes on.
    { type: 'button', tabindex: '-1', 'data-pad': 'off', 'data-testid': 'cutscene-skip', 'aria-label': 'Skip scene', onclick: (e: Event) => (e.stopPropagation(), skipAll()) },
    'Skip ▸▸',
  );
  const root = h(
    'section.dlg.cutscene.staged',
    { role: 'dialog', 'aria-label': scene.title, 'data-testid': 'cutscene' },
    tap,
    caption,
    bubble,
    emote,
    panel,
    skip,
  );

  const clear = (): void => {
    caption.classList.remove('shown');
    bubble.classList.remove('shown');
    panel.classList.remove('shown');
    bubbleFor = null;
    choices.replaceChildren();
  };

  /** Keep the bubble and the emote over their heads while the camera and the characters move. */
  let raf = 0;
  const follow = (): void => {
    if (closed) return;
    place(bubble, bubbleFor);
    place(emote, emote.dataset.who ?? null);
    raf = requestAnimationFrame(follow);
  };
  const place = (el: HTMLElement, who: string | null): void => {
    if (!who || !el.classList.contains('shown')) return;
    const p = stage.stageHead(who);
    if (!p) return;
    const r = host.root.getBoundingClientRect();
    const w = el.offsetWidth;
    const x = Math.min(r.width - w / 2 - 8, Math.max(w / 2 + 8, p.x - r.left));
    const top = Math.max(8 + el.offsetHeight, p.y - r.top);
    el.style.left = `${x}px`;
    el.style.top = `${top}px`;
    el.style.setProperty('--tail', `${Math.min(w - 14, Math.max(14, p.x - r.left - (x - w / 2)))}px`);
  };

  const say = (who: string, line: string): void => {
    const nm = speakerName(session, world, who);
    if (stage.stageHead(who)) {
      emote.classList.remove('shown');
      bubbleName.textContent = nm;
      bubbleText.textContent = line;
      bubble.classList.add('shown');
      bubbleFor = who;
      place(bubble, who);
    } else {
      // Not on the map or not on screen: the line shows in the panel with the speaker's face.
      name.textContent = nm;
      chip.replaceChildren(face(speakerLook(session, world, who), nm), name);
      text.textContent = line;
      panel.classList.add('shown');
    }
  };

  const showEmote = (who: string, icon: string): void => {
    if (!stage.stageHead(who)) return;
    emote.textContent = EMOTES.has(icon) ? icon : '!';
    emote.dataset.who = who;
    emote.classList.remove('shown');
    void emote.offsetWidth;
    emote.classList.add('shown');
    place(emote, who);
  };

  const pause = (ms: number): Promise<void> =>
    new Promise((done) => {
      wake = () => {
        if (timer) clearTimeout(timer);
        timer = null;
        wake = null;
        done();
      };
      timer = setTimeout(() => wake?.(), ms);
    });

  /** Run one line. Returns true when it waits for a tap or a pick. */
  const run = async (line: CutsceneLine): Promise<boolean> => {
    if ('stage' in line) {
      if (skipping) return false;
      caption.textContent = line.stage;
      caption.classList.add('shown');
      return true;
    }
    if ('say' in line) {
      if (skipping) return false;
      say(line.say.who, line.say.text);
      return true;
    }
    if ('do' in line) {
      session.effects(line.do);
      return false;
    }
    if ('choice' in line) {
      const c = choiceButtons(session, line.choice, () => {
        clear();
        void go();
      });
      if (!c) return false;
      skipping = false;
      name.textContent = scene.title;
      chip.replaceChildren(name);
      text.textContent = c.prompt;
      choices.append(...c.buttons);
      panel.classList.add('shown', 'choosing');
      boxId(true);
      // A tap meant to hurry the line before can arrive just as the answers appear under the finger.
      // The answers ignore taps and clicks for a moment, so that tap never picks one. Number keys still pick.
      choices.classList.add('arming');
      if (armTimer) clearTimeout(armTimer);
      armTimer = setTimeout(() => choices.classList.remove('arming'), ARM_MS);
      return true;
    }
    if ('move' in line) {
      const walk = stage.stageMove(line.move.who, line.move);
      if (skipping) stage.stageHurry();
      if (line.move.wait !== false) await walk;
    } else if ('face' in line) stage.stageFace(line.face.who, line.face.to);
    else if ('camera' in line) {
      const pan = stage.stageCamera(line.camera.to, line.camera.ms);
      if (skipping) stage.stageHurry();
      await pan;
    } else if ('wait' in line) {
      if (!skipping) await pause(line.wait);
    } else if ('emote' in line) {
      if (!skipping) showEmote(line.emote.who, line.emote.icon);
    } else if ('flash' in line) {
      if (!skipping) stage.stageFlash(line.flash);
    }
    return false;
  };

  /** Play lines until one waits for the player, or the scene ends. */
  const go = async (): Promise<void> => {
    if (closed || busy) return;
    busy = true;
    waiting = false;
    panel.classList.remove('choosing');
    boxId(false);
    clear();
    while (i < scene.lines.length && !closed) {
      const line = scene.lines[i++];
      if (!playable(line, session)) continue;
      if (await run(line)) {
        busy = false;
        waiting = true;
        return;
      }
    }
    busy = false;
    close();
  };

  const onTap = (): void => {
    if (closed) return;
    if (busy) {
      // A tap hurries the walk, pan or pause in progress.
      stage.stageHurry();
      wake?.();
      return;
    }
    if (waiting && !panel.classList.contains('choosing')) void go();
  };

  const skipAll = (): void => {
    if (closed || panel.classList.contains('choosing')) return;
    skipping = true;
    if (busy) {
      stage.stageHurry();
      wake?.();
    } else void go();
  };

  const close = (): void => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    if (timer) clearTimeout(timer);
    if (armTimer) clearTimeout(armTimer);
    root.remove();
    document.removeEventListener('keydown', onKey, true);
    stage.stageEnd();
    opts.onDone(session.state.story.battles.slice(startBattles));
  };

  const onKey = (e: KeyboardEvent): void => {
    if (closed) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.stopPropagation();
      e.preventDefault();
      onTap();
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
  stage.stageBegin(scene.enter ?? [], scene.cast);
  raf = requestAnimationFrame(follow);
  void go();
  return close;
}
