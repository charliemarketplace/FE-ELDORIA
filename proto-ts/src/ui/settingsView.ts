/**
 * Settings window. Works in a game (writes session.state.settings) and on the title screen
 * (writes the 'settings' key in the save store when one is given).
 * settingsStyle() is the pure part of applySettings() and is unit tested.
 */
import type { Session } from '../rpg/session';
import { normalizeSettings, storeSettings, type SaveStore } from '../rpg/save';
import type { Settings } from '../rpg/types';
import { h, openWindow, type Host } from './dom';

export const TEXT_SIZES = [1, 1.25, 1.5] as const;

/** What each field pad layout does (Settings > Screen layout). */
export const CONTROLS_TEXT: Record<Settings['controls'], string> = {
  auto: 'Split screen on a phone held upright, buttons over the map on its side, keyboard on a computer.',
  split: 'Split screen, like a DS: the map on top, the pad, A, B and Start below it (beside it on a phone on its side).',
  over: 'The map fills the screen; the pad and buttons float over it.',
};

export const BATTLE_SPEED_TEXT: Record<Settings['battleSpeed'], string> = {
  normal: 'Foes move and strike at the usual pace.',
  fast: 'Foe turns and hits play about three times faster.',
  instant: 'Foe turns play almost at once. The log still lists every roll.',
};

export const DIFFICULTY_TEXT: Record<Settings['difficulty'], string> = {
  story: 'Foes have fewer hit points and hit less often, so you can enjoy the story.',
  normal: 'The rules as written: monsters use their full stat blocks.',
  hard: 'Foes have more hit points and pick their targets with care.',
};

export interface SettingsStyle {
  vars: Record<string, string>;
  classes: string[];
}

/** The CSS variable and body classes these settings need. Pure, so tests can check it. */
export function settingsStyle(s: Settings): SettingsStyle {
  const classes: string[] = [];
  if (s.highContrast) classes.push('hc');
  if (s.reducedMotion) classes.push('reduced-motion');
  return { vars: { '--scale': String(s.textScale) }, classes };
}

const MANAGED = ['hc', 'reduced-motion'];

/** Put the settings on the page: --scale on :root, hc and reduced-motion on body. */
export function applySettings(s: Settings): void {
  const st = settingsStyle(s);
  for (const [k, v] of Object.entries(st.vars)) document.documentElement.style.setProperty(k, v);
  for (const c of MANAGED) document.body.classList.toggle(c, st.classes.includes(c));
}

export interface SettingsOpts {
  settings: Settings;
  onChange(s: Settings): void;
  /** Outside a game, changes are also written here under the 'settings' key. */
  store?: SaveStore;
  onClose?: () => void;
}

type Opt<T> = { value: T; label: string };

/** Open the settings window. Returns a close function. */
export function openSettings(host: Host, session: Session | null, opts: SettingsOpts): () => void {
  let cur: Settings = normalizeSettings(opts.settings);
  const { body, close } = openWindow(host, { title: 'Settings', id: 'settings', onClose: opts.onClose });
  body.classList.add('settings');

  const commit = (patch: Partial<Settings>): void => {
    cur = { ...cur, ...patch };
    applySettings(cur);
    if (session) session.update((g) => void (g.settings = { ...cur }));
    else if (opts.store) {
      try {
        storeSettings(opts.store, cur);
      } catch {
        /* storage full: the setting still applies for this visit */
      }
    }
    opts.onChange({ ...cur });
    render();
  };

  const segmented = <K extends keyof Settings>(key: K, label: string, options: Opt<Settings[K]>[], help?: string): HTMLElement =>
    h(
      'div.set-row',
      { 'data-testid': `set-${key}` },
      h('div.set-label', { id: `set-${key}-label` }, label),
      h(
        'div.seg',
        { role: 'radiogroup', 'aria-labelledby': `set-${key}-label` },
        ...options.map((o) =>
          h(
            `button.seg-btn${cur[key] === o.value ? '.on' : ''}`,
            {
              role: 'radio',
              'aria-checked': cur[key] === o.value ? 'true' : 'false',
              'data-testid': `set-${key}-${String(o.value)}`,
              onclick: () => commit({ [key]: o.value } as Partial<Settings>),
            },
            o.label,
          ),
        ),
      ),
      help ? h('p.set-help', {}, help) : null,
    );

  const toggle = (key: 'confirmMoves' | 'avoidAoO' | 'highContrast' | 'reducedMotion' | 'tips' | 'leftHand', label: string, help: string): HTMLElement =>
    h(
      'div.set-row.set-toggle',
      { 'data-testid': `set-${key}` },
      h(
        'button.switch',
        {
          role: 'switch',
          'aria-checked': cur[key] ? 'true' : 'false',
          'data-testid': `set-${key}-switch`,
          onclick: () => commit({ [key]: !cur[key] } as Partial<Settings>),
        },
        h('span.switch-track', { 'aria-hidden': 'true' }, h('span.switch-knob')),
        h('span.switch-text', {}, label),
        h('span.switch-state', {}, cur[key] ? 'On' : 'Off'),
      ),
      h('p.set-help', {}, help),
    );

  const render = (): void => {
    body.replaceChildren(
      h('h3.set-group', {}, 'Play'),
      segmented('difficulty', 'Difficulty', [
        { value: 'story', label: 'Story' },
        { value: 'normal', label: 'Normal' },
        { value: 'hard', label: 'Hard' },
      ], DIFFICULTY_TEXT[cur.difficulty]),
      segmented('fightView', 'Fight menu', [
        { value: 'simple', label: 'Simple' },
        { value: 'expanded', label: 'Expanded' },
      ], cur.fightView === 'simple'
        ? 'The action bar and the hit chance and damage. The button under the map switches in a fight too.'
        : 'Adds Full attack, Withdraw, Avoid AoO, Stand up and Auto turn, and every bonus behind a hit chance.'),
      segmented('uiMode', 'Character sheets', [
        { value: 'simple', label: 'Simple' },
        { value: 'informative', label: 'Informative' },
      ], cur.uiMode === 'simple' ? 'Shows the main numbers only.' : 'Shows every part of each number.'),
      segmented('controls', 'Screen layout', [
        { value: 'auto', label: 'Auto' },
        { value: 'split', label: 'Split (DS)' },
        { value: 'over', label: 'Over map' },
      ], CONTROLS_TEXT[cur.controls]),
      segmented('battleSpeed', 'Battle speed', [
        { value: 'normal', label: 'Normal' },
        { value: 'fast', label: 'Fast' },
        { value: 'instant', label: 'Instant' },
      ], BATTLE_SPEED_TEXT[cur.battleSpeed]),
      toggle('confirmMoves', 'Confirm moves', 'On: tap a square once to preview the path, again to move. Off: a safe move goes on the first tap.'),
      toggle('avoidAoO', 'Avoid attacks of opportunity', 'Moves always warn you about attacks of opportunity; this only makes the path go around threatened squares when it can.'),
      toggle('tips', 'Tips', 'Short tips that show once each, the first time something new happens.'),
      h('h3.set-group', {}, 'Display'),
      segmented('textScale', 'Text size', TEXT_SIZES.map((v) => ({ value: v, label: `${Math.round(v * 100)}%` }))),
      toggle('highContrast', 'High contrast', 'Black panels, white edges and brighter text.'),
      toggle('reducedMotion', 'Reduced motion', 'Stops drifting, sliding and shaking effects.'),
      toggle('leftHand', 'Left-hand layout', 'On a phone held upright, battle buttons and the zoom buttons swap sides for the left thumb. Starts with the next battle.'),
    );
  };
  render();
  return close;
}
