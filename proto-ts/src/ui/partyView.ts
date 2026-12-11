/**
 * The party window: every hero with token, HP and class; tap one for the sheet.
 * Simple mode (settings.uiMode 'simple') shows the main numbers; informative mode shows every part of each number.
 * Buttons: Equip, Drink potion, Level up, Respec (only at the shrine). Styles in src/ui/characters.css.
 */
import { canLevelUp, derive, featPicks, featProblem, featsAtLevel, labelOf, levelUp, sgn, type Sheet, type Stat } from '../rpg/character';
import { ITEMS } from '../rpg/items';
import { atShrine, priceText, PRICE_RULE, SHRINE } from '../rpg/respec';
import type { Session } from '../rpg/session';
import { drinkPotion, equip, equipChanges, equipProblem, formatChange, slotFor, unequip } from '../rpg/shop';
import { ABILITY_NAMES, FEATS } from '../rpg/srd';
import { lookFigure } from '../rpg/castSprites';
import { spriteSvg } from '../rpg/sprites';
import { ABILITIES, type Ability, type Character, type Equipment } from '../rpg/types';
import { SPELLS } from '../rules/battle';
import { clear, h, openWindow, toast, type Host } from './dom';
import { levelUpLabel } from './uiText';
import { openRespec } from './respecView';
import { changeLine } from './shopView';

const artUrl = (name: string): string => (window as unknown as { __ART?: Record<string, string> }).__ART?.[name] ?? `art/${name}`;

/** A hero's token: the portrait when it has art, the pixel figure when it has one, otherwise a coloured shape. */
export function token(c: Pick<Character, 'look' | 'name'>, size = 44): HTMLElement {
  const shape = h(`span.ch-token.ch-shape-${c.look.shape}`, { style: `--c:${c.look.color};--s:${size}px`, 'aria-hidden': 'true' });
  const id = lookFigure(c.look);
  const fig = id ? spriteSvg(id) : '';
  const figure = (): HTMLElement => (fig ? h('img.ch-figure', { src: fig, alt: '', width: size, height: size, style: `--c:${c.look.color}` }) : shape);
  if (!c.look.art) return figure();
  // Campaign portraits (public/art) are private and often not in the build: the pixel figure stands in.
  const img = h('img.ch-portrait', { src: artUrl(`${c.look.art}-portrait.png`), alt: '', width: size, height: size, style: `--c:${c.look.color}` }) as HTMLImageElement;
  img.addEventListener('error', () => img.replaceWith(figure()));
  return img;
}

export function hpBar(hp: number, max: number): HTMLElement {
  const pct = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, max)) * 100)));
  const tone = pct > 50 ? 'good' : pct > 25 ? 'warn' : 'bad';
  return h('div.ch-hp', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': hp, 'aria-label': `HP ${hp} of ${max}` },
    h(`span.ch-hp-fill.${tone}`, { style: `width:${pct}%` }), h('span.ch-hp-text', {}, `HP ${hp} / ${max}`));
}

const partsText = (s: Stat, base?: string): string => {
  const parts = s.parts.map((p, i) => (i === 0 && p.label === 'Base' ? `${p.value}` : `${sgn(p.value)} ${p.label}`));
  return `${s.total} = ${base ? `${base} ` : ''}${parts.join(' ')}`.replace('=  ', '= ');
};

function row(label: string, value: string | number, detail?: string, testid?: string): HTMLElement {
  return h('div.ch-stat', { 'data-testid': testid }, h('span.ch-stat-label', {}, label), h('span.ch-stat-value', {}, String(value)), detail ? h('span.ch-stat-detail.dim', {}, detail) : null);
}

/** The character sheet body. `informative` shows every part of every number. */
export function sheetView(c: Character, sheet: Sheet, informative: boolean): HTMLElement {
  const out = h('div.ch-sheet', { 'data-testid': 'ch-sheet' });
  const spells = sheet.spells.length ? sheet.spells.map((s) => `${SPELLS[s.id].name} ${s.uses}/day${s.dc ? ` (DC ${s.dc})` : ''}`).join(', ') : 'None in battle';
  const melee = sheet.attacks.filter((a) => a.mode === 'melee');
  const ranged = sheet.attacks.filter((a) => a.mode !== 'melee');
  const atk = (a: Sheet['attacks'][number]): string =>
    `${a.name} ${a.iterative.map(sgn).join('/')} (${a.dice}${a.dmgMod ? sgn(a.dmgMod) : ''}, ${a.crit}${a.rangeIncrement ? `, ${a.rangeIncrement} ft.` : ''})`;
  out.append(
    h('div.ch-sheet-head', {}, token(c, 64), h('div', {}, h('h3', {}, c.name), h('div.dim', {}, `${labelOf(c)}${c.role ? ` · ${c.role}` : ''}`),
      hpBar(c.hp, sheet.hpMax))),
  );
  if (!informative) {
    out.append(h('div.ch-grid', {},
      row('HP', `${c.hp} / ${sheet.hpMax}`, undefined, 'ch-hp'),
      row('AC', sheet.ac.total, undefined, 'ch-ac'),
      row('Speed', `${sheet.speed} ft.`),
      row('Initiative', sgn(sheet.init.total)),
      row('Melee', melee.map(atk).join('; ') || 'None'),
      row('Ranged', ranged.map(atk).join('; ') || 'None'),
      row('Spells', spells),
      sheet.sneakAttack ? row('Sneak attack', sheet.sneakAttack) : null,
    ));
  } else {
    const abil = h('div.ch-abilities', {}, ...ABILITIES.map((k) => h('div.ch-ability', {}, h('b', {}, k.toUpperCase()), h('span', {}, String(sheet.abilities[k])),
      h('span.dim', {}, sgn(sheet.mods[k])))));
    out.append(abil, h('div.ch-grid', {},
      row('HP', `${c.hp} / ${sheet.hpMax}`, sheet.hpParts.map((p) => `${p.label}: ${p.value}`).join('; '), 'ch-hp'),
      row('AC', sheet.ac.total, partsText(sheet.ac), 'ch-ac'),
      row('Touch AC', sheet.touch.total, partsText(sheet.touch)),
      row('Flat-footed AC', sheet.flatFooted.total, partsText(sheet.flatFooted)),
      row('Base attack', sgn(sheet.bab)),
      row('Initiative', sgn(sheet.init.total), partsText(sheet.init)),
      row('Speed', `${sheet.speed} ft.`, sheet.speedNote),
      row('Fortitude', sgn(sheet.saves.fort.total), partsText(sheet.saves.fort)),
      row('Reflex', sgn(sheet.saves.ref.total), partsText(sheet.saves.ref)),
      row('Will', sgn(sheet.saves.will.total), partsText(sheet.saves.will)),
      ...sheet.attacks.map((a) => row(a.name, a.iterative.map(sgn).join('/'), `${a.parts.map((p) => `${sgn(p.value)} ${p.label}`).join(' ')}; damage ${a.dice}${a.dmgMod ? sgn(a.dmgMod) : ''}, crit ${a.crit}${a.rangeIncrement ? `, range ${a.rangeIncrement} ft.` : ''}`)),
      row('Spells', spells),
      sheet.sneakAttack ? row('Sneak attack', sheet.sneakAttack, 'When flanking or against a foe that cannot defend. Undead are immune.') : null,
      sheet.armorCheck ? row('Armor check', sheet.armorCheck, 'Applies to Str and Dex skills like Climb and Hide.') : null,
    ));
    const skills = sheet.skills.filter((s) => s.ranks > 0 || s.parts.length > 1);
    out.append(h('h4', {}, 'Skills'), h('div.ch-skills', {}, ...skills.map((s) => h('div.ch-skill', {},
      h('span', {}, `${s.name}${s.classSkill ? '' : ' (cross-class)'}`), h('b', {}, sgn(s.total)), h('span.dim', {}, s.parts.map((p) => `${sgn(p.value)} ${p.label}`).join(' '))))));
  }
  out.append(
    h('h4', {}, 'Feats'), h('p', {}, sheet.feats.join(', ') || 'None'),
    h('h4', {}, 'Class features'), h('ul.ch-list', {}, ...sheet.features.map((f) => h('li', {}, f))),
    h('h4', {}, `${sheet.race.name} traits`), h('ul.ch-list', {}, ...sheet.traits.map((f) => h('li', {}, f)), h('li', {}, sheet.race.vision)),
    ...sheet.notes.map((n) => h('p.ch-note', {}, n)),
  );
  return out;
}

const SLOT_NAMES: Record<keyof Equipment, string> = { weapon: 'Melee weapon', ranged: 'Ranged weapon', armor: 'Armor', shield: 'Shield' };

/** Open the party window. Returns a close function. */
export function openParty(host: Host, session: Session): () => void {
  let selected: string | null = null;
  let panel: 'sheet' | 'equip' | 'level' = 'sheet';
  let off = (): void => {};
  const { body, close } = openWindow(host, { title: 'Party', id: 'party', wide: true, onClose: () => off() });
  body.classList.add('ch-body');
  const list = h('div.ch-party-list', { role: 'list', 'data-testid': 'party-list' });
  const detail = h('div.ch-detail', { 'data-testid': 'party-detail', 'aria-live': 'polite' });
  const root = h('div.ch-party', {}, list, detail);
  body.append(root);

  const members = (): Character[] => session.state.party.members;
  const current = (): Character | undefined => members().find((m) => m.id === selected);

  const renderList = (): void => {
    clear(list);
    for (const c of members()) {
      const s = derive(c);
      list.append(h(`button.ch-member${c.id === selected ? '.on' : ''}`, {
        role: 'listitem', 'data-testid': `party-member-${c.id}`, 'aria-pressed': c.id === selected ? 'true' : 'false',
        onclick: () => {
          selected = c.id;
          panel = 'sheet';
          render();
        },
      }, token(c), h('span.ch-member-text', {}, h('b', {}, c.name), h('span.dim', {}, labelOf(c)), hpBar(c.hp, s.hpMax)),
      canLevelUp(c) ? h('span.tag.gold', {}, 'Level up!') : null));
    }
    const bagItems = Object.entries(session.state.party.bag).filter(([, n]) => n > 0);
    list.append(h('div.ch-bag', { 'data-testid': 'party-bag' }, h('h4', {}, 'Bag'), h('p.gold', {}, `${session.gold} gp`),
      bagItems.length ? h('ul.ch-list', {}, ...bagItems.map(([id, n]) => h('li', {}, `${ITEMS[id]?.name ?? id}${n > 1 ? ` x${n}` : ''}`))) : h('p.dim', {}, 'Empty.')));
  };

  const actions = (c: Character): HTMLElement => {
    const potions = session.state.party.bag.potionCureLight ?? 0;
    const max = derive(c).hpMax;
    const where = h('p.dim.hidden', { 'data-testid': 'party-respec-where' },
      `Rebuild heroes at ${SHRINE.name}: ${SHRINE.where}. ${PRICE_RULE} For ${c.name.split(' ')[0]}: ${priceText(c).toLowerCase()}.`);
    return h('div.col', {},
      h('div.row.ch-actions', {},
        h('button', { 'data-testid': 'party-equip', onclick: () => { panel = 'equip'; render(); } }, 'Equip'),
        h('button', {
          'data-testid': 'party-potion', disabled: potions < 1 || c.hp >= max, onclick: () => {
            try {
              toast(host, `${c.name} heals ${drinkPotion(session, c.id)} HP.`);
            } catch (e) {
              toast(host, (e as Error).message);
            }
          },
        }, `Drink potion (${potions})`),
        h(`button${canLevelUp(c) ? '.primary' : ''}`, { 'data-testid': 'party-levelup', disabled: !canLevelUp(c), onclick: () => { panel = 'level'; render(); } },
          levelUpLabel(c).text),
        h('button', {
          'data-testid': 'party-respec', onclick: () => {
            if (atShrine(session)) openRespec(host, session, { heroId: c.id });
            else where.classList.remove('hidden');
          },
        }, 'Respec'),
      ),
      where,
    );
  };

  const equipPanel = (c: Character): HTMLElement => {
    const wrap = h('div.col', { 'data-testid': 'party-equip-panel' }, h('h3', {}, `Equip ${c.name}`));
    if (c.premadeId) wrap.append(h('p.ch-note', {}, `${c.name} uses a fixed campaign stat block, so the gear cannot change. Rebuild ${c.name.split(' ')[0]} at ${SHRINE.name} first.`));
    const s = derive(c);
    wrap.append(h('p.dim', { 'data-testid': 'party-equip-now' }, `Now: AC ${s.ac.total}, speed ${s.speed} ft., check penalty ${s.armorCheck}.`));
    const worn = h('div.ch-equip-list', {});
    for (const slot of Object.keys(SLOT_NAMES) as Array<keyof Equipment>) {
      const id = c.equipment[slot];
      worn.append(h('div.ch-equip-row', { 'data-testid': `party-slot-${slot}` },
        h('div.ch-equip-text', {}, h('span.dim.ch-equip-slot', {}, SLOT_NAMES[slot]), h('b', {}, id ? ITEMS[id]?.name ?? id : 'Nothing')),
        id
          ? h('button', { 'data-testid': `party-unequip-${slot}`, disabled: !!c.premadeId, onclick: () => {
            try {
              unequip(session, c.id, slot);
            } catch (e) {
              toast(host, (e as Error).message);
            }
          } }, 'Take off')
          : h('span.ch-equip-gap', { 'aria-hidden': 'true' })));
    }
    wrap.append(worn, h('h4', {}, 'From the bag'));
    const usable = Object.entries(session.state.party.bag).filter(([id, n]) => n > 0 && ITEMS[id] && slotFor(ITEMS[id]));
    if (!usable.length) wrap.append(h('p.dim', {}, 'Nothing to wear in the bag. Buy gear at a shop.'));
    const bag = h('div.ch-equip-list', {});
    for (const [id] of usable) {
      const it = ITEMS[id];
      const problem = equipProblem(c, it);
      const slot = slotFor(it)!;
      const old = c.equipment[slot];
      const changes = problem ? [] : equipChanges(c, id);
      bag.append(h('div.ch-equip-row', { 'data-testid': `party-bag-${id}` },
        h('div.ch-equip-text', {}, h('span.dim.ch-equip-slot', {}, `${SLOT_NAMES[slot]}${old && !problem ? `, replaces ${ITEMS[old]?.name ?? old}` : ''}`), h('b', {}, it.name),
          problem ? h('span.bad.ch-why', {}, problem) : h('span.ch-why', { 'data-testid': `party-changes-${id}` }, changeLine(changes))),
        h('button', { 'data-testid': `party-equip-${id}`, disabled: !!problem, onclick: () => {
          try {
            const line = equip(session, c.id, id);
            toast(host, changes.length ? `${line} ${changes.map(formatChange).join(', ')}.` : line, 3500);
          } catch (e) {
            toast(host, (e as Error).message);
          }
        } }, 'Equip')));
    }
    wrap.append(bag, h('button', { 'data-testid': 'party-equip-done', onclick: () => { panel = 'sheet'; render(); } }, 'Done'));
    return wrap;
  };

  const levelPanel = (c: Character): HTMLElement => {
    const next = c.level + 1;
    const needAbility = next % 4 === 0;
    const gain = featsAtLevel(c, next);
    let ability: Ability | undefined;
    let feat = '';
    const wrap = h('div.col', { 'data-testid': 'party-level-panel' }, h('h3', {}, `${c.name}: level ${next}`),
      h('p', {}, `Hit points go up by the class average plus Con. Skill points are spent for you on class skills.`));
    if (needAbility) {
      const sel = h('select', { 'data-testid': 'party-level-ability', 'aria-label': 'Ability to raise', onchange: (e: Event) => {
        ability = (e.target as HTMLSelectElement).value as Ability;
      } }, h('option', { value: '' }, 'Choose an ability (+1)'), ...ABILITIES.map((a) => h('option', { value: a }, ABILITY_NAMES[a]))) as HTMLSelectElement;
      wrap.append(h('label.col', {}, 'Raise one ability by 1', sel));
    }
    if (gain > 0) {
      const sim = { ...c, level: next };
      const legal = FEATS.filter((f) => !f.perWeapon && !featProblem(sim, f.name, [...c.feats])).map((f) => f.name);
      const sel = h('select', { 'data-testid': 'party-level-feat', 'aria-label': 'New feat', onchange: (e: Event) => {
        feat = (e.target as HTMLSelectElement).value;
      } }, h('option', { value: '' }, 'Pick for me'), ...legal.map((f) => h('option', { value: f }, `${f}: ${FEATS.find((x) => x.name === f)?.text ?? ''}`)));
      wrap.append(h('label.col', {}, `New feat${gain > 1 ? 's' : ''} (${gain}; ${featPicks(sim).combat ? 'fighter bonus feats must be combat feats' : 'any'})`, sel));
    }
    const err = h('p.bad', { role: 'alert' });
    wrap.append(err, h('div.row', {},
      h('button.primary', { 'data-testid': 'party-level-confirm', onclick: () => {
        try {
          const up = levelUp(c, { ability, feats: feat ? [feat] : undefined });
          session.update((s) => {
            const i = s.party.members.findIndex((m) => m.id === c.id);
            s.party.members[i] = up;
            session.logLine(`${up.name} reaches level ${up.level}.`);
          });
          panel = 'sheet';
          toast(host, `${up.name} is now level ${up.level}.`);
          render();
        } catch (e) {
          err.textContent = (e as Error).message;
        }
      } }, `Level up`),
      h('button', { 'data-testid': 'party-level-cancel', onclick: () => { panel = 'sheet'; render(); } }, 'Cancel'),
    ));
    return wrap;
  };

  const renderDetail = (): void => {
    clear(detail);
    const c = current();
    root.classList.toggle('show-detail', !!c);
    if (!c) {
      detail.append(h('p.dim', {}, 'Tap a hero to see the sheet.'));
      return;
    }
    detail.append(h('button.ch-back', { 'data-testid': 'party-back', onclick: () => { selected = null; render(); } }, '← Party'));
    if (panel === 'equip') detail.append(equipPanel(c));
    else if (panel === 'level') detail.append(levelPanel(c));
    else detail.append(actions(c), sheetView(c, derive(c), session.state.settings.uiMode === 'informative'));
  };

  const render = (): void => {
    renderList();
    renderDetail();
  };
  off = session.on(() => render());
  render();
  return close;
}
