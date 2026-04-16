import Phaser from 'phaser';
import {
  GameState, COMPANIONS, CompanionData, RECRUIT_COST, RaceType,
} from '../types/types';
import { OWCity, getWorld } from './OverworldScene';
import type { DlgSceneData } from './DialogueScene';
import { t } from '../i18n';

const DIALOGUE_BG = 0x07070f;
const HUD_H       = 32;

// ─── Image-based layout definitions ──────────────────────────────────────────
// All positions are normalized (0–1) relative to the background image.
interface NpcSlot { nx: number; ny: number }
interface TavernaLayout {
  key:        string;
  bartender:  NpcSlot; // hanci (save game)
  sahros:     NpcSlot; // drunk (flavor)
  companion:  NpcSlot; // companion armchair
  tables:     NpcSlot[]; // recruit / info NPCs
}

// Layout A — bar counter runs along the top
const LAYOUT_A: TavernaLayout = {
  key:       'taverna_1',
  bartender: { nx: 0.28, ny: 0.08 },
  sahros:    { nx: 0.60, ny: 0.10 },
  companion: { nx: 0.82, ny: 0.42 },
  tables: [
    { nx: 0.18, ny: 0.32 },
    { nx: 0.50, ny: 0.26 },
    { nx: 0.18, ny: 0.56 },
    { nx: 0.48, ny: 0.52 },
  ],
};

// Layout B — bar counter at the bottom with a hearth (ocak) at the right end
const LAYOUT_B: TavernaLayout = {
  key:       'taverna_2',
  bartender: { nx: 0.78, ny: 0.84 }, // near the hearth
  sahros:    { nx: 0.45, ny: 0.88 }, // slouched on the counter
  companion: { nx: 0.18, ny: 0.08 }, // red couch top-left
  tables: [
    { nx: 0.62, ny: 0.18 },
    { nx: 0.25, ny: 0.38 },
    { nx: 0.58, ny: 0.52 },
    { nx: 0.20, ny: 0.62 },
  ],
};

// Layout C — bar counter at the top, red couch bottom-right
const LAYOUT_C: TavernaLayout = {
  key:       'taverna_3',
  bartender: { nx: 0.25, ny: 0.07 }, // behind the counter left
  sahros:    { nx: 0.55, ny: 0.07 }, // slouched at counter right
  companion: { nx: 0.78, ny: 0.88 }, // red couch bottom-right
  tables: [
    { nx: 0.20, ny: 0.45 },
    { nx: 0.48, ny: 0.60 },
    { nx: 0.20, ny: 0.72 },
    { nx: 0.48, ny: 0.82 },
  ],
};

const LAYOUTS: TavernaLayout[] = [LAYOUT_A, LAYOUT_B, LAYOUT_C];

// ─── Internal NPC record ──────────────────────────────────────────────────────
interface TavernaNPC {
  id:     string;
  name:   string;
  sx:     number; // screen x
  sy:     number; // screen y
  color:  number;
  onTalk: () => void;
}

// ─── Scene ────────────────────────────────────────────────────────────────────
export class TavernaScene extends Phaser.Scene {
  private cityId!: string;
  private city!:   OWCity;
  private gs!:     GameState;

  // Image display bounds (computed in create)
  private imgOffsetX = 0;
  private imgOffsetY = 0;
  private imgDispW   = 0;
  private imgDispH   = 0;

  // Hero position in screen space
  private heroSX        = 0;
  private heroSY        = 0;
  private heroTargetSX  = 0;
  private heroTargetSY  = 0;
  private readonly HERO_SPEED = 380; // px / sec

  private heroGfx!:    Phaser.GameObjects.Graphics;
  private heroLayers:  Phaser.GameObjects.Sprite[] = [];
  private heroFacing   = 's';
  private heroMoving   = false;
  private npcs: TavernaNPC[] = [];
  private layoutKey    = 'taverna_1'; // background key passed to DialogueScene

  // Dialogue overlay
  private dlgContainer!: Phaser.GameObjects.Container;
  private dlgTitle!:     Phaser.GameObjects.Text;
  private dlgBody!:      Phaser.GameObjects.Text;
  private dlgBtns:       Phaser.GameObjects.Text[] = [];
  private dlgPortrait:   Phaser.GameObjects.Image | null = null;
  private dlgVisible = false;
  private vossStep   = 0;

  constructor() { super({ key: 'TavernaScene' }); }

  // ── init ────────────────────────────────────────────────────────────────────

  init(data: { cityId: string }) {
    this.cityId     = data.cityId;
    this.dlgVisible = false;
    this.vossStep   = 0;
    this.npcs       = [];
  }

  // ── create ──────────────────────────────────────────────────────────────────

  create() {
    const world = getWorld();
    if (!world) { this.scene.start('CityCenterScene', { cityId: this.cityId }); return; }
    const city = world.cities.find(c => c.id === this.cityId);
    if (!city) { this.scene.start('CityCenterScene', { cityId: this.cityId }); return; }
    this.city = city;
    this.gs   = world.gameState;

    const { width, height } = this.scale;

    // Layout assigned per city at game start (shuffled so each layout is used exactly twice)
    const cityIndex = parseInt(this.cityId.replace('city_', ''), 10) || 0;
    const layoutIdx = world.tavernaLayouts?.[cityIndex] ?? cityIndex % 3;
    const layout    = LAYOUTS[layoutIdx];
    this.layoutKey  = layout.key;

    // ── Compute image display rect (contain, below HUD) ───────────────────────
    const availH = height - HUD_H;
    const frame  = this.textures.getFrame(layout.key);
    const imgW   = frame.realWidth;
    const imgH   = frame.realHeight;
    const scale  = Math.min(width / imgW, availH / imgH);
    this.imgDispW   = imgW * scale;
    this.imgDispH   = imgH * scale;
    this.imgOffsetX = (width  - this.imgDispW)  / 2;
    this.imgOffsetY = HUD_H + (availH - this.imgDispH) / 2;

    // ── Background ────────────────────────────────────────────────────────────
    this.add.graphics().fillStyle(0x080808, 1).fillRect(0, 0, width, height);
    this.add.image(
      this.imgOffsetX + this.imgDispW / 2,
      this.imgOffsetY + this.imgDispH / 2,
      layout.key,
    ).setDisplaySize(this.imgDispW, this.imgDispH).setDepth(0);

    // ── Hero start: center of image ───────────────────────────────────────────
    this.heroSX       = this.imgOffsetX + this.imgDispW * 0.50;
    this.heroSY       = this.imgOffsetY + this.imgDispH * 0.68;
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

    // ── NPCs ──────────────────────────────────────────────────────────────────
    this.setupNPCs(layout);

    // ── HUD ───────────────────────────────────────────────────────────────────
    this.buildHUD();

    // ── Dialogue panel ────────────────────────────────────────────────────────
    this.buildDialoguePanel();

    // ── Input ─────────────────────────────────────────────────────────────────
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (this.dlgVisible) return;

      // NPC interaction
      const npc = this.npcs.find(n => Math.hypot(n.sx - ptr.x, n.sy - ptr.y) < 40);
      if (npc) { npc.onTalk(); return; }

      // Move hero (only within image bounds)
      if (
        ptr.x >= this.imgOffsetX && ptr.x <= this.imgOffsetX + this.imgDispW &&
        ptr.y >= this.imgOffsetY && ptr.y <= this.imgOffsetY + this.imgDispH
      ) {
        this.heroTargetSX = ptr.x;
        this.heroTargetSY = ptr.y;
      }
    });
  }

  // ── update ──────────────────────────────────────────────────────────────────

  update(_t: number, delta: number) {
    if (this.dlgVisible) return;

    const dt   = delta / 1000;
    const dx   = this.heroTargetSX - this.heroSX;
    const dy   = this.heroTargetSY - this.heroSY;
    const dist = Math.hypot(dx, dy);
    const step = this.HERO_SPEED * dt;

    if (dist > 2) {
      this.heroMoving = true;
      if (Math.abs(dx) >= Math.abs(dy)) this.heroFacing = dx > 0 ? 'e' : 'w';
      else                               this.heroFacing = dy > 0 ? 's' : 'n';
      if (dist <= step) {
        this.heroSX = this.heroTargetSX;
        this.heroSY = this.heroTargetSY;
      } else {
        this.heroSX += (dx / dist) * step;
        this.heroSY += (dy / dist) * step;
      }
    } else {
      this.heroMoving = false;
    }

    this.renderHero();
  }

  // ── NPC setup ─────────────────────────────────────────────────────────────────

  private slotToScreen(slot: NpcSlot) {
    return {
      x: this.imgOffsetX + slot.nx * this.imgDispW,
      y: this.imgOffsetY + slot.ny * this.imgDispH,
    };
  }

  private spawnNPC(
    id: string, name: string,
    sx: number, sy: number,
    color: number, onTalk: () => void,
  ) {
    this.npcs.push({ id, name, sx, sy, color, onTalk });

    const npcDepth = 1 + sy * 0.01;
    const g = this.add.graphics().setDepth(npcDepth);
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(sx, sy + 6, 20, 8);
    g.fillStyle(color, 1);
    g.fillCircle(sx, sy - 4, 10);
    g.lineStyle(1.5, 0xffffff, 0.30);
    g.strokeCircle(sx, sy - 4, 10);

    this.add.text(sx, sy - 18, name, {
      fontFamily: 'monospace', fontSize: '9px', color: '#ddddee',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5, 1).setDepth(npcDepth + 0.005);

    const hint = this.add.text(sx, sy + 8, '[konuş]', {
      fontFamily: 'monospace', fontSize: '8px', color: '#888899',
    }).setOrigin(0.5, 0).setDepth(npcDepth + 0.005);
    this.tweens.add({ targets: hint, alpha: 0.2, yoyo: true, repeat: -1, duration: 900 });
  }

  private setupNPCs(layout: TavernaLayout) {
    // Hanci — behind the bar / at the hearth
    const barPos = this.slotToScreen(layout.bartender);
    this.spawnNPC('bartender', t('npc_bartender'), barPos.x, barPos.y, 0xaa7733,
      () => this.showBartenderDlg());

    // Sarhos — slumped on the counter
    const sahrPos = this.slotToScreen(layout.sahros);
    this.spawnNPC('drunk', t('npc_drunk'), sahrPos.x, sahrPos.y, 0x774433,
      () => this.showFlavorDlg('*hic* ...hayat guzelse pes etme... *hic*'));

    // Companions — show those in this city (not in party) + party companions at tables
    const world = getWorld();
    const locs  = world?.companionLocations ?? {};
    const inCityIds = Object.keys(COMPANIONS).filter(
      cid => locs[cid] === this.cityId && !this.gs.companionIds.includes(cid),
    );
    const partyIds = this.gs.companionIds;

    // First non-party companion at the armchair slot
    if (inCityIds.length > 0) {
      const cid  = inCityIds[0];
      const comp = COMPANIONS[cid]!;
      const pos  = this.slotToScreen(layout.companion);
      this.spawnNPC(cid, comp.name, pos.x, pos.y, 0xaaaa33, () => this.showCompanionDlg(comp));
    }
    // Extra non-party companions at spare table slots (after recruit / info NPCs)
    let extraSlot = layout.tables.length - 1; // last table reserved
    for (let i = 1; i < inCityIds.length && extraSlot >= 0; i++, extraSlot--) {
      const cid  = inCityIds[i];
      const comp = COMPANIONS[cid]!;
      const pos  = this.slotToScreen(layout.tables[extraSlot]);
      this.spawnNPC(cid, comp.name, pos.x, pos.y, 0xaaaa33, () => this.showCompanionDlg(comp));
    }
    // Party companions shown at companion slot (with dismiss option)
    if (partyIds.length > 0 && inCityIds.length === 0) {
      const cid  = partyIds[0];
      const comp = COMPANIONS[cid];
      if (comp) {
        const pos = this.slotToScreen(layout.companion);
        this.spawnNPC(cid, comp.name, pos.x, pos.y, 0x33aa33, () => this.showCompanionDlg(comp));
      }
    }

    // Recruitable units at the tables
    let tableIdx = 0;
    for (const rec of this.city.recruits) {
      if (tableIdx >= layout.tables.length) break;
      const pos = this.slotToScreen(layout.tables[tableIdx++]);
      this.spawnNPC(`recruit_${rec.race}`, rec.race, pos.x, pos.y, 0x3366aa,
        () => this.showRecruitDlg(rec.race, rec.maxLevel));
    }

    // Info seller at the next available table
    if (tableIdx < layout.tables.length) {
      const pos = this.slotToScreen(layout.tables[tableIdx]);
      this.spawnNPC('info', t('npc_informant'), pos.x, pos.y, 0x336699,
        () => this.showInfoDlg());
    }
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
        // long hair hangs behind body; everything else renders on top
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

    this.add.text(width / 2, 16, `${this.city.name}  —  Taverna`, {
      fontFamily: 'monospace', fontSize: '13px', color: '#ffd700',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5).setDepth(21).setScrollFactor(0);

    this.add.text(10, 16, t('city_gold', { n: this.gs.gold }), {
      fontFamily: 'monospace', fontSize: '11px', color: '#ccaa44',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0, 0.5).setDepth(21).setScrollFactor(0);

    const exitBtn = this.add.text(width - 10, 16, t('taverna_exit'), {
      fontFamily: 'monospace', fontSize: '11px', color: '#aaffaa',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(1, 0.5).setDepth(21).setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    exitBtn.on('pointerdown', () => this.exitTaverna());
  }

  // ── Dialogue system ───────────────────────────────────────────────────────────

  private buildDialoguePanel() {
    const { width, height } = this.scale;
    const pH = 180;
    const pY = height - pH;

    this.dlgContainer = this.add.container(0, pY).setDepth(30).setVisible(false);

    const bg = this.add.graphics();
    bg.fillStyle(DIALOGUE_BG, 0.96);
    bg.fillRect(0, 0, width, pH);
    bg.lineStyle(1, 0x2a2a4a, 1);
    bg.lineBetween(0, 0, width, 0);
    this.dlgContainer.add(bg);

    this.dlgTitle = this.add.text(20, 14, '', {
      fontFamily: 'monospace', fontSize: '13px', color: '#ffd700',
      stroke: '#000', strokeThickness: 2,
    });
    this.dlgBody = this.add.text(20, 38, '', {
      fontFamily: 'monospace', fontSize: '12px', color: '#ccccee',
      wordWrap: { width: width - 40 },
    });
    this.dlgContainer.add(this.dlgTitle);
    this.dlgContainer.add(this.dlgBody);

    const closeBtn = this.add.text(width - 16, 14, '[X]', {
      fontFamily: 'monospace', fontSize: '12px', color: '#cc4444',
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closeDialogue());
    this.dlgContainer.add(closeBtn);
  }

  private openDialogue(
    title: string, body: string,
    buttons: { label: string; col: string; cb: () => void }[],
    portraitKey?: string,
  ) {
    this.dlgVisible = true;

    // Portrait — 320×480 image displayed on left side of dialogue panel
    if (this.dlgPortrait) { this.dlgPortrait.destroy(); this.dlgPortrait = null; }
    const { width, height } = this.scale;
    const pH = 180;
    const pY = height - pH;

    const textOffsetX = 20;
    if (portraitKey && this.textures.exists(portraitKey)) {
      const portH   = pH - 8;
      const portW   = Math.round(portH * (320 / 480));
      const portImg = this.add.image(4 + portW / 2, pY + pH / 2, portraitKey)
        .setDisplaySize(portW, portH)
        .setDepth(31);
      this.dlgPortrait = portImg;
      this.dlgTitle.setX(4 + portW + 12);
      this.dlgBody.setX(4 + portW + 12);
      this.dlgBody.setWordWrapWidth(width - (4 + portW + 12) - 12);
    } else {
      this.dlgTitle.setX(textOffsetX);
      this.dlgBody.setX(textOffsetX);
      this.dlgBody.setWordWrapWidth(width - 40);
    }

    this.dlgTitle.setText(title);
    this.dlgBody.setText(body);

    for (const b of this.dlgBtns) b.destroy();
    this.dlgBtns = [];

    let bx = 20;
    for (const bd of buttons) {
      const btn = this.add.text(bx, pY + 130, bd.label, {
        fontFamily: 'monospace', fontSize: '12px', color: bd.col,
        backgroundColor: '#0a0a1e', padding: { x: 10, y: 5 },
      }).setDepth(31).setInteractive({ useHandCursor: true });
      btn.on('pointerdown', () => { this.closeDialogue(); bd.cb(); });
      this.dlgBtns.push(btn);
      bx += btn.width + 14;
    }

    this.dlgContainer.setVisible(true);
  }

  private closeDialogue() {
    this.dlgVisible = false;
    this.dlgContainer.setVisible(false);
    if (this.dlgPortrait) { this.dlgPortrait.destroy(); this.dlgPortrait = null; }
    // Reset text positions
    const { width } = this.scale;
    this.dlgTitle.setX(20);
    this.dlgBody.setX(20);
    this.dlgBody.setWordWrapWidth(width - 40);
    for (const b of this.dlgBtns) b.destroy();
    this.dlgBtns = [];
  }

  // ── Dialogue content ──────────────────────────────────────────────────────────

  private showBartenderDlg() {
    this.openDialogue(
      t('npc_bartender'),
      '"Yorgun görünüyorsun, efendim. Burada bir mola ver, hayatın kayıt altında olsun."',
      [
        {
          label: t('dlg_save'),
          col: '#ffd700',
          cb: () => { this.saveGame(); this.showToast(t('info_saved'), '#55ff55'); },
        },
        { label: t('dlg_thanks'), col: '#888899', cb: () => {} },
      ],
    );
  }

  private showInfoDlg() {
    const items = [
      { label: t('info_lord_cost'),   cost: 150, key: `lord_${this.cityId}` },
      { label: t('info_bandit_cost'), cost: 50,  key: `bandit_${this.cityId}` },
    ];

    const btns: { label: string; col: string; cb: () => void }[] = [];
    let body = '"Bilgi para ister... ne istiyorsun?"\n\n';

    for (const item of items) {
      const bought = this.gs.purchasedInfo.includes(item.key);
      const can    = !bought && this.gs.gold >= item.cost;
      body += bought ? `  [alındı] ${item.label}\n` : `  ${item.label}\n`;
      if (can) {
        btns.push({
          label: `[ ${item.label} ]`,
          col: '#aaccff',
          cb: () => {
            this.gs.gold -= item.cost;
            this.gs.purchasedInfo.push(item.key);
            this.showToast(t('info_received'), '#55ff55');
          },
        });
      }
    }
    btns.push({ label: t('dlg_cancel'), col: '#666677', cb: () => {} });
    this.openDialogue(t('npc_informant'), body.trim(), btns);
  }

  private showFlavorDlg(line: string) {
    this.openDialogue(t('npc_drunk'), line, [
      { label: t('dlg_understood'), col: '#666677', cb: () => {} },
    ]);
  }

  private showRecruitDlg(race: RaceType, maxLevel: number) {
    const costPer: number = RECRUIT_COST[race]?.gold ?? 30;
    const btns: { label: string; col: string; cb: () => void }[] = [];
    for (const n of [1, 5, 10]) {
      const total = costPer * n;
      const can   = this.gs.gold >= total;
      btns.push({
        label: `[ ${t('recruit_units', { n, cost: total })} ]`,
        col: can ? '#aaccff' : '#444455',
        cb: can ? () => {
          this.gs.gold -= total;
          this.showToast(`${n}x ${race} orduna katıldı!`, '#55ff55');
        } : () => {},
      });
    }
    btns.push({ label: t('recruit_cancel'), col: '#666677', cb: () => {} });
    this.openDialogue(race, `${race}\nMax Lv: ${maxLevel}\n${costPer}g/unit`, btns);
  }

  private showCompanionDlg(comp: CompanionData) {
    const portraitKey = `portrait_${comp.id}`;
    const inArmy = this.gs.companionIds.includes(comp.id);

    if (inArmy) {
      this.dlgVisible = true;
      this.events.once('dialogueChoice', (key: string) => {
        this.dlgVisible = false;
        if (key === 'dismiss') {
          const w = getWorld();
          if (w) {
            const idx = this.gs.companionIds.indexOf(comp.id);
            if (idx !== -1) this.gs.companionIds.splice(idx, 1);
            const randCity = w.cities[Math.floor(Math.random() * w.cities.length)];
            w.companionLocations[comp.id] = randCity.id;
            this.showToast(t('dismiss_went', { name: comp.name, city: randCity.name }), '#ffaa55');
          }
        }
      });
      this.scene.launch('DialogueScene', {
        returnScene: 'TavernaScene',
        speakerName: comp.name,
        portraitKey,
        backgroundKey: this.layoutKey,
        text: '"Yanındayım, efendim. Emrini bekliyorum."',
        choices: [
          { key: 'ok',      label: t('dlg_ok'),      color: '#55aa55' },
          { key: 'dismiss', label: t('dlg_dismiss'),  color: '#cc4444' },
        ],
      } as DlgSceneData);
      return;
    }

    if (comp.joinType === 'gold') {
      const canAfford = comp.joinGold == null || this.gs.gold >= comp.joinGold;
      const joinLabel = comp.joinGold
        ? (canAfford ? t('dlg_join', { cost: comp.joinGold }) : `[ ${comp.joinGold}g gerekli ]`)
        : t('dlg_join_free');

      this.dlgVisible = true;
      this.events.once('dialogueChoice', (key: string) => {
        this.dlgVisible = false;
        if (key === 'join' && canAfford) {
          this.gs.gold -= comp.joinGold ?? 0;
          this.gs.companionIds.push(comp.id);
          this.showToast(`${comp.name} orduna katıldı!`, '#55ff55');
        }
      });
      this.scene.launch('DialogueScene', {
        returnScene: 'TavernaScene',
        speakerName: comp.name,
        portraitKey,
        backgroundKey: this.layoutKey,
        text: `"${comp.passiveDesc}"\n\nGünlük ücret: ${comp.wage}g`,
        choices: [
          { key: 'join',  label: joinLabel,       color: canAfford ? '#ffd700' : '#444455' },
          { key: 'later', label: t('dlg_later'),  color: '#666677' },
        ],
      } as DlgSceneData);

    } else if (comp.joinType === 'dialogue' && comp.dialogueLines?.length) {
      this.runVossDialogue(comp);

    } else {
      this.dlgVisible = true;
      this.events.once('dialogueChoice', () => { this.dlgVisible = false; });
      this.scene.launch('DialogueScene', {
        returnScene: 'TavernaScene',
        speakerName: comp.name,
        portraitKey,
        backgroundKey: this.layoutKey,
        text: '"Bir görev tamamlanmadan sana katılmam."',
        choices: [{ key: 'ok', label: t('dlg_understood'), color: '#666677' }],
      } as DlgSceneData);
    }
  }

  private runVossDialogue(comp: CompanionData) {
    const lines = comp.dialogueLines!;
    const portraitKey = `portrait_${comp.id}`;
    this.vossStep = 0;
    this.dlgVisible = true;

    const advance = () => {
      if (this.vossStep < lines.length) {
        const isLast = this.vossStep === lines.length - 1;
        this.events.once('dialogueChoice', () => {
          this.vossStep++;
          advance();
        });
        this.scene.launch('DialogueScene', {
          returnScene: 'TavernaScene',
          speakerName: comp.name,
          portraitKey,
          backgroundKey: this.layoutKey,
          text: lines[this.vossStep],
          choices: [{
            key: 'next',
            label: isLast ? t('dlg_done') : t('dlg_continue'),
            color: isLast ? '#88ffaa' : '#ffd700',
          }],
        } as DlgSceneData);
      } else {
        this.dlgVisible = false;
        this.gs.companionIds.push(comp.id);
        this.showToast(`${comp.name} orduna katıldı.`, '#55ff55');
      }
    };
    advance();
  }

  // ── Exit ─────────────────────────────────────────────────────────────────────

  private exitTaverna() {
    this.scene.start('CityCenterScene', { cityId: this.cityId });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────────

  private showToast(msg: string, col: string) {
    const { width } = this.scale;
    const t = this.add.text(width / 2, this.scale.height - 200, msg, {
      fontFamily: 'monospace', fontSize: '13px', color: col,
      backgroundColor: '#05050f', padding: { x: 14, y: 8 },
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5, 1).setDepth(50);
    this.time.delayedCall(2000, () => t.destroy());
  }

  private saveGame() {
    const world = getWorld();
    if (!world) return;
    try {
      localStorage.setItem('birthmark_save', JSON.stringify({
        gameState: world.gameState,
        heroWX: world.heroWX,
        heroWY: world.heroWY,
        camps: world.camps,
      }));
    } catch { /* unavailable */ }
  }
}
