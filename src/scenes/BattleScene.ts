import Phaser from 'phaser';
import {
  IBattleState, IUnit,
  TerrainType, TileDensity, Faction, BehaviorState,
  TERRAIN_COLOR, RACE_COLOR, RaceType,
  Squad, FormationType, FORMATION_LABELS, FORMATION_COLORS,
} from '../types/types';
import { BattleEngine, BattleSetup, createBattleState, calcFormationPositions } from '../engine/BattleEngine';
import { t } from '../i18n';

// ─── Tile constants (flat square grid) ───────────────────────────────────────
const BTL_TW = 20;
const BTL_TH = 20;

function tileToScreen(gx: number, gy: number) {
  return { x: gx * BTL_TW, y: gy * BTL_TH };
}
function screenToTile(sx: number, sy: number) {
  return { x: sx / BTL_TW, y: sy / BTL_TH };
}
function terrainKeyB(ter: TerrainType, den: TileDensity): string {
  const biome = ['plains', 'forest', 'swamp', 'mountain'][ter as number];
  return `terrain_${biome}_${den}`;
}
function computeBattleDensity(grid: TerrainType[][], gridW: number, gridH: number): TileDensity[][] {
  return grid.map((row, y) => row.map((ter, x) => {
    let same = 0;
    let hasDifferent = false;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= gridW || ny < 0 || ny >= gridH) continue;
        const n = grid[ny][nx];
        if (n === ter) same++;
        else if (n !== TerrainType.OPEN && ter !== TerrainType.OPEN) hasDifferent = true;
      }
    }
    if (hasDifferent || same <= 4) return 'edge';
    if (same <= 7) return 'mid';
    return 'core';
  })) as TileDensity[][];
}

// ─── Scene ───────────────────────────────────────────────────────────────────
export class BattleScene extends Phaser.Scene {
  private engine!: BattleEngine;
  private setup!:  BattleSetup;

  // Graphics layers
  private zoneGfx!:       Phaser.GameObjects.Graphics; // player/enemy zone tints
  private terrainRT: Phaser.GameObjects.RenderTexture | null = null;
  private unitGfx!:       Phaser.GameObjects.Graphics;
  private heroGfx!:    Phaser.GameObjects.Graphics;
  private selectGfx!:  Phaser.GameObjects.Graphics; // selection box + highlights

  // Sprite pool for Wolves units
  private wolvesSprites = new Map<string, Phaser.GameObjects.Sprite>();

  // Sprite pool for companion/special units (spriteKey set on IUnit)
  private companionSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private companionFacing  = new Map<string, string>(); // unit.id → 'n'|'s'|'e'|'w'

  // Layered hero sprites (one per LPC layer key from HeroAppearance)
  private heroLayers: Phaser.GameObjects.Sprite[] = [];
  private heroFacing: string = 's'; // current facing direction for animation

  // LPC direction rows: walk (8-11) and thrust/attack (4-7)
  private static readonly LPC_WALK_DIRS:   [string, number][] = [['n', 8], ['w', 9], ['s', 10], ['e', 11]];
  private static readonly LPC_ATTACK_DIRS: [string, number][] = [['n', 4], ['w', 5], ['s',  6], ['e',  7]];
  private static readonly LPC_ATTACK_FRAMES = 8; // thrust has 8 frames per direction

  // LPC 64x64 frame layout constants (13 cols per row)
  private static readonly LPC_COLS       = 13;
  private static readonly LPC_WALK_S_ROW = 10; // row 10 = Walk South (facing camera) in standard LPC
  private static readonly LPC_WALK_FRAMES = 9;

  // HUD
  private hudBg!:     Phaser.GameObjects.Graphics;
  private txtLeft!:   Phaser.GameObjects.Text;
  private txtCenter!: Phaser.GameObjects.Text;
  private txtRight!:  Phaser.GameObjects.Text;
  private txtSpeed!:  Phaser.GameObjects.Text;
  private txtZoom!:   Phaser.GameObjects.Text;
  private txtResult!: Phaser.GameObjects.Text;

  // Camera / input
  private isDragging  = false;
  private dragMoved   = false;
  private dragSX = 0; private dragSY = 0;
  private camSX = 0;  private camSY = 0;

  // Pinch zoom
  private isPinching  = false;
  private pinchDist0  = 0;
  private pinchZoom0  = 1;

  private readonly ZOOM_MIN = 0.5;
  private readonly ZOOM_MAX = 4.0;

  // Battle controls
  private speedSteps: Array<0.5 | 1 | 2 | 4> = [0.5, 1, 2, 4];
  private speedIdx   = 1;
  private speedMult  = 1;
  private paused     = false;

  // Unit selection
  private selectedIds:    Set<string>  = new Set();
  private selectedSquadId: string | null = null;

  // Top HUD row 2 (selection + inline formation)
  private readonly TOP_HUD_H = 68; // stat row (36) + selection row (32)
  private selRowObjs:      Phaser.GameObjects.GameObject[] = [];
  private flagBtn!:        Phaser.GameObjects.Text;
  private flagMode         = false;
  private lastPlayerAlive  = -1;

  // Hero charisma radius flash (seconds remaining — shown on hero tap)
  private heroTapFlash     = 0;

  // Two-camera system: HUD camera is fixed (zoom=1), world camera zooms/scrolls
  private hudObjs:    Phaser.GameObjects.GameObject[] = [];
  private hudCamera!: Phaser.Cameras.Scene2D.Camera;

  // Formation type used for ad-hoc selections ([TÜM]/[BİRLİKSİZ])
  private adHocFormation: FormationType = 'line';

  // Drag-to-position
  private isDragFormation = false;
  private dragFmStart: { x: number; y: number } | null = null; // world coords
  private dragFmCurrent: { x: number; y: number } | null = null;
  private ghostGfx!: Phaser.GameObjects.Graphics;

  constructor() { super({ key: 'BattleScene' }); }

  // ── init ────────────────────────────────────────────────────────────────────

  init(data: BattleSetup) {
    this.setup          = data?.gridW ? data : buildTestBattleSetup();
    this.selectedIds    = new Set();
    this.selectedSquadId = null;
    this.isDragFormation = false;
    this.dragFmStart    = null;
    this.dragFmCurrent  = null;
    this.selRowObjs      = [];
    this.hudObjs         = [];
    this.flagMode        = false;
    this.lastPlayerAlive = -1;
  }

  // ── preload ─────────────────────────────────────────────────────────────────

  preload() {
    this.load.spritesheet('wolves', 'assets/units/wolves.png', {
      frameWidth: 32, frameHeight: 32,
    });
  }

  // ── create ──────────────────────────────────────────────────────────────────

  create() {
    const { width, height } = this.scale;
    const state = createBattleState(this.setup);
    this.engine = new BattleEngine(state, this.setup.enemyAI, this.setup.lordCityId);

    // ── Camera bounds ──
    const worldW = state.gridW * BTL_TW;
    const worldH = state.gridH * BTL_TH;
    const pad    = 160;
    this.cameras.main.setBounds(-pad, -pad, worldW + pad * 2, worldH + pad * 2);

    // Zoom to fit battlefield with 10% padding
    const fitZoom = Math.min(
      width  / (worldW * 1.10),
      height / (worldH * 1.14),
    );
    this.cameras.main.setZoom(Math.max(this.ZOOM_MIN, Math.min(this.ZOOM_MAX, fitZoom)));
    this.cameras.main.centerOn(worldW / 2, worldH / 2);

    // ── Graphics layers ──
    this.zoneGfx  = this.add.graphics().setDepth(1);
    this.unitGfx  = this.add.graphics().setDepth(2);
    this.heroGfx  = this.add.graphics().setDepth(3);
    this.selectGfx = this.add.graphics().setDepth(4);
    this.ghostGfx  = this.add.graphics().setDepth(5);

    // Wolves animations
    if (!this.anims.exists('wolves_walk')) {
      this.anims.create({ key: 'wolves_walk',   frames: this.anims.generateFrameNumbers('wolves', { start: 0,  end: 5  }), frameRate: 8,  repeat: -1 });
      this.anims.create({ key: 'wolves_attack', frames: this.anims.generateFrameNumbers('wolves', { start: 36, end: 41 }), frameRate: 12, repeat: -1 });
      this.anims.create({ key: 'wolves_idle',   frames: this.anims.generateFrameNumbers('wolves', { start: 30, end: 35 }), frameRate: 4,  repeat: -1 });
    }

    this.drawTerrain(state);
    this.buildHUD(width, height);
    this.buildTopHUD(width, state);

    // ── Two-camera setup: HUD camera is fixed at zoom=1 ──
    // World objects are rendered by cameras.main (scrolls + zooms).
    // HUD objects are rendered by a fixed HUD camera (no zoom, no scroll).
    const worldObjs = [this.zoneGfx, ...(this.terrainRT ? [this.terrainRT] : []), this.unitGfx, this.heroGfx, this.selectGfx, this.ghostGfx];
    this.hudCamera = this.cameras.add(0, 0, width, height);
    this.hudCamera.setName('hud');
    this.cameras.main.ignore(this.hudObjs);
    this.hudCamera.ignore(worldObjs);

    // ── Hero LPC layered sprites ──
    this.heroLayers = [];
    const app = this.setup.heroAppearance;
    if (app) {
      // Long hair goes BEHIND body; all other hair goes on top
      const isLongHair = app.hairKey?.includes('long') ?? false;
      const layerKeys = isLongHair
        ? [app.hairKey, app.bodyKey, app.shirtKey, app.pantsKey, app.shoeKey]
        : [app.bodyKey, app.shirtKey, app.pantsKey, app.shoeKey, app.hairKey];

      const HERO_SCALE = (BTL_TW * 2) / 64; // match 2× unit body size
      const COLS = BattleScene.LPC_COLS;

      for (const key of layerKeys) {
        if (!key) continue;
        const spr = this.add.sprite(0, 0, key, 10 * COLS).setScale(HERO_SCALE).setDepth(2.8);
        this.heroLayers.push(spr);
        this.hudCamera.ignore(spr);

        // Walk animations — 4 directions
        for (const [dir, row] of BattleScene.LPC_WALK_DIRS) {
          const ak = `hero_${key}_walk_${dir}`;
          if (!this.anims.exists(ak)) {
            this.anims.create({
              key: ak,
              frames: this.anims.generateFrameNumbers(key, {
                start: row * COLS, end: row * COLS + BattleScene.LPC_WALK_FRAMES - 1,
              }),
              frameRate: 10, repeat: -1,
            });
          }
        }
        // Attack (thrust) animations — 4 directions
        for (const [dir, row] of BattleScene.LPC_ATTACK_DIRS) {
          const ak = `hero_${key}_attack_${dir}`;
          if (!this.anims.exists(ak)) {
            this.anims.create({
              key: ak,
              frames: this.anims.generateFrameNumbers(key, {
                start: row * COLS, end: row * COLS + BattleScene.LPC_ATTACK_FRAMES - 1,
              }),
              frameRate: 12, repeat: -1,
            });
          }
        }
        // Idle — face south (toward camera), first frame of walk-south row
        const idleKey = `hero_${key}_idle`;
        if (!this.anims.exists(idleKey)) {
          this.anims.create({
            key: idleKey,
            frames: this.anims.generateFrameNumbers(key, { start: 10 * COLS, end: 10 * COLS }),
            frameRate: 1, repeat: -1,
          });
        }
      }
    }

    this.setupInput(worldW, worldH);
  }

  // ── update ──────────────────────────────────────────────────────────────────

  update(_t: number, delta: number) {
    const state = this.engine.getState();
    if (state.phase === 'BATTLE' && !this.paused)
      this.engine.update((delta / 1000) * this.speedMult);

    if (this.heroTapFlash > 0) this.heroTapFlash = Math.max(0, this.heroTapFlash - delta / 1000);

    this.renderUnits(state);
    this.renderHero(state);
    this.renderGhost();
    this.updateHUD(state);
    this.refreshTopHUD(state);
  }

  // ─── Terrain ──────────────────────────────────────────────────────────────

  private drawTerrain(state: IBattleState) {
    // Destroy old terrain RT (for restart)
    if (this.terrainRT) { this.terrainRT.destroy(); this.terrainRT = null; }
    this.zoneGfx.clear();

    const { grid, gridW, gridH } = state;
    const worldW = gridW * BTL_TW;
    const worldH = gridH * BTL_TH;
    const density = computeBattleDensity(grid, gridW, gridH);

    // Draw all terrain tiles into one RenderTexture (single draw call per frame)
    const rt = this.add.renderTexture(0, 0, worldW, worldH).setOrigin(0, 0).setDepth(0);
    this.terrainRT = rt;

    const stamp = this.make.image({ key: 'plains_core', add: false }) as Phaser.GameObjects.Image;
    stamp.setOrigin(0, 0).setDisplaySize(BTL_TW, BTL_TH);

    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        const ter = grid[gy]?.[gx] ?? TerrainType.OPEN;
        const den = density[gy]?.[gx] ?? 'mid';
        stamp.setTexture(terrainKeyB(ter, den));
        rt.draw(stamp, gx * BTL_TW, gy * BTL_TH);
      }
    }
    stamp.destroy();

    // Zone tints: two large rectangles instead of per-tile (much faster)
    const pZoneW = Math.floor(gridW * 0.45) * BTL_TW;
    const eZoneX = Math.ceil(gridW * 0.55) * BTL_TW;
    this.zoneGfx.fillStyle(0x2244cc, 0.07);
    this.zoneGfx.fillRect(0, 0, pZoneW, worldH);
    this.zoneGfx.fillStyle(0xcc2222, 0.07);
    this.zoneGfx.fillRect(eZoneX, 0, worldW - eZoneX, worldH);
  }

  // ─── Units ────────────────────────────────────────────────────────────────

  private renderUnits(state: IBattleState) {
    this.unitGfx.clear();
    this.selectGfx.clear();

    // Remove sprites for dead units
    const aliveIds = new Set(state.units.map(u => u.id));
    for (const [id, spr] of this.wolvesSprites) {
      if (!aliveIds.has(id)) { spr.destroy(); this.wolvesSprites.delete(id); }
    }
    for (const [id, spr] of this.companionSprites) {
      if (!aliveIds.has(id)) { spr.destroy(); this.companionSprites.delete(id); }
    }

    // Remove selected ids of dead units
    for (const id of this.selectedIds) {
      if (!aliveIds.has(id)) this.selectedIds.delete(id);
    }

    // Sort by x+y for pseudo-depth
    const sorted = [...state.units].sort(
      (a, b) => (a.position.y + a.position.x * 0.1) - (b.position.y + b.position.x * 0.1),
    );
    for (const u of sorted) this.drawUnit(u);
  }

  private drawUnit(unit: IUnit) {
    const { x, y } = tileToScreen(unit.position.x, unit.position.y);
    const isSelected = this.selectedIds.has(unit.id);

    if (unit.race === RaceType.WOLVES) {
      this.drawWolvesSprite(unit, x, y, isSelected);
      this.drawUnitBars(unit, x, y, BTL_TW, BTL_TH);
      return;
    }

    if (unit.spriteKey) {
      this.drawCompanionSprite(unit, x, y, isSelected);
      this.drawUnitBars(unit, x, y, BTL_TW, BTL_TH);
      return;
    }

    // ── Placeholder body ──
    const col = unit.faction === Faction.PLAYER
      ? RACE_COLOR[unit.race].player
      : RACE_COLOR[unit.race].enemy;

    // Draw units at 2× tile size — matches Thesis renderer where unit size = zoom*2 (2 tiles wide).
    // At COMBAT_RANGE=2 tiles (40px), unit bodies (40px) exactly touch. Looks like real contact.
    const W = BTL_TW * 2, H = BTL_TH * 2;

    // Hit flash: override color to white
    const drawCol = (unit.hitFlash && unit.hitFlash > 0) ? 0xffffff : col;

    // State color modifier
    let outlineCol: number | null = null;
    let outlineAlpha = 0.9;
    if (unit.state === BehaviorState.FLEE) { outlineCol = 0xff8800; }
    else if (unit.state === BehaviorState.REST) { outlineCol = 0x44ff88; }
    else if (unit.state === BehaviorState.ATTACK) { outlineCol = 0xff3333; outlineAlpha = 0.5; }

    // Body
    this.unitGfx.fillStyle(drawCol, 1);
    this.unitGfx.fillRoundedRect(x - W / 2, y - H / 2, W, H, 2);

    // Commander gold ring
    if (unit.isCommander) {
      this.unitGfx.lineStyle(2.5, 0xffd700, 0.95);
      this.unitGfx.strokeRoundedRect(x - W / 2 - 3, y - H / 2 - 3, W + 6, H + 6, 4);
    }

    // State outline
    if (outlineCol !== null) {
      this.unitGfx.lineStyle(1.5, outlineCol, outlineAlpha);
      this.unitGfx.strokeRoundedRect(x - W / 2 - 1, y - H / 2 - 1, W + 2, H + 2, 2);
    }

    // Selection highlight
    if (isSelected) {
      this.selectGfx.lineStyle(2, 0xffffff, 0.95);
      this.selectGfx.strokeRoundedRect(x - W / 2 - 2, y - H / 2 - 2, W + 4, H + 4, 3);
    }

    this.drawUnitBars(unit, x, y, W, H);
  }

  private drawUnitBars(unit: IUnit, x: number, y: number, W: number, H: number) {
    const barW  = W;
    const hpY   = y - H / 2 - 4;
    const courY = hpY - 3;

    // HP bar
    const hpFrac = Math.max(0, unit.hp / unit.maxHp);
    this.unitGfx.fillStyle(0x111111, 0.7);
    this.unitGfx.fillRect(x - barW / 2, hpY, barW, 2);
    const hpCol = hpFrac > 0.5 ? 0x44dd44 : hpFrac > 0.25 ? 0xdddd33 : 0xdd3333;
    this.unitGfx.fillStyle(hpCol, 1);
    this.unitGfx.fillRect(x - barW / 2, hpY, Math.round(barW * hpFrac), 2);

    // Courage bar
    const courFrac = unit.courage / 100;
    this.unitGfx.fillStyle(0x111111, 0.5);
    this.unitGfx.fillRect(x - barW / 2, courY, barW, 1);
    const cCol = courFrac > 0.5 ? 0x4488ff : courFrac > 0.25 ? 0xffaa22 : 0xff4444;
    this.unitGfx.fillStyle(cCol, 0.8);
    this.unitGfx.fillRect(x - barW / 2, courY, Math.round(barW * courFrac), 1);
  }

  private drawWolvesSprite(unit: IUnit, sx: number, sy: number, isSelected: boolean) {
    let spr = this.wolvesSprites.get(unit.id);
    if (!spr) {
      spr = this.add.sprite(sx, sy, 'wolves').setScale((BTL_TW * 2) / 32);
      if (unit.faction === Faction.ENEMY) spr.setTint(0xff8888);
      this.wolvesSprites.set(unit.id, spr);
      spr.play('wolves_idle');
      // HUD camera must not render world sprites
      if (this.hudCamera) this.hudCamera.ignore(spr);
    }
    spr.setPosition(sx, sy);
    spr.setDepth(2 + unit.position.y * 0.001);

    if (unit.hitFlash && unit.hitFlash > 0) spr.setTint(0xffffff);
    else if (unit.faction === Faction.ENEMY) spr.setTint(0xff8888);
    else spr.clearTint();

    const targetAnim = unit.state === BehaviorState.ATTACK
      ? 'wolves_attack'
      : (unit.path.length > 0 || unit.state === BehaviorState.FLEE)
        ? 'wolves_walk'
        : 'wolves_idle';
    if (spr.anims.currentAnim?.key !== targetAnim) spr.play(targetAnim);

    // Flip sprite to face direction of movement or nearest enemy when idle
    if (unit.path.length > 0) {
      const next = unit.path[0];
      spr.setFlipX(next.x < unit.position.x);
    } else if (unit.target) {
      const st = this.engine.getState();
      const targetPos = unit.target === '__hero__'
        ? st.hero.position
        : st.units.find(u => u.id === unit.target)?.position;
      if (targetPos) spr.setFlipX(targetPos.x < unit.position.x);
    }

    if (isSelected) {
      this.selectGfx.lineStyle(2, 0xffffff, 0.9);
      this.selectGfx.strokeCircle(sx, sy, BTL_TW * 1.1);
    }
  }

  private drawCompanionSprite(unit: IUnit, sx: number, sy: number, isSelected: boolean) {
    const key  = unit.spriteKey!;
    const COLS = BattleScene.LPC_COLS;

    let spr = this.companionSprites.get(unit.id);
    if (!spr) {
      // Create all walk + attack animations on first use of this key
      if (!this.anims.exists(`${key}_walk_s`)) {
        // Walk — 4 directions (rows 8-11, 9 frames)
        for (const [dir, row] of BattleScene.LPC_WALK_DIRS) {
          this.anims.create({
            key: `${key}_walk_${dir}`,
            frames: this.anims.generateFrameNumbers(key, {
              start: row * COLS, end: row * COLS + BattleScene.LPC_WALK_FRAMES - 1,
            }),
            frameRate: 8, repeat: -1,
          });
        }
        // Attack (thrust) — 4 directions (rows 4-7, 8 frames)
        for (const [dir, row] of BattleScene.LPC_ATTACK_DIRS) {
          this.anims.create({
            key: `${key}_attack_${dir}`,
            frames: this.anims.generateFrameNumbers(key, {
              start: row * COLS, end: row * COLS + BattleScene.LPC_ATTACK_FRAMES - 1,
            }),
            frameRate: 12, repeat: -1,
          });
        }
        // Idle — directional (first frame of each walk row)
        for (const [dir, row] of BattleScene.LPC_WALK_DIRS) {
          this.anims.create({
            key: `${key}_idle_${dir}`,
            frames: this.anims.generateFrameNumbers(key, { start: row * COLS, end: row * COLS }),
            frameRate: 1, repeat: -1,
          });
        }
      }
      spr = this.add.sprite(sx, sy, key).setScale((BTL_TW * 2) / 64);
      if (unit.faction === Faction.ENEMY) spr.setTint(0xff8888);
      this.companionSprites.set(unit.id, spr);
      this.companionFacing.set(unit.id, 's');
      spr.play(`${key}_idle_s`);
      if (this.hudCamera) this.hudCamera.ignore(spr);
    }

    spr.setPosition(sx, sy);
    spr.setDepth(2 + unit.position.y * 0.001);

    if (unit.hitFlash && unit.hitFlash > 0) spr.setTint(0xffffff);
    else if (unit.faction === Faction.ENEMY) spr.setTint(0xff8888);
    else spr.clearTint();

    // ── Direction + animation state ──
    let facing = this.companionFacing.get(unit.id) ?? 's';
    let animKey: string;

    if (unit.state === BehaviorState.ATTACK && unit.target) {
      // Face toward attack target
      const st = this.engine.getState();
      const targetPos = unit.target === '__hero__'
        ? st.hero.position
        : st.units.find(u => u.id === unit.target)?.position;
      if (targetPos) {
        const dx = targetPos.x - unit.position.x;
        const dy = targetPos.y - unit.position.y;
        if (Math.abs(dx) > Math.abs(dy) * 0.5) facing = dx > 0 ? 'e' : 'w';
        else facing = dy > 0 ? 's' : 'n';
        this.companionFacing.set(unit.id, facing);
      }
      animKey = `${key}_attack_${facing}`;
    } else if (unit.path.length > 0 || unit.state === BehaviorState.FLEE) {
      // Face movement direction
      if (unit.path.length > 0) {
        const next = unit.path[0];
        const dx = next.x - unit.position.x;
        const dy = next.y - unit.position.y;
        if (Math.abs(dx) > Math.abs(dy) * 0.5) facing = dx > 0 ? 'e' : 'w';
        else facing = dy > 0 ? 's' : 'n';
        this.companionFacing.set(unit.id, facing);
      }
      animKey = `${key}_walk_${facing}`;
    } else {
      // Idle: face toward target/enemy if one is tracked, else keep last facing
      if (unit.target) {
        const st = this.engine.getState();
        const targetPos = unit.target === '__hero__'
          ? st.hero.position
          : st.units.find(u => u.id === unit.target)?.position;
        if (targetPos) {
          const dx = targetPos.x - unit.position.x;
          const dy = targetPos.y - unit.position.y;
          if (Math.abs(dx) > Math.abs(dy) * 0.5) facing = dx > 0 ? 'e' : 'w';
          else facing = dy > 0 ? 's' : 'n';
          this.companionFacing.set(unit.id, facing);
        }
      }
      animKey = `${key}_idle_${facing}`;
    }

    if (spr.anims.currentAnim?.key !== animKey) spr.play(animKey);

    if (isSelected) {
      this.selectGfx.lineStyle(2, 0xffffff, 0.9);
      this.selectGfx.strokeCircle(sx, sy, BTL_TW * 1.1);
    }
  }

  // ─── Hero ─────────────────────────────────────────────────────────────────

  private renderHero(state: IBattleState) {
    this.heroGfx.clear();
    const h = state.hero;
    const { x, y } = tileToScreen(h.position.x, h.position.y);

    // Charisma radius: faint normally, bright when flag mode is active or hero was just tapped
    if (this.flagMode) {
      // Flag active: purple pulsing ring showing current follow zone
      this.heroGfx.lineStyle(2.5, 0xaa55ff, 0.7);
      this.heroGfx.strokeCircle(x, y, h.charismaRadius * BTL_TW);
      this.heroGfx.lineStyle(1, 0xaa55ff, 0.2);
      this.heroGfx.strokeCircle(x, y, h.charismaRadius * BTL_TW + 4);
    } else if (this.heroTapFlash > 0) {
      // Tap flash: gold ring fades out
      const alpha = (this.heroTapFlash / 1.5) * 0.65;
      this.heroGfx.lineStyle(2, 0xffd700, alpha);
      this.heroGfx.strokeCircle(x, y, h.charismaRadius * BTL_TW);
    } else if (h.courageBonus > 0) {
      // Default: very faint aura when hero has courage bonus
      this.heroGfx.lineStyle(1.5, 0xffd700, 0.13);
      this.heroGfx.strokeCircle(x, y, h.charismaRadius * BTL_TW);
    }

    if (this.heroLayers.length > 0) {
      // ── Determine hero state: attack > walk > idle ──
      let heroAnim: 'attack' | 'walk' | 'idle' = 'idle';

      // Attack: enemy within 2 tiles and hero is stationary
      const HERO_ATTACK_RANGE2 = 4; // 2 tiles²
      if (h.path.length === 0) {
        for (const u of state.units) {
          if (u.faction === Faction.PLAYER || u.hp <= 0) continue;
          const ex = u.position.x - h.position.x;
          const ey = u.position.y - h.position.y;
          if (ex * ex + ey * ey <= HERO_ATTACK_RANGE2) {
            heroAnim = 'attack';
            // Face toward the nearest enemy
            if (Math.abs(ex) > Math.abs(ey) * 0.5) this.heroFacing = ex > 0 ? 'e' : 'w';
            else this.heroFacing = ey > 0 ? 's' : 'n';
            break;
          }
        }
      }

      // Walk: hero is moving
      if (heroAnim === 'idle' && h.path.length > 0) {
        heroAnim = 'walk';
        const next = h.path[0];
        const dx = next.x - h.position.x;
        const dy = next.y - h.position.y;
        if (Math.abs(dx) > Math.abs(dy) * 0.5) this.heroFacing = dx > 0 ? 'e' : 'w';
        else this.heroFacing = dy > 0 ? 's' : 'n';
      }

      const depth = 2.8 + h.position.y * 0.0001;
      for (const spr of this.heroLayers) {
        spr.setPosition(x, y);
        spr.setDepth(depth);
        const key = spr.texture.key;
        const targetAnim =
          heroAnim === 'attack' ? `hero_${key}_attack_${this.heroFacing}` :
          heroAnim === 'walk'   ? `hero_${key}_walk_${this.heroFacing}`   :
                                  `hero_${key}_idle`;
        if (spr.anims.currentAnim?.key !== targetAnim) spr.play(targetAnim);
      }
    } else {
      // Fallback gold diamond
      const size = 14;
      this.heroGfx.fillStyle(0xffd700, 1);
      this.heroGfx.fillPoints([
        { x: x,        y: y - size     },
        { x: x + size, y: y            },
        { x: x,        y: y + size * 0.6 },
        { x: x - size, y: y            },
      ], true, true);
      this.heroGfx.lineStyle(2, 0xffa500, 1);
      this.heroGfx.strokePoints([
        { x: x,        y: y - size     },
        { x: x + size, y: y            },
        { x: x,        y: y + size * 0.6 },
        { x: x - size, y: y            },
      ], true);
    }

    // HP bar (wider)
    const bw = 32, bh = 4;
    const hpFrac = Math.max(0, h.hp / h.maxHp);
    this.heroGfx.fillStyle(0x111111, 0.9);
    this.heroGfx.fillRect(x - bw / 2 - 1, y - 24, bw + 2, bh + 2);
    const hc = hpFrac > 0.5 ? 0x44ff44 : hpFrac > 0.25 ? 0xffff44 : 0xff4444;
    this.heroGfx.fillStyle(hc, 1);
    this.heroGfx.fillRect(x - bw / 2, y - 23, Math.round(bw * hpFrac), bh);

    // Target marker
    if (h.targetTile) {
      const { x: mx, y: my } = tileToScreen(h.targetTile.x + 0.5, h.targetTile.y + 0.5);
      this.heroGfx.lineStyle(2, 0xffd700, 0.8);
      this.heroGfx.strokeCircle(mx, my, 7);
      this.heroGfx.lineStyle(1, 0xffd700, 0.35);
      this.heroGfx.strokeCircle(mx, my, 13);
    }
  }

  // ─── HUD ──────────────────────────────────────────────────────────────────

  // Registers an object so it renders only on the HUD camera (fixed, zoom=1).
  // During create() hudCamera is not yet set → push to hudObjs for the batch call.
  // After create() (e.g. dynamic rebuilds) → ignore on main camera immediately.
  private hud<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    if (this.hudCamera) this.cameras.main.ignore(obj);
    else this.hudObjs.push(obj);
    return obj;
  }

  private buildHUD(width: number, height: number) {
    const HUD_H = 36;
    const ts = { fontFamily: 'monospace', fontSize: '13px', color: '#ffffff', stroke: '#000', strokeThickness: 2 };

    this.hudBg = this.add.graphics().setDepth(10);
    this.hudBg.fillStyle(0x000000, 0.55);
    this.hudBg.fillRect(0, 0, width, HUD_H);
    this.hudBg.fillRect(0, height - HUD_H, width, HUD_H);
    this.hudObjs.push(this.hudBg);

    this.txtLeft   = this.add.text(10,          HUD_H / 2, '', ts).setOrigin(0,   0.5).setDepth(11);
    this.txtCenter = this.add.text(width / 2,   HUD_H / 2, '', ts).setOrigin(0.5, 0.5).setDepth(11);
    this.txtRight  = this.add.text(width - 10,  HUD_H / 2, '', ts).setOrigin(1,   0.5).setDepth(11);
    this.hudObjs.push(this.txtLeft, this.txtCenter, this.txtRight);

    // Flag button — activates follow-hero mode for IDLE units in charisma radius
    this.flagBtn = this.add.text(width / 2 + 90, HUD_H / 2, t('btn_flag'), {
      ...ts, backgroundColor: '#1a1a44', padding: { x: 6, y: 2 },
    }).setOrigin(0, 0.5).setDepth(11).setInteractive({ useHandCursor: true });
    this.hudObjs.push(this.flagBtn);
    this.flagBtn.on('pointerdown', () => this.activateFlagMode());

    this.txtSpeed = this.add.text(width - 10, height - HUD_H / 2, '', {
      ...ts, backgroundColor: '#1a1a44', padding: { x: 6, y: 2 },
    }).setOrigin(1, 0.5).setDepth(11).setInteractive({ useHandCursor: true });
    this.hudObjs.push(this.txtSpeed);

    this.txtZoom = this.add.text(10, height - HUD_H / 2, '', ts)
      .setOrigin(0, 0.5).setDepth(11);
    this.hudObjs.push(this.txtZoom);

    this.txtResult = this.add.text(width / 2, height / 2, '', {
      fontFamily: 'monospace', fontSize: '32px', color: '#ffd700',
      stroke: '#000000', strokeThickness: 5, align: 'center',
    }).setOrigin(0.5).setDepth(20).setVisible(false);
    this.hudObjs.push(this.txtResult);

    // Speed button
    this.txtSpeed.on('pointerdown', () => {
      if (this.paused) { this.paused = false; return; }
      this.speedIdx  = (this.speedIdx + 1) % this.speedSteps.length;
      this.speedMult = this.speedSteps[this.speedIdx];
    });

    this.txtResult.setInteractive({ useHandCursor: true });
    this.txtResult.on('pointerdown', () => {
      const state = this.engine.getState();
      if (state.phase !== 'RESULT') return;
      if (this.setup.returnScene) {
        const won        = state.result === 'WIN';
        const fameGained = won ? 30 + Math.floor(state.initialEnemyCount * 1.5) : 0;
        const xpGained   = won ? state.initialEnemyCount : 0;
        this.scene.start(this.setup.returnScene, {
          campDefeated:        won ? this.setup.campId : undefined,
          lordCityDefeated:    won ? this.setup.lordCityId : undefined,
          loot:                won ? 200 + Math.floor(Math.random() * 300) : 0,
          fameGained, xpGained,
          companionsScattered: !won,
        });
      } else {
        // Standalone restart
        for (const [, spr] of this.wolvesSprites) spr.destroy();
        this.wolvesSprites.clear();
        if (this.terrainRT) { this.terrainRT.destroy(); this.terrainRT = null; }
        this.selectedIds.clear();
        const fresh = createBattleState(this.setup);
        this.engine = new BattleEngine(fresh, this.setup.enemyAI, this.setup.lordCityId);
        this.drawTerrain(fresh);
        this.txtResult.setVisible(false);
        this.paused = false;
      }
    });
  }

  private updateHUD(state: IBattleState) {
    const h   = state.hero;
    const en  = state.units.filter(u => u.faction === Faction.ENEMY).length;
    const pl  = state.units.filter(u => u.faction === Faction.PLAYER).length;
    const z   = this.cameras.main.zoom;
    const sel = this.selectedIds.size;

    const hpCol = h.hp / h.maxHp > 0.5 ? '#88ff88' : h.hp / h.maxHp > 0.25 ? '#ffff88' : '#ff6666';
    this.txtLeft.setText(t('battle_hero', { hp: h.hp, maxHp: h.maxHp })).setColor(hpCol);
    this.txtCenter.setText(`${Math.floor(state.elapsedTime)}s`);
    this.txtRight.setText(
      sel > 0
        ? `${t('battle_ally', { n: pl })}  ${t('battle_enemy', { n: en })}   ${t('battle_selected', { n: sel })}`
        : `${t('battle_ally', { n: pl })}  ${t('battle_enemy', { n: en })}`,
    );
    this.txtZoom.setText(t('battle_zoom', { z: z.toFixed(2) }));

    const speedLabel = this.paused
      ? '|| PAUSE  [SPACE]'
      : `► x${this.speedSteps[this.speedIdx]}  [SPACE]`;
    this.txtSpeed.setText(speedLabel);

    if (state.phase === 'RESULT' && !this.txtResult.visible) {
      const won = state.result === 'WIN';
      this.txtResult
        .setText(won ? t('battle_win') : t('battle_lose'))
        .setColor(won ? '#ffd700' : '#ff4444')
        .setVisible(true);
    }
  }

  // ─── Top HUD row 2 (selection + inline formation) ────────────────────────
  // Row 1 (y=0–36):  stats  — built by buildHUD()
  // Row 2 (y=36–68): dynamic selection row — rebuilt on state change

  private buildTopHUD(width: number, state: IBattleState) {
    const SEL_Y = 36;
    const ROW_H = 32;

    // Row 2 background (persistent)
    const selBg = this.add.graphics().setDepth(10);
    selBg.fillStyle(0x000000, 0.48);
    selBg.fillRect(0, SEL_Y, width, ROW_H);
    this.hudObjs.push(selBg);

    // Initial population of dynamic row
    this.rebuildSelectionRow(state);
  }

  // Rebuilds the dynamic button row. Called on selection change or unit deaths.
  private rebuildSelectionRow(state: IBattleState) {
    // Destroy previous row objects
    for (const obj of this.selRowObjs) obj.destroy();
    this.selRowObjs = [];

    const SEL_Y = 36;
    const ROW_H = 32;
    const BS    = { fontFamily: 'monospace', fontSize: '11px', color: '#aaaacc', backgroundColor: '#08081a', padding: { x: 6, y: 4 } };
    const yMid  = SEL_Y + ROW_H / 2;
    let bx      = 6;

    const addBtn = (label: string, color: string, bg: string, onClick: () => void): Phaser.GameObjects.Text => {
      const btn = this.hud(
        this.add.text(bx, yMid, label, { ...BS, color, backgroundColor: bg })
          .setOrigin(0, 0.5).setDepth(11)
          .setInteractive({ useHandCursor: true }),
      );
      btn.on('pointerdown', onClick);
      this.selRowObjs.push(btn);
      bx += (btn as Phaser.GameObjects.Text).width + 5;
      return btn as Phaser.GameObjects.Text;
    };

    if (this.selectedIds.size > 0) {
      // ── SELECTED STATE: [Name ✕]  [Form1] [Form2] [Form3] [Form4] ──
      const sq    = this.setup.squads?.find(s => s.id === this.selectedSquadId);
      const label = sq ? sq.name : 'Seçim';

      addBtn(`${label}  ✕`, '#ffffff', '#2a1a1a', () => this.clearSelection());

      const formTypes: FormationType[] = ['line', 'shield_wall', 'square', 'skirmish'];
      const activeForm = sq?.formation ?? this.adHocFormation;

      for (const ft of formTypes) {
        const fCol   = '#' + FORMATION_COLORS[ft].toString(16).padStart(6, '0');
        const active = activeForm === ft;
        addBtn(
          `[${FORMATION_LABELS[ft]}]`,
          active ? fCol : '#334455',
          active ? '#181828' : '#08081a',
          () => {
            if (this.selectedSquadId) {
              this.engine.setSquadFormation(this.selectedSquadId, ft);
              const sq2 = this.setup.squads?.find(s => s.id === this.selectedSquadId);
              if (sq2) sq2.formation = ft;
            }
            this.adHocFormation = ft;
            this.rebuildSelectionRow(this.engine.getState());
          },
        );
      }
    } else {
      // ── IDLE STATE: squad/group selection buttons ──
      const squads = this.setup.squads ?? [];
      const curState = state;

      addBtn(t('btn_all'), '#ccccff', '#08081a', () => {
        this.selectedSquadId = null;
        this.selectedIds = new Set(
          this.engine.getState().units.filter(u => u.faction === Faction.PLAYER).map(u => u.id),
        );
        this.rebuildSelectionRow(this.engine.getState());
      });

      const hasCompanions = curState.units.some(u => u.faction === Faction.PLAYER && u.spriteKey);
      if (hasCompanions) {
        addBtn(t('btn_companions'), '#ffcc88', '#08081a', () => {
          this.selectedSquadId = null;
          this.selectedIds = new Set(
            this.engine.getState().units
              .filter(u => u.faction === Faction.PLAYER && u.spriteKey)
              .map(u => u.id),
          );
          this.rebuildSelectionRow(this.engine.getState());
        });
      }

      addBtn(t('btn_no_squad'), '#99bbaa', '#08081a', () => {
        this.selectedSquadId = null;
        const assigned = new Set(
          (this.setup.squads ?? []).flatMap(sq => this.engine.getSquadUnits(sq.id).map(u => u.id)),
        );
        this.selectedIds = new Set(
          this.engine.getState().units
            .filter(u => u.faction === Faction.PLAYER && !assigned.has(u.id))
            .map(u => u.id),
        );
        this.rebuildSelectionRow(this.engine.getState());
      });

      for (const sq of squads) {
        const hexCol = '#' + sq.color.toString(16).padStart(6, '0');
        const alive  = this.engine.getSquadUnits(sq.id).length;
        const total  = sq.units.reduce((s, u) => s + u.count, 0);
        addBtn(`[${sq.name} ${alive}/${total}]`, hexCol, '#08081a', () => {
          this.selectedSquadId = this.selectedSquadId === sq.id ? null : sq.id;
          this.selectedIds = new Set(
            this.selectedSquadId
              ? this.engine.getSquadUnits(this.selectedSquadId).map(u => u.id)
              : [],
          );
          this.rebuildSelectionRow(this.engine.getState());
        });
      }
    }
  }

  // Refreshed every frame — only triggers a full rebuild when unit count changes.
  private refreshTopHUD(state: IBattleState) {
    const playerAlive = state.units.filter(u => u.faction === Faction.PLAYER).length;
    if (playerAlive !== this.lastPlayerAlive) {
      this.lastPlayerAlive = playerAlive;
      // Remove dead units from selection set
      const aliveIds = new Set(state.units.map(u => u.id));
      for (const id of this.selectedIds) {
        if (!aliveIds.has(id)) this.selectedIds.delete(id);
      }
      // If selected squad is now empty, fall back to idle state
      if (this.selectedSquadId && !this.engine.getSquadUnits(this.selectedSquadId).length) {
        this.selectedSquadId = null;
        this.selectedIds.clear();
      }
      this.rebuildSelectionRow(state);
    }
  }

  // ─── Ghost preview ────────────────────────────────────────────────────────

  private renderGhost() {
    this.ghostGfx.clear();
    if (!this.isDragFormation || !this.dragFmStart || !this.dragFmCurrent || this.selectedIds.size === 0) return;

    const s = this.dragFmStart;
    const e = this.dragFmCurrent;

    // Draw drag line
    this.ghostGfx.lineStyle(2, 0xffffff, 0.5);
    const ss = tileToScreen(s.x, s.y);
    const es = tileToScreen(e.x, e.y);
    this.ghostGfx.lineBetween(ss.x, ss.y, es.x, es.y);

    // Arrow head
    const dx = e.x - s.x, dy = e.y - s.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 0.01;
    const fdx = dx / len, fdy = dy / len;
    const ax = es.x, ay = es.y;
    const aLen = 12;
    this.ghostGfx.fillStyle(0xffffff, 0.5);
    this.ghostGfx.fillTriangle(
      ax,                            ay,
      ax - fdx * aLen - fdy * aLen,  ay - fdy * aLen + fdx * aLen,
      ax - fdx * aLen + fdy * aLen,  ay - fdy * aLen - fdx * aLen,
    );

    // Ghost unit positions
    const count = this.selectedIds.size;
    if (!count) return;
    const sq        = this.setup.squads?.find(sq => sq.id === this.selectedSquadId);
    const formation = sq?.formation ?? this.adHocFormation;
    const center    = { x: s.x, y: s.y };
    const facing    = { x: fdx || 1, y: fdy };
    const positions = calcFormationPositions(center, facing, count, formation);
    const col       = sq?.color ?? 0xaaccff;

    for (const pos of positions) {
      const ps = tileToScreen(pos.x, pos.y);
      const sx = ps.x, sy = ps.y;
      this.ghostGfx.fillStyle(col, 0.35);
      this.ghostGfx.fillCircle(sx, sy, 5);
      this.ghostGfx.lineStyle(1, col, 0.6);
      this.ghostGfx.strokeCircle(sx, sy, 5);
    }
  }

  // ─── Input ────────────────────────────────────────────────────────────────

  // Returns world coordinates from the main (zoomable) camera — NOT the HUD camera.
  // ptr.worldX uses whichever camera Phaser picks as active (usually top-most = hudCamera),
  // so we always compute from cameras.main manually.
  private mainWorld(ptr: Phaser.Input.Pointer): { x: number; y: number } {
    return this.cameras.main.getWorldPoint(ptr.x, ptr.y);
  }

  private setupInput(_worldW: number, _worldH: number) {
    document.addEventListener('contextmenu', e => e.preventDefault());

    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      // Pinch zoom (two-finger)
      if (this.input.pointer2.isDown) {
        this.isPinching    = true;
        this.isDragging    = false;
        this.isDragFormation = false;
        this.pinchDist0 = Phaser.Math.Distance.Between(
          this.input.pointer1.x, this.input.pointer1.y,
          this.input.pointer2.x, this.input.pointer2.y,
        );
        this.pinchZoom0 = this.cameras.main.zoom;
        return;
      }

      // Units selected + press below HUD → start formation drag
      // (works with squad selection OR [TÜM]/[BİRLİKSİZ] selection)
      if (this.selectedIds.size > 0 && ptr.y > this.TOP_HUD_H) {
        const w = this.mainWorld(ptr);
        const t = screenToTile(w.x, w.y);
        this.isDragFormation = true;
        this.dragFmStart   = { x: t.x, y: t.y };
        this.dragFmCurrent = { x: t.x, y: t.y };
        this.isDragging    = false;
        this.dragMoved     = false;
        return;
      }

      // Otherwise: camera pan (left OR right button)
      this.isDragging      = true;
      this.isDragFormation = false;
      this.dragMoved       = false;
      this.dragSX = ptr.x; this.dragSY = ptr.y;
      this.camSX  = this.cameras.main.scrollX;
      this.camSY  = this.cameras.main.scrollY;
    });

    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      // Pinch zoom
      if (this.isPinching && this.input.pointer1.isDown && this.input.pointer2.isDown) {
        const d = Phaser.Math.Distance.Between(
          this.input.pointer1.x, this.input.pointer1.y,
          this.input.pointer2.x, this.input.pointer2.y,
        );
        this.cameras.main.setZoom(
          Math.max(this.ZOOM_MIN, Math.min(this.ZOOM_MAX, this.pinchZoom0 * (d / this.pinchDist0))),
        );
        return;
      }

      // Formation drag: update current tile from main-camera world coords
      if (this.isDragFormation && ptr.isDown) {
        const w = this.mainWorld(ptr);
        const t = screenToTile(w.x, w.y);
        this.dragFmCurrent = { x: t.x, y: t.y };
        const ds = this.dragFmStart!;
        const dx = t.x - ds.x, dy = t.y - ds.y;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) this.dragMoved = true;
        return;
      }

      // Camera pan
      if (!this.isDragging) return;
      const dx = ptr.x - this.dragSX, dy = ptr.y - this.dragSY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) this.dragMoved = true;
      this.cameras.main.setScroll(this.camSX - dx, this.camSY - dy);
    });

    this.input.on('pointerup', (ptr: Phaser.Input.Pointer) => {
      this.isPinching = false;

      // Formation drag release
      if (this.isDragFormation) {
        this.isDragFormation = false;
        if (this.dragMoved && this.selectedIds.size > 0 && this.dragFmStart && this.dragFmCurrent) {
          this.applyFormationDrag();
        } else if (!this.dragMoved) {
          // Tap without drag: deselect
          this.selectedSquadId = null;
          this.selectedIds.clear();
        }
        this.dragFmStart   = null;
        this.dragFmCurrent = null;
        return;
      }

      // Tap (no drag): hero move — works for both left and right click / mobile tap
      if (!this.dragMoved) {
        const w = this.mainWorld(ptr);
        if (this.engine.getState().phase === 'BATTLE') {
          this.handleHeroMove(w.x, w.y);
        }
      }
      this.isDragging = false;
    });

    // Keyboard
    this.input.keyboard!.on('keydown-SPACE',  () => { this.paused = !this.paused; });
    this.input.keyboard!.on('keydown-F',       () => this.zoomToFit());
    this.input.keyboard!.on('keydown-ESCAPE',  () => { this.selectedIds.clear(); });
    this.input.keyboard!.on('keydown-PLUS',            () => this.adjustZoom(0.12));
    this.input.keyboard!.on('keydown-MINUS',           () => this.adjustZoom(-0.12));
    this.input.keyboard!.on('keydown-NUMPAD_ADD',       () => this.adjustZoom(0.12));
    this.input.keyboard!.on('keydown-NUMPAD_SUBTRACT',  () => this.adjustZoom(-0.12));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: unknown, dy: number) =>
      this.adjustZoom(dy > 0 ? -0.1 : 0.1),
    );
  }

  // ─── Tap/click logic ──────────────────────────────────────────────────────
  // Single tap (mobile or desktop left-click) moves the hero.
  // Unit/squad control is done exclusively via the HUD buttons + drag-to-position.

  private handleTap(worldX: number, worldY: number, _wasTouch: boolean) {
    if (this.engine.getState().phase !== 'BATTLE') return;
    this.handleHeroMove(worldX, worldY);
  }

  private handleHeroMove(worldX: number, worldY: number) {
    if (this.engine.getState().phase !== 'BATTLE') return;
    const t = screenToTile(worldX, worldY);
    const h = this.engine.getState().hero;
    // Tap within 3 tiles of hero → flash charisma radius
    const dx = t.x - h.position.x;
    const dy = t.y - h.position.y;
    if (dx * dx + dy * dy <= 9) this.heroTapFlash = 1.5;
    this.engine.setHeroTarget({ x: Math.floor(t.x), y: Math.floor(t.y) });
  }

  // ─── Formation drag apply ─────────────────────────────────────────────────

  private applyFormationDrag() {
    if (!this.dragFmStart || !this.dragFmCurrent || this.selectedIds.size === 0) return;

    const s   = this.dragFmStart;
    const e   = this.dragFmCurrent;
    const dx  = e.x - s.x;
    const dy  = e.y - s.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 0.01;

    const facing = { x: dx / len, y: dy / len };
    const center = { x: s.x, y: s.y };

    // Formation type: use squad's if one is selected, else adHocFormation
    const sq        = this.setup.squads?.find(sq => sq.id === this.selectedSquadId);
    const formation = sq?.formation ?? this.adHocFormation;

    const count     = this.selectedIds.size;
    const positions = calcFormationPositions(center, facing, count, formation);
    const snapped   = positions.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));

    if (this.selectedSquadId) {
      // Named squad → use engine's squad method
      this.engine.setSquadPositions(this.selectedSquadId, snapped);
    } else {
      // Ad-hoc selection ([TÜM] / [BİRLİKSİZ]) → issue per-unit commands
      const ids = [...this.selectedIds];
      ids.forEach((id, i) => {
        const pos = snapped[i] ?? snapped[snapped.length - 1];
        this.engine.setUnitCommands([id], pos);
      });
    }

    // Auto-deselect after orders are issued — row returns to squad list
    this.clearSelection();
  }

  private clearSelection() {
    this.selectedSquadId = null;
    this.selectedIds.clear();
    this.rebuildSelectionRow(this.engine.getState());
  }

  private activateFlagMode() {
    this.flagMode = !this.flagMode;
    this.engine.setFlagMode(this.flagMode);
    this.flagBtn.setBackgroundColor(this.flagMode ? '#4a2a88' : '#1a1a44');
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private adjustZoom(delta: number) {
    const z = this.cameras.main.zoom;
    this.cameras.main.setZoom(Math.max(this.ZOOM_MIN, Math.min(this.ZOOM_MAX, z + delta)));
  }

  private zoomToFit() {
    const { width, height } = this.scale;
    const { gridW, gridH } = this.engine.getState();
    const wW = gridW * BTL_TW;
    const wH = gridH * BTL_TH;
    const fit = Math.min(width / (wW * 1.10), height / (wH * 1.14));
    this.cameras.main.setZoom(Math.max(this.ZOOM_MIN, Math.min(this.ZOOM_MAX, fit)));
    this.cameras.main.centerOn(wW / 2, wH / 2);
  }
}

// ─── Test setup ──────────────────────────────────────────────────────────────

export function buildTestBattleSetup(): BattleSetup {
  return {
    gridW: 155, gridH: 87,
    playerUnits: [
      { race: RaceType.WOLVES,   level: 1, count: 15 },
      { race: RaceType.RAVENS,   level: 1, count: 20 },
      { race: RaceType.LEGATES,  level: 1, count: 12 },
      { race: RaceType.BLADES,   level: 1, count: 10 },
      { race: RaceType.PHARAOHS, level: 1, count: 8  },
    ],
    enemyUnits: [
      { race: RaceType.RAVENS,   level: 1, count: 35 },
      { race: RaceType.BLADES,   level: 1, count: 15 },
      { race: RaceType.WOLVES,   level: 1, count: 10 },
    ],
    hero: {
      hp: 200, maxHp: 200, damage: 25, speed: 7,
      sight: 10, charismaRadius: 5, courageBonus: 0,
    },
    companionIds: ['ihanetci', 'serel', 'aldric', 'mira'],
  };
}
