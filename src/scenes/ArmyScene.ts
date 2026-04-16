import Phaser from 'phaser';
import {
  GameState, Squad, ArmyUnit, RaceType,
  FormationType, FORMATION_LABELS, FORMATION_COLORS,
  COMPANIONS,
} from '../types/types';
import { t } from '../i18n';

// ─── Constants ───────────────────────────────────────────────────────────────

const SQUAD_COLORS = [
  0x4fc3f7, 0x81c784, 0xffb74d, 0xce93d8,
  0xff8a65, 0x4dd0e1, 0xdce775, 0xf48fb1,
];

const RACE_LABELS: Record<RaceType, string> = {
  [RaceType.WOLVES]:   'Kurtlar',
  [RaceType.PHARAOHS]: 'Firavunlar',
  [RaceType.BLADES]:   'Biçakcilar',
  [RaceType.LEGATES]:  'Legatuslar',
  [RaceType.RAVENS]:   'Karganlar',
};

const TS_BASE = { fontFamily: 'monospace', fontSize: '13px', color: '#cccccc' };
const TS_HEAD = { fontFamily: 'monospace', fontSize: '14px', color: '#ffd700', stroke: '#000', strokeThickness: 2 };
const TS_DIM  = { fontFamily: 'monospace', fontSize: '11px', color: '#555577' };

// ─── Scene ───────────────────────────────────────────────────────────────────

export class ArmyScene extends Phaser.Scene {
  private gs!: GameState;
  private pendingSquads!: Squad[];

  // UI containers
  private bg!:       Phaser.GameObjects.Graphics;
  private squadRows: Phaser.GameObjects.GameObject[] = [];
  private poolRows:  Phaser.GameObjects.GameObject[] = [];

  // Edit modal state
  private modalOpen  = false;
  private editCounts: Partial<Record<string, number>> = {}; // key = `${race}_${level}`

  constructor() { super({ key: 'ArmyScene' }); }

  // ── init ────────────────────────────────────────────────────────────────────

  init(data: { gameState: GameState }) {
    this.gs = data.gameState;
    // Deep copy so changes are pending until saved
    this.pendingSquads = JSON.parse(JSON.stringify(this.gs.squads)) as Squad[];
  }

  // ── create ──────────────────────────────────────────────────────────────────

  create() {
    const { width, height } = this.scale;

    // Dark overlay
    this.bg = this.add.graphics();
    this.bg.fillStyle(0x000000, 0.88);
    this.bg.fillRect(0, 0, width, height);

    // Title
    this.add.text(width / 2, 22, t('army_title'), TS_HEAD)
      .setOrigin(0.5, 0.5).setScrollFactor(0);

    // Close button
    const closeBtn = this.add.text(width - 14, 22, '[X]', {
      ...TS_BASE, color: '#ff6666', backgroundColor: '#1a0000', padding: { x: 6, y: 3 },
    }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closeScene());

    // Section headers
    this.add.text(16, 48, t('army_pool'), TS_DIM);
    this.add.text(width / 2 + 10, 48, t('cs_squads'), TS_DIM);
    this.add.graphics()
      .lineStyle(1, 0x222244, 1)
      .lineBetween(width / 2, 44, width / 2, height - 60);

    // [YENİ BİRLİK] button
    const newBtn = this.add.text(width / 2 + 10, height - 44, t('army_new'), {
      ...TS_BASE, color: '#88ff88', backgroundColor: '#052215', padding: { x: 8, y: 5 },
    }).setInteractive({ useHandCursor: true });
    newBtn.on('pointerdown', () => this.openCreateModal());

    // [KAYDET] button
    const saveBtn = this.add.text(width - 14, height - 44, t('army_save'), {
      ...TS_BASE, color: '#ffd700', backgroundColor: '#151500', padding: { x: 8, y: 5 },
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    saveBtn.on('pointerdown', () => this.saveAndClose());

    this.buildLists();
  }

  // ── Build lists ─────────────────────────────────────────────────────────────

  private buildLists() {
    // Destroy old rows
    for (const o of this.squadRows) o.destroy();
    for (const o of this.poolRows)  o.destroy();
    this.squadRows = [];
    this.poolRows  = [];

    const { width, height } = this.scale;
    const midX   = width / 2;
    const startY = 66;
    const maxH   = height - 110;

    this.buildPoolPanel(16, startY, midX - 28, maxH);
    this.buildSquadPanel(midX + 10, startY, width - midX - 26, maxH);
  }

  // ── Pool panel ──────────────────────────────────────────────────────────────

  private buildPoolPanel(x: number, y: number, _w: number, _maxH: number) {
    const pool = this.computePool();
    let cy = y;

    if (pool.length === 0) {
      const t = this.add.text(x, cy, 'Tum birimler\nbir birlige\natandi.', TS_DIM);
      this.poolRows.push(t);
      cy += 56;
    } else {
      for (const entry of pool) {
        const label = `${RACE_LABELS[entry.race]}  lv${entry.level}  ×${entry.available}`;
        const col   = entry.available > 0 ? '#aabbcc' : '#333355';
        const t = this.add.text(x, cy, label, { ...TS_BASE, color: col });
        this.poolRows.push(t);
        cy += 22;
      }
    }

    // Companions section
    const joinedIds = this.gs.companionIds;
    if (joinedIds.length > 0) {
      cy += 10;
      const hdr = this.add.text(x, cy, 'YOLDAŞLAR', { ...TS_DIM, color: '#887744' });
      this.poolRows.push(hdr);
      cy += 18;
      for (const cid of joinedIds) {
        const comp = COMPANIONS[cid];
        if (!comp) continue;
        const t = this.add.text(x, cy, `★ ${comp.name}  —  ${comp.passiveDesc}`, {
          fontFamily: 'monospace', fontSize: '10px', color: '#ccaa55',
        });
        this.poolRows.push(t);
        cy += 18;
      }
    }
  }

  // ── Squad panel ─────────────────────────────────────────────────────────────

  private buildSquadPanel(x: number, y: number, _w: number, _maxH: number) {
    const { width } = this.scale;
    const panelW = width - x - 14;

    if (this.pendingSquads.length === 0) {
      const t = this.add.text(x, y, 'Henuz birlik yok.\n[+ YENİ BİRLİK]\nile olustur.', TS_DIM);
      this.squadRows.push(t);
      return;
    }

    let cy = y;
    for (const sq of this.pendingSquads) {
      const hexCol = '#' + sq.color.toString(16).padStart(6, '0');

      // Background card
      const cardH = 72;
      const card  = this.add.graphics();
      card.fillStyle(sq.color, 0.08);
      card.fillRect(x, cy, panelW, cardH);
      card.lineStyle(1, sq.color, 0.35);
      card.strokeRect(x, cy, panelW, cardH);
      this.squadRows.push(card);

      // Squad name + unit summary
      const totalAssigned = sq.units.reduce((s, u) => s + u.count, 0);
      const unitSummary   = sq.units
        .map(u => `${RACE_LABELS[u.race]}×${u.count}`)
        .join('  ') || 'birim yok';

      const nameT = this.add.text(x + 8, cy + 8, sq.name, {
        ...TS_BASE, color: hexCol,
      });
      this.squadRows.push(nameT);

      const unitT = this.add.text(x + 8, cy + 26, `${totalAssigned} birim:  ${unitSummary}`, {
        fontFamily: 'monospace', fontSize: '10px', color: '#667788',
      });
      this.squadRows.push(unitT);

      // Formation cycle button
      const formLabel  = FORMATION_LABELS[sq.formation];
      const formColor  = '#' + FORMATION_COLORS[sq.formation].toString(16).padStart(6, '0');
      const formBtn    = this.add.text(x + 8, cy + 46, `[${formLabel}]`, {
        fontFamily: 'monospace', fontSize: '11px', color: formColor,
        backgroundColor: '#080818', padding: { x: 5, y: 3 },
      }).setInteractive({ useHandCursor: true });
      formBtn.on('pointerdown', () => {
        this.cycleFormation(sq.id);
        this.buildLists();
      });
      this.squadRows.push(formBtn);

      // Delete button
      const delBtn = this.add.text(x + panelW - 8, cy + 8, t('army_delete'), {
        fontFamily: 'monospace', fontSize: '11px', color: '#ff4444',
        backgroundColor: '#1a0000', padding: { x: 5, y: 3 },
      }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
      delBtn.on('pointerdown', () => {
        this.deleteSquad(sq.id);
        this.buildLists();
      });
      this.squadRows.push(delBtn);

      cy += cardH + 8;
    }
  }

  // ── Compute pool ─────────────────────────────────────────────────────────────

  private computePool(): Array<{ race: RaceType; level: number; available: number }> {
    const result: Array<{ race: RaceType; level: number; available: number }> = [];
    for (const au of this.gs.army) {
      const assigned = this.pendingSquads.reduce((sum, sq) => {
        const e = sq.units.find(u => u.race === au.race && u.level === au.level);
        return sum + (e?.count ?? 0);
      }, 0);
      result.push({ race: au.race, level: au.level, available: au.count - assigned });
    }
    return result;
  }

  // ── Actions ──────────────────────────────────────────────────────────────────

  private cycleFormation(squadId: string) {
    const sq = this.pendingSquads.find(s => s.id === squadId);
    if (!sq) return;
    const order: FormationType[] = ['line', 'shield_wall', 'square', 'skirmish'];
    const idx = order.indexOf(sq.formation);
    sq.formation = order[(idx + 1) % order.length];
  }

  private deleteSquad(squadId: string) {
    this.pendingSquads = this.pendingSquads.filter(s => s.id !== squadId);
  }

  // ── Create modal ─────────────────────────────────────────────────────────────

  private openCreateModal() {
    if (this.modalOpen) return;
    this.modalOpen = true;
    this.editCounts = {};

    const { width, height } = this.scale;
    const mW = Math.min(400, width - 40);
    const mH = Math.min(500, height - 80);
    const mX = (width  - mW) / 2;
    const mY = (height - mH) / 2;

    const pool   = this.computePool().filter(e => e.available > 0);
    const tag    = '__modal__';

    // Modal background
    const mbg = this.add.graphics().setName(tag);
    mbg.fillStyle(0x040412, 0.97);
    mbg.fillRect(mX, mY, mW, mH);
    mbg.lineStyle(1, 0x2244aa, 1);
    mbg.strokeRect(mX, mY, mW, mH);
    this.squadRows.push(mbg);

    this.add.text(mX + mW / 2, mY + 16, 'YENİ BİRLİK', TS_HEAD)
      .setOrigin(0.5).also(t => this.squadRows.push(t));

    // Squad name input using browser prompt
    let squadName = 'Birlik ' + (this.pendingSquads.length + 1);

    const nameLabel = this.add.text(mX + 12, mY + 38, `İsim: ${squadName}`, {
      ...TS_BASE, color: '#88aaff',
    });
    this.squadRows.push(nameLabel);

    const nameBtn = this.add.text(mX + mW - 12, mY + 38, '[DEGİSTİR]', {
      fontFamily: 'monospace', fontSize: '11px', color: '#4488ff',
      backgroundColor: '#040420', padding: { x: 5, y: 3 },
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    nameBtn.on('pointerdown', () => {
      const input = window.prompt('Birlik adı:', squadName);
      if (input?.trim()) {
        squadName = input.trim().substring(0, 20);
        nameLabel.setText(`İsim: ${squadName}`);
      }
    });
    this.squadRows.push(nameBtn);

    // Unit count steppers
    let cy = mY + 66;
    this.add.text(mX + 12, cy, 'Birim ata:', TS_DIM).also(t => this.squadRows.push(t));
    cy += 18;

    for (const entry of pool) {
      const key = `${entry.race}_${entry.level}`;
      this.editCounts[key] = 0;

      const rowY = cy;

      const rowLabel = this.add.text(mX + 12, rowY, `${RACE_LABELS[entry.race]}  lv${entry.level}`, {
        fontFamily: 'monospace', fontSize: '12px', color: '#99aabb',
      });
      this.squadRows.push(rowLabel);

      const countT = this.add.text(mX + mW - 70, rowY, '0', {
        fontFamily: 'monospace', fontSize: '13px', color: '#ffffff',
      }).setOrigin(0, 0);
      this.squadRows.push(countT);

      const minusBtn = this.add.text(mX + mW - 100, rowY, '[-]', {
        fontFamily: 'monospace', fontSize: '12px', color: '#ff8888',
        backgroundColor: '#110000', padding: { x: 4, y: 2 },
      }).setInteractive({ useHandCursor: true });
      minusBtn.on('pointerdown', () => {
        const cur = this.editCounts[key] ?? 0;
        if (cur > 0) {
          this.editCounts[key] = cur - 1;
          countT.setText(String(this.editCounts[key]));
        }
      });
      this.squadRows.push(minusBtn);

      const plusBtn = this.add.text(mX + mW - 30, rowY, '[+]', {
        fontFamily: 'monospace', fontSize: '12px', color: '#88ff88',
        backgroundColor: '#001100', padding: { x: 4, y: 2 },
      }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
      plusBtn.on('pointerdown', () => {
        const cur = this.editCounts[key] ?? 0;
        // Cannot exceed available
        const totalAssigned = Object.entries(this.editCounts)
          .filter(([k]) => k !== key)
          .reduce((s, [, v]) => s + (v ?? 0), 0);
        void totalAssigned;
        if (cur < entry.available) {
          this.editCounts[key] = cur + 1;
          countT.setText(String(this.editCounts[key]));
        }
      });
      this.squadRows.push(plusBtn);

      cy += 28;
    }

    if (pool.length === 0) {
      this.add.text(mX + 12, cy, 'Atanabilecek birim yok.', TS_DIM).also(t => this.squadRows.push(t));
      cy += 22;
    }

    cy = Math.max(cy, mY + mH - 50);

    // Confirm / Cancel
    const cancelBtn = this.add.text(mX + 12, cy, '[İPTAL]', {
      fontFamily: 'monospace', fontSize: '12px', color: '#888888',
      backgroundColor: '#0a0a0a', padding: { x: 6, y: 4 },
    }).setInteractive({ useHandCursor: true });
    cancelBtn.on('pointerdown', () => {
      this.modalOpen = false;
      this.buildLists();
    });
    this.squadRows.push(cancelBtn);

    const confirmBtn = this.add.text(mX + mW - 12, cy, '[OLUŞTUR]', {
      fontFamily: 'monospace', fontSize: '12px', color: '#ffd700',
      backgroundColor: '#151500', padding: { x: 6, y: 4 },
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    confirmBtn.on('pointerdown', () => {
      this.confirmCreateSquad(squadName);
      this.modalOpen = false;
      this.buildLists();
    });
    this.squadRows.push(confirmBtn);
  }

  private confirmCreateSquad(name: string) {
    const units: Array<{ race: RaceType; level: number; count: number }> = [];
    for (const [key, count] of Object.entries(this.editCounts)) {
      if (!count || count <= 0) continue;
      const [raceStr, levelStr] = key.split('_');
      const race = raceStr as RaceType;
      const level = parseInt(levelStr, 10);
      units.push({ race, level, count });
    }

    const color = SQUAD_COLORS[this.pendingSquads.length % SQUAD_COLORS.length];
    const newSquad: Squad = {
      id:        `squad_${Date.now()}`,
      name:      name || `Birlik ${this.pendingSquads.length + 1}`,
      color,
      formation: 'line',
      units,
    };
    this.pendingSquads.push(newSquad);
  }

  // ── Save & close ─────────────────────────────────────────────────────────────

  private saveAndClose() {
    this.gs.squads = this.pendingSquads;
    this.closeScene();
  }

  private closeScene() {
    this.scene.stop('ArmyScene');
    this.scene.resume('OverworldScene');
    this.scene.get('OverworldScene').events.emit('armyClosed');
  }
}

// Phaser.GameObjects.Text does not have `.also()` natively — polyfill via prototype for cleaner chaining
declare module 'phaser' {
  namespace GameObjects {
    interface Text {
      also(fn: (t: Text) => void): Text;
    }
    interface Graphics {
      also(fn: (g: Graphics) => void): Graphics;
    }
  }
}
Phaser.GameObjects.Text.prototype.also = function(fn) { fn(this); return this; };
Phaser.GameObjects.Graphics.prototype.also = function(fn) { fn(this); return this; };
