import Phaser from 'phaser';
import { takeAiTurn } from '../rules/ai';
import { AttackResult, Battle, BattleEvent } from '../rules/battle';
import { key, Pos, Reach } from '../rules/grid';
import { Attack, Unit } from '../rules/units';
import { makeTerrainTextures, makeUnitTexture, TILE, HATERADE_GREEN } from './art';

export const MAP_W = 16 * TILE;
export const MAP_H = 12 * TILE;
export const HUD_H = 330;
export const GAME_W = MAP_W;
export const GAME_H = MAP_H + HUD_H;

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
const C = { panel: 0x1d1f2b, panelEdge: 0x3a3e55, text: '#f2efe6', dim: '#a9a6b8', good: '#9be22d', bad: '#ff6b5b', gold: '#f4d35e' };

interface Token {
  c: Phaser.GameObjects.Container;
  hp: Phaser.GameObjects.Graphics;
  para: Phaser.GameObjects.Text;
}

interface Button {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  enabled: boolean;
}

export class BattleScene extends Phaser.Scene {
  battle!: Battle;
  private tokens = new Map<string, Token>();
  private overlay!: Phaser.GameObjects.Graphics;
  private cursor!: Phaser.GameObjects.Graphics;
  private queue: BattleEvent[] = [];
  private busy = false;
  private moves = new Map<string, Reach>();
  private weapon = new Map<string, number>();
  private pending: Unit | null = null;
  private ui: Record<string, Phaser.GameObjects.Text> = {};
  private hpBar!: Phaser.GameObjects.Graphics;
  private buttons: Record<string, Button> = {};
  private hoverText = '';
  private portrait!: Phaser.GameObjects.Image;
  private portraitFrame!: Phaser.GameObjects.Graphics;

  constructor() {
    super('battle');
  }

  init(data: { battle: Battle }): void {
    this.battle = data.battle;
  }

  preload(): void {
    const slugs = new Set(this.battle.units.map((u) => u.art).filter((a): a is string => !!a));
    for (const slug of slugs) {
      this.load.image(`spr-${slug}`, artUrl(`${slug}-sprite.png`));
      this.load.image(`por-${slug}`, artUrl(`${slug}-portrait.png`));
    }
    this.load.on('loaderror', () => {}); // missing art: the code-drawn placeholder stays
  }

  create(): void {
    makeTerrainTextures(this);
    const b = this.battle;
    for (const p of b.map.squares()) {
      this.add.image(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2, `t-${b.map.terrainId(p)}`);
    }
    const grid = this.add.graphics();
    grid.lineStyle(1, 0x000000, 0.12);
    for (let x = 0; x <= MAP_W; x += TILE) grid.lineBetween(x, 0, x, MAP_H);
    for (let y = 0; y <= MAP_H; y += TILE) grid.lineBetween(0, y, MAP_W, y);
    this.overlay = this.add.graphics();
    this.cursor = this.add.graphics();
    for (const u of b.units) this.addToken(u);
    this.buildHud();

    b.onEvent = (e) => this.queue.push(e);
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onTap(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onHover(p));

    (window as unknown as { __proto: unknown }).__proto = {
      battle: b,
      scene: this,
      tileToClient: (x: number, y: number) => this.toClient(x * TILE + TILE / 2, y * TILE + TILE / 2),
      buttonToClient: (name: string) => {
        const bt = this.buttons[name];
        return this.toClient(bt.bg.x, bt.bg.y);
      },
      isIdle: () => !this.busy,
    };
    void this.runUntilPlayer();
  }

  // ------------------------------------------------------------------ drawing

  private addToken(u: Unit): void {
    const tex = `u-${u.side}-${u.race}`;
    makeUnitTexture(this, tex, u.side, u.race);
    const c = this.add.container(u.pos.x * TILE + TILE / 2, u.pos.y * TILE + TILE / 2);
    const spr = u.art && this.textures.exists(`spr-${u.art}`) ? `spr-${u.art}` : null;
    let img: Phaser.GameObjects.GameObject;
    if (spr) {
      // Standee: a coloured base under the feet, the figure rising above its square.
      const base = this.add.graphics();
      base.fillStyle(0x000000, 0.35).fillEllipse(0, TILE / 2 - 9, 40, 12);
      base.lineStyle(3, u.side === 'haterades' ? HATERADE_GREEN : 0xc0392b, 0.95).strokeEllipse(0, TILE / 2 - 9, 38, 11);
      const fig = this.add.image(0, TILE / 2 - 8, spr).setOrigin(0.5, 1);
      const scale = Math.min(60 / fig.height, 54 / fig.width);
      fig.setScale(scale);
      c.add(base);
      img = fig;
    } else {
      img = this.add.image(0, 0, tex);
    }
    const mine = u.side === 'haterades' && !spr;
    const label = this.add.text(mine ? 2 : 15, mine ? -2 : 13, u.short.slice(0, mine ? 3 : 2), {
      fontFamily: FONT, fontSize: mine ? '12px' : '10px', fontStyle: 'bold', color: '#ffffff',
      stroke: '#2b2d42', strokeThickness: 3, backgroundColor: mine ? undefined : '#2b2d42',
    }).setOrigin(0.5).setVisible(!spr || u.side !== 'haterades');
    const hp = this.add.graphics();
    const para = this.add.text(0, -2, '', { fontFamily: FONT, fontSize: '11px', fontStyle: 'bold', color: '#fff', backgroundColor: '#6a4cff' })
      .setOrigin(0.5).setVisible(false);
    c.add([img, label, hp, para]);
    c.setDepth(10 + u.pos.y);
    this.tokens.set(u.id, { c, hp, para });
    this.drawHp(u);
  }

  private drawHp(u: Unit): void {
    const t = this.tokens.get(u.id)!;
    const w = 36;
    const frac = Math.max(0, u.hp) / u.maxHp;
    t.hp.clear();
    const y = u.art ? TILE / 2 - 6 : -TILE / 2 + 1;
    t.hp.fillStyle(0x000000, 0.75).fillRect(-w / 2 - 1, y, w + 2, 6);
    t.hp.fillStyle(frac > 0.5 ? 0x63d471 : frac > 0.25 ? 0xf4d35e : 0xe5533d).fillRect(-w / 2, y + 1, w * frac, 4);
    t.para.setText(u.paralyzedRounds > 0 ? ` PARA ${u.paralyzedRounds} ` : '').setVisible(u.paralyzedRounds > 0);
  }

  private drawOverlay(): void {
    const g = this.overlay;
    g.clear();
    this.cursor.clear();
    if (this.busy || this.battle.outcome()) return;
    const u = this.battle.current();
    if (u.side !== 'haterades') return;
    for (const [k, r] of this.moves) {
      if (r.cost === 0) continue;
      const [x, y] = k.split(',').map(Number);
      g.fillStyle(0x3d8bfd, 0.38).fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
      g.lineStyle(1, 0x9cc4ff, 0.7).strokeRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
    if (!this.battle.acted) {
      const a = this.selectedAttack(u);
      for (const f of this.targets(u, a)) {
        g.fillStyle(0xe5533d, 0.45).fillRect(f.pos.x * TILE + 1, f.pos.y * TILE + 1, TILE - 2, TILE - 2);
        g.lineStyle(3, 0xff6b5b, 1).strokeRect(f.pos.x * TILE + 2, f.pos.y * TILE + 2, TILE - 4, TILE - 4);
      }
    }
    this.cursor.lineStyle(3, 0xf4d35e, 1).strokeRect(u.pos.x * TILE + 1, u.pos.y * TILE + 1, TILE - 2, TILE - 2);
    if (this.pending) {
      this.cursor.lineStyle(3, 0xffffff, 1).strokeRect(this.pending.pos.x * TILE - 2, this.pending.pos.y * TILE - 2, TILE + 4, TILE + 4);
    }
  }

  // ---------------------------------------------------------------------- HUD

  private buildHud(): void {
    const y0 = MAP_H;
    this.add.rectangle(GAME_W / 2, y0 + HUD_H / 2, GAME_W, HUD_H, C.panel);
    this.add.rectangle(GAME_W / 2, y0 + 1, GAME_W, 3, HATERADE_GREEN);
    const t = (k: string, x: number, y: number, size: number, color = C.text, style = '') => {
      this.ui[k] = this.add.text(x, y0 + y, '', { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: style, wordWrap: { width: GAME_W / 2 - 24 } });
    };
    t('banner', 16, 12, 20, C.gold, 'bold');
    t('terrain', GAME_W / 2 + 8, 16, 14, C.dim);
    this.portrait = this.add.image(16 + 48, y0 + 44 + 48, '__DEFAULT').setDisplaySize(96, 96);
    this.portraitFrame = this.add.graphics();
    t('name', 124, 46, 18, C.text, 'bold');
    t('label', 124, 70, 14, C.dim);
    t('hp', 124, 92, 15);
    t('stats', 124, 136, 14, C.dim);
    t('fcTitle', GAME_W / 2 + 8, 46, 16, C.text, 'bold');
    t('fc', GAME_W / 2 + 8, 70, 14, C.text);
    this.hpBar = this.add.graphics();
    this.ui.log = this.add.text(16, y0 + 248, '', { fontFamily: FONT, fontSize: '13px', color: C.dim, lineSpacing: 2, wordWrap: { width: GAME_W - 32 } });
    const bw = 172, by = y0 + 214;
    this.button('weapon', 16 + bw / 2, by, bw, 'Weapon', () => this.cycleWeapon());
    this.button('attack', 16 + bw * 1.5 + 12, by, bw, 'Attack', () => this.confirmAttack());
    this.button('end', 16 + bw * 2.5 + 24, by, bw, 'End turn', () => this.endPlayerTurn());
    this.button('auto', 16 + bw * 3.5 + 36, by, bw, 'Auto turn', () => this.autoTurn());
  }

  private button(name: string, x: number, y: number, w: number, text: string, fn: () => void): void {
    const bg = this.add.rectangle(x, y, w, 44, 0x2f3350).setStrokeStyle(2, C.panelEdge).setInteractive({ useHandCursor: true });
    const label = this.add.text(x, y, text, { fontFamily: FONT, fontSize: '15px', color: C.text, fontStyle: 'bold' }).setOrigin(0.5);
    const bt: Button = { bg, label, enabled: true };
    bg.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      if (bt.enabled && !this.busy) fn();
    });
    this.buttons[name] = bt;
  }

  private setButton(name: string, enabled: boolean, text?: string): void {
    const bt = this.buttons[name];
    bt.enabled = enabled;
    bt.bg.setFillStyle(enabled ? (name === 'attack' && this.pending ? 0xb5381f : 0x2f3350) : 0x23253a);
    bt.label.setColor(enabled ? C.text : '#5d5f75');
    if (text) bt.label.setText(text);
  }

  private refreshHud(): void {
    const b = this.battle;
    const u = b.current();
    const out = b.outcome();
    this.ui.banner.setText(out ? (out === 'haterades' ? 'The Haterades win' : 'The Haterades fall') : `Round ${b.round} · ${u.short}'s turn`);
    this.ui.terrain.setText(this.hoverText);
    const show = this.pending ?? u;
    this.ui.name.setText(show.name).setColor(show.side === 'haterades' ? C.good : C.bad);
    this.ui.label.setText(show.label + (show.paralyzedRounds > 0 ? ` · paralyzed ${show.paralyzedRounds} rd` : ''));
    this.ui.hp.setText(`HP ${Math.max(0, show.hp)}/${show.maxHp}    AC ${show.ac}    Speed ${show.speedFt} ft.`);
    this.hpBar.clear();
    const frac = Math.max(0, show.hp) / show.maxHp;
    this.hpBar.fillStyle(0x000000).fillRect(124, MAP_H + 114, 220, 10);
    this.hpBar.fillStyle(frac > 0.5 ? 0x63d471 : frac > 0.25 ? 0xf4d35e : 0xe5533d).fillRect(125, MAP_H + 115, 218 * frac, 8);
    const por = show.art && this.textures.exists(`por-${show.art}`) ? `por-${show.art}` : `u-${show.side}-${show.race}`;
    this.portrait.setTexture(por).setDisplaySize(96, 96);
    this.portraitFrame.clear().lineStyle(3, show.side === 'haterades' ? HATERADE_GREEN : 0xc0392b).strokeRect(16, MAP_H + 44, 96, 96);
    this.ui.stats.setText(show.attacks.map((a) => `${a.name} ${sgn(a.bonus)}  ${dmgText(a)}  ${a.crit.threat < 20 ? `${a.crit.threat}-20/` : ''}x${a.crit.mult}`).join('\n'));

    const mine = !out && !this.busy && u.side === 'haterades' && u.paralyzedRounds === 0;
    const a = mine ? this.selectedAttack(u) : null;
    if (this.pending && a) {
      const f = b.forecast(u, this.pending, a);
      this.ui.fcTitle.setText(`${a.name}${f.attacks > 1 ? ` x${f.attacks}` : ''} → ${this.pending.short}`);
      const lines = [
        `Hit ${f.hitPct}%   (need ${Math.max(2, f.ac - f.bonus)}+ on d20)`,
        `Damage ${f.min}-${f.max}`,
        `Roll d20 ${f.mods.map((m, i) => (i === 0 ? sgn(m.value) : `${sgn(m.value)} ${m.label.toLowerCase()}`)).join(' ')}  vs AC ${f.ac}`,
      ];
      if (f.concealment) lines.push(`Target in undergrowth: ${f.concealment}% miss chance`);
      if (this.pending.type === 'undead') lines.push('Undead: no critical hits, no sneak attack');
      lines.push('Tap the target again or Attack');
      this.ui.fc.setText(lines.join('\n'));
    } else if (mine) {
      this.ui.fcTitle.setText(b.moved ? 'Moved. Pick a target or end the turn.' : 'Tap a blue square to move');
      this.ui.fc.setText(b.moved ? '' : 'Red squares: foes in reach now.\nStanding still allows a full attack\n(Rapid Shot, ghoul claws).');
    } else {
      this.ui.fcTitle.setText(out ? 'Battle over. Reload for a new seed.' : 'Enemy turn');
      this.ui.fc.setText('');
    }
    this.setButton('weapon', mine && u.attacks.length > 1 && !b.acted, a ? `${a.name} ▸` : 'Weapon');
    this.setButton('attack', mine && !!this.pending && !b.acted, this.pending ? 'Attack!' : 'Attack');
    this.setButton('end', mine);
    this.setButton('auto', mine && !b.moved && !b.acted);
    const tail = b.log.filter((l) => !l.text.startsWith('Round ')).slice(-4).map((l) => l.text);
    this.ui.log.setText(tail.join('\n'));
  }

  // -------------------------------------------------------------------- input

  private tileAt(p: Phaser.Input.Pointer): Pos | null {
    if (p.worldY >= MAP_H || p.worldX < 0 || p.worldY < 0 || p.worldX >= MAP_W) return null;
    return { x: Math.floor(p.worldX / TILE), y: Math.floor(p.worldY / TILE) };
  }

  private onHover(p: Phaser.Input.Pointer): void {
    const t = this.tileAt(p);
    if (!t) return;
    const ter = this.battle.map.terrain(t);
    const bits = [ter.name];
    if (!ter.passable) bits.push('impassable');
    else if (ter.cost > 1) bits.push(`costs ${ter.cost} squares`);
    if (ter.concealment) bits.push(`${ter.concealment}% concealment`);
    if (ter.high) bits.push('+1 melee from higher ground');
    const text = bits.join(', ');
    if (text !== this.hoverText) {
      this.hoverText = text;
      this.ui.terrain.setText(text);
    }
  }

  private onTap(p: Phaser.Input.Pointer): void {
    this.onHover(p);
    const t = this.tileAt(p);
    if (!t || this.busy || this.battle.outcome()) return;
    const b = this.battle;
    const u = b.current();
    if (u.side !== 'haterades') return;
    const there = b.unitAt(t);
    if (there && there.side !== u.side) {
      const a = this.selectedAttack(u);
      if (!b.acted && b.canAttack(u, there, a)) {
        if (this.pending?.id === there.id) {
          this.confirmAttack();
          return;
        }
        this.pending = there;
      } else {
        this.pending = null;
        this.ui.fcTitle.setText(`${there.short} is out of reach`);
      }
      this.drawOverlay();
      this.refreshHud();
      return;
    }
    if (!there || there.id === u.id) {
      const r = this.moves.get(key(t));
      if (r && r.cost > 0 && !b.moved) {
        this.pending = null;
        b.move(u, t);
        void this.afterAction(false);
        return;
      }
    }
    this.pending = null;
    this.drawOverlay();
    this.refreshHud();
  }

  private selectedAttack(u: Unit): Attack {
    return u.attacks[this.weapon.get(u.id) ?? 0];
  }

  private targets(u: Unit, a: Attack): Unit[] {
    return this.battle.living(u.side === 'haterades' ? 'monsters' : 'haterades').filter((f) => this.battle.canAttack(u, f, a));
  }

  private cycleWeapon(): void {
    const u = this.battle.current();
    this.weapon.set(u.id, ((this.weapon.get(u.id) ?? 0) + 1) % u.attacks.length);
    if (this.pending && !this.battle.canAttack(u, this.pending, this.selectedAttack(u))) this.pending = null;
    this.drawOverlay();
    this.refreshHud();
  }

  private confirmAttack(): void {
    const u = this.battle.current();
    if (!this.pending) return;
    const target = this.pending;
    this.pending = null;
    this.battle.attack(u, target, this.selectedAttack(u));
    void this.afterAction(true);
  }

  private endPlayerTurn(): void {
    this.pending = null;
    this.battle.endTurn();
    void this.runUntilPlayer();
  }

  private autoTurn(): void {
    this.pending = null;
    takeAiTurn(this.battle);
    void this.runUntilPlayer();
  }

  private async afterAction(endsTurn: boolean): Promise<void> {
    this.busy = true;
    this.drawOverlay();
    this.refreshHud();
    await this.play();
    this.busy = false;
    if (endsTurn && !this.battle.outcome()) {
      await this.wait(500);
      this.battle.endTurn();
      await this.runUntilPlayer();
      return;
    }
    this.moves = this.battle.moveOptions(this.battle.current());
    this.drawOverlay();
    this.refreshHud();
  }

  /** Run enemy and paralyzed turns until a Haterade can act. */
  private async runUntilPlayer(): Promise<void> {
    this.busy = true;
    this.drawOverlay();
    await this.play();
    while (!this.battle.outcome()) {
      const u = this.battle.current();
      if (u.side === 'haterades' && u.paralyzedRounds === 0) break;
      this.refreshHud();
      await this.wait(350);
      takeAiTurn(this.battle);
      await this.play();
    }
    this.busy = false;
    this.moves = this.battle.outcome() ? new Map() : this.battle.moveOptions(this.battle.current());
    this.drawOverlay();
    this.refreshHud();
  }

  // --------------------------------------------------------------- animation

  private async play(): Promise<void> {
    while (this.queue.length) {
      const e = this.queue.shift()!;
      if (e.kind === 'move') await this.animMove(e.unit, e.path);
      else if (e.kind === 'attack') await this.animAttack(e.result);
      else this.refreshHud();
    }
    for (const u of this.battle.units) this.drawHp(u);
  }

  private wait(ms: number): Promise<void> {
    return new Promise((r) => this.time.delayedCall(ms, r));
  }

  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((r) => this.tweens.add({ ...cfg, onComplete: () => r() }));
  }

  private async animMove(id: string, path: Pos[]): Promise<void> {
    const t = this.tokens.get(id)!;
    for (const p of path.slice(1)) {
      t.c.setDepth(10 + Math.max(p.y, Math.round((t.c.y - TILE / 2) / TILE)));
      await this.tween({ targets: t.c, x: p.x * TILE + TILE / 2, y: p.y * TILE + TILE / 2, duration: 90 });
      t.c.setDepth(10 + p.y);
    }
  }

  private async animAttack(r: AttackResult): Promise<void> {
    const a = this.tokens.get(r.attacker)!;
    const tu = this.battle.unit(r.target);
    const t = this.tokens.get(r.target)!;
    const dx = (t.c.x - a.c.x) * 0.25, dy = (t.c.y - a.c.y) * 0.25;
    await this.tween({ targets: a.c, x: a.c.x + dx, y: a.c.y + dy, duration: 90, yoyo: true });
    let text = 'Miss';
    let color = '#d8d8d8';
    if (r.missChance && r.missChance.roll <= r.missChance.chance) text = 'Lost in undergrowth';
    if (r.hit) {
      text = `${r.critConfirmed ? 'CRIT ' : ''}-${r.damage}${r.sneak ? ' sneak!' : ''}`;
      color = r.critConfirmed ? C.gold : C.bad;
      this.tweens.add({ targets: t.c, alpha: 0.3, duration: 70, yoyo: true, repeat: 1 });
    }
    this.floater(t.c.x, t.c.y - 20, `d20 ${r.natural}`, '#ffffff', 13);
    this.floater(t.c.x, t.c.y - 4, text, color, 18);
    if (r.paralysis?.paralyzed) this.floater(t.c.x, t.c.y + 16, 'Paralyzed!', '#b8a8ff', 15);
    this.drawHp(tu);
    this.refreshHud();
    await this.wait(420);
    if (r.downed) await this.tween({ targets: t.c, alpha: 0, scale: 0.4, duration: 260 });
  }

  private floater(x: number, y: number, text: string, color: string, size: number): void {
    const f = this.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color, stroke: '#000', strokeThickness: 4 })
      .setOrigin(0.5).setDepth(50);
    this.tweens.add({ targets: f, y: y - 26, alpha: 0, delay: 650, duration: 700, onComplete: () => f.destroy() });
  }

  private toClient(x: number, y: number): { x: number; y: number } {
    const rect = this.game.canvas.getBoundingClientRect();
    return { x: rect.left + (x / GAME_W) * rect.width, y: rect.top + (y / GAME_H) * rect.height };
  }
}

/** Art comes from public/art, or from data URIs when the page is one inlined file. */
const artUrl = (name: string): string => (window as unknown as { __ART?: Record<string, string> }).__ART?.[name] ?? `art/${name}`;

const sgn = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const dmgText = (a: Attack) => `${a.dice.count}d${a.dice.sides}${a.dmgMod ? sgn(a.dmgMod) : ''}`;
