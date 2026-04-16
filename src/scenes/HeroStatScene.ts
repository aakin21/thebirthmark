import Phaser from 'phaser';
import { HeroStatSheet, computeHeroStats, xpToNextLevel } from '../types/types';
import { getWorld } from './OverworldScene';
import { t } from '../i18n';

// ─── Layout ───────────────────────────────────────────────────────────────────
const BG       = 0x05050f;
const PANEL    = 0x0d0d1a;
const BORDER   = 0x2a2a4a;
const ACCENT   = 0xffd700;
const PAD      = 20;
const COL_W    = 220;
const ROW_H    = 32;

interface StatDef {
  key: keyof HeroStatSheet;
  label: string;
  desc: string;
}

const STAT_GROUPS: { titleKey: string; color: number; stats: StatDef[] }[] = [
  {
    titleKey: 'cat_combat', color: 0xc0392b,
    stats: [
      { key: 'damagePoints',       label: 'Hasar',         desc: '+5 hasar/puan'       },
      { key: 'durabilityPoints',   label: 'Dayaniklilik',  desc: '+20 maxHP/puan'      },
      { key: 'speedPoints',        label: 'Hiz',           desc: '+0.5 hiz/2 puan'     },
      { key: 'charismRadiusPoints',label: 'Karizm Yari.',  desc: '+1 tile yaricap/puan'},
    ],
  },
  {
    titleKey: 'cat_leadership', color: 0x2980b9,
    stats: [
      { key: 'armyLimitPoints',    label: 'Ordu Limiti',   desc: '+5 limit/puan'       },
      { key: 'courageBonusPoints', label: 'Cesaret Bonusu',desc: '+3 cesaret/puan'     },
      { key: 'leaderRadiusPoints', label: 'Lider Yari.',   desc: '+1 tile yaricap/puan'},
      { key: 'prestigePoints',     label: 'Prestij',       desc: '+5% fame kazanimi'   },
    ],
  },
  {
    titleKey: 'cat_diplomacy', color: 0x27ae60,
    stats: [
      { key: 'persuasionPoints',       label: 'Ikna',         desc: '+5% lord sans'      },
      { key: 'bargainingPoints',       label: 'Pazarlik',     desc: '-3% birim maliyeti' },
      { key: 'armyMaintenancePoints',  label: 'Lojistik',     desc: '-3% wage/puan'      },
      { key: 'networkPoints',          label: 'Ag',           desc: '+1 taverna yuvasi'  },
    ],
  },
  {
    titleKey: 'cat_stealth', color: 0x8e44ad,
    stats: [
      { key: 'ghostPoints',      label: 'Hayalet',      desc: '+1 wanted azalim/gun'},
      { key: 'intuitionPoints',  label: 'Sezi',         desc: 'Kamp bilgisi gelisir'},
      { key: 'trackingPoints',   label: 'Takip',        desc: '+1 gorüs mesafesi'   },
      { key: 'threatPoints',     label: 'Korku',        desc: 'Dusman morali duser' },
    ],
  },
];

// ─── Scene ────────────────────────────────────────────────────────────────────
export class HeroStatScene extends Phaser.Scene {
  private sheet!: HeroStatSheet;
  private pendingSheet!: HeroStatSheet;
  private txtFree!:  Phaser.GameObjects.Text;
  private txtLevel!: Phaser.GameObjects.Text;
  private txtXP!:    Phaser.GameObjects.Text;
  private rows: Map<keyof HeroStatSheet, { valTxt: Phaser.GameObjects.Text }> = new Map();

  constructor() { super({ key: 'HeroStatScene' }); }

  create() {
    const world = getWorld();
    if (!world?.gameState.heroSheet) { this.close(); return; }

    this.sheet        = world.gameState.heroSheet;
    this.pendingSheet = { ...this.sheet }; // work on a copy, commit on save
    this.rows         = new Map();

    const { width, height } = this.scale;

    // Dim background
    const dim = this.add.graphics();
    dim.fillStyle(BG, 0.92);
    dim.fillRect(0, 0, width, height);

    // Main panel
    const PW = Math.min(width - PAD * 2, 880);
    const PH = height - PAD * 2;
    const PX = (width - PW) / 2;
    const PY = PAD;
    const panel = this.add.graphics();
    panel.fillStyle(PANEL, 1);
    panel.fillRoundedRect(PX, PY, PW, PH, 8);
    panel.lineStyle(1, BORDER, 1);
    panel.strokeRoundedRect(PX, PY, PW, PH, 8);

    // Title
    this.add.text(PX + PW / 2, PY + PAD, t('stat_title'), {
      fontFamily: 'monospace', fontSize: '18px', color: '#ffd700',
      stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5, 0);

    // Level / XP / free points header
    this.txtLevel = this.add.text(PX + PAD, PY + PAD + 28, '', {
      fontFamily: 'monospace', fontSize: '13px', color: '#9999bb',
    });
    this.txtXP = this.add.text(PX + PAD, PY + PAD + 46, '', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555577',
    });
    this.txtFree = this.add.text(PX + PW / 2, PY + PAD + 28, '', {
      fontFamily: 'monospace', fontSize: '14px', color: '#ffd700',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5, 0);

    // Divider under header
    const divY = PY + PAD + 72;
    const div = this.add.graphics();
    div.lineStyle(1, BORDER, 0.7);
    div.lineBetween(PX + PAD, divY, PX + PW - PAD, divY);

    // Stat groups — two columns
    const colXs = [PX + PAD, PX + PW / 2 + PAD / 2];
    let colY = [divY + 14, divY + 14];

    STAT_GROUPS.forEach((group, gi) => {
      const col = gi % 2;
      const x   = colXs[col];
      let   y   = colY[col];

      // Group title
      const titleGfx = this.add.graphics();
      titleGfx.fillStyle(group.color, 0.18);
      titleGfx.fillRoundedRect(x, y, COL_W - PAD, 20, 3);
      this.add.text(x + 8, y + 2, t(group.titleKey), {
        fontFamily: 'monospace', fontSize: '11px', color: '#' + group.color.toString(16).padStart(6, '0'),
      });
      y += 26;

      for (const stat of group.stats) {
        y += this.buildStatRow(x, y, stat, group.color);
      }
      y += 10;
      colY[col] = y;
    });

    // Save / close buttons at bottom
    const btnY = PY + PH - 56;
    const saveBtn = this.add.text(PX + PW / 2 - 10, btnY, t('stat_save'), {
      fontFamily: 'monospace', fontSize: '14px', color: '#ffd700',
      backgroundColor: '#0a0a22', padding: { x: 16, y: 8 },
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    saveBtn.on('pointerover', () => saveBtn.setColor('#ffffff'));
    saveBtn.on('pointerout',  () => saveBtn.setColor('#ffd700'));
    saveBtn.on('pointerdown', () => { this.commitAndClose(); });

    const cancelBtn = this.add.text(PX + PW / 2 + 10, btnY, t('stat_cancel'), {
      fontFamily: 'monospace', fontSize: '14px', color: '#cc4444',
      backgroundColor: '#0d0d0d', padding: { x: 16, y: 8 },
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    cancelBtn.on('pointerover', () => cancelBtn.setColor('#ff7777'));
    cancelBtn.on('pointerout',  () => cancelBtn.setColor('#cc4444'));
    cancelBtn.on('pointerdown', () => { this.close(); });

    this.refreshHeader();
  }

  // ─── Stat row ─────────────────────────────────────────────────────────────────

  private buildStatRow(x: number, y: number, stat: StatDef, color: number): number {
    const hexCol = '#' + color.toString(16).padStart(6, '0');

    this.add.text(x, y + ROW_H / 2, stat.label, {
      fontFamily: 'monospace', fontSize: '12px', color: '#9999bb',
    }).setOrigin(0, 0.5);

    this.add.text(x + COL_W * 0.55, y + ROW_H / 2, stat.desc, {
      fontFamily: 'monospace', fontSize: '9px', color: '#444455',
    }).setOrigin(0, 0.5);

    // Minus
    const minBtn = this.add.text(x + COL_W - 76, y + ROW_H / 2, '[-]', {
      fontFamily: 'monospace', fontSize: '12px', color: '#ff6666',
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });

    // Value
    const valTxt = this.add.text(x + COL_W - 52, y + ROW_H / 2, '0', {
      fontFamily: 'monospace', fontSize: '13px', color: hexCol,
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5, 0.5);

    // Plus
    const plusBtn = this.add.text(x + COL_W - 28, y + ROW_H / 2, '[+]', {
      fontFamily: 'monospace', fontSize: '12px', color: '#66ff88',
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });

    this.rows.set(stat.key, { valTxt });
    this.refreshRow(stat.key);

    minBtn.on('pointerdown', () => {
      const cur = this.pendingSheet[stat.key] as number;
      if (cur <= 0) return;
      (this.pendingSheet as unknown as Record<string, number>)[stat.key as string] = cur - 1;
      this.pendingSheet.usedPoints = Math.max(0, this.pendingSheet.usedPoints - 1);
      this.refreshRow(stat.key);
      this.refreshHeader();
    });
    plusBtn.on('pointerdown', () => {
      const free = this.pendingSheet.totalPoints - this.pendingSheet.usedPoints;
      if (free <= 0) return;
      (this.pendingSheet as unknown as Record<string, number>)[stat.key as string] =
        (this.pendingSheet[stat.key] as number) + 1;
      this.pendingSheet.usedPoints++;
      this.refreshRow(stat.key);
      this.refreshHeader();
    });

    return ROW_H;
  }

  // ─── Refresh helpers ──────────────────────────────────────────────────────────

  private refreshRow(key: keyof HeroStatSheet) {
    const row = this.rows.get(key);
    if (!row) return;
    const val = this.pendingSheet[key] as number;
    row.valTxt.setText(String(val));
  }

  private refreshHeader() {
    const s         = this.pendingSheet;
    const freePoints = s.totalPoints - s.usedPoints;
    const xpNeeded   = xpToNextLevel(s.level);
    this.txtLevel.setText(t('stat_level', { lv: s.level, total: s.totalPoints }));
    this.txtXP.setText(t('stat_xp', { xp: s.xp, needed: xpNeeded }));
    this.txtFree.setText(
      freePoints > 0
        ? t('stat_free', { n: freePoints })
        : t('stat_all_distributed'),
    );
    this.txtFree.setColor(freePoints > 0 ? '#ffd700' : '#555577');
  }

  // ─── Commit / close ───────────────────────────────────────────────────────────

  private commitAndClose() {
    const world = getWorld();
    if (world?.gameState.heroSheet) {
      Object.assign(world.gameState.heroSheet, this.pendingSheet);
      // Recompute army limit from updated sheet
      const stats = computeHeroStats(world.gameState.heroSheet);
      world.gameState.armyLimit = stats.armyLimit;
      // Apply updated hero combat stats
      world.gameState.hero.maxHp       = stats.maxHp;
      world.gameState.hero.damage      = stats.damage;
      world.gameState.hero.baseSpeed   = stats.speed;
      world.gameState.hero.charismaRadius = stats.charismaRadius;
      world.gameState.hero.courageBonus   = stats.courageBonus;
    }
    this.close();
  }

  private close() {
    this.scene.stop();
    this.scene.resume('OverworldScene');
  }
}
