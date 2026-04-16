import Phaser from 'phaser';

// ─── Public types ─────────────────────────────────────────────────────────────

export interface DlgChoice {
  key:    string;   // emitted to returnScene via events.emit('dialogueChoice', key)
  label:  string;
  color?: string;   // hex string e.g. '#ff6666'
}

export interface DlgSceneData {
  returnScene:    string;          // scene key to emit event back to
  speakerName:    string;
  portraitKey:    string;
  backgroundKey?: string;          // optional – falls back to dark gradient
  text:           string;
  choices:        DlgChoice[];     // 1–3 choices stacked at the bottom
}

// ─── Scene ────────────────────────────────────────────────────────────────────

export class DialogueScene extends Phaser.Scene {

  private dlgData!: DlgSceneData;

  constructor() { super({ key: 'DialogueScene' }); }

  init(data: DlgSceneData) {
    this.dlgData = { ...data };
  }

  create() {
    const { width: W, height: H } = this.scale;
    const d = this.dlgData;

    // ── Background ────────────────────────────────────────────────────────
    if (d.backgroundKey && this.textures.exists(d.backgroundKey)) {
      this.add.image(W / 2, H / 2, d.backgroundKey)
        .setDisplaySize(W, H).setDepth(0);
    } else {
      const bg = this.add.graphics().setDepth(0);
      bg.fillGradientStyle(0x06030e, 0x06030e, 0x100820, 0x100820, 1);
      bg.fillRect(0, 0, W, H);
    }

    // Vignette
    const ov = this.add.graphics().setDepth(1);
    ov.fillStyle(0x000000, 0.52);
    ov.fillRect(0, 0, W, H);

    // ── Name bar (top) ────────────────────────────────────────────────────
    const NAME_H = 52;
    const nameBar = this.add.graphics().setDepth(2);
    nameBar.fillStyle(0x09060f, 0.97);
    nameBar.fillRect(0, 0, W, NAME_H);
    nameBar.lineStyle(2, 0xaa66ff, 0.55);
    nameBar.lineBetween(0, NAME_H, W, NAME_H);

    this.add.text(W / 2, NAME_H / 2, d.speakerName, {
      fontFamily: 'monospace', fontSize: '18px',
      color: '#ffd700', stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(3);

    // ── Portrait + dialogue text ──────────────────────────────────────────
    const CHOICE_H    = 72;
    const contentH    = H - NAME_H - d.choices.length * CHOICE_H;

    const portH = Math.min(contentH * 0.82, 260);
    const portW = Math.round(portH * (320 / 480));
    const portX = 24 + portW / 2;
    const portY = NAME_H + contentH / 2;

    if (this.textures.exists(d.portraitKey)) {
      // Drop shadow
      const shadow = this.add.graphics().setDepth(2);
      shadow.fillStyle(0x000000, 0.45);
      shadow.fillRect(portX - portW / 2 + 5, portY - portH / 2 + 5, portW, portH);

      this.add.image(portX, portY, d.portraitKey)
        .setDisplaySize(portW, portH)
        .setDepth(3);
    }

    // Text panel right of portrait
    const textX = 24 + portW + 20;
    const textW  = W - textX - 24;

    const textBg = this.add.graphics().setDepth(2);
    textBg.fillStyle(0x000000, 0.28);
    textBg.fillRoundedRect(textX - 10, NAME_H + 14, textW + 18, contentH - 28, 6);

    this.add.text(textX, NAME_H + 30, d.text, {
      fontFamily: 'monospace', fontSize: '13px',
      color: '#e8e4ff', stroke: '#000000', strokeThickness: 1,
      wordWrap: { width: textW }, lineSpacing: 8,
    }).setOrigin(0, 0).setDepth(4);

    // ── Choice buttons (stacked, full-width) ──────────────────────────────
    const choiceStartY = H - d.choices.length * CHOICE_H;

    const divGfx = this.add.graphics().setDepth(2);
    divGfx.lineStyle(1.5, 0x33114a, 1);
    divGfx.lineBetween(0, choiceStartY, W, choiceStartY);

    for (let i = 0; i < d.choices.length; i++) {
      const ch = d.choices[i];
      const cy = choiceStartY + i * CHOICE_H;

      const btnBg = this.add.graphics().setDepth(2);
      const drawBtn = (hover: boolean) => {
        btnBg.clear();
        btnBg.fillStyle(hover ? 0x1e0f40 : 0x0b0618, hover ? 0.97 : 0.92);
        btnBg.fillRect(0, cy, W, CHOICE_H - 1);
        btnBg.lineStyle(1, hover ? 0x8855cc : 0x2a1048, 0.9);
        btnBg.lineBetween(0, cy + CHOICE_H - 1, W, cy + CHOICE_H - 1);
      };
      drawBtn(false);

      // Left accent bar
      const accentColor = ch.color ? parseInt(ch.color.replace('#', ''), 16) : 0x7755cc;
      const accent = this.add.graphics().setDepth(3);
      accent.fillStyle(accentColor, 0.75);
      accent.fillRect(0, cy + 14, 4, CHOICE_H - 28);

      const lbl = this.add.text(W / 2, cy + CHOICE_H / 2, ch.label, {
        fontFamily: 'monospace', fontSize: '14px',
        color: ch.color ?? '#c8c0f8',
        stroke: '#000000', strokeThickness: 2,
      }).setOrigin(0.5).setDepth(4);

      const zone = this.add.zone(W / 2, cy + CHOICE_H / 2, W, CHOICE_H)
        .setDepth(5).setInteractive({ useHandCursor: true });

      zone.on('pointerover', () => { drawBtn(true);  lbl.setStyle({ color: '#ffffff' }); });
      zone.on('pointerout',  () => { drawBtn(false); lbl.setStyle({ color: ch.color ?? '#c8c0f8' }); });
      zone.on('pointerdown', () => {
        const parent = this.scene.get(d.returnScene);
        this.scene.stop();
        if (parent) parent.events.emit('dialogueChoice', ch.key);
      });
    }
  }
}
