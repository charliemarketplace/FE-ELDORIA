/**
 * Small pure helpers for UI text and input guards (no DOM, no Phaser). Tested in tests/critic-ui.test.ts.
 */
import { MAX_LEVEL, XP_TABLE } from '../rpg/srd';

const num = (n: number): string => n.toLocaleString('en-US');

/** The Party view's level-up button: "Level up to 4", or what the next level needs ("Level 4 at 6,000 XP (now 3,000)"). */
export function levelUpLabel(c: { level: number; xp: number }): { ready: boolean; text: string } {
  if (c.level >= MAX_LEVEL) return { ready: false, text: `Top level (${c.level})` };
  const need = XP_TABLE[c.level];
  if (c.xp >= need) return { ready: true, text: `Level up to ${c.level + 1}` };
  return { ready: false, text: `Level ${c.level + 1} at ${num(need)} XP (now ${num(c.xp)})` };
}

/** A shop's buy button: free items read "Take (free)", not "Buy 0 gp". */
export function buyLabel(price: number): string {
  return price <= 0 ? 'Take (free)' : `Buy ${num(price)} gp`;
}

/** Badges on the menu tiles: Party when a hero can level up, Camp when a camp talk is ready. */
export function menuBadges(n: { levelUps: number; talksReady: number }): { party?: string; camp?: string } {
  const out: { party?: string; camp?: string } = {};
  if (n.levelUps > 0) out.party = n.levelUps > 1 ? `Level up! (${n.levelUps})` : 'Level up!';
  if (n.talksReady > 0) out.camp = `${n.talksReady} ${n.talksReady === 1 ? 'talk' : 'talks'} ready`;
  return out;
}

/** How long after a box opens a keyboard press still counts as the key that opened it. */
export const KEY_ECHO_MS = 250;

/**
 * True when a keyboard press at `now` is the echo of the key that opened a box at `openedAt`. On desktop, Enter opens
 * a sign from the field; the browser then sends the same Enter to the box's focused Close button, which closed the
 * sign before it was drawn.
 */
export function keyEchoes(openedAt: number, now: number): boolean {
  return now - openedAt < KEY_ECHO_MS;
}
