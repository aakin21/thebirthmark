import Phaser from 'phaser';
import { HeroAppearance } from '../types/types';
import { t } from '../i18n';

// ── Spritesheet constants ────────────────────────────────────────────────────
const FRAME_W        = 64;
const FRAME_H        = 64;
const FRAMES_PER_ROW = 13;
const DIR_ROWS: Record<string, number> = { S: 10, W: 9, N: 8, E: 11 };
const DIR_LABEL_KEYS: Record<string, string> = { S: 'dir_front', W: 'dir_left', N: 'dir_back', E: 'dir_right' };
const DIR_CYCLE = ['S', 'W', 'N', 'E'];

// ── Slot sizes ───────────────────────────────────────────────────────────────
const SLOT_W      = 68;  // normal option slot
const SLOT_H      = 68;
const SLOT_GAP    = 8;
const H_SLOT_W    = 58;  // hair group slot (7 need to fit)
const H_SLOT_GAP  = 4;
const N_VISIBLE   = 5;   // max visible normal slots

// ── Layer option lists ───────────────────────────────────────────────────────

const BODY_OPTIONS: { key: string; label: string; file: string }[] = [
  { key: 'body_White', label: 'Açık',   file: 'assets/hero/layers/body/body_White.png' },
  { key: 'body_brown', label: 'Orta',   file: 'assets/hero/layers/body/body_brown.png' },
  { key: 'body_tan',   label: 'Buğday', file: 'assets/hero/layers/body/body_tan.png'   },
  { key: 'body_gold',  label: 'Altın',  file: 'assets/hero/layers/body/body_gold.png'  },
  { key: 'body_Dark',  label: 'Koyu',   file: 'assets/hero/layers/body/body_Dark.png'  },
];

// Full list — used for preload only
const HAIR_OPTIONS: { key: string; label: string; file: string }[] = [
  { key: 'hair_afro_black',      label: 'Afro · Siyah',       file: 'assets/hero/layers/hair/hair_afro_black.png'      },
  { key: 'hair_afro_brown',      label: 'Afro · Kahve',       file: 'assets/hero/layers/hair/hair_afro_brown.png'      },
  { key: 'hair_afro_carrot',     label: 'Afro · Kızıl',       file: 'assets/hero/layers/hair/hair_afro_carrot.png'     },
  { key: 'hair_afro_gold',       label: 'Afro · Sarı',        file: 'assets/hero/layers/hair/hair_afro_gold.png'       },
  { key: 'hair_afro_white',      label: 'Afro · Beyaz',       file: 'assets/hero/layers/hair/hair_afro_white.png'      },
  { key: 'hair_black_short',     label: 'Kısa · Siyah',       file: 'assets/hero/layers/hair/hair_black_short.png'     },
  { key: 'hair_brown_short',     label: 'Kısa · Kahve',       file: 'assets/hero/layers/hair/hair_brown_short.png'     },
  { key: 'hair_carrot_short',    label: 'Kısa · Kızıl',       file: 'assets/hero/layers/hair/hair_carrot_short.png'    },
  { key: 'hair_gold_short',      label: 'Kısa · Sarı',        file: 'assets/hero/layers/hair/hair_gold_short.png'      },
  { key: 'hair_ash_Short',       label: 'Kısa · Kül',         file: 'assets/hero/layers/hair/hair_ash_Short.png'       },
  { key: 'hair_buzzcut_black',   label: 'Kazıma · Siyah',     file: 'assets/hero/layers/hair/hair_buzzcut_black.png'   },
  { key: 'hair_buzzcut_brown',   label: 'Kazıma · Kahve',     file: 'assets/hero/layers/hair/hair_buzzcut_brown.png'   },
  { key: 'hair_buzzcut_carrot',  label: 'Kazıma · Kızıl',     file: 'assets/hero/layers/hair/hair_buzzcut_carrot.png'  },
  { key: 'hair_buzzcut_gold',    label: 'Kazıma · Sarı',      file: 'assets/hero/layers/hair/hair_buzzcut_gold.png'    },
  { key: 'hair_buzzcut_white',   label: 'Kazıma · Beyaz',     file: 'assets/hero/layers/hair/hair_buzzcut_white.png'   },
  { key: 'hair_curly_black',     label: 'Kıvırcık · Siyah',   file: 'assets/hero/layers/hair/hair_curly_black.png'     },
  { key: 'hair_curly_darkbrown', label: 'Kıvırcık · Kahve',   file: 'assets/hero/layers/hair/hair_curly_darkbrown.png' },
  { key: 'hair_curly_gold',      label: 'Kıvırcık · Sarı',    file: 'assets/hero/layers/hair/hair_curly_gold.png'      },
  { key: 'hair_curly_red',       label: 'Kıvırcık · Kırmızı', file: 'assets/hero/layers/hair/hair_curly_red.png'       },
  { key: 'hair_curly_white',     label: 'Kıvırcık · Beyaz',   file: 'assets/hero/layers/hair/hair_curly_white.png'     },
  { key: 'hair_black_long',      label: 'Uzun · Siyah',       file: 'assets/hero/layers/hair/hair_black_long.png'      },
  { key: 'hair_carrot_long',     label: 'Uzun · Kızıl',       file: 'assets/hero/layers/hair/hair_carrot_long.png'     },
  { key: 'hair_gold_long',       label: 'Uzun · Sarı',        file: 'assets/hero/layers/hair/hair_gold_long.png'       },
  { key: 'hair_pink_long',       label: 'Uzun · Pembe',       file: 'assets/hero/layers/hair/hair_pink_long.png'       },
  { key: 'hair_white_long',      label: 'Uzun · Beyaz',       file: 'assets/hero/layers/hair/hair_white_long.png'      },
  { key: 'hair_spiked_black',    label: 'Diken · Siyah',      file: 'assets/hero/layers/hair/hair_spiked_black.png'    },
  { key: 'hair_Spiked_brown',    label: 'Diken · Kahve',      file: 'assets/hero/layers/hair/hair_Spiked_brown.png'    },
  { key: 'hair_spiked_carrot',   label: 'Diken · Kızıl',      file: 'assets/hero/layers/hair/hair_spiked_carrot.png'   },
  { key: 'hair_spiked_gold',     label: 'Diken · Sarı',       file: 'assets/hero/layers/hair/hair_spiked_gold.png'     },
  { key: 'hair_spiked_white',    label: 'Diken · Beyaz',      file: 'assets/hero/layers/hair/hair_spiked_white.png'    },
  { key: 'hair_bedhead_gold',    label: 'Dağınık · Sarı',     file: 'assets/hero/layers/hair/hair_bedhead_gold.png'    },
];

const SHIRT_OPTIONS: { key: string; label: string; file: string }[] = [
  { key: 'shirt_chain',         label: 'Zincir',  file: 'assets/hero/layers/shirt/chain.png'         },
  { key: 'shirt_leather_blue',  label: 'Deri/M',  file: 'assets/hero/layers/shirt/leather_blue.png'  },
  { key: 'shirt_leather_brown', label: 'Deri/K',  file: 'assets/hero/layers/shirt/leather_brown.png' },
  { key: 'shirt_leather_pink',  label: 'Deri/P',  file: 'assets/hero/layers/shirt/leather_pink.png'  },
  { key: 'shirt_legion',        label: 'Lejyon',  file: 'assets/hero/layers/shirt/legion.png'        },
  { key: 'shirt_wounded',       label: 'Yaralı',  file: 'assets/hero/layers/shirt/wounded.png'       },
];

const PANTS_OPTIONS: { key: string; label: string; file: string }[] = [
  { key: 'pants_black',  label: 'Siyah',   file: 'assets/hero/layers/pants/pant_black.png'  },
  { key: 'pants_brown',  label: 'Kahve',   file: 'assets/hero/layers/pants/pant_brown.png'  },
  { key: 'pants_green',  label: 'Yeşil',   file: 'assets/hero/layers/pants/pant_green.png'  },
  { key: 'pants_purple', label: 'Mor',     file: 'assets/hero/layers/pants/pant_purple.png' },
  { key: 'pants_red',    label: 'Kırmızı', file: 'assets/hero/layers/pants/pant_red.png'    },
];

const SHOE_OPTIONS: { key: string; label: string; file: string }[] = [
  { key: 'shoe_black', label: 'Siyah', file: 'assets/hero/layers/shoe/shoe_black.png'  },
  { key: 'shoe_blue',  label: 'Mavi',  file: 'assets/hero/layers/shoe/shoe_blue.png'   },
  { key: 'shoe_brown', label: 'Kahve', file: 'assets/hero/layers/shoe/shoe_brown.png'  },
  { key: 'shoe_green', label: 'Yeşil', file: 'assets/hero/layers/shoe/shoe_green.png'  },
  { key: 'shoe_white', label: 'Beyaz', file: 'assets/hero/layers/shoe/shoe_white.png'  },
];

// ── Hair groups (one slot per style, sub-panel for colors) ───────────────────

interface HairGroup { style: string; defaultKey: string; variants: string[]; }

const HAIR_GROUPS: HairGroup[] = [
  { style: 'afro',     defaultKey: 'hair_afro_black',    variants: ['hair_afro_black',    'hair_afro_brown',      'hair_afro_carrot',   'hair_afro_gold',    'hair_afro_white'   ] },
  { style: 'kisa',     defaultKey: 'hair_black_short',   variants: ['hair_black_short',   'hair_brown_short',     'hair_carrot_short',  'hair_gold_short',   'hair_ash_Short'    ] },
  { style: 'kazima',   defaultKey: 'hair_buzzcut_black', variants: ['hair_buzzcut_black', 'hair_buzzcut_brown',   'hair_buzzcut_carrot','hair_buzzcut_gold',  'hair_buzzcut_white'] },
  { style: 'kivircik', defaultKey: 'hair_curly_black',   variants: ['hair_curly_black',   'hair_curly_darkbrown', 'hair_curly_gold',    'hair_curly_red',    'hair_curly_white'  ] },
  { style: 'uzun',     defaultKey: 'hair_black_long',    variants: ['hair_black_long',    'hair_carrot_long',     'hair_gold_long',     'hair_pink_long',    'hair_white_long'   ] },
  { style: 'diken',    defaultKey: 'hair_spiked_black',  variants: ['hair_spiked_black',  'hair_Spiked_brown',    'hair_spiked_carrot', 'hair_spiked_gold',  'hair_spiked_white' ] },
  { style: 'dagınik',  defaultKey: 'hair_bedhead_gold',  variants: ['hair_bedhead_gold'] },
];

// ── Category definition ──────────────────────────────────────────────────────

interface CatDef { id: string; labelKey: string; opts: { key: string; label: string }[]; }

export type { HeroAppearance };

// ── Scene ────────────────────────────────────────────────────────────────────
export class HeroCreateScene extends Phaser.Scene {

  private appearance: HeroAppearance = {
    bodyKey:  BODY_OPTIONS[0].key,
    hairKey:  HAIR_OPTIONS[0]?.key   ?? null,
    shirtKey: SHIRT_OPTIONS[0]?.key  ?? null,
    pantsKey: PANTS_OPTIONS[0]?.key  ?? null,
    shoeKey:  SHOE_OPTIONS[0]?.key   ?? null,
  };

  private previewDir = 'S';

  // Hero preview layer refs
  private pvCX = 0;
  private pvCY = 0;
  private pvScale = 3.8;
  private pvBody!:  Phaser.GameObjects.Image;
  private pvShirt:  Phaser.GameObjects.Image | null = null;
  private pvPants:  Phaser.GameObjects.Image | null = null;
  private pvShoe:   Phaser.GameObjects.Image | null = null;
  private pvHair:   Phaser.GameObjects.Image | null = null;

  // Category system
  private catDefs: CatDef[] = [];
  private scrollOffsets: Record<string, number> = {};
  private rowObjects: Map<string, Phaser.GameObjects.GameObject[]> = new Map();
  private rightStartX = 0;
  private rowStartY   = 0;
  private rowH        = 0;

  // Hair sub-panel state
  private hairSubPanel:  Phaser.GameObjects.GameObject[] = [];
  private hairGroupZones: Phaser.GameObjects.Zone[] = [];
  private openHairGroup: string | null = null;

  constructor() { super({ key: 'HeroCreateScene' }); }

  // ── preload ─────────────────────────────────────────────────────────────────

  preload() {
    this.load.image('hc_board',       'assets/ui/herodesign/hc_board.png');
    this.load.image('hc_arrow',       'assets/ui/herodesign/hc_arrow.png');
    this.load.image('hc_slot',        'assets/ui/herodesign/hc_slot.png');
    this.load.image('hc_hex',         'assets/ui/herodesign/hc_hex.png');
    this.load.image('hc_btn',         'assets/ui/herodesign/hc_btn.png');
    this.load.image('hc_btn_pressed', 'assets/ui/herodesign/hc_btn_pressed.png');

    const loadSheet = (opts: { key: string; file: string }[]) => {
      for (const o of opts)
        this.load.spritesheet(o.key, o.file, { frameWidth: FRAME_W, frameHeight: FRAME_H });
    };
    loadSheet(BODY_OPTIONS);
    loadSheet(HAIR_OPTIONS);
    loadSheet(SHIRT_OPTIONS);
    loadSheet(PANTS_OPTIONS);
    loadSheet(SHOE_OPTIONS);
  }

  // ── create ──────────────────────────────────────────────────────────────────

  create() {
    const { width, height } = this.scale;
    this.rightStartX = Math.floor(width * 0.38);

    this.catDefs = [
      { id: 'hair',  labelKey: 'hc_hair',   opts: HAIR_OPTIONS  },
      { id: 'body',  labelKey: 'hc_skin',   opts: BODY_OPTIONS  },
      { id: 'shirt', labelKey: 'hc_top',    opts: SHIRT_OPTIONS },
      { id: 'pants', labelKey: 'hc_bottom', opts: PANTS_OPTIONS },
      { id: 'shoe',  labelKey: 'hc_shoes',  opts: SHOE_OPTIONS  },
    ];
    for (const c of this.catDefs) this.scrollOffsets[c.id] = 0;

    this.rowH      = Math.floor((height - 60) / this.catDefs.length);
    this.rowStartY = 30;

    // Backgrounds
    this.add.rectangle(0,                0, this.rightStartX,         height, 0x16100a).setOrigin(0, 0);
    this.add.rectangle(this.rightStartX, 0, width - this.rightStartX, height, 0x231508).setOrigin(0, 0);
    this.add.graphics().lineStyle(2, 0x5a3a1a, 0.5).lineBetween(this.rightStartX, 0, this.rightStartX, height);

    this.buildPreview(height);
    this.buildAllRows();
    this.buildConfirmButton(width, height);

    // Close hair sub-panel with ESC
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.openHairGroup) { this.closeHairVariants(); this.buildHairRow(this.rowStartY); }
    });
  }

  // ── Left panel ───────────────────────────────────────────────────────────────

  private buildPreview(height: number) {
    const cx     = this.rightStartX / 2;
    const boardH = Math.min(height * 0.66, 380);
    const boardW = boardH * 0.74;
    const boardY = height * 0.42;

    // Preview center — slightly above board center so full body visible
    this.pvCX = cx;
    this.pvCY = boardY - boardH * 0.05;

    // Stone board
    this.add.image(cx, boardY, 'hc_board').setDisplaySize(boardW, boardH).setDepth(1);

    // Hero layers
    const isLong = this.appearance.hairKey?.includes('long') ?? false;
    if (this.appearance.hairKey && isLong)
      this.pvHair  = this.makeLayer(this.appearance.hairKey,  2);
    this.pvBody    = this.makeLayer(this.appearance.bodyKey,  3);
    if (this.appearance.shirtKey) this.pvShirt = this.makeLayer(this.appearance.shirtKey, 4);
    if (this.appearance.pantsKey) this.pvPants = this.makeLayer(this.appearance.pantsKey, 5);
    if (this.appearance.shoeKey)  this.pvShoe  = this.makeLayer(this.appearance.shoeKey,  6);
    if (this.appearance.hairKey && !isLong)
      this.pvHair  = this.makeLayer(this.appearance.hairKey,  7);

    // Rotation arrows — symmetrically placed below the board
    const arrowY  = boardY + boardH * 0.50 + 30;
    const arrowGap = 50;
    this.makeArrowBtn(cx - arrowGap, arrowY, false, () => this.changeDir(-1));
    this.makeArrowBtn(cx + arrowGap, arrowY, true,  () => this.changeDir(1));

    // Random button
    const randY = arrowY + 44;
    const randBtn = this.add.image(cx, randY, 'hc_btn').setDisplaySize(140, 38).setDepth(10)
      .setInteractive({ useHandCursor: true });
    randBtn.on('pointerdown', () => { randBtn.setTexture('hc_btn_pressed'); this.randomize(); });
    randBtn.on('pointerup',   () => randBtn.setTexture('hc_btn'));
    randBtn.on('pointerout',  () => randBtn.setTexture('hc_btn'));
    this.add.text(cx, randY, t('hc_random'), {
      fontFamily: 'serif', fontSize: '11px', color: '#f0d8a0',
    }).setOrigin(0.5).setDepth(11);

    this.input.keyboard?.on('keydown-LEFT',  () => this.changeDir(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.changeDir(1));
  }

  private makeArrowBtn(x: number, y: number, flipX: boolean, cb: () => void) {
    const btn = this.add.image(x, y, 'hc_arrow').setDisplaySize(38, 38).setFlipX(flipX).setDepth(10)
      .setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => { btn.setTint(0xbbbbbb); cb(); });
    btn.on('pointerup',   () => btn.clearTint());
    btn.on('pointerout',  () => btn.clearTint());
  }

  // ── Right panel — category rows ──────────────────────────────────────────────

  private buildAllRows() {
    for (let i = 0; i < this.catDefs.length; i++)
      this.buildRow(this.catDefs[i], this.rowStartY + i * this.rowH);
  }

  private buildRow(cat: CatDef, rowY: number) {
    if (cat.id === 'hair') { this.buildHairRow(rowY); return; }

    const existing = this.rowObjects.get(cat.id);
    if (existing) { for (const o of existing) o.destroy(); }
    const objs: Phaser.GameObjects.GameObject[] = [];

    const rowCY    = rowY + this.rowH / 2;
    const labelCX  = this.rightStartX + 14 + 50;   // hex center-x
    const slotsX   = this.rightStartX + 14 + 100 + 10;
    const selectedK = this.getSelected(cat.id);
    const offset    = this.scrollOffsets[cat.id] ?? 0;

    // Label (wide hex)
    objs.push(
      this.add.image(labelCX, rowCY, 'hc_hex').setDisplaySize(100, 52).setDepth(5),
      this.add.text(labelCX, rowCY, t(cat.labelKey), {
        fontFamily: 'serif', fontSize: '10px', color: '#f0d8a0', align: 'center',
        wordWrap: { width: 90 },
      }).setOrigin(0.5).setDepth(6),
    );

    // Scroll — left arrow
    if (offset > 0) {
      const la = this.add.image(slotsX - 20, rowCY, 'hc_arrow').setDisplaySize(22, 22).setDepth(8)
        .setInteractive({ useHandCursor: true });
      la.on('pointerdown', () => { this.scrollOffsets[cat.id] = offset - 1; this.buildRow(cat, rowY); });
      objs.push(la);
    }

    // Option slots
    const visible = cat.opts.slice(offset, offset + N_VISIBLE);
    for (let i = 0; i < visible.length; i++) {
      const opt = visible[i];
      const sx   = slotsX + i * (SLOT_W + SLOT_GAP);
      const isSel = opt.key === selectedK;

      const slotBg = this.add.image(sx + SLOT_W / 2, rowCY, 'hc_slot')
        .setDisplaySize(SLOT_W, SLOT_H).setDepth(5);
      if (isSel) slotBg.setTint(0xffd080);
      objs.push(slotBg);

      if (this.textures.exists(opt.key)) {
        objs.push(
          this.add.image(sx + SLOT_W / 2, rowCY, opt.key, DIR_ROWS['S'] * FRAMES_PER_ROW)
            .setDisplaySize(SLOT_W - 8, SLOT_H - 8).setDepth(6),
        );
      }

      const zone = this.add.zone(sx + SLOT_W / 2, rowCY, SLOT_W, SLOT_H)
        .setDepth(8).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.selectOption(cat, opt.key, rowY));
      objs.push(zone);
    }

    // Scroll — right arrow
    if (offset + N_VISIBLE < cat.opts.length) {
      const endX = slotsX + visible.length * (SLOT_W + SLOT_GAP) + 4;
      const ra = this.add.image(endX, rowCY, 'hc_arrow').setDisplaySize(22, 22).setFlipX(true).setDepth(8)
        .setInteractive({ useHandCursor: true });
      ra.on('pointerdown', () => { this.scrollOffsets[cat.id] = offset + 1; this.buildRow(cat, rowY); });
      objs.push(ra);
    }

    this.rowObjects.set(cat.id, objs);
  }

  // ── Hair row — style groups ──────────────────────────────────────────────────

  private buildHairRow(rowY: number) {
    const existing = this.rowObjects.get('hair');
    if (existing) { for (const o of existing) o.destroy(); }
    const objs: Phaser.GameObjects.GameObject[] = [];
    this.hairGroupZones = [];

    const rowCY   = rowY + this.rowH / 2;
    const labelCX = this.rightStartX + 14 + 50;
    const slotsX  = this.rightStartX + 14 + 100 + 10;

    // Label
    objs.push(
      this.add.image(labelCX, rowCY, 'hc_hex').setDisplaySize(100, 52).setDepth(5),
      this.add.text(labelCX, rowCY, t('hc_hair'), {
        fontFamily: 'serif', fontSize: '10px', color: '#f0d8a0', align: 'center',
      }).setOrigin(0.5).setDepth(6),
    );

    // One slot per style group
    for (let i = 0; i < HAIR_GROUPS.length; i++) {
      const group  = HAIR_GROUPS[i];
      const sx     = slotsX + i * (H_SLOT_W + H_SLOT_GAP);
      const isGroupSel  = group.variants.includes(this.appearance.hairKey ?? '');
      const isGroupOpen = this.openHairGroup === group.style;
      const showKey     = isGroupSel ? (this.appearance.hairKey ?? group.defaultKey) : group.defaultKey;

      const slotBg = this.add.image(sx + H_SLOT_W / 2, rowCY, 'hc_slot')
        .setDisplaySize(H_SLOT_W, H_SLOT_W).setDepth(5);
      if (isGroupSel || isGroupOpen) slotBg.setTint(0xffd080);
      objs.push(slotBg);

      if (this.textures.exists(showKey)) {
        objs.push(
          this.add.image(sx + H_SLOT_W / 2, rowCY, showKey, DIR_ROWS['S'] * FRAMES_PER_ROW)
            .setDisplaySize(H_SLOT_W - 6, H_SLOT_W - 6).setDepth(6),
        );
      }

      const zone = this.add.zone(sx + H_SLOT_W / 2, rowCY, H_SLOT_W, H_SLOT_W)
        .setDepth(8).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        if (this.openHairGroup === group.style) {
          this.closeHairVariants();
          this.buildHairRow(rowY);
        } else {
          this.openHairVariants(group, slotsX, rowY);
          this.buildHairRow(rowY);
        }
      });
      objs.push(zone);
      this.hairGroupZones.push(zone);
    }

    this.rowObjects.set('hair', objs);
  }

  private openHairVariants(group: HairGroup, slotsX: number, hairRowY: number) {
    // Close any existing sub-panel
    for (const o of this.hairSubPanel) o.destroy();
    this.hairSubPanel = [];
    this.openHairGroup = group.style;

    const { width, height } = this.scale;
    const subY  = hairRowY + this.rowH + 2;
    const rowCY = subY + SLOT_H / 2 + 10;

    // Dim overlay — covers right panel
    const dim = this.add.rectangle(this.rightStartX, 0, width - this.rightStartX, height, 0x000000, 0.50)
      .setOrigin(0, 0).setDepth(14).setInteractive();
    dim.on('pointerdown', () => { this.closeHairVariants(); this.buildHairRow(hairRowY); });
    this.hairSubPanel.push(dim);

    // Elevate hair row zones above the dim overlay
    for (const z of this.hairGroupZones) z.setDepth(22);

    // Sub-panel background
    const panW = group.variants.length * (SLOT_W + SLOT_GAP) - SLOT_GAP + 24;
    const panH = SLOT_H + 24;
    const panX = Math.max(this.rightStartX + 8, Math.min(slotsX - 4, width - panW - 10));
    const panGfx = this.add.graphics().setDepth(15);
    panGfx.fillStyle(0x120d06, 0.97);
    panGfx.fillRoundedRect(panX, subY, panW, panH, 6);
    panGfx.lineStyle(1, 0x7a5a2a, 0.9);
    panGfx.strokeRoundedRect(panX, subY, panW, panH, 6);
    this.hairSubPanel.push(panGfx);

    // Variant slots
    const selectedK = this.appearance.hairKey;
    for (let i = 0; i < group.variants.length; i++) {
      const key  = group.variants[i];
      const sx   = panX + 12 + i * (SLOT_W + SLOT_GAP);
      const isSel = key === selectedK;

      const slotBg = this.add.image(sx + SLOT_W / 2, rowCY, 'hc_slot')
        .setDisplaySize(SLOT_W, SLOT_H).setDepth(16);
      if (isSel) slotBg.setTint(0xffd080);
      this.hairSubPanel.push(slotBg);

      if (this.textures.exists(key)) {
        this.hairSubPanel.push(
          this.add.image(sx + SLOT_W / 2, rowCY, key, DIR_ROWS['S'] * FRAMES_PER_ROW)
            .setDisplaySize(SLOT_W - 8, SLOT_H - 8).setDepth(17),
        );
      }

      const zone = this.add.zone(sx + SLOT_W / 2, rowCY, SLOT_W, SLOT_H)
        .setDepth(20).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        this.appearance.hairKey = key;
        this.setOrCreate('pvHair', key, key.includes('long') ? 2 : 7);
        this.closeHairVariants();
        this.buildHairRow(hairRowY);
      });
      this.hairSubPanel.push(zone);
    }
  }

  private closeHairVariants() {
    for (const o of this.hairSubPanel) o.destroy();
    this.hairSubPanel  = [];
    this.openHairGroup = null;
    for (const z of this.hairGroupZones) z.setDepth(8);
  }

  // ── Confirm button ───────────────────────────────────────────────────────────

  private buildConfirmButton(width: number, height: number) {
    const btnW = 160, btnH = 42;
    const bx = width - btnW / 2 - 18;
    const by = height - btnH / 2 - 14;

    const btn = this.add.image(bx, by, 'hc_btn').setDisplaySize(btnW, btnH).setDepth(10)
      .setInteractive({ useHandCursor: true });
    this.add.text(bx, by, t('hc_confirm'), {
      fontFamily: 'serif', fontSize: '13px', color: '#f0d8a0',
    }).setOrigin(0.5).setDepth(11);

    btn.on('pointerdown', () => btn.setTexture('hc_btn_pressed'));
    btn.on('pointerup',   () => { btn.setTexture('hc_btn'); this.confirm(); });
    btn.on('pointerout',  () => btn.setTexture('hc_btn'));
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  private dirFrame() { return DIR_ROWS[this.previewDir] * FRAMES_PER_ROW; }

  private makeLayer(key: string, depth: number): Phaser.GameObjects.Image {
    return this.add.image(this.pvCX, this.pvCY, key, this.dirFrame())
      .setScale(this.pvScale).setDepth(depth);
  }

  private setOrCreate(prop: 'pvHair' | 'pvShirt' | 'pvPants' | 'pvShoe', key: string, depth: number) {
    const d = prop === 'pvHair' && key.includes('long') ? 2 : depth;
    if (this[prop]) { this[prop]!.setTexture(key, this.dirFrame()).setDepth(d); }
    else            { this[prop] = this.makeLayer(key, d); }
  }

  private changeDir(delta: number) {
    const idx = DIR_CYCLE.indexOf(this.previewDir);
    this.previewDir = DIR_CYCLE[(idx + delta + DIR_CYCLE.length) % DIR_CYCLE.length];
    void DIR_LABEL_KEYS; // i18n keys available if needed later
    this.pvBody.setFrame(this.dirFrame());
    this.pvShirt?.setFrame(this.dirFrame());
    this.pvPants?.setFrame(this.dirFrame());
    this.pvShoe?.setFrame(this.dirFrame());
    this.pvHair?.setFrame(this.dirFrame());
  }

  private getSelected(id: string): string | null {
    switch (id) {
      case 'hair':  return this.appearance.hairKey;
      case 'body':  return this.appearance.bodyKey;
      case 'shirt': return this.appearance.shirtKey;
      case 'pants': return this.appearance.pantsKey;
      case 'shoe':  return this.appearance.shoeKey;
      default:      return null;
    }
  }

  private selectOption(cat: CatDef, key: string, rowY: number) {
    switch (cat.id) {
      case 'body':  this.appearance.bodyKey  = key; this.pvBody.setTexture(key, this.dirFrame()); break;
      case 'shirt': this.appearance.shirtKey = key; this.setOrCreate('pvShirt', key, 4); break;
      case 'pants': this.appearance.pantsKey = key; this.setOrCreate('pvPants', key, 5); break;
      case 'shoe':  this.appearance.shoeKey  = key; this.setOrCreate('pvShoe',  key, 6); break;
    }
    this.buildRow(cat, rowY);
  }

  private randomize() {
    const pick = <T extends { key: string }>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

    const b  = pick(BODY_OPTIONS);  this.appearance.bodyKey  = b.key;  this.pvBody.setTexture(b.key, this.dirFrame());
    const h  = pick(HAIR_OPTIONS);  this.appearance.hairKey  = h.key;  this.setOrCreate('pvHair',  h.key, h.key.includes('long') ? 2 : 7);
    const s  = pick(SHIRT_OPTIONS); this.appearance.shirtKey = s.key;  this.setOrCreate('pvShirt', s.key, 4);
    const p  = pick(PANTS_OPTIONS); this.appearance.pantsKey = p.key;  this.setOrCreate('pvPants', p.key, 5);
    const sh = pick(SHOE_OPTIONS);  this.appearance.shoeKey  = sh.key; this.setOrCreate('pvShoe',  sh.key, 6);

    // Scroll non-hair categories to show selected option
    for (const cat of this.catDefs) {
      if (cat.id === 'hair') continue;
      const selKey = this.getSelected(cat.id);
      const idx    = cat.opts.findIndex(o => o.key === selKey);
      if (idx >= 0) this.scrollOffsets[cat.id] = Math.max(0, Math.min(idx, cat.opts.length - N_VISIBLE));
    }

    // Close sub-panel if open
    this.closeHairVariants();
    this.rebuildAllRows();
  }

  private rebuildAllRows() {
    for (let i = 0; i < this.catDefs.length; i++)
      this.buildRow(this.catDefs[i], this.rowStartY + i * this.rowH);
  }

  private confirm() {
    this.scene.start('OverworldScene', { heroAppearance: this.appearance });
  }
}
