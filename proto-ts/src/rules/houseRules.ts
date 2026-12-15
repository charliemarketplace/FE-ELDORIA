/**
 * House rules: every place where this game departs from the 3.5e SRD.
 * Each rule has its own test in tests/house-rules.test.ts, named by its id.
 * A test in that file fails if a rule here has no test.
 */
export interface HouseRule {
  id: string;
  title: string;
  /** What the game does. */
  rule: string;
  /** What the SRD says, or why the SRD has no grid rule for it. */
  srd: string;
}

export const HOUSE_RULES: HouseRule[] = [
  {
    id: 'HR-DOWN',
    title: 'Down at 0 hit points',
    rule: 'A creature at 0 hit points or less is down and out of the battle.',
    srd: 'SRD: 0 hp is disabled, -1 to -9 is dying, -10 is dead.',
  },
  {
    id: 'HR-FIRE',
    title: 'Spreading fire',
    rule:
      'A burning square burns for 3 rounds, then turns to its burnt terrain (undergrowth to burnt ground, a wooden bridge to a charred bridge, which is difficult terrain). ' +
      'At the start of each round, each flammable square next to a burning one (not diagonal) catches fire on a d20 roll of 15 or higher. Web next to fire always catches. ' +
      'A creature takes 1d6 fire damage when it enters a burning square and when it starts its turn in one (2d4 in burning web, as the SRD says).',
    srd: 'SRD forest fires work at the scale of miles and minutes. The SRD has no rule for fire on a 5-ft. grid.',
  },
  {
    id: 'HR-GREASE',
    title: 'Grease without Balance checks',
    rule:
      'Grease squares are difficult terrain (half speed). A creature that enters a grease square, or starts its turn in one, makes a Reflex save or falls prone and stops.',
    srd: 'SRD: a DC 10 Balance check to move at half speed; failure means no move, failure by 5 means a fall.',
  },
  {
    id: 'HR-WEB',
    title: 'Web movement in squares',
    rule:
      'A web square costs 2 squares of movement to enter, like difficult terrain, and a creature in the web is entangled (half speed, SRD). A creature that enters a web square makes a Reflex save; on a failure it is stuck and stops. ' +
      'A stuck creature breaks loose with a DC 20 Strength check as a full-round action.',
    srd: 'SRD: each round of movement allows a Strength or Escape Artist check; the creature moves 5 ft. for each 5 points by which the check exceeds 10.',
  },
  {
    id: 'HR-WALL',
    title: 'Wall sections per square',
    rule: 'One 5-ft. square of wooden palisade has hardness 5, 30 hp and AC 3. Broken, it becomes rubble (difficult terrain).',
    srd: 'SRD: a wooden wall has hardness 5 and 60 hp per 10-ft. section.',
  },
  {
    id: 'HR-SPLASH',
    title: 'Alchemist\'s fire lights the square',
    rule:
      'A flask of alchemist\'s fire sets its target square on fire if the square is flammable. A missed flask lands in the target square: no direct hit, but the splash still applies.',
    srd: 'SRD: a miss lands 1d8 directions away (Splash weapons); the SRD does not say that terrain ignites.',
  },
  {
    id: 'HR-MUMMY',
    title: 'The newly woken crypt mummy',
    rule:
      'The mummy in the Gravewatch Crypt has just woken after a century shut in. On Normal it has AC 17, damage reduction 3/- and a 1d6+6 slam; ' +
      'on Story AC 16, DR 2/- and a 1d6+4 slam. Its hit points scale with the party size. Hard uses the SRD numbers. Attack bonus, despair and fire weakness are as in the SRD.',
    srd: 'SRD mummy: AC 20, DR 5/-, slam 1d6+10, 55 hit points (CR 5).',
  },
  {
    id: 'HR-REST',
    title: 'Resting between fights',
    rule:
      'At a campfire the party heals for free: the best healer makes a Heal check, DC 15. On a success every hero is back to full; on a miss each hero gets back half the hit points they lost. ' +
      'The party can camp once between fights. A night at the Lantern Inn costs 10 gp a hero and heals fully. A rest coin heals fully at a campfire or the inn. ' +
      'A spell use spent in a fight stays spent until the party rests. Spells are prepared again after any rest: a campfire, a rest coin or the inn. A scroll from the bag is gone once read. ' +
      'The Tutorial Arena is practice: every wave starts with full spells and spends none.',
    srd: 'SRD natural healing: 8 hours of rest restore 1 hit point per character level; long-term care (Heal DC 15) doubles it. SRD spells per day come back after 8 hours of rest.',
  },
  {
    id: 'HR-ENTANGLE',
    title: 'Entangle at battle scale',
    rule:
      'Entangle covers a 20-foot radius, like Web, and grows on any square that can be walked on: every battle map is taken to have grass or brush. ' +
      'A creature in the area that fails its Reflex save is held: it is entangled and cannot move until it breaks free with a DC 20 Strength check, a full-round action. ' +
      'At the start of each round the plants try again to hold each creature in the area that is not held. Entering a square of plants costs 2 squares.',
    srd: 'SRD: a 40-ft. radius, only where there are plants; a held creature can also escape with an Escape Artist check, and a creature that is not held moves at half speed.',
  },
  {
    id: 'HR-BLESS',
    title: 'Bless lasts the battle',
    rule: 'Bless lasts until the battle ends. Allies that come within 50 feet later are not blessed.',
    srd: 'SRD: 1 minute per caster level (10 rounds a level).',
  },
  {
    id: 'HR-RAGE',
    title: 'Rage in battle',
    rule:
      'A barbarian rages at most once a battle. When the rage ends, the hit points from the higher Constitution go away, but that loss alone never takes the barbarian below 1 hit point. ' +
      'The barbarian is then fatigued until the battle ends: -1 to hit, -1 on melee and thrown damage, -1 AC and -1 on Reflex saves. Rage and fatigue change no bow or crossbow damage.',
    srd: 'SRD: the lost hit points can drop the barbarian below 0; fatigue lasts the rest of the encounter; a composite bow can add a Strength bonus.',
  },
  {
    id: 'HR-TURN',
    title: 'Turned undead flee',
    rule:
      'A turned undead uses its turn to move away from the one who turned it, as far as it can, and makes no attacks, even when it is cornered. It threatens no squares. ' +
      'An undead that ends its turn without moving cowers, and foes get +2 to hit it. The turning stops at the first undead, nearest first, that the turning damage cannot cover.',
    srd: 'SRD: a cornered turned undead can fight back; a cowering one loses its Dex bonus and attackers get +2; the SRD does not say if the turning goes on past an undead it cannot cover.',
  },
];

export const houseRule = (id: string): HouseRule => {
  const r = HOUSE_RULES.find((h) => h.id === id);
  if (!r) throw new Error(`no house rule ${id}`);
  return r;
};
