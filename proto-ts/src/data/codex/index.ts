/** Every Encyclopedia entry, in the order the list shows them within a category. See src/rpg/codex.ts. */
import type { CodexEntry } from '../../rpg/codex';
import { ACTIONS, CONDITIONS } from './actions';
import { CONTROL_ENTRIES } from './controls';
import { CLASS_ENTRIES, RACE_ENTRIES } from './heroes';
import { HOUSE_RULE_ENTRIES } from './houseRules';
import { ITEM_ENTRIES, SPELL_ENTRIES } from './magic';
import { RULES } from './rules';
import { TERRAIN_ENTRIES } from './terrain';
import { MONSTER_ENTRIES, PEOPLE_ENTRIES, PLACE_ENTRIES } from './world';

export const ENTRIES: CodexEntry[] = [
  ...RULES,
  ...HOUSE_RULE_ENTRIES,
  ...ACTIONS,
  ...CONDITIONS,
  ...TERRAIN_ENTRIES,
  ...SPELL_ENTRIES,
  ...ITEM_ENTRIES,
  ...CLASS_ENTRIES,
  ...RACE_ENTRIES,
  ...MONSTER_ENTRIES,
  ...PEOPLE_ENTRIES,
  ...PLACE_ENTRIES,
  ...CONTROL_ENTRIES,
];
