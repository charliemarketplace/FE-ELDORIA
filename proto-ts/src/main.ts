import Phaser from 'phaser';
import { BattleScene, layoutFor } from './game/BattleScene';
import { DEFAULT_SEED, isFight, newBattle } from './scenario';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? DEFAULT_SEED);
const fightParam = params.get('fight');
const fight = isFight(fightParam) ? fightParam : 'ghouls';
let layout = layoutFor(window.innerWidth, window.innerHeight);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#11121a',
  width: layout.w,
  height: layout.h,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 3 },
  render: { antialias: true },
});
game.scene.add('battle', BattleScene, true, { battle: newBattle(seed, fight), layout, fight });

// Turning a phone switches between the portrait and landscape layouts. The battle carries on.
let pending = 0;
window.addEventListener('resize', () => {
  clearTimeout(pending);
  pending = window.setTimeout(() => {
    const next = layoutFor(window.innerWidth, window.innerHeight);
    if (next.kind === layout.kind && next.w === layout.w && next.h === layout.h) return;
    layout = next;
    const scene = game.scene.getScene('battle') as BattleScene;
    game.scale.setGameSize(layout.w, layout.h);
    scene.scene.restart({ battle: scene.battle, layout, fight: scene.fight });
  }, 250);
});
