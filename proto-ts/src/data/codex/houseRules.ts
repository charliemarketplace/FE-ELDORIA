import type { CodexEntry } from '../../rpg/codex';
import { HOUSE_RULES } from '../../rules/houseRules';

/** Extra codex fields for each house rule. The rule and SRD text come from src/rules/houseRules.ts, so the two never disagree. */
const EXTRA: Record<string, Pick<CodexEntry, 'summary' | 'keywords' | 'see' | 'srd'>> = {
  'HR-DOWN': {
    summary: 'At 0 hit points or less a creature is down and leaves the battle.',
    keywords: ['downed', 'knocked out', '0 hp', 'dying'],
    see: ['rule.hit-points'],
    srd: 'Combat: injury and death',
  },
  'HR-FIRE': {
    summary: 'Fire burns 3 rounds, may spread to flammable squares next to it on 15+, and burns whoever steps in.',
    keywords: ['fire', 'burning', 'burning square', 'fire spreads', 'flammable', 'blaze'],
    see: ['item.alchemists-fire', 'terrain.undergrowth', 'terrain.bridge', 'spell.web'],
    srd: 'Wilderness: forest fires',
  },
  'HR-GREASE': {
    summary: 'Grease is difficult terrain; entering or starting in it means a Reflex save or fall prone.',
    keywords: ['grease squares', 'slip', 'Balance check'],
    see: ['spell.grease', 'condition.prone'],
    srd: 'Spells: Grease',
  },
  'HR-WEB': {
    summary: 'A web needs anchors on two opposite sides; moving through it takes a Strength or Escape Artist check.',
    keywords: ['web squares', 'break free', 'stuck in a web', 'web anchors', 'escape artist'],
    see: ['spell.web', 'condition.entangled', 'action.full-round'],
    srd: 'Spells: Web',
  },
  'HR-WALL': {
    summary: 'Each 5-foot palisade square has hardness 5, 30 hit points and AC 3, and breaks into rubble.',
    keywords: ['wall section', 'palisade section'],
    see: ['rule.breaking-objects', 'terrain.walls', 'terrain.rubble'],
    srd: 'Combat: breaking objects (walls)',
  },
  'HR-SPLASH': {
    summary: 'A flask of alchemist\'s fire sets a flammable target square alight, and a miss lands in the target square.',
    keywords: ['missed flask', 'splash miss'],
    see: ['item.alchemists-fire', 'house.fire'],
    srd: 'Combat: throw splash weapon',
  },
  'HR-MUMMY': {
    summary: 'The Gravewatch Crypt mummy has just woken: on Normal and Story its armor, damage reduction and slam are lower. Hard uses the SRD mummy.',
    keywords: ['newly woken mummy', 'crypt mummy'],
    see: ['monster.mummy', 'place.gravewatch-crypt'],
    srd: 'Monsters: mummy',
  },
  'HR-REST': {
    summary: 'Heal and prepare spells at a campfire (free, a Heal check, once between fights), at the Lantern Inn (10 gp a hero, always full), or with a rest coin. Spent spells stay spent until then.',
    keywords: ['rest', 'resting', 'campfire', 'campfires', 'Lantern Inn', 'inn', 'rest coin', 'rest coins', 'make camp', 'spells per day', 'prepare spells', 'spell uses'],
    see: ['rule.hit-points', 'place.market'],
    srd: 'Special abilities: natural healing; Skills: Heal (long-term care)',
  },
  'HR-ENTANGLE': {
    summary: 'Entangle fills a 20-foot radius on any open square; plants hold creatures that fail a Reflex save, and try again each round.',
    keywords: ['entangle squares', 'held by plants', 'plants'],
    see: ['spell.entangle', 'condition.entangled', 'house.web'],
    srd: 'Spells: Entangle',
  },
  'HR-BLESS': {
    summary: 'Bless lasts for the rest of the battle.',
    keywords: ['bless duration', 'blessed'],
    see: ['spell.bless'],
    srd: 'Spells: Bless',
  },
  'HR-ENLARGE': {
    summary: 'Enlarge Person takes the whole turn and works at once, on the caster or an ally, and needs a 2 x 2 open space.',
    keywords: ['enlarge casting time', 'enlarge room'],
    see: ['spell.enlarge-person', 'rule.size'],
    srd: 'Spells: Enlarge Person',
  },
  'HR-SUPPORT': {
    summary: 'The camp support bonus adds to Bless and inspire courage.',
    keywords: ['support stacks', 'support and bless'],
    see: ['spell.bless', 'action.inspire-courage'],
    srd: 'Basics: bonus types (morale, circumstance)',
  },
  'HR-RAGE': {
    summary: 'Rage once a battle; the lost Con hit points never take the barbarian below 1; fatigued for the rest of the battle.',
    keywords: ['rage ends', 'rage hit points', 'fatigue after rage'],
    see: ['action.rage', 'condition.fatigued', 'class.barbarian'],
    srd: 'Classes: barbarian (rage)',
  },
  'HR-TURN': {
    summary: 'Turned undead always flee and never attack; one that does not move cowers (+2 to hit it).',
    keywords: ['turned', 'flee', 'cower', 'turning damage'],
    see: ['action.turn-undead', 'condition.turned', 'rule.undead'],
    srd: 'Combat: turn or rebuke undead',
  },
  'HR-LAY': {
    summary: 'Lay on hands heals only what was lost; on undead it spends up to the undead\'s hit points; a miss spends nothing.',
    keywords: ['lay on hands pool', 'healing touch points'],
    see: ['action.lay-on-hands', 'class.paladin'],
    srd: 'Classes: paladin (lay on hands)',
  },
  'HR-MUSIC': {
    summary: 'Every bard can inspire courage; allies within 60 feet hear it; the song goes on until the bard casts, goes down or is paralyzed.',
    keywords: ['song range', 'singing', 'Perform ranks'],
    see: ['action.inspire-courage', 'class.bard'],
    srd: 'Classes: bard (bardic music)',
  },
  'HR-FAVORED': {
    summary: 'The +2 from 5th and 10th level goes to the first favored enemy; the game picks one until you choose.',
    keywords: ['favored enemy bonus', 'favored enemy pick'],
    see: ['rule.favored-enemy', 'class.ranger'],
    srd: 'Classes: ranger (favored enemy)',
  },
};

const slug = (id: string): string => id.replace(/^HR-/, '').toLowerCase();

/** One entry per house rule. Always open: they are rules. */
export const HOUSE_RULE_ENTRIES: CodexEntry[] = HOUSE_RULES.map((r) => {
  const extra = EXTRA[r.id] ?? { summary: r.rule.split('. ')[0], keywords: [r.title.toLowerCase()] };
  return {
    id: `house.${slug(r.id)}`,
    category: 'rules',
    title: r.title,
    summary: extra.summary,
    body: [...r.rule.split(/(?<=\.) (?=[A-Z])/).reduce<string[]>((ps, s) => {
      // Two sentences to a paragraph keeps the text easy to read on a phone.
      const last = ps[ps.length - 1];
      if (last && last.split(/(?<=\.) /).length < 2) ps[ps.length - 1] = `${last} ${s}`;
      else ps.push(s);
      return ps;
    }, []), `What the SRD does: ${r.srd.replace(/^SRD: /, '')}`],
    keywords: extra.keywords,
    see: [...(extra.see ?? []), 'rule.house-rules'],
    srd: extra.srd,
    houseRule: r.id,
    locked: 'always-open',
  };
});
