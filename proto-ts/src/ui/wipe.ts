/**
 * Screen wipe between the field and a battle (D-255). The wipe is a DOM layer over the canvas that never takes a
 * tap and removes itself, so the scene under it starts at once and tests need not wait for it.
 */
export type WipeKind = 'battle' | 'field';

/** How long each wipe shows, in ms (matches motion.css). */
export const WIPE_MS: Record<WipeKind, number> = { battle: 700, field: 380 };

/** Whether to show a wipe: not at Instant battle speed. Reduced motion hides it in CSS. */
export function wantWipe(speed: string | undefined): boolean {
  return speed !== 'instant';
}

export function wipe(root: HTMLElement, kind: WipeKind, speed?: string): void {
  if (!wantWipe(speed)) return;
  root.querySelectorAll(':scope > .wipe').forEach((n) => n.remove());
  const el = document.createElement('div');
  el.className = `wipe ${kind}`;
  el.setAttribute('aria-hidden', 'true');
  root.append(el);
  setTimeout(() => el.remove(), WIPE_MS[kind] + 60);
}
