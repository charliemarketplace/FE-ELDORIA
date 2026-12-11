import Phaser from 'phaser';
import { BattleScene, layoutFor } from './game/BattleScene';
import { DEFAULT_SEED, newBattle } from './scenario';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? DEFAULT_SEED);
const layout = layoutFor(window.innerWidth, window.innerHeight);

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
game.scene.add('battle', BattleScene, true, { battle: newBattle(seed), layout });
