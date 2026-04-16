import Phaser from 'phaser';
import {
  GameState, COMPANIONS, RECRUIT_COST,
  BUSINESSES, BusinessDef,
} from '../types/types';
import { OWCity, getWorld } from './OverworldScene';
import { t } from '../i18n';

// ─── Layout ───────────────────────────────────────────────────────────────────
const PANEL_W = 270;
const PAD     = 14;
const OPT_H   = 52;
const ACCENT  = 0xffd700;
const BG      = 0x0d0d1a;
const PANEL   = 0x13132a;
const BORDER  = 0x2a2a4a;

const ECON_COLORS: Record<string, number> = {
  military: 0x8b1a1a, trade: 0x1a5c8b,
  nomadic: 0x5c4a1a, fortress: 0x3d3d3d, central: 0x1a5c3a,
};

type CityOpt = 'pazar' | 'lord';
const OPTIONS: { key: string; labelKey: string }[] = [
  { key: 'taverna', labelKey: 'cs_tab_taverna' },
  { key: 'pazar',   labelKey: 'cs_tab_pazar'   },
  { key: 'lord',    labelKey: 'cs_tab_lord'     },
];

// ─── Scene ────────────────────────────────────────────────────────────────────
export class CityScene extends Phaser.Scene {
  private cityId!: string;
  private city!: OWCity;
  private gs!: GameState;
  private activeOpt: string | null = null;
  private content: Phaser.GameObjects.GameObject[] = [];
  private optBtns:   Phaser.GameObjects.Text[] = [];
  private optRowBgs: Phaser.GameObjects.Graphics[] = [];
  private optBars:   Phaser.GameObjects.Graphics[] = [];
  private txtGold!: Phaser.GameObjects.Text;
  private txtArmy!: Phaser.GameObjects.Text;
  private leftPanel!: Phaser.GameObjects.Container;

  constructor() { super({ key: 'CityScene' }); }

  // ── init ────────────────────────────────────────────────────────────────────

  init(data: { cityId: string; tab?: string }) {
    this.cityId    = data.cityId;
    this.activeOpt = data.tab ?? null;
    this.optBtns   = [];
    this.optRowBgs = [];
    this.optBars   = [];
    this.content   = [];
  }

  // ── create ──────────────────────────────────────────────────────────────────

  create() {
    const world = getWorld();
    if (!world) { this.exitToOverworld(); return; }
    const city = world.cities.find(c => c.id === this.cityId);
    if (!city) { this.exitToOverworld(); return; }
    this.city = city;
    this.gs   = world.gameState;

    const { width, height } = this.scale;

    // Semi-transparent veil over the right side (overworld behind it)
    const veil = this.add.graphics();
    veil.fillStyle(0x050510, 0.78);
    veil.fillRect(PANEL_W, 0, width - PANEL_W, height);

    this.buildLeftPanel();
    this.updateBottomBar();
    // Auto-select tab if passed from CityCenterScene
    if (this.activeOpt) {
      this.setOptActive(this.activeOpt);
      this.refreshContent();
    }
  }

  // ── Left panel ──────────────────────────────────────────────────────────────

  private buildLeftPanel() {
    const { height } = this.scale;

    this.leftPanel = this.add.container(-PANEL_W, 0);

    // Background + right border
    const bg = this.add.graphics();
    bg.fillStyle(BG, 1);
    bg.fillRect(0, 0, PANEL_W, height);
    bg.lineStyle(1, BORDER, 1);
    bg.lineBetween(PANEL_W - 1, 0, PANEL_W - 1, height);
    this.leftPanel.add(bg);

    // Economy badge
    const econGfx = this.add.graphics();
    econGfx.fillStyle(ECON_COLORS[this.city.economy] ?? 0x333333, 1);
    econGfx.fillRoundedRect(PAD, PAD + 2, 108, 17, 3);
    this.leftPanel.add(econGfx);
    this.leftPanel.add(this.add.text(PAD + 6, PAD + 4, this.city.economy.toUpperCase(), {
      fontFamily: 'monospace', fontSize: '10px', color: '#ffffffcc',
    }));

    // City name
    this.leftPanel.add(this.add.text(PAD, PAD + 26, this.city.name, {
      fontFamily: 'monospace', fontSize: '26px', color: '#ffd700',
      stroke: '#000', strokeThickness: 3,
    }));

    // Lord + city size
    this.leftPanel.add(this.add.text(PAD, PAD + 62, this.city.lordName, {
      fontFamily: 'monospace', fontSize: '11px', color: '#7777aa',
    }));
    this.leftPanel.add(this.add.text(PAD, PAD + 78,
      this.city.size === 'large' ? 'Buyuk Sehir' : 'Kucuk Sehir', {
        fontFamily: 'monospace', fontSize: '10px', color: '#444455',
      }));

    // Divider
    const div1 = this.add.graphics();
    div1.lineStyle(1, BORDER, 0.7);
    div1.lineBetween(PAD, PAD + 96, PANEL_W - PAD, PAD + 96);
    this.leftPanel.add(div1);

    // Option rows
    const optStartY = PAD + 106;
    this.optBtns   = [];
    this.optRowBgs = [];
    this.optBars   = [];

    OPTIONS.forEach(({ key, labelKey }, i) => {
      const y = optStartY + i * OPT_H;

      const rowBg = this.add.graphics();
      const bar   = this.add.graphics().setVisible(false);
      this.optRowBgs.push(rowBg);
      this.optBars.push(bar);
      this.leftPanel.add(rowBg);
      this.leftPanel.add(bar);

      const btn = this.add.text(PAD + 14, y + OPT_H / 2, t(labelKey), {
        fontFamily: 'monospace', fontSize: '14px', color: '#9999bb',
      }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });

      btn.on('pointerover', () => {
        if (key !== this.activeOpt) {
          btn.setColor('#ddddee');
          rowBg.clear();
          rowBg.fillStyle(0xffffff, 0.04);
          rowBg.fillRect(0, y, PANEL_W, OPT_H);
        }
      });
      btn.on('pointerout', () => {
        if (key !== this.activeOpt) {
          btn.setColor('#9999bb');
          rowBg.clear();
        }
      });
      btn.on('pointerdown', () => this.selectOption(key));

      this.leftPanel.add(btn);
      this.optBtns.push(btn);
    });

    // Bottom divider
    const botDivY = height - 108;
    const div2 = this.add.graphics();
    div2.lineStyle(1, BORDER, 0.6);
    div2.lineBetween(PAD, botDivY, PANEL_W - PAD, botDivY);
    this.leftPanel.add(div2);

    // Gold & army labels
    this.txtGold = this.add.text(PAD, botDivY + 12, '', {
      fontFamily: 'monospace', fontSize: '11px', color: '#ccaa44',
      stroke: '#000', strokeThickness: 2,
    });
    this.txtArmy = this.add.text(PAD, botDivY + 30, '', {
      fontFamily: 'monospace', fontSize: '11px', color: '#9999bb',
      stroke: '#000', strokeThickness: 2,
    });
    this.leftPanel.add(this.txtGold);
    this.leftPanel.add(this.txtArmy);

    // Exit button
    const exitBtn = this.add.text(PAD, height - 56, t('cs_leave'), {
      fontFamily: 'monospace', fontSize: '13px', color: '#cc4444',
      stroke: '#000', strokeThickness: 2,
    }).setInteractive({ useHandCursor: true });
    exitBtn.on('pointerover', () => exitBtn.setColor('#ff7777'));
    exitBtn.on('pointerout',  () => exitBtn.setColor('#cc4444'));
    exitBtn.on('pointerdown', () => this.exitToOverworld());
    this.leftPanel.add(exitBtn);

    // Slide in
    this.tweens.add({ targets: this.leftPanel, x: 0, duration: 260, ease: 'Power2Out' });
  }

  private setOptActive(key: string) {
    const optStartY = PAD + 106;
    OPTIONS.forEach(({ key: k }, i) => {
      const y      = optStartY + i * OPT_H;
      const btn    = this.optBtns[i];
      const rowBg  = this.optRowBgs[i];
      const bar    = this.optBars[i];
      if (!btn || !rowBg || !bar) return;

      if (k === key) {
        btn.setColor('#ffd700');
        rowBg.clear();
        rowBg.fillStyle(0xffd700, 0.06);
        rowBg.fillRect(0, y, PANEL_W, OPT_H);
        bar.clear();
        bar.fillStyle(ACCENT, 1);
        bar.fillRect(0, y + 8, 3, OPT_H - 16);
        bar.setVisible(true);
      } else {
        btn.setColor('#9999bb');
        rowBg.clear();
        bar.clear();
        bar.setVisible(false);
      }
    });
  }

  private selectOption(key: string) {
    if (key === 'taverna') {
      this.scene.start('TavernaScene', { cityId: this.cityId });
      return;
    }
    this.activeOpt = key;
    this.setOptActive(key);
    this.refreshContent();
  }

  private exitToOverworld() {
    this.scene.stop();
    // Resume CityCenterScene if it's paused behind us; otherwise fall back to overworld
    if (this.scene.manager.getScene('CityCenterScene')?.scene.isPaused()) {
      this.scene.resume('CityCenterScene');
    } else {
      this.scene.resume('OverworldScene');
    }
  }

  // ── Right content ────────────────────────────────────────────────────────────

  private get cX()   { return PANEL_W + PAD * 2; }
  private get cW()   { return this.scale.width - PANEL_W - PAD * 3; }
  private get cTop() { return PAD * 2; }

  private refreshContent() {
    for (const obj of this.content) obj.destroy();
    this.content = [];

    switch (this.activeOpt as CityOpt) {
      case 'pazar': this.buildPazar(); break;
      case 'lord':  this.buildLord();  break;
    }
  }

  private add_<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.content.push(obj);
    return obj;
  }

  private section(y: number, title: string): number {
    const gfx = this.add_(this.add.graphics());
    (gfx as Phaser.GameObjects.Graphics).lineStyle(1, BORDER, 0.6);
    (gfx as Phaser.GameObjects.Graphics).lineBetween(this.cX, y + 12, this.cX + this.cW, y + 12);
    this.add_(this.add.text(this.cX + 6, y, title, {
      fontFamily: 'monospace', fontSize: '11px', color: '#555577',
      backgroundColor: '#0d0d1a', padding: { x: 4, y: 0 },
    }));
    return y + 26;
  }

  // ─── PAZAR ───────────────────────────────────────────────────────────────────

  private buildPazar() {
    let cy = this.cTop;
    cy = this.section(cy, 'Isletmeler');

    const hasDagan    = this.gs.companionIds.includes('dagan');
    const incomeBonus = hasDagan ? 1.20 : 1.00;

    if (hasDagan) {
      this.add_(this.add.text(this.cX, cy,
        '* Dagan: tum isletme geliri +%20', {
          fontFamily: 'monospace', fontSize: '11px', color: '#80cbc4',
        }));
      cy += 20;
    }

    // Header row
    const H = { fontFamily: 'monospace', fontSize: '11px', color: '#555577' };
    const cx = { name: this.cX, cost: this.cX + 200, daily: this.cX + 290, status: this.cX + 390 };
    this.add_(this.add.text(cx.name,   cy, t('cs_biz_header_name'),   H));
    this.add_(this.add.text(cx.cost,   cy, t('cs_biz_header_cost'),   H));
    this.add_(this.add.text(cx.daily,  cy, t('cs_biz_header_daily'),  H));
    this.add_(this.add.text(cx.status, cy, t('cs_biz_header_status'), H));
    cy += 18;
    const div = this.add_(this.add.graphics());
    (div as Phaser.GameObjects.Graphics).lineStyle(1, BORDER, 1);
    (div as Phaser.GameObjects.Graphics).lineBetween(this.cX, cy, this.cX + this.cW, cy);
    cy += 8;

    for (const biz of BUSINESSES) {
      cy += this.businessRow(biz, cx, cy, incomeBonus);
    }

    // Total daily income line
    const totalIncome = this.gs.businesses.reduce((sum, ob) => {
      const def = BUSINESSES.find(b => b.id === ob.type);
      return sum + (def ? Math.round(def.dailyNet * incomeBonus) : 0);
    }, 0);
    if (totalIncome > 0) {
      cy += 8;
      const divBot = this.add_(this.add.graphics());
      (divBot as Phaser.GameObjects.Graphics).lineStyle(1, BORDER, 0.5);
      (divBot as Phaser.GameObjects.Graphics).lineBetween(this.cX, cy, this.cX + this.cW, cy);
      cy += 8;
      this.add_(this.add.text(this.cX, cy,
        `Toplam gunluk isletme geliri: ${totalIncome}g`, {
          fontFamily: 'monospace', fontSize: '12px', color: '#ffd700',
        }));
    }
  }

  private businessRow(
    biz: BusinessDef,
    cx: Record<string, number>,
    y: number,
    incomeBonus: number,
  ): number {
    const owned = this.gs.businesses.some(
      ob => ob.cityId === this.cityId && ob.type === biz.id,
    );
    const net = Math.round(biz.dailyNet * incomeBonus);

    this.add_(this.add.text(cx.name, y, biz.name, {
      fontFamily: 'monospace', fontSize: '12px',
      color: owned ? '#ffd700' : '#9999bb',
    }));
    this.add_(this.add.text(cx.cost, y, `${biz.cost}g`, {
      fontFamily: 'monospace', fontSize: '12px', color: '#ccccaa',
    }));
    this.add_(this.add.text(cx.daily, y, `+${net}g`, {
      fontFamily: 'monospace', fontSize: '12px', color: '#55ff88',
    }));

    if (owned) {
      this.add_(this.add.text(cx.status, y, t('cs_biz_owned'), {
        fontFamily: 'monospace', fontSize: '12px', color: '#ffd700',
      }));
    } else {
      const canBuy = this.gs.gold >= biz.cost;
      const btn = this.add_(this.add.text(cx.status, y, t('cs_biz_buy'), {
        fontFamily: 'monospace', fontSize: '12px',
        color: canBuy ? '#77ffaa' : '#333344',
        backgroundColor: canBuy ? '#051510' : 'transparent',
        padding: canBuy ? { x: 6, y: 3 } : { x: 0, y: 0 },
      }));
      if (canBuy) {
        (btn as Phaser.GameObjects.Text).setInteractive({ useHandCursor: true });
        (btn as Phaser.GameObjects.Text).on('pointerover', () =>
          (btn as Phaser.GameObjects.Text).setColor('#ffffff'));
        (btn as Phaser.GameObjects.Text).on('pointerout', () =>
          (btn as Phaser.GameObjects.Text).setColor('#77ffaa'));
        (btn as Phaser.GameObjects.Text).on('pointerdown', () => {
          this.gs.gold -= biz.cost;
          this.gs.businesses.push({ cityId: this.cityId, type: biz.id });
          this.updateBottomBar();
          this.showToast(`${biz.name} satin alindi! +${net}g/gun`, '#55ff88');
          this.refreshContent();
        });
      }
    }
    return 30;
  }

  // ─── LORD KONAGI ─────────────────────────────────────────────────────────────

  private buildLord() {
    let cy = this.cTop;

    const cardGfx = this.add_(this.add.graphics());
    (cardGfx as Phaser.GameObjects.Graphics).fillStyle(PANEL, 1);
    (cardGfx as Phaser.GameObjects.Graphics).fillRoundedRect(this.cX, cy, this.cW, 110, 6);
    (cardGfx as Phaser.GameObjects.Graphics).lineStyle(1, BORDER, 1);
    (cardGfx as Phaser.GameObjects.Graphics).strokeRoundedRect(this.cX, cy, this.cW, 110, 6);
    (cardGfx as Phaser.GameObjects.Graphics).fillStyle(0x1a1a35, 1);
    (cardGfx as Phaser.GameObjects.Graphics).fillCircle(this.cX + 50, cy + 55, 38);
    (cardGfx as Phaser.GameObjects.Graphics).lineStyle(2, ACCENT, 0.4);
    (cardGfx as Phaser.GameObjects.Graphics).strokeCircle(this.cX + 50, cy + 55, 38);

    this.add_(this.add.text(this.cX + 50, cy + 55, this.city.lordName[0], {
      fontFamily: 'monospace', fontSize: '26px', color: '#ffd700',
    }).setOrigin(0.5));
    this.add_(this.add.text(this.cX + 100, cy + 14, this.city.lordName, {
      fontFamily: 'monospace', fontSize: '17px', color: '#ffd700',
    }));
    this.add_(this.add.text(this.cX + 100, cy + 36,
      `${this.city.name} · ${this.city.size === 'large' ? 'Buyuk' : 'Kucuk'} Sehir`, {
        fontFamily: 'monospace', fontSize: '11px', color: '#777799',
      }));

    const cp       = this.gs.lordProgress[this.cityId] ?? 0;
    const cpNeeded = 7;
    this.add_(this.add.text(this.cX + 100, cy + 56, t('cs_lord_checkpoint', { cp, needed: cpNeeded }), {
      fontFamily: 'monospace', fontSize: '12px', color: '#aaaacc',
    }));
    const bw = this.cW - 106;
    (cardGfx as Phaser.GameObjects.Graphics).fillStyle(0x111133, 1);
    (cardGfx as Phaser.GameObjects.Graphics).fillRect(this.cX + 100, cy + 76, bw, 10);
    (cardGfx as Phaser.GameObjects.Graphics).fillStyle(ACCENT, 1);
    (cardGfx as Phaser.GameObjects.Graphics).fillRect(this.cX + 100, cy + 76,
      Math.floor(bw * Math.min(1, cp / cpNeeded)), 10);
    cy += 122;

    if (this.gs.fame < 100) {
      this.add_(this.add.text(this.cX, cy, t('cs_lord_fame_warn'), {
        fontFamily: 'monospace', fontSize: '12px', color: '#cc6633',
      })); cy += 20;
    }
    if (this.gs.wanted >= 60) {
      this.add_(this.add.text(this.cX, cy, t('cs_lord_wanted_warn'), {
        fontFamily: 'monospace', fontSize: '12px', color: '#cc3333',
      })); cy += 20;
    }
    cy += 8;
    cy = this.section(cy, 'Eylemler');

    type LordAction = { label: string; desc: string; key: string; avail: boolean };
    const actions: LordAction[] = [
      { label: '[ Konus / Ikna Et ]',  desc: '+1 checkpoint (basarirsan)',     key: 'talk',     avail: this.gs.fame >= 100 },
      { label: '[ Gorev Al ]',          desc: '+1 checkpoint gorev tamaminda', key: 'mission',  avail: cp > 0 },
      { label: '[ Kiziyla Tanis ]',     desc: '+2 checkpoint (evlenilirse)',    key: 'daughter', avail: cp >= 3 },
    ];

    for (const action of actions) {
      const col = action.avail ? '#ffd700' : '#333344';
      const btn = this.add_(this.add.text(this.cX, cy, action.label, {
        fontFamily: 'monospace', fontSize: '13px', color: col,
        backgroundColor: action.avail ? '#0a0a22' : 'transparent',
        padding: action.avail ? { x: 10, y: 5 } : { x: 0, y: 0 },
      }));
      this.add_(this.add.text(this.cX + 240, cy + 6, action.desc, {
        fontFamily: 'monospace', fontSize: '11px', color: '#444455',
      }));
      if (action.avail) {
        (btn as Phaser.GameObjects.Text).setInteractive({ useHandCursor: true });
        (btn as Phaser.GameObjects.Text).on('pointerover', () => (btn as Phaser.GameObjects.Text).setColor('#ffffff'));
        (btn as Phaser.GameObjects.Text).on('pointerout',  () => (btn as Phaser.GameObjects.Text).setColor('#ffd700'));
        (btn as Phaser.GameObjects.Text).on('pointerdown', () => this.lordAction(action.key));
      }
      cy += 44;
    }
  }

  private lordAction(key: string) {
    this.gs.lordProgress[this.cityId] ??= 0;

    if (key === 'talk') {
      const chance = 0.50
        + (this.gs.fame / 100) * 0.03
        + (this.gs.companionIds.includes('lyra') ? 0.15 : 0)
        + (this.gs.companionIds.includes('mira') ? 0.05 : 0)
        + (this.gs.wanted >= 60 ? -0.20 : 0);

      if (Math.random() < Math.min(0.95, Math.max(0.05, chance))) {
        this.gs.lordProgress[this.cityId]++;
        this.gs.fame += 20;
        this.showToast('+1 checkpoint kazanildi! Sohret +20', '#55ff55');
      } else {
        this.showToast('Kelimeler dogruydu, ama yeterli degildi.', '#ff8844');
      }
    } else {
      this.showToast('Bu ozellik henuz aktif degil.', '#666677');
    }
    this.updateBottomBar();
    this.refreshContent();
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private showToast(msg: string, col: string) {
    const { width, height } = this.scale;
    const t = this.add.text(PANEL_W + (width - PANEL_W) / 2, height - 80, msg, {
      fontFamily: 'monospace', fontSize: '13px', color: col,
      backgroundColor: '#05050f', padding: { x: 14, y: 8 },
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5, 1).setDepth(50);
    this.time.delayedCall(2200, () => t.destroy());
  }

  private updateBottomBar() {
    const armyTotal = this.gs.army.reduce((s: number, u) => s + u.count, 0);
    const armyWage  = this.gs.army.reduce((s: number, u) => s + u.count * RECRUIT_COST[u.race].wage, 0);
    const compWage  = this.gs.companionIds.reduce(
      (s: number, id: string) => s + (COMPANIONS[id]?.wage ?? 0), 0,
    );
    this.txtGold?.setText(t('cs_gold', { n: this.gs.gold }));
    this.txtArmy?.setText(t('cs_army', { n: armyTotal }) + `/${this.gs.armyLimit}  WAGE:${armyWage + compWage}g`);
  }

}
