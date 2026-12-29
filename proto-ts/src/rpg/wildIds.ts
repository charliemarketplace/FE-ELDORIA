/** The ids of the roaming foe fights (D-355), one per foe group on the field. The fights are in src/rpg/wild.ts. */
export const WILD_BATTLE_IDS = [
  'wild_reedwater_gnolls', 'wild_reedwater_kobolds',
  'wild_mirefen_rats', 'wild_mirefen_crocodile',
  'wild_ruin_skeletons', 'wild_ruin_ghouls',
  'wild_mine_kobolds', 'wild_mine_beetles',
  'wild_hillfort_hobgoblins', 'wild_hillfort_orcs',
  'wild_woods_wolves', 'wild_woods_worgs',
  'wild_hamlet_skeletons', 'wild_hamlet_bear',
] as const;
export type WildBattle = (typeof WILD_BATTLE_IDS)[number];
export const isWild = (battleId: string): battleId is WildBattle => (WILD_BATTLE_IDS as readonly string[]).includes(battleId);
