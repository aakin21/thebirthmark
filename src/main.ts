import Phaser from 'phaser';
import { OverworldScene } from './scenes/OverworldScene';
import { BattleScene, buildTestBattleSetup } from './scenes/BattleScene';
import { CityScene } from './scenes/CityScene';
import { TavernaScene } from './scenes/TavernaScene';
import { DeployScene } from './scenes/DeployScene';
import { HeroStatScene } from './scenes/HeroStatScene';
import { ArmyScene } from './scenes/ArmyScene';
import { CityCenterScene } from './scenes/CityCenterScene';
import { HeroCreateScene } from './scenes/HeroCreateScene';
import { DialogueScene } from './scenes/DialogueScene';

class BootScene extends Phaser.Scene {
  constructor() { super({ key: 'BootScene' }); }

  preload() {
    this.load.image('overworld_map', 'assets/overworld/overworld_map.jpg');
    this.load.image('camp_marker',  'assets/overworld/camps/camp.png');
    this.load.image('taverna_1', 'assets/city/taverna_1.jpg');
    this.load.image('taverna_2', 'assets/city/taverna_2.jpg');
    this.load.image('taverna_3', 'assets/city/taverna_3.jpg');
    for (let i = 0; i < 6; i++)
      this.load.image(`city_center_${i}`, `assets/city/city_center_${i}.png`);
    const biomes  = ['plains', 'forest', 'mountain', 'swamp'];
    const density = ['edge', 'mid', 'core'];
    for (const b of biomes)
      for (const d of density)
        this.load.image(`terrain_${b}_${d}`, `assets/terrain/${b}_${d}.png`);

    // Companion battle spritesheets (64x64 frame, 13 cols)
    const companions = ['ihanetci', 'serel', 'aldric', 'mira', 'dagan', 'kael', 'lyra', 'voss', 'akin'];
    for (const c of companions)
      this.load.spritesheet(`companion_${c}`, `assets/companions/battle/${c}.png`,
        { frameWidth: 64, frameHeight: 64 });

    // Companion portraits
    for (const c of companions)
      this.load.image(`portrait_${c}`, `assets/companions/portraits/${c}_320x480.png`);

    // Lord portraits + battle spritesheets
    const lords = ['maren', 'sera', 'keth', 'durran', 'silas', 'ashra'];
    for (const l of lords)
      this.load.image(`portrait_lord_${l}`, `assets/lords/portraits/${l}_320x480.png`);
    for (const l of lords)
      this.load.spritesheet(`lord_${l}`, `assets/lords/battle/${l}.png`,
        { frameWidth: 64, frameHeight: 64 });
  }

  create() {
    const shiftDown = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT).isDown;
    if (shiftDown) {
      this.scene.start('BattleScene', buildTestBattleSetup());
    } else {
      this.scene.start('HeroCreateScene');
    }
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  backgroundColor: '#0a0a0a',
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 960,
    height: 600,
  },
  scene: [BootScene, HeroCreateScene, OverworldScene, CityCenterScene, CityScene, TavernaScene, DeployScene, BattleScene, HeroStatScene, ArmyScene, DialogueScene],
  input: { activePointers: 3 },
  render: { antialias: true, pixelArt: false },
});
