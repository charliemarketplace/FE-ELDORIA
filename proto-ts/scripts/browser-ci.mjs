// Shared set-up for the browser scripts.
// BATTLE_SPEED=normal|fast|instant stores that Battle speed setting before the game loads, on every page load.
// CI sets instant on pull requests so fights skip their animations; main runs keep the default (normal).
// Leave it unset to play with the game's own default.
export async function prepareContext(ctx) {
  const speed = process.env.BATTLE_SPEED;
  if (!speed) return;
  await ctx.addInitScript((s) => {
    try {
      const key = 'fe-eldoria:settings';
      const old = JSON.parse(localStorage.getItem(key) ?? '{}');
      localStorage.setItem(key, JSON.stringify({ ...old, battleSpeed: s }));
    } catch {
      // A page with no storage keeps the default speed.
    }
  }, speed);
}
