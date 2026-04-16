import Phaser from 'phaser';
import { TerrainType, TERRAIN_COLOR, RaceType, RACE_COLOR } from '../types/types';
import { BattleSetup, generateBattleGrid } from '../engine/BattleEngine';

// ─── Flat 2D tile (matches BattleScene) ──────────────────────────────────────
const TW = 24;
const TH = 20;

// ─── Layout ───────────────────────────────────────────────────────────────────
const PANEL_W  = 220;
const PAD      = 14;
const BG       = 0x0a0a12;
const PANEL_BG = 0x0d0d1e;
const BORDER   = 0x2a2a4a;

interface UnitGroup { race: RaceType; level: number; count: number; groupIdx: number }
interface SpawnMarker { groupIdx: number; cx: number; cy: number; race: RaceType }

// ─── Scene ────────────────────────────────────────────────────────────────────
export class DeployScene extends Phaser.Scene {
  private setup!:  BattleSetup;
  private grid!:   TerrainType[][];
  private groups:  UnitGroup[]   = [];
  private markers: SpawnMarker[] = [];
  private selectedGroup: number | null = null;

  private zoom    = 1;
  private offsetX = 0;
  private offsetY = 0;

  private terrainGfx!: Phaser.GameObjects.Graphics;
  private overlayGfx!: Phaser.GameObjects.Graphics;
  private markerGfx!:  Phaser.GameObjects.Graphics;
  private cursorGfx!:  Phaser.GameObjects.Graphics;

  private groupBtns:   Phaser.GameObjects.Graphics[] = [];
  private groupTexts:  Phaser.GameObjects.Text[]     = [];
  private statusText!: Phaser.GameObjects.Text;

  constructor() { super({ key: 'DeployScene' }); }

  init(data: BattleSetup) {
    this.setup         = data;
    this.groups        = data.playerUnits.map((u, i) => ({ ...u, groupIdx: i }));
    this.markers       = [];
    this.selectedGroup = null;
  }

  create() {
    const { width, height } = this.scale;
    const gW = this.setup.gridW;
    const gH = this.setup.gridH;

    this.grid = generateBattleGrid(gW, gH, this.setup.terrainContext);

    // Fit grid into right panel area
    const availW = width  - PANEL_W - 20;
    const availH = height - 60;
    this.zoom    = Math.min(availW / (gW * TW), availH / (gH * TH), 1);
    const gw     = gW * TW * this.zoom;
    const gh     = gH * TH * this.zoom;
    this.offsetX = PANEL_W + 20 + (availW - gw) / 2;
    this.offsetY = 30       + (availH - gh) / 2;

    // Background
    this.add.graphics().fillStyle(BG, 1).fillRect(0, 0, width, height);

    // Graphics layers
    this.terrainGfx = this.add.graphics().setDepth(0);
    this.overlayGfx = this.add.graphics().setDepth(1);
    this.markerGfx  = this.add.graphics().setDepth(2);
    this.cursorGfx  = this.add.graphics().setDepth(3);

    this.drawTerrain();
    this.drawZones();
    this.buildPanel();

    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => this.onMove(ptr));
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => this.onClick(ptr));
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  private tileToScreen(gx: number, gy: number) {
    return {
      x: this.offsetX + gx * TW * this.zoom,
      y: this.offsetY + gy * TH * this.zoom,
    };
  }

  private screenToTile(sx: number, sy: number) {
    return {
      x: (sx - this.offsetX) / (TW * this.zoom),
      y: (sy - this.offsetY) / (TH * this.zoom),
    };
  }

  private isDeployZone(gx: number): boolean {
    return gx >= 0 && gx <= Math.floor(this.setup.gridW * 0.44);
  }

  // ── Terrain ──────────────────────────────────────────────────────────────────

  private drawTerrain() {
    this.terrainGfx.clear();
    const gW = this.setup.gridW;
    const gH = this.setup.gridH;
    const tw  = TW * this.zoom;
    const th  = TH * this.zoom;

    for (let gy = 0; gy < gH; gy++) {
      for (let gx = 0; gx < gW; gx++) {
        const ter = this.grid[gy]?.[gx] ?? TerrainType.OPEN;
        const { x, y } = this.tileToScreen(gx, gy);

        this.terrainGfx.fillStyle(TERRAIN_COLOR[ter], 1);
        this.terrainGfx.fillRect(x, y, tw, th);

        this.terrainGfx.lineStyle(0.5, 0x000000, 0.1);
        this.terrainGfx.strokeRect(x, y, tw, th);
      }
    }
  }

  private drawZones() {
    this.overlayGfx.clear();
    const gW = this.setup.gridW;
    const gH = this.setup.gridH;
    const tw = TW * this.zoom;
    const th = TH * this.zoom;

    for (let gy = 0; gy < gH; gy++) {
      for (let gx = 0; gx < gW; gx++) {
        const { x, y } = this.tileToScreen(gx, gy);
        let col: number | null = null;
        let alpha = 0.22;

        // Landscape x-axis: player LEFT (low-x = blue), enemy RIGHT (high-x = red)
        if (gx <= Math.floor(gW * 0.44)) {
          col = 0x2255cc; // deploy zone — blue (left)
          alpha = 0.20;
        } else if (gx >= Math.floor(gW * 0.55)) {
          col = 0xcc2222; // enemy zone — red (right)
        }

        if (col !== null) {
          this.overlayGfx.fillStyle(col, alpha);
          this.overlayGfx.fillRect(x, y, tw, th);
        }
      }
    }
  }

  private drawMarkers() {
    this.markerGfx.clear();
    const tw = TW * this.zoom;
    const th = TH * this.zoom;

    // Destroy old marker texts
    this.children.getAll().forEach(c => {
      if ((c as Phaser.GameObjects.Text).getData?.('deployMarker')) c.destroy();
    });

    for (const m of this.markers) {
      const { x, y } = this.tileToScreen(m.cx, m.cy);
      const cx = x + tw / 2;
      const cy = y + th / 2;
      const col = RACE_COLOR[m.race]?.player ?? 0xffffff;

      // Cluster radius ring
      const r = tw * 2.5;
      this.markerGfx.lineStyle(1, col, 0.22);
      this.markerGfx.strokeCircle(cx, cy, r);

      // Diamond marker
      const dh = th * 1.2;
      const dw = tw * 0.6;
      this.markerGfx.fillStyle(col, 0.9);
      this.markerGfx.fillPoints([
        { x: cx,       y: cy - dh },
        { x: cx + dw,  y: cy      },
        { x: cx,       y: cy + dh },
        { x: cx - dw,  y: cy      },
      ], true, true);
      this.markerGfx.lineStyle(1.5, 0xffffff, 0.55);
      this.markerGfx.strokePoints([
        { x: cx,       y: cy - dh },
        { x: cx + dw,  y: cy      },
        { x: cx,       y: cy + dh },
        { x: cx - dw,  y: cy      },
      ], true);

      // Race initial
      this.add.text(cx, cy, m.race[0], {
        fontFamily: 'monospace', fontSize: `${Math.round(9 * this.zoom + 4)}px`, color: '#ffffff',
      }).setOrigin(0.5).setDepth(3).setData('deployMarker', true);
    }
  }

  // ── Panel ─────────────────────────────────────────────────────────────────────

  private buildPanel() {
    const { height } = this.scale;

    const panGfx = this.add.graphics().setDepth(10).setScrollFactor(0);
    panGfx.fillStyle(PANEL_BG, 1);
    panGfx.fillRect(0, 0, PANEL_W, height);
    panGfx.lineStyle(1, BORDER, 1);
    panGfx.lineBetween(PANEL_W - 1, 0, PANEL_W - 1, height);

    this.add.text(PAD, PAD, 'KONUSLANMA', {
      fontFamily: 'monospace', fontSize: '15px', color: '#ffd700',
      stroke: '#000', strokeThickness: 2,
    }).setDepth(11).setScrollFactor(0);

    this.add.text(PAD, PAD + 22, `${this.setup.gridW}x${this.setup.gridH}  Haydut Yuvasi`, {
      fontFamily: 'monospace', fontSize: '10px', color: '#555577',
    }).setDepth(11).setScrollFactor(0);

    this.add.text(PAD, PAD + 40, '  Mavi = konuslanma bolgeniz (sol)', {
      fontFamily: 'monospace', fontSize: '9px', color: '#5577cc',
    }).setDepth(11).setScrollFactor(0);
    this.add.text(PAD, PAD + 54, '  Kirmizi = dusman bolgesi (sag)', {
      fontFamily: 'monospace', fontSize: '9px', color: '#cc5555',
    }).setDepth(11).setScrollFactor(0);

    panGfx.lineBetween(PAD, PAD + 68, PANEL_W - PAD, PAD + 68);

    const startY = PAD + 78;
    this.groupBtns  = [];
    this.groupTexts = [];

    this.add.text(PAD, startY - 14, 'ORDUN — nokta sec:', {
      fontFamily: 'monospace', fontSize: '9px', color: '#666688',
    }).setDepth(11).setScrollFactor(0);

    this.groups.forEach((g, i) => {
      const y   = startY + i * 52;
      const col = RACE_COLOR[g.race]?.player ?? 0xffffff;

      const bg = this.add.graphics().setDepth(11).setScrollFactor(0);
      this.groupBtns.push(bg);
      this.refreshGroupBtn(i, bg);

      const hexCol = '#' + col.toString(16).padStart(6, '0');
      const txt = this.add.text(PAD + 10, y + 10, `${g.race}\n${g.count} birim · Lv${g.level}`, {
        fontFamily: 'monospace', fontSize: '11px', color: hexCol, lineSpacing: 4,
      }).setDepth(12).setScrollFactor(0).setInteractive({ useHandCursor: true });
      this.groupTexts.push(txt);
      txt.on('pointerdown', () => this.selectGroup(i));

      const placed = this.markers.find(m => m.groupIdx === i);
      if (placed) {
        this.add.text(PANEL_W - PAD - 2, y + 10, '+', {
          fontFamily: 'monospace', fontSize: '14px', color: '#55ff55',
        }).setOrigin(1, 0).setDepth(12).setScrollFactor(0);
      }
    });

    const btnY = height - 120;
    panGfx.lineBetween(PAD, btnY - 12, PANEL_W - PAD, btnY - 12);

    const autoBtn = this.add.text(PANEL_W / 2, btnY, '[ Otomatik Yerles ]', {
      fontFamily: 'monospace', fontSize: '12px', color: '#aaaacc',
      backgroundColor: '#0a0a1e', padding: { x: 10, y: 6 },
    }).setOrigin(0.5, 0).setDepth(12).setScrollFactor(0).setInteractive({ useHandCursor: true });
    autoBtn.on('pointerdown', () => this.autoPlace());

    const startBtn = this.add.text(PANEL_W / 2, btnY + 40, '[ Savasa Gir ]', {
      fontFamily: 'monospace', fontSize: '14px', color: '#ffd700',
      backgroundColor: '#0a0a22', padding: { x: 14, y: 8 },
    }).setOrigin(0.5, 0).setDepth(12).setScrollFactor(0).setInteractive({ useHandCursor: true });
    startBtn.on('pointerover', () => startBtn.setColor('#ffffff'));
    startBtn.on('pointerout',  () => startBtn.setColor('#ffd700'));
    startBtn.on('pointerdown', () => this.startBattle());

    this.statusText = this.add.text(PANEL_W / 2, btnY + 86, '', {
      fontFamily: 'monospace', fontSize: '10px', color: '#888899', align: 'center',
      wordWrap: { width: PANEL_W - PAD * 2 },
    }).setOrigin(0.5, 0).setDepth(12).setScrollFactor(0);
  }

  private refreshGroupBtn(i: number, bg: Phaser.GameObjects.Graphics) {
    const startY = PAD + 78;
    const y   = startY + i * 52;
    const col = RACE_COLOR[this.groups[i].race]?.player ?? 0xffffff;
    bg.clear();
    if (i === this.selectedGroup) {
      bg.fillStyle(col, 0.12);
      bg.fillRect(0, y, PANEL_W - 1, 48);
      bg.lineStyle(1.5, col, 0.7);
      bg.strokeRect(2, y + 1, PANEL_W - 5, 46);
    } else {
      bg.fillStyle(0xffffff, 0.03);
      bg.fillRect(0, y, PANEL_W - 1, 48);
    }
  }

  // ── Interaction ───────────────────────────────────────────────────────────────

  private selectGroup(i: number) {
    this.selectedGroup = (this.selectedGroup === i) ? null : i;
    this.groupBtns.forEach((bg, idx) => this.refreshGroupBtn(idx, bg));
    this.statusText?.setText(
      this.selectedGroup !== null ? 'Mavi bolgede bir noktaya tikla' : '',
    );
  }

  private onMove(ptr: Phaser.Input.Pointer) {
    this.cursorGfx.clear();
    if (this.selectedGroup === null || ptr.x < PANEL_W) return;

    const tile = this.screenToTile(ptr.x, ptr.y);
    const gx   = Math.floor(tile.x);
    const gy   = Math.floor(tile.y);
    if (!this.isDeployZone(gx)) return;

    const { x, y } = this.tileToScreen(gx, gy);
    const col = RACE_COLOR[this.groups[this.selectedGroup].race]?.player ?? 0xffffff;
    this.cursorGfx.fillStyle(col, 0.45);
    this.cursorGfx.fillRect(x, y, TW * this.zoom, TH * this.zoom);
  }

  private onClick(ptr: Phaser.Input.Pointer) {
    if (ptr.x < PANEL_W || this.selectedGroup === null) return;

    const tile = this.screenToTile(ptr.x, ptr.y);
    const gx   = Math.floor(tile.x);
    const gy   = Math.floor(tile.y);
    if (gx < 0 || gx >= this.setup.gridW || gy < 0 || gy >= this.setup.gridH) return;
    if (!this.isDeployZone(gx)) {
      this.statusText?.setText('Sadece mavi (sol) bolgede konuslanabilirsin!');
      return;
    }

    this.markers = this.markers.filter(m => m.groupIdx !== this.selectedGroup);
    this.markers.push({
      groupIdx: this.selectedGroup,
      cx: gx, cy: gy,
      race: this.groups[this.selectedGroup].race,
    });

    this.drawMarkers();
    this.selectGroup(this.selectedGroup);
    this.statusText?.setText('Nokta yerlestirildi!');
    this.rebuildGroupList();
  }

  private rebuildGroupList() {
    for (const t of this.groupTexts) t.destroy();
    this.groupTexts = [];
    const startY = PAD + 78;

    this.groups.forEach((g, i) => {
      const y      = startY + i * 52;
      const col    = RACE_COLOR[g.race]?.player ?? 0xffffff;
      const hexCol = '#' + col.toString(16).padStart(6, '0');
      const placed = this.markers.find(m => m.groupIdx === i);

      const txt = this.add.text(PAD + 10, y + 10, `${g.race}\n${g.count} birim · Lv${g.level}`, {
        fontFamily: 'monospace', fontSize: '11px', color: hexCol, lineSpacing: 4,
      }).setDepth(12).setScrollFactor(0).setInteractive({ useHandCursor: true });
      this.groupTexts.push(txt);
      txt.on('pointerdown', () => this.selectGroup(i));

      if (placed) {
        this.add.text(PANEL_W - PAD - 2, y + 10, '+', {
          fontFamily: 'monospace', fontSize: '14px', color: '#55ff55',
        }).setOrigin(1, 0).setDepth(12).setScrollFactor(0);
      }
    });

    this.drawMarkers();
  }

  private autoPlace() {
    const gW  = this.setup.gridW;
    const gH  = this.setup.gridH;
    const midY = Math.floor(gH / 2);
    const maxX = Math.floor(gW * 0.40); // left deploy zone

    this.markers = this.groups.map((g, i) => {
      const cx = Math.max(1, Math.min(maxX,
        2 + Math.floor(i * maxX / Math.max(this.groups.length, 1)),
      ));
      const cy = Math.max(1, Math.min(gH - 2,
        midY + (i - Math.floor(this.groups.length / 2)) * 3,
      ));
      return { groupIdx: g.groupIdx, cx, cy, race: g.race };
    });

    this.drawMarkers();
    this.rebuildGroupList();
    this.statusText?.setText('Birimler otomatik yerlestirildi.');
  }

  private startBattle() {
    if (this.groups.length > 0 && this.markers.length === 0) this.autoPlace();
    const finalSetup: BattleSetup = {
      ...this.setup,
      prebuiltGrid: this.grid,
      spawnCenters: this.markers.map(m => ({ groupIdx: m.groupIdx, cx: m.cx, cy: m.cy })),
    };
    this.scene.start('BattleScene', finalSetup);
  }
}
