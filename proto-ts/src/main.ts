import Phaser from 'phaser';
import { BattleScene, GAME_H, GAME_W } from './game/BattleScene';
import { DEFAULT_SEED, newBattle } from './scenario';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? DEFAULT_SEED);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#11121a',
  width: GAME_W,
  height: GAME_H,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 2 },
  render: { antialias: true },
});
game.scene.add('battle', BattleScene, true, { battle: newBattle(seed) });
