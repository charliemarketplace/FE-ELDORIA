import { featDef, featText } from '../rpg/character';
import { h } from './dom';

export interface FeatOption {
  name: string;
  text: string;
  /** From FeatDef.inBattle: the feat changes battle rules ("In battle") or only the field ("Out of battle"). */
  inBattle?: boolean;
}

/** Picker rows for feat names: the rule text of each, with the weapon of a per-weapon feat. */
export const featOptions = (names: string[]): FeatOption[] => names.map((name) => ({ name, text: featText(name), inBattle: !!featDef(name)?.inBattle }));

/**
 * An in-window feat chooser (D-258). A native <select> opens the phone's own picker,
 * which shows each feat and its full rule text in large system type. This shows the
 * choice as one button; a tap opens a list of the feats in the game's own type.
 */
export function featPicker(o: {
  testid: string;
  label: string;
  options: FeatOption[];
  value?: string;
  onPick: (name: string) => void;
}): HTMLElement {
  let value = o.value ?? '';
  let open = false;
  const box = h('div.fp', { 'data-testid': o.testid });
  const render = (): void => {
    const cur = o.options.find((f) => f.name === value);
    const head = h('button.fp-head', {
      'data-testid': `${o.testid}-open`, 'aria-expanded': open ? 'true' : 'false',
      onclick: () => { open = !open; render(); if (open) (box.querySelector('.fp-opt.on') as HTMLElement | null)?.focus(); },
    }, h('span.fp-cap', {}, o.label), h('span.fp-val', {}, cur ? cur.name : 'Pick for me'), h('span.fp-arrow', { 'aria-hidden': 'true' }, open ? '▴' : '▾'));
    const kids: HTMLElement[] = [head];
    if (open) {
      const pick = (name: string): void => { value = name; open = false; o.onPick(name); render(); (box.querySelector('.fp-head') as HTMLElement | null)?.focus(); };
      kids.push(h('div.fp-list', { role: 'listbox', 'aria-label': o.label },
        h(`button.fp-opt${value === '' ? '.on' : ''}`, { 'data-testid': `${o.testid}-auto`, role: 'option', 'aria-selected': value === '' ? 'true' : 'false', onclick: () => pick('') },
          h('b', {}, 'Pick for me'), h('span.dim', {}, 'The game picks a good feat for this hero.')),
        ...o.options.map((f) => h(`button.fp-opt${value === f.name ? '.on' : ''}`, {
          'data-testid': `${o.testid}-${f.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
          role: 'option', 'aria-selected': value === f.name ? 'true' : 'false', onclick: () => pick(f.name),
        }, h('b', {}, f.name), h('span.dim', {}, f.text), h('span.fp-tag', {}, f.inBattle ? 'In battle' : 'Out of battle')))));
    }
    box.replaceChildren(...kids);
  };
  render();
  return box;
}
