/**
 * The party window: every hero with token, HP and class; tap one for the sheet.
 * Simple mode (settings.uiMode 'simple') shows the main numbers; informative mode shows every part of each number.
 * Buttons: Equip, Drink potion, Level up, Respec (only at the shrine). Styles in src/ui/characters.css.
 */
import { abilityKey, allFeats, canLevelUp, chooseFavored, favoredEnemies, favoredKinds, openFavoredSlots, derive, featChoices, featSlotsAtLevel, featText, focusWeapons, labelOf, levelUp, sgn, spellsLeft, type Sheet, type Stat } from '../rpg/character';
import { ITEMS } from '../rpg/items';
import { atShrine, priceText, PRICE_RULE, SHRINE } from '../rpg/respec';
import type { Session } from '../rpg/session';
import { drinkPotion, equip, equipChanges, equipProblem, formatChange, slotFor, unequip } from '../rpg/shop';
import { ABILITY_NAMES } from '../rpg/srd';
import { lookFigure } from '../rpg/castSprites';
import { spriteSvg } from '../rpg/sprites';
import { ABILITIES, type Ability, type Character, type Equipment } from '../rpg/types';
import { SPELLS } from '../rules/battle';
import { FAVORED_KINDS, FAVORED_LABEL, FAVORED_SHORT } from '../rules/units';
import { clear, h, openWindow, toast, type Host } from './dom';
import { featOptions, featPicker } from './featPicker';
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
  // Spell uses spent in a fight stay spent until the party rests (HR-REST).
  const left = spellsLeft(c);
  const spells = sheet.spells.length
    ? sheet.spells.map((s) => {
      const n = Math.min(s.uses, left.find((x) => x.id === s.id && !x.scroll)?.left ?? s.uses);
      return `${SPELLS[s.id].name} ${n} of ${s.uses} left${s.dc ? ` (DC ${s.dc})` : ''}`;
    }).join(', ')
    : 'None in battle';
  // Daily class abilities (D-297, D-298, D-322, D-323): uses left until the next rest, as for spells. Lay on hands
  // counts hit points.
  const daily = ([['rage', 'Rage'], ['smite', 'Smite evil'], ['turnUndead', 'Turn undead'], ['layOnHands', 'Lay on hands'], ['music', 'Bardic music']] as const)
    .filter(([id]) => sheet.daily[id])
    .map(([id, name]) => {
      const uses = sheet.daily[id]!.uses;
      const left = Math.max(0, uses - (c.spentSpells?.[abilityKey(id)] ?? 0));
      const unit = id === 'layOnHands' ? ' hp' : '';
      return `${name} ${left === uses ? `${uses}${unit}/day` : `${left} of ${uses}${unit} left`}`;
    }).join(', ');
  // Ranger favored enemies (D-324): the bonus on weapon damage against each kind.
  const favored = favoredEnemies(c).map((f) => `${FAVORED_SHORT[f.kind]} +${f.bonus}`).join(', ');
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
      daily ? row('Abilities', daily) : null,
      favored ? row('Favored enemy', favored) : null,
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
      daily ? row('Abilities', daily, 'Used uses come back when the party rests.') : null,
      favored ? row('Favored enemy', favored, 'Bonus on weapon damage against that kind of foe. Set on the Favored enemy button.') : null,
      sheet.sneakAttack ? row('Sneak attack', sheet.sneakAttack, 'When flanking or against a foe that cannot defend. Undead are immune.') : null,
      sheet.armorCheck ? row('Armor check', sheet.armorCheck, 'Applies to Str and Dex skills like Climb and Hide.') : null,
    ));
    const skills = sheet.skills.filter((s) => s.ranks > 0 || s.parts.length > 1);
    out.append(h('h4', {}, 'Skills'), h('div.ch-skills', {}, ...skills.map((s) => h('div.ch-skill', {},
      h('span', {}, `${s.name}${s.classSkill ? '' : ' (cross-class)'}`), h('b', {}, sgn(s.total)), h('span.dim', {}, s.parts.map((p) => `${sgn(p.value)} ${p.label}`).join(' '))))));
  }
  out.append(
    h('h4', {}, 'Feats'), informative && sheet.feats.length
      ? h('ul.ch-list', { 'data-testid': 'party-feats' }, ...sheet.feats.map((f) => h('li', {}, h('b', {}, f), featText(f) ? `: ${featText(f)}` : '')))
      : h('p', { 'data-testid': 'party-feats' }, sheet.feats.join(', ') || 'None'),
    h('h4', {}, 'Class features'), h('ul.ch-list', {}, ...sheet.features.map((f) => h('li', {}, f))),
    h('h4', {}, `${sheet.race.name} traits`), h('ul.ch-list', {}, ...sheet.traits.map((f) => h('li', {}, f)), h('li', {}, sheet.race.vision)),
    ...sheet.notes.map((n) => h('p.ch-note', {}, n)),
  );
  return out;
}

const SLOT_NAMES: Record<keyof Equipment, string> = { weapon: 'Melee weapon', ranged: 'Ranged weapon', armor: 'Armor', shield: 'Shield' };
const SLOT_ICONS: Record<keyof Equipment, string> = { weapon: '⚔', ranged: '➹', armor: '▣', shield: '◈' };

/** Open the party window. Returns a close function. */
export function openParty(host: Host, session: Session): () => void {
  let selected: string | null = null;
  let panel: 'sheet' | 'equip' | 'level' | 'favored' = 'sheet';
  /** Equip panel: the bag item shown in the compare card, and the slot the bag list is limited to. */
  let preview: string | null = null;
  let slotFilter: keyof Equipment | null = null;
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
        h('button', { 'data-testid': 'party-equip', onclick: () => { panel = 'equip'; preview = null; slotFilter = null; render(); } }, 'Equip'),
        h('button', {
          'data-testid': 'party-potion', disabled: potions < 1 || c.hp >= max, onclick: () => {
            try {
              toast(host, `${c.name} heals ${drinkPotion(session, c.id)} HP.`);
            } catch (e) {
              toast(host, (e as Error).message);
            }
          },
        }, `Drink potion (${potions})`),
        c.cls === 'ranger'
          ? h(`button${openFavoredSlots(c) && !canLevelUp(c) ? '.primary' : ''}`, { 'data-testid': 'party-favored', onclick: () => { panel = 'favored'; render(); } },
            openFavoredSlots(c) ? 'Choose favored enemy' : 'Favored enemies')
          : null,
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

  /** One gear slot beside the hero figure: what is worn, or a dashed open slot (D-259). */
  const slotTile = (c: Character, slot: keyof Equipment, incoming?: string): HTMLElement => {
    const id = c.equipment[slot];
    const on = slotFilter === slot;
    const tile = h(`div.eq-slot.eq-${slot}${id ? '' : '.open'}${incoming ? '.incoming' : ''}${on ? '.on' : ''}`, { 'data-testid': `party-slot-${slot}` },
      h('button.eq-slot-pick', {
        'data-testid': `party-slot-pick-${slot}`, 'aria-pressed': on ? 'true' : 'false',
        'aria-label': `${SLOT_NAMES[slot]}: ${id ? ITEMS[id]?.name ?? id : 'empty'}. Show bag items for this slot.`,
        onclick: () => { slotFilter = on ? null : slot; preview = null; render(); },
      },
      h('span.eq-icon', { 'aria-hidden': 'true' }, SLOT_ICONS[slot]),
      h('span.eq-name', {}, SLOT_NAMES[slot]),
      incoming
        ? h('span.eq-item', {}, id ? h('s.dim', {}, ITEMS[id]?.name ?? id) : null, h('b.eq-new', {}, ITEMS[incoming]?.name ?? incoming))
        : h('b.eq-item', {}, id ? ITEMS[id]?.name ?? id : 'Empty')));
    if (id && !incoming) {
      tile.append(h('button.eq-off', { 'data-testid': `party-unequip-${slot}`, disabled: !!c.premadeId, onclick: () => {
        try {
          unequip(session, c.id, slot);
        } catch (e) {
          toast(host, (e as Error).message);
        }
      } }, 'Take off'));
    }
    return tile;
  };

  /** The swap as rows of before, after and a green or red step (D-259). */
  const compareCard = (c: Character, id: string): HTMLElement => {
    const it = ITEMS[id];
    const changes = equipChanges(c, id);
    const card = h('div.eq-compare', { 'data-testid': 'party-compare', role: 'status' },
      h('div.eq-compare-head', {}, h('b', {}, it.name), h('span.dim', {}, ` into ${SLOT_NAMES[slotFor(it)!].toLowerCase()}`)));
    if (!changes.length) card.append(h('p.dim', {}, 'No number changes for this hero.'));
    for (const ch of changes) {
      const tone = ch.worse ? 'bad' : 'good';
      if (ch.text) {
        const [a, b] = ch.text.split(' → ');
        card.append(h(`div.eq-row.${tone}`, {}, h('span.eq-stat', {}, ch.stat), h('span.eq-before', {}, a), h('span.eq-arrow', { 'aria-hidden': 'true' }, '▸'), h('b.eq-after', {}, b),
          h('span.eq-delta', {}, ch.worse ? '▼ worse' : '▲ better')));
        continue;
      }
      const d = ch.after - ch.before;
      const unit = ch.stat === 'Speed' ? ' ft.' : '';
      const max = Math.max(Math.abs(ch.before), Math.abs(ch.after), 1);
      card.append(h(`div.eq-row.${tone}`, {}, h('span.eq-stat', {}, ch.stat), h('span.eq-before', {}, `${ch.before}${unit}`), h('span.eq-arrow', { 'aria-hidden': 'true' }, '▸'), h('b.eq-after', {}, `${ch.after}${unit}`),
        h('span.eq-delta', {}, `${ch.worse ? '▼' : '▲'} ${d > 0 ? '+' : ''}${d}`),
        h('span.eq-bars', { 'aria-hidden': 'true' },
          h('span.eq-bar.was', { style: `width:${Math.round((Math.abs(ch.before) / max) * 100)}%` }),
          h('span.eq-bar.now', { style: `width:${Math.round((Math.abs(ch.after) / max) * 100)}%` }))));
    }
    card.append(h('div.row', {},
      h('button.primary', { 'data-testid': 'party-compare-equip', onclick: () => equipNow(c, id) }, `Equip ${it.name}`),
      h('button', { 'data-testid': 'party-compare-close', onclick: () => { preview = null; render(); } }, 'Keep current')));
    return card;
  };

  const equipNow = (c: Character, id: string): void => {
    const changes = equipChanges(c, id);
    try {
      preview = null;
      const line = equip(session, c.id, id);
      toast(host, changes.length ? `${line} ${changes.map(formatChange).join(', ')}.` : line, 3500);
    } catch (e) {
      toast(host, (e as Error).message);
    }
  };

  const equipPanel = (c: Character): HTMLElement => {
    const wrap = h('div.col', { 'data-testid': 'party-equip-panel' }, h('h3', {}, `Equip ${c.name}`));
    if (c.premadeId) wrap.append(h('p.ch-note', {}, `${c.name} uses a fixed campaign stat block, so the gear cannot change. Rebuild ${c.name.split(' ')[0]} at ${SHRINE.name} first.`));
    const s = derive(c);
    const incoming = preview && ITEMS[preview] ? slotFor(ITEMS[preview]) : undefined;
    // The paper doll: the hero's figure with its four gear slots around it.
    wrap.append(h('div.eq-doll', { 'data-testid': 'party-doll' },
      slotTile(c, 'weapon', incoming === 'weapon' ? preview! : undefined),
      slotTile(c, 'ranged', incoming === 'ranged' ? preview! : undefined),
      h('div.eq-hero', {}, token(c, 96), h('span.eq-hero-stats', { 'data-testid': 'party-equip-now' }, `AC ${s.ac.total} · ${s.speed} ft.${s.armorCheck ? ` · check ${s.armorCheck}` : ''}`)),
      slotTile(c, 'armor', incoming === 'armor' ? preview! : undefined),
      slotTile(c, 'shield', incoming === 'shield' ? preview! : undefined)));
    if (preview && ITEMS[preview] && (session.state.party.bag[preview] ?? 0) > 0 && !equipProblem(c, ITEMS[preview])) wrap.append(compareCard(c, preview));
    else preview = null;
    const usable = Object.entries(session.state.party.bag).filter(([id, n]) => n > 0 && ITEMS[id] && slotFor(ITEMS[id]));
    const shown = slotFilter ? usable.filter(([id]) => slotFor(ITEMS[id]) === slotFilter) : usable;
    wrap.append(h('div.row.eq-bag-head', {}, h('h4', {}, slotFilter ? `From the bag: ${SLOT_NAMES[slotFilter].toLowerCase()}` : 'From the bag'),
      slotFilter ? h('button', { 'data-testid': 'party-bag-all', onclick: () => { slotFilter = null; render(); } }, 'Show all') : null));
    if (!shown.length) wrap.append(h('p.dim', {}, slotFilter ? 'Nothing for this slot in the bag.' : 'Nothing to wear in the bag. Buy gear at a shop.'));
    const bag = h('div.ch-equip-list', {});
    for (const [id] of shown) {
      const it = ITEMS[id];
      const problem = equipProblem(c, it);
      const slot = slotFor(it)!;
      const old = c.equipment[slot];
      const changes = problem ? [] : equipChanges(c, id);
      bag.append(h(`div.ch-equip-row${preview === id ? '.on' : ''}`, { 'data-testid': `party-bag-${id}` },
        h('button.ch-equip-text.eq-peek', {
          'data-testid': `party-preview-${id}`, disabled: !!problem, 'aria-pressed': preview === id ? 'true' : 'false',
          onclick: () => { preview = preview === id ? null : id; render(); (document.querySelector('[data-testid="party-compare-equip"]') as HTMLElement | null)?.focus(); },
        }, h('span.dim.ch-equip-slot', {}, `${SLOT_ICONS[slot]} ${SLOT_NAMES[slot]}${old && !problem ? `, replaces ${ITEMS[old]?.name ?? old}` : ''}`), h('b', {}, it.name),
          problem ? h('span.bad.ch-why', {}, problem) : h('span.ch-why', { 'data-testid': `party-changes-${id}` }, changeLine(changes))),
        h('button', { 'data-testid': `party-equip-${id}`, disabled: !!problem, onclick: () => equipNow(c, id) }, 'Equip')));
    }
    wrap.append(bag, h('button', { 'data-testid': 'party-equip-done', onclick: () => { panel = 'sheet'; preview = null; slotFilter = null; render(); } }, 'Done'));
    return wrap;
  };

  const levelPanel = (c: Character): HTMLElement => {
    const next = c.level + 1;
    const needAbility = next % 4 === 0;
    const slots = featSlotsAtLevel(c, next);
    let ability: Ability | undefined;
    /** The feat picked for each new slot ('' = pick for me). */
    const picks: string[] = slots.map(() => '');
    const wrap = h('div.col', { 'data-testid': 'party-level-panel' }, h('h3', {}, `${c.name}: level ${next}`),
      h('p', {}, `Hit points go up by the class average plus Con. Skill points are spent for you on class skills.`));
    if (needAbility) {
      const sel = h('select', { 'data-testid': 'party-level-ability', 'aria-label': 'Ability to raise', onchange: (e: Event) => {
        ability = (e.target as HTMLSelectElement).value as Ability;
      } }, h('option', { value: '' }, 'Choose an ability (+1)'), ...ABILITIES.map((a) => h('option', { value: a }, ABILITY_NAMES[a]))) as HTMLSelectElement;
      wrap.append(h('label.col', {}, 'Raise one ability by 1', sel));
    }
    if (slots.length) {
      const sim = { ...c, level: next };
      // Weapon Focus can name an equipped weapon or one in the bag the hero is trained with (D-305).
      const weapons = focusWeapons(c, Object.keys(session.state.party.bag).filter((id) => (session.state.party.bag[id] ?? 0) > 0));
      const box = h('div.col', { 'data-testid': 'party-level-feats' });
      // Slot k may use the feats picked in earlier slots as prerequisites (Power Attack, then Cleave); a feat picked in
      // a later slot is not offered again.
      const legalFor = (k: number): string[] => featChoices(sim, [...allFeats(sim), ...picks.slice(0, k).filter(Boolean)], { combatOnly: slots[k] === 'combat', weapons })
        .filter((f) => !picks.slice(k + 1).includes(f));
      const draw = (): void => {
        box.replaceChildren(...slots.map((kind, k) => {
          const testid = k === 0 ? 'party-level-feat' : `party-level-feat-${k + 1}`;
          return featPicker({
            testid,
            label: kind === 'combat' ? 'Fighter bonus feat (a combat feat)' : slots.length > 1 ? `New feat ${k + 1} of ${slots.length}` : 'New feat',
            options: featOptions(legalFor(k)),
            value: picks[k],
            onPick: (name) => {
              picks[k] = name;
              // A change can take away a later slot's prerequisite: that slot goes back to "Pick for me".
              for (let j = k + 1; j < slots.length; j++) if (picks[j] && !legalFor(j).includes(picks[j])) picks[j] = '';
              draw();
              (box.querySelector(`[data-testid="${testid}-open"]`) as HTMLElement | null)?.focus();
            },
          });
        }));
      };
      draw();
      wrap.append(box);
    }
    const err = h('p.bad', { role: 'alert' });
    wrap.append(err, h('div.row', {},
      h('button.primary', { 'data-testid': 'party-level-confirm', onclick: () => {
        try {
          const chosen = picks.filter(Boolean);
          const up = levelUp(c, { ability, feats: chosen.length ? chosen : undefined });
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

  /**
   * Ranger favored enemies (D-324): each slot with its bonus. A chosen one is for good (SRD); an open slot shows the
   * game's pick and a button for each kind the ranger can choose instead.
   */
  const favoredPanel = (c: Character): HTMLElement => {
    const chosen = c.favoredEnemies ?? [];
    const list = favoredEnemies(c);
    const wrap = h('div.col', { 'data-testid': 'party-favored-panel' }, h('h3', {}, `${c.name}: favored enemies`),
      h('p', {}, 'A favored enemy takes +2 more damage from each weapon hit. At levels 5 and 10 the ranger gets one more, and the first one gets +2 more.'));
    wrap.append(h('ul.ch-list', {}, ...list.map((f, i) => h('li', { 'data-testid': `party-favored-slot-${i + 1}` },
      `${FAVORED_LABEL[f.kind]}: +${f.bonus} damage${i < chosen.length ? '' : ' (the game\'s pick until you choose)'}`))));
    const open = openFavoredSlots(c);
    if (open) {
      const pick = favoredKinds(c)[chosen.length];
      wrap.append(h('p', {}, `Choose favored enemy ${chosen.length + 1}. The choice is for good. The game's pick is ${FAVORED_SHORT[pick]}.`),
        h('div.row', { 'data-testid': 'party-favored-options' }, ...FAVORED_KINDS.filter((k) => !chosen.includes(k)).map((k) => h(`button${k === pick ? '.primary' : ''}`, {
          'data-testid': `party-favored-${k}`, onclick: () => {
            const up = chooseFavored(c, k);
            session.update((s) => {
              const i = s.party.members.findIndex((m) => m.id === c.id);
              s.party.members[i] = up;
            });
            toast(host, `${c.name}'s favored enemy: ${FAVORED_SHORT[k]}.`);
            render();
          },
        }, FAVORED_SHORT[k]))));
    }
    wrap.append(h('button', { 'data-testid': 'party-favored-done', onclick: () => { panel = 'sheet'; render(); } }, 'Done'));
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
    else if (panel === 'favored') detail.append(favoredPanel(c));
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
