import Phaser from 'phaser';
import { GameState, CITY_CONFIGS, BATTLE_GRID_SIZE } from '../types/types';
import { OWCity, getWorld } from './OverworldScene';
import type { DlgSceneData } from './DialogueScene';
import { t } from '../i18n';

// ─── Destination zone definition ─────────────────────────────────────────────
interface CityDest {
  key:   string;
  label: string;
  nx:    number; // normalized x (0–1) relative to background image
  ny:    number;
  color: number;
}

const DEST: CityDest[] = [
  { key: 'taverna', label: 'Taverna',     nx: 0.22, ny: 0.52, color: 0xaa7733 },
  { key: 'pazar',   label: 'Pazar',       nx: 0.50, ny: 0.48, color: 0x33aa77 },
  { key: 'lord',    label: 'Lord Konagi', nx: 0.78, ny: 0.52, color: 0x7733aa },
];

const HUD_H = 32;
// ─── Scene ────────────────────────────────────────────────────────────────────
export class CityCenterScene extends Phaser.Scene {
  private cityId!: string;
  private city!:   OWCity;
  private gs!:     GameState;

  // Image display bounds
  private imgOffsetX = 0;
  private imgOffsetY = 0;
  private imgDispW   = 960;
  private imgDispH   = 568;
  private hasBg      = false;

  // Hero
  private heroSX        = 0;
  private heroSY        = 0;
  private heroTargetSX  = 0;
  private heroTargetSY  = 0;
  private readonly HERO_SPEED = 360;
  private heroGfx!:    Phaser.GameObjects.Graphics;
  private heroLayers:  Phaser.GameObjects.Sprite[] = [];
  private heroFacing   = 's';
  private heroMoving   = false;

  constructor() { super({ key: 'CityCenterScene' }); }

  // ── init ─────────────────────────────────────────────────────────────────────

  init(data: { cityId: string }) {
    this.cityId = data.cityId;
  }

  // ── create ───────────────────────────────────────────────────────────────────

  create() {
    const world = getWorld();
    if (!world) { this.scene.start('OverworldScene'); return; }
    const city = world.cities.find(c => c.id === this.cityId);
    if (!city) { this.scene.start('OverworldScene'); return; }
    this.city = city;
    this.gs   = world.gameState;

    const { width, height } = this.scale;

    this.imgOffsetX = 0;
    this.imgOffsetY = HUD_H;
    this.imgDispW   = width;
    this.imgDispH   = height - HUD_H;

    // ── Background ────────────────────────────────────────────────────────────
    this.add.graphics().fillStyle(0x080808, 1).fillRect(0, 0, width, height);

    const cityIdx = parseInt(this.cityId.replace('city_', ''), 10);
    const bgKey   = `city_center_${isNaN(cityIdx) ? 0 : cityIdx}`;

    if (this.textures.exists(bgKey)) {
      this.hasBg = true;
      this.add.image(width / 2, HUD_H + this.imgDispH / 2, bgKey)
        .setDisplaySize(width, this.imgDispH)
        .setDepth(0);
    } else {
      this.drawPlaceholderBg(width, height);
    }

    // ── Hero start: bottom center ─────────────────────────────────────────────
    this.heroSX = this.imgOffsetX + this.imgDispW * 0.50;
    this.heroSY = this.imgOffsetY + this.imgDispH * 0.80;
    this.heroTargetSX = this.heroSX;
    this.heroTargetSY = this.heroSY;

    this.heroGfx = this.add.graphics().setDepth(10);

    // ── Hero LPC layers ───────────────────────────────────────────────────────
    this.heroLayers = [];
    const app = world.heroAppearance;
    if (app) {
      const SC = 0.55;
      const DIRS: [string, number][] = [['n', 8], ['w', 9], ['s', 10], ['e', 11]];
      for (const key of [app.bodyKey, app.shirtKey, app.pantsKey, app.shoeKey, app.hairKey]) {
        if (!key) continue;
        const spr = this.add.sprite(this.heroSX, this.heroSY, key, 10 * 13)
          .setScale(SC).setDepth(key.includes('long') ? 9 : 11);
        this.heroLayers.push(spr);
        for (const [dir, row] of DIRS) {
          const ak = `ow_hero_${key}_walk_${dir}`;
          if (!this.anims.exists(ak))
            this.anims.create({ key: ak, frames: this.anims.generateFrameNumbers(key, { start: row * 13, end: row * 13 + 8 }), frameRate: 8, repeat: -1 });
        }
      }
    }

    // ── Destination zones ─────────────────────────────────────────────────────
    this.buildDestZones();

    // ── HUD ───────────────────────────────────────────────────────────────────
    this.buildHUD();

    // ── Input ─────────────────────────────────────────────────────────────────
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      // Dest zone click
      for (const d of DEST) {
        const sx = this.imgOffsetX + d.nx * this.imgDispW;
        const sy = this.imgOffsetY + d.ny * this.imgDispH;
        if (Math.hypot(sx - ptr.x, sy - ptr.y) < 48) {
          this.enterDest(d.key);
          return;
        }
      }
      // Move hero
      if (ptr.y > HUD_H) {
        this.heroTargetSX = ptr.x;
        this.heroTargetSY = ptr.y;
      }
    });
  }

  // ── update ───────────────────────────────────────────────────────────────────

  update(_t: number, delta: number) {
    const dt   = delta / 1000;
    const dx   = this.heroTargetSX - this.heroSX;
    const dy   = this.heroTargetSY - this.heroSY;
    const dist = Math.hypot(dx, dy);
    const step = this.HERO_SPEED * dt;
    if (dist > 2) {
      this.heroMoving = true;
      if (Math.abs(dx) >= Math.abs(dy)) this.heroFacing = dx > 0 ? 'e' : 'w';
      else                               this.heroFacing = dy > 0 ? 's' : 'n';
      const move = Math.min(dist, step);
      this.heroSX += (dx / dist) * move;
      this.heroSY += (dy / dist) * move;
    } else {
      this.heroMoving = false;
    }
    this.renderHero();
  }

  // ── Placeholder background ────────────────────────────────────────────────

  private drawPlaceholderBg(width: number, height: number) {
    const g = this.add.graphics().setDepth(0);

    // Sky
    g.fillGradientStyle(0x1a1228, 0x1a1228, 0x2a1e1a, 0x2a1e1a, 1);
    g.fillRect(0, HUD_H, width, (height - HUD_H) * 0.45);

    // Ground
    g.fillStyle(0x1c1508, 1);
    g.fillRect(0, HUD_H + (height - HUD_H) * 0.45, width, (height - HUD_H) * 0.55);

    // Cobblestone hint rows
    g.lineStyle(1, 0x2a2010, 0.5);
    for (let row = 0; row < 6; row++) {
      const y = HUD_H + (height - HUD_H) * (0.55 + row * 0.08);
      g.lineBetween(0, y, width, y);
    }

    // Building silhouettes (left, center-left, center-right, right)
    const buildings = [
      { x: 0,         w: width * 0.18, h: (height - HUD_H) * 0.42 },
      { x: width * 0.15, w: width * 0.22, h: (height - HUD_H) * 0.52 },
      { x: width * 0.62, w: width * 0.22, h: (height - HUD_H) * 0.50 },
      { x: width * 0.82, w: width * 0.18, h: (height - HUD_H) * 0.40 },
    ];
    g.fillStyle(0x120e08, 1);
    for (const b of buildings) {
      g.fillRect(b.x, HUD_H + (height - HUD_H) * 0.45 - b.h, b.w, b.h);
    }

    // Warm lantern glows behind dest zones
    for (const d of DEST) {
      const sx = d.nx * width;
      const sy = HUD_H + d.ny * (height - HUD_H);
      g.fillStyle(d.color, 0.08);
      g.fillCircle(sx, sy, 70);
    }
  }

  // ── Destination zone rendering ────────────────────────────────────────────

  private buildDestZones() {
    for (const d of DEST) {
      const sx = this.imgOffsetX + d.nx * this.imgDispW;
      const sy = this.imgOffsetY + d.ny * this.imgDispH;

      // Door arch
      const g = this.add.graphics().setDepth(5);
      g.fillStyle(0x0a0806, 1);
      g.fillRect(sx - 22, sy - 40, 44, 50);
      g.fillStyle(d.color, 0.15);
      g.fillRect(sx - 20, sy - 38, 40, 48);
      g.lineStyle(2, d.color, 0.6);
      g.strokeRect(sx - 22, sy - 40, 44, 50);
      // Arch top
      g.fillStyle(0x0a0806, 1);
      g.fillCircle(sx, sy - 40, 22);
      g.lineStyle(2, d.color, 0.6);
      g.strokeCircle(sx, sy - 40, 22);

      // Label
      this.add.text(sx, sy + 18, t('dest_' + d.key), {
        fontFamily: 'monospace', fontSize: '11px', color: '#' + d.color.toString(16).padStart(6, '0'),
        stroke: '#000', strokeThickness: 2,
        backgroundColor: '#00000066', padding: { x: 6, y: 3 },
      }).setOrigin(0.5, 0).setDepth(6);

      // Pulse hint
      const hint = this.add.text(sx, sy - 64, t('dest_enter'), {
        fontFamily: 'monospace', fontSize: '8px', color: '#888888',
      }).setOrigin(0.5, 1).setDepth(6);
      this.tweens.add({ targets: hint, alpha: 0.2, yoyo: true, repeat: -1, duration: 950 });

      // Interactive zone
      const zone = this.add.zone(sx, sy, 96, 96).setDepth(7).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => { g.setAlpha(1.4); });
      zone.on('pointerout',  () => { g.setAlpha(1.0); });
      zone.on('pointerup',   () => this.enterDest(d.key));
    }
  }

  // ── Navigation ────────────────────────────────────────────────────────────────

  private enterDest(key: string) {
    if (key === 'taverna') {
      this.scene.start('TavernaScene', { cityId: this.cityId });
      return;
    }
    if (key === 'lord') {
      this.showLordPanel();
      return;
    }
    // Pazar: overlay panel over city center
    this.scene.pause();
    this.scene.launch('CityScene', { cityId: this.cityId, tab: key });
  }

  private showLordPanel() {
    const world = getWorld();
    if (!world) return;
    const gs      = this.gs;
    const cityIdx = parseInt(this.cityId.replace('city_', ''), 10);
    const cfg     = CITY_CONFIGS[isNaN(cityIdx) ? 0 : cityIdx];
    if (!cfg) return;

    const recovDay     = gs.lordRecoveryDay?.[this.cityId] ?? 0;
    const isRecovering = gs.day < recovDay;

    const lordRace  = cfg.recruits[0]?.race ?? 'WOLVES' as const;
    const lordLevel = cfg.recruits[0]?.maxLevel ?? 5;
    const unitCount = cfg.size === 'large' ? 50 : 35;

    const dialogueText = isRecovering
      ? t('cs_lord_recovering', { days: recovDay - gs.day })
      : cfg.lordGreeting;

    const choices: DlgSceneData['choices'] = isRecovering
      ? [{ key: 'close', label: t('cs_close'), color: '#888888' }]
      : [
          { key: 'challenge', label: t('cs_lord_challenge'), color: '#ff6666' },
          { key: 'talk',      label: t('menu_talk'),         color: '#88ccff' },
          { key: 'close',     label: t('cs_close'),          color: '#888888' },
        ];

    this.events.once('dialogueChoice', (key: string) => {
      if (key !== 'challenge') return;
      const enemyUnits = [{ race: lordRace, level: lordLevel, count: unitCount }];
      this.scene.start('BattleScene', {
        gridW: BATTLE_GRID_SIZE.LORD.w,
        gridH: BATTLE_GRID_SIZE.LORD.h,
        playerUnits:     gs.army.map(u => ({ race: u.race, level: u.level, count: u.count })),
        enemyUnits,
        hero: {
          hp: gs.hero.hp, maxHp: gs.hero.maxHp,
          damage: gs.hero.damage, speed: gs.hero.baseSpeed,
          sight: gs.hero.sight, charismaRadius: gs.hero.charismaRadius,
          courageBonus: gs.hero.courageBonus,
        },
        heroAppearance:   world.heroAppearance,
        squads:           gs.squads?.length > 0 ? gs.squads : undefined,
        companionIds:     gs.companionIds?.length > 0 ? gs.companionIds : undefined,
        overworldDensity: 'mid',
        enemyAI:          'lord',
        lordCityId:       this.cityId,
        returnScene:      'OverworldScene',
      });
    });

    this.scene.launch('DialogueScene', {
      returnScene:    'CityCenterScene',
      speakerName:    cfg.lordName,
      portraitKey:    `portrait_lord_${cfg.lordId}`,
      backgroundKey:  'dialogue_bg_city',
      text:           dialogueText,
      choices,
    } as DlgSceneData);
  }

  // ── Hero rendering ────────────────────────────────────────────────────────────

  private renderHero() {
    this.heroGfx.clear();
    const x = this.heroSX, y = this.heroSY;
    const heroDepth = 1 + y * 0.01;
    this.heroGfx.setDepth(heroDepth);
    if (this.heroLayers.length > 0) {
      for (const spr of this.heroLayers) {
        spr.setPosition(x, y);
        spr.setDepth(heroDepth + (spr.texture.key.includes('long') ? -0.005 : 0.005));
        const ak = `ow_hero_${spr.texture.key}_walk_${this.heroFacing}`;
        if (this.heroMoving) {
          if (spr.anims.currentAnim?.key !== ak) spr.play(ak, true);
        } else {
          if (spr.anims.isPlaying) spr.stop();
          spr.setFrame(10 * 13);
        }
      }
    } else {
      // Fallback placeholder
      this.heroGfx.fillStyle(0xffd700, 1);
      this.heroGfx.fillPoints([
        { x, y: y - 13 }, { x: x + 8, y: y - 5 },
        { x, y: y + 3  }, { x: x - 8, y: y - 5 },
      ], true, true);
    }
  }

  // ── HUD ──────────────────────────────────────────────────────────────────────

  private buildHUD() {
    const { width } = this.scale;
    const hudGfx = this.add.graphics().setDepth(20).setScrollFactor(0);
    hudGfx.fillStyle(0x000000, 0.7);
    hudGfx.fillRect(0, 0, width, HUD_H);

    this.add.text(width / 2, 16, this.city.name, {
      fontFamily: 'monospace', fontSize: '15px', color: '#ffd700',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5).setDepth(21).setScrollFactor(0);

    this.add.text(10, 16, t('city_gold', { n: this.gs.gold }), {
      fontFamily: 'monospace', fontSize: '11px', color: '#ccaa44',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0, 0.5).setDepth(21).setScrollFactor(0);

    const exitBtn = this.add.text(width - 10, 16, t('city_leave'), {
      fontFamily: 'monospace', fontSize: '11px', color: '#aaffaa',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(1, 0.5).setDepth(21).setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    exitBtn.on('pointerdown', () => this.scene.start('OverworldScene'));
  }
}

