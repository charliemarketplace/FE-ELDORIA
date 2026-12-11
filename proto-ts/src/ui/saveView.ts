/**
 * Save and load window: one card per slot, overwrite and delete confirm, Export and Import.
 * In save mode the autosave card is read-only; in load mode every good slot can be loaded.
 */
import {
  exportSave,
  formatPlayTime,
  list,
  load,
  putText,
  readEnvelope,
  remove,
  save,
  slotLabel,
  slotText,
  SLOTS,
  type Clock,
  type SaveStore,
  type SlotId,
  type SlotInfo,
} from '../rpg/save';
import type { Session } from '../rpg/session';
import type { GameState } from '../rpg/types';
import { h, openWindow, toast, type Host } from './dom';

export interface SavesOpts {
  mode: 'save' | 'load';
  onLoad(state: GameState): void;
  /** Defaults to the real time. Tests and screenshots pass a fixed clock. */
  clock?: Clock;
  /** Map id -> place name for the cards. */
  placeName?: (mapId: string) => string;
  onClose?: () => void;
}

const realClock: Clock = () => new Date().toISOString();

/** A small modal yes/no window. Returns a close function. */
export function askConfirm(host: Host, opts: { title: string; text: string; yes: string; danger?: boolean; id: string; onYes: () => void; onNo?: () => void }): () => void {
  const { body, close } = openWindow(host, { title: opts.title, id: opts.id, modal: true });
  body.classList.add('confirm');
  body.append(
    h('p', {}, opts.text),
    h(
      'div.confirm-btns',
      {},
      h('button', { 'data-testid': `${opts.id}-no`, onclick: () => (close(), opts.onNo?.()) }, 'Cancel'),
      h(`button.${opts.danger ? 'danger' : 'primary'}`, { 'data-testid': `${opts.id}-yes`, onclick: () => (close(), opts.onYes()) }, opts.yes),
    ),
  );
  (body.querySelector(`[data-testid="${opts.id}-no"]`) as HTMLElement | null)?.focus();
  return close;
}

/** Start a file download of a text. */
export function downloadText(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = h('a', { href: url, download: name, class: 'hidden' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fileName(what: string, iso: string): string {
  return `fe-eldoria-${what}-${iso.slice(0, 16).replace(/[:T]/g, '-')}.json`;
}

function savedWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'unknown time';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function openSaves(host: Host, session: Session | null, store: SaveStore, opts: SavesOpts): () => void {
  const clock = opts.clock ?? realClock;
  const saving = opts.mode === 'save' && session !== null;
  const { body, close } = openWindow(host, { title: saving ? 'Save game' : 'Load game', id: 'saves', onClose: opts.onClose });
  body.classList.add('saves');
  const status = h('p.save-status', { role: 'status', 'aria-live': 'polite', 'data-testid': 'saves-status' });
  const cards = h('div.slot-list', { 'data-testid': 'saves-list' });
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden', 'data-testid': 'saves-file' }) as HTMLInputElement;

  const say = (text: string, bad = false): void => {
    status.textContent = text;
    status.classList.toggle('bad', bad);
  };

  const doLoad = (slot: SlotId): void => {
    let state: GameState;
    try {
      state = load(store, slot);
    } catch (e) {
      say((e as Error).message, true);
      return;
    }
    close();
    opts.onLoad(state);
  };

  const doSave = (slot: SlotId): void => {
    if (!session) return;
    try {
      const r = save(store, slot, session.state, clock);
      say(r.warning ?? `Saved to ${slotLabel(slot)}.`, Boolean(r.warning));
      if (!r.warning) toast(host, `Saved to ${slotLabel(slot)}`);
    } catch (e) {
      say((e as Error).message, true);
    }
    render();
  };

  const exportSlot = (slot: SlotId): void => {
    const text = slotText(store, slot);
    if (text) downloadText(fileName(slot, clock()), text);
  };

  const card = (info: SlotInfo): HTMLElement => {
    const { slot, meta } = info;
    const id = `slot-${slot}`;
    const writable = saving && slot !== 'auto';
    const btns: HTMLElement[] = [];
    if (opts.mode === 'load' && meta) btns.push(h('button.primary', { 'data-testid': `${id}-load`, onclick: () => doLoad(slot) }, 'Load'));
    if (writable) {
      btns.push(
        h(
          `button.${meta || info.error ? 'warnish' : 'primary'}`,
          {
            'data-testid': `${id}-save`,
            onclick: () =>
              meta || info.error
                ? askConfirm(host, { id: 'confirm-overwrite', title: 'Overwrite?', text: `Replace the save in ${slotLabel(slot)}? The old save is lost.`, yes: 'Overwrite', danger: true, onYes: () => doSave(slot) })
                : doSave(slot),
          },
          meta || info.error ? 'Overwrite' : 'Save here',
        ),
      );
    }
    if (meta) btns.push(h('button', { 'data-testid': `${id}-export`, onclick: () => exportSlot(slot), 'aria-label': `Export ${slotLabel(slot)}` }, 'Export'));
    if (meta || info.error) {
      btns.push(
        h(
          'button.danger',
          {
            'data-testid': `${id}-delete`,
            'aria-label': `Delete ${slotLabel(slot)}`,
            onclick: () =>
              askConfirm(host, {
                id: 'confirm-delete',
                title: 'Delete save?',
                text: `Delete the save in ${slotLabel(slot)}? This cannot be undone.`,
                yes: 'Delete',
                danger: true,
                onYes: () => {
                  remove(store, slot);
                  say(`${slotLabel(slot)} deleted.`);
                  render();
                },
              }),
          },
          'Delete',
        ),
      );
    }
    let content: HTMLElement;
    if (meta) {
      content = h(
        'div.slot-info',
        {},
        h('div.slot-place', {}, meta.place),
        h('div.slot-party', {}, meta.partyNames.length ? meta.partyNames.join(', ') : 'No heroes yet'),
        h(
          'div.slot-stats',
          {},
          h('span', { title: 'Highest level' }, `Lv ${meta.level}`),
          h('span.gold', { title: 'Gold' }, `${meta.gold} gp`),
          h('span', { title: 'Play time' }, `⏱ ${formatPlayTime(meta.playSeconds)}`),
        ),
        h('div.slot-when.dim', {}, `Saved ${savedWhen(meta.savedAt)}`),
      );
    } else if (info.error) content = h('div.slot-info', {}, h('div.slot-damaged.bad', {}, info.error));
    else content = h('div.slot-info', {}, h('div.slot-empty.dim', {}, slot === 'auto' ? 'No autosave yet' : 'Empty'));
    return h(
      `article.slot-card${meta ? '' : '.empty'}${slot === 'auto' ? '.auto' : ''}`,
      { 'data-testid': id },
      h('header.slot-head', {}, h('span.slot-name', {}, slotLabel(slot)), slot === 'auto' ? h('span.tag', {}, 'auto') : null),
      content,
      btns.length ? h('div.slot-btns', {}, ...btns) : null,
    );
  };

  const showImported = (text: string): void => {
    let state: GameState;
    try {
      state = readEnvelope(text).state;
    } catch (e) {
      say((e as Error).message, true);
      return;
    }
    const names = state.party.members.map((m) => m.name).join(', ') || 'no heroes';
    const { body: b, close: closeImp } = openWindow(host, { title: 'Imported save', id: 'import' });
    const copyTo = (slot: SlotId): void => {
      const go = (): void => {
        try {
          putText(store, slot, text);
          say(`Copied the file into ${slotLabel(slot)}.`);
        } catch (e) {
          say((e as Error).message, true);
        }
        closeImp();
        render();
      };
      const filled = list(store).find((s) => s.slot === slot)?.meta;
      if (filled) askConfirm(host, { id: 'confirm-overwrite', title: 'Overwrite?', text: `Replace the save in ${slotLabel(slot)}?`, yes: 'Overwrite', danger: true, onYes: go });
      else go();
    };
    b.append(
      h('p', {}, `Party: ${names}. Gold: ${Number(state.story.flags.gold ?? 0)} gp. Play time ${formatPlayTime(state.playSeconds)}.`),
      h(
        'div.slot-btns',
        {},
        h('button.primary', { 'data-testid': 'import-load', onclick: () => (closeImp(), close(), opts.onLoad(state)) }, 'Load it now'),
        ...SLOTS.filter((s) => s !== 'auto').map((s) => h('button', { 'data-testid': `import-to-${s}`, onclick: () => copyTo(s) }, `Copy to ${slotLabel(s)}`)),
      ),
    );
  };

  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0];
    fileInput.value = '';
    if (!f) return;
    f.text().then(showImported, () => say('The file could not be read.', true));
  });

  const toolbar = h(
    'div.save-tools',
    {},
    session ? h('button', { 'data-testid': 'saves-export-current', onclick: () => downloadText(fileName('game', clock()), exportSave(session.state, clock)) }, '⇩ Export this game') : null,
    h('button', { 'data-testid': 'saves-import', onclick: () => fileInput.click() }, '⇧ Import a file'),
  );

  const render = (): void => {
    cards.replaceChildren(...list(store, opts.placeName).map(card));
  };

  body.append(store.note ? h('p.save-note', { 'data-testid': 'saves-note' }, store.note) : '', cards, status, toolbar, fileInput);
  render();
  return close;
}
