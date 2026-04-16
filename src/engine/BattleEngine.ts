import {
  IBattleState, IUnit, IHero,
  BehaviorState, Faction, TerrainType,
  TERRAIN_SPEED, Position, RaceType, RACE_BASE_STATS,
  FormationType, Squad, HeroAppearance,
} from '../types/types';
import { Pathfinder } from './Pathfinder';

const COMBAT_RANGE    = 2;
const ATTACK_INTERVAL = 1.0;
const FLEE_THRESHOLD  = 25;
const FLEE_SPEED_MULT = 1.5;
const REST_TRIGGER_HP = 50;
const HERO_TARGET_ID   = '__hero__';
// Raw race speed stats are for overworld travel. This scale brings Wolves (8) to 2 tiles/sec.
const BATTLE_SPEED_SCALE = 0.25;

// ─── Lord AI ─────────────────────────────────────────────────────────────────

type LordTactic =
  | 'MERKEZ_SALDIRI' | 'SIMSEK_HUCUM' | 'CEKIC_ORS'
  | 'DALGA_SALDIRI'  | 'KISKAC'       | 'TASFIYE'
  | 'KALE_DUVARI'    | 'GERI_CEKILME' | 'SAVUNMA_HATTI'
  | 'KARSI_BASKI'    | 'YIPRATMA'     | 'PUSU_HAZIRLIGI';

type PowerState = 'offensive' | 'balanced' | 'defensive';

const ATK_TACTICS: LordTactic[] = ['MERKEZ_SALDIRI','SIMSEK_HUCUM','CEKIC_ORS','DALGA_SALDIRI','KISKAC','TASFIYE'];
const DEF_TACTICS: LordTactic[] = ['KALE_DUVARI','GERI_CEKILME','SAVUNMA_HATTI','KARSI_BASKI','YIPRATMA','PUSU_HAZIRLIGI'];
const BAL_TACTICS: LordTactic[] = [...ATK_TACTICS.filter(t => t !== 'SIMSEK_HUCUM'), ...DEF_TACTICS];

class LordCommander {
  private tactic: LordTactic;
  private powerState: PowerState;
  private reformCount = 0;
  private readonly MAX_REFORMS = 2;
  private reformActive = false;
  private reformTimer   = 0;
  private chaosMode     = false;
  private commandTimer  = 0;
  private tacticsTimer  = 0;
  private wavePhase     = 0;
  private waveTimer     = 0;
  private yipratmaPhase = 0;
  private yipratmaTimer = 0;
  private readonly COMMAND_INTERVAL   = 3.0;
  private readonly TACTIC_DURATION    = 40.0;
  private readonly WAVE_PHASE_DUR     = 15.0;
  private readonly YIPRATMA_PHASE_DUR = 12.0;
  private initialEnemyCount: number;
  private readonly lordBias: number;
  private readonly neverDefensive: boolean;

  constructor(state: IBattleState, lordBias = 0, neverDefensive = false) {
    this.lordBias = lordBias;
    this.neverDefensive = neverDefensive;

    const lordUnits   = state.units.filter(u => u.faction === Faction.ENEMY);
    const playerUnits = state.units.filter(u => u.faction === Faction.PLAYER);
    this.initialEnemyCount = lordUnits.length;

    this.powerState = this.calcPowerState(lordUnits, playerUnits, state.hero);
    this.tactic     = this.pickTactic();
  }

  private powerScore(units: IUnit[]): number {
    return units.reduce((s, u) => s + u.level * (u.maxHp / 100 + u.damage / 10), 0);
  }

  private calcPowerState(lordUnits: IUnit[], playerUnits: IUnit[], hero: IHero): PowerState {
    const lordPower   = this.powerScore(lordUnits);
    const playerPower = this.powerScore(playerUnits)
      + (hero.hp > 0 ? (hero.maxHp / 100 + hero.damage / 10) * 5 : 0);
    const ratio = (playerPower / (lordPower || 1)) + this.lordBias;
    if (this.neverDefensive) return ratio < 1.0 ? 'offensive' : 'balanced';
    return ratio > 1.2 ? 'defensive' : ratio < 0.8 ? 'offensive' : 'balanced';
  }

  private pickTactic(): LordTactic {
    const pool = this.powerState === 'offensive' ? ATK_TACTICS
               : this.powerState === 'defensive' ? DEF_TACTICS
               : BAL_TACTICS;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private computeFormationAnchor(state: IBattleState): {
    anchorX: number; anchorY: number;
    fwdX: number; fwdY: number;
    perpX: number; perpY: number;
  } {
    const enemies = state.units.filter(u => u.faction === Faction.ENEMY && u.hp > 0);
    const players = state.units.filter(u => u.faction === Faction.PLAYER && u.hp > 0);
    const gW = state.gridW, gH = state.gridH;

    let ex = gW * 0.8, ey = gH * 0.5;
    if (enemies.length > 0) {
      ex = enemies.reduce((s, u) => s + u.position.x, 0) / enemies.length;
      ey = enemies.reduce((s, u) => s + u.position.y, 0) / enemies.length;
    }

    const allPlayers: IUnit[] = state.hero.hp > 0
      ? [...players, { position: state.hero.position } as IUnit] : [...players];
    let px = gW * 0.2, py = gH * 0.5;
    if (allPlayers.length > 0) {
      px = allPlayers.reduce((s, u) => s + u.position.x, 0) / allPlayers.length;
      py = allPlayers.reduce((s, u) => s + u.position.y, 0) / allPlayers.length;
    }

    // Forward unit vector: enemy centroid → player centroid
    const ddx = px - ex, ddy = py - ey;
    const dist = Math.hypot(ddx, ddy) || 1;
    const fwdX = ddx / dist, fwdY = ddy / dist;

    // Perpendicular (rotate fwd 90° CCW)
    const perpX = -fwdY, perpY = fwdX;

    // Detect flank pressure: are most player units to one side of our forward axis?
    let flankBias = 0;
    if (players.length > 0) {
      flankBias = players.reduce((s, u) =>
        s + ((u.position.x - ex) * perpX + (u.position.y - ey) * perpY), 0,
      ) / players.length;
    }
    const shift = Math.max(-10, Math.min(10, flankBias * 0.4));
    return {
      anchorX: ex + perpX * shift,
      anchorY: ey + perpY * shift,
      fwdX, fwdY, perpX, perpY,
    };
  }

  update(dt: number, state: IBattleState): void {
    if (this.chaosMode) return;

    // Check commander
    if (!state.units.some(u => u.isCommander && u.hp > 0)) {
      this.chaosMode = true;
      for (const u of state.units) {
        if (u.faction === Faction.ENEMY) { u.playerCommand = undefined; u.path = []; }
      }
      return;
    }

    const enemies       = state.units.filter(u => u.faction === Faction.ENEMY && u.hp > 0);
    const survivalRatio = enemies.length / (this.initialEnemyCount || 1);

    if (!this.reformActive && survivalRatio < 0.70 && this.reformCount < this.MAX_REFORMS) {
      this.triggerReform(state);
    }

    if (this.reformActive) {
      this.reformTimer += dt;
      if (this.reformTimer >= 8.0) {
        this.reformActive = false;
        this.reformTimer  = 0;
        const le = state.units.filter(u => u.faction === Faction.ENEMY && u.hp > 0);
        const lp = state.units.filter(u => u.faction === Faction.PLAYER && u.hp > 0);
        this.powerState = this.calcPowerState(le, lp, state.hero);
        this.tactic = this.pickTactic();
      }
      return;
    }

    this.tacticsTimer  += dt;
    this.waveTimer     += dt;
    this.yipratmaTimer += dt;

    if (this.tacticsTimer >= this.TACTIC_DURATION) {
      this.tacticsTimer = 0;
      const le = state.units.filter(u => u.faction === Faction.ENEMY && u.hp > 0);
      const lp = state.units.filter(u => u.faction === Faction.PLAYER && u.hp > 0);
      this.powerState = this.calcPowerState(le, lp, state.hero);
      this.tactic = this.pickTactic();
    }
    if (this.waveTimer >= this.WAVE_PHASE_DUR) {
      this.waveTimer = 0; this.wavePhase = (this.wavePhase + 1) % 3;
    }
    if (this.yipratmaTimer >= this.YIPRATMA_PHASE_DUR) {
      this.yipratmaTimer = 0; this.yipratmaPhase = (this.yipratmaPhase + 1) % 2;
    }

    this.commandTimer += dt;
    if (this.commandTimer >= this.COMMAND_INTERVAL) {
      this.commandTimer = 0;
      this.executeTactic(state);
    }
  }

  private triggerReform(state: IBattleState): void {
    this.reformActive = true;
    this.reformTimer  = 0;
    this.reformCount++;

    const enemies = state.units.filter(u => u.faction === Faction.ENEMY && u.hp > 0);
    const players = state.units.filter(u => u.faction === Faction.PLAYER && u.hp > 0);
    const gW = state.gridW, gH = state.gridH;

    let ex = gW * 0.8, ey = gH * 0.5;
    if (enemies.length > 0) {
      ex = enemies.reduce((s, u) => s + u.position.x, 0) / enemies.length;
      ey = enemies.reduce((s, u) => s + u.position.y, 0) / enemies.length;
    }
    let px = gW * 0.2, py = gH * 0.5;
    if (players.length > 0) {
      px = players.reduce((s, u) => s + u.position.x, 0) / players.length;
      py = players.reduce((s, u) => s + u.position.y, 0) / players.length;
    }

    // Retreat: step 12 tiles away from the player centroid
    const ddx = ex - px, ddy = ey - py;
    const d = Math.hypot(ddx, ddy) || 1;
    const rx = Math.max(1, Math.min(gW - 1, ex + (ddx / d) * 12));
    const ry = Math.max(1, Math.min(gH - 1, ey + (ddy / d) * 4));

    for (const u of state.units) {
      if (u.faction === Faction.ENEMY && u.hp > 0) {
        u.playerCommand = {
          x: Math.max(0.5, Math.min(gW - 0.5, rx + (Math.random() - 0.5) * 4)),
          y: Math.max(0.5, Math.min(gH - 0.5, ry + (Math.random() - 0.5) * 8)),
        };
        u.path = []; u.target = null; u.state = BehaviorState.IDLE;
      }
    }
  }

  private executeTactic(state: IBattleState): void {
    const gW = state.gridW, gH = state.gridH;
    const { anchorX, anchorY, fwdX, fwdY, perpX, perpY } = this.computeFormationAnchor(state);

    const center = state.units.filter(u => u.faction === Faction.ENEMY && u.hp > 0 && u.groupTag === 'center');
    const north  = state.units.filter(u => u.faction === Faction.ENEMY && u.hp > 0 && u.groupTag === 'north');
    const south  = state.units.filter(u => u.faction === Faction.ENEMY && u.hp > 0 && u.groupTag === 'south');

    const aim = (group: IUnit[], tx: number, ty: number) => {
      group.forEach((u, i) => {
        const off = ((i % 2 === 0 ? 1 : -1) * Math.floor(i / 2)) * 1.2;
        u.playerCommand = {
          x: Math.max(0.5, Math.min(gW - 0.5, tx)),
          y: Math.max(0.5, Math.min(gH - 0.5, ty + off)),
        };
        u.path = [];
      });
    };

    // Aim relative to formation anchor; fwd = toward player, perp = left flank
    const aimRel = (group: IUnit[], fwdOff: number, perpOff: number) => {
      aim(group,
        anchorX + fwdX * fwdOff + perpX * perpOff,
        anchorY + fwdY * fwdOff + perpY * perpOff,
      );
    };

    switch (this.tactic) {
      case 'MERKEZ_SALDIRI':
        aimRel(center, 50,   0);
        aimRel(north,  45,  20);
        aimRel(south,  45, -20);
        break;

      case 'SIMSEK_HUCUM': {
        const players = state.units.filter(u => u.faction === Faction.PLAYER && u.hp > 0);
        const allPl: IUnit[] = state.hero.hp > 0
          ? [...players, { position: state.hero.position } as IUnit] : [...players];
        const px = allPl.length > 0
          ? allPl.reduce((s, u) => s + u.position.x, 0) / allPl.length
          : anchorX + fwdX * 60;
        const py = allPl.length > 0
          ? allPl.reduce((s, u) => s + u.position.y, 0) / allPl.length
          : anchorY + fwdY * 60;
        [...center, ...north, ...south].forEach(u => {
          u.playerCommand = {
            x: Math.max(0.5, Math.min(gW - 0.5, px)),
            y: Math.max(0.5, Math.min(gH - 0.5, py + (Math.random() - 0.5) * 4)),
          };
          u.path = [];
        });
        break;
      }

      case 'CEKIC_ORS':
        aimRel(center, 20,   0);
        aimRel(north,  55,  45);
        aimRel(south,  55, -45);
        break;

      case 'DALGA_SALDIRI': {
        const groups = [center, north, south];
        groups.forEach((g, idx) => aimRel(g, idx === this.wavePhase ? 55 : 10, (idx - 1) * 18));
        break;
      }

      case 'KISKAC':
        aimRel(center, 25,   0);
        aimRel(north,  45,  55);
        aimRel(south,  45, -55);
        break;

      case 'TASFIYE': {
        const players = state.units.filter(u => u.faction === Faction.PLAYER && u.hp > 0);
        if (players.length > 0) {
          const sorted  = [...players].sort((a, b) => a.hp - b.hp);
          const weakest = sorted.slice(0, Math.max(1, Math.floor(sorted.length / 4)));
          const tx = weakest.reduce((s, u) => s + u.position.x, 0) / weakest.length;
          const ty = weakest.reduce((s, u) => s + u.position.y, 0) / weakest.length;
          aim(center, tx,     ty);
          aim(north,  tx,     ty - 4);
          aim(south,  tx,     ty + 4);
        }
        break;
      }

      case 'KALE_DUVARI':
        aimRel(center, -5,   0);
        aimRel(north,  -5,  20);
        aimRel(south,  -5, -20);
        break;

      case 'GERI_CEKILME':
        aimRel(center, -15,   0);
        aimRel(north,  -15,  10);
        aimRel(south,  -15, -10);
        break;

      case 'SAVUNMA_HATTI': {
        const all = [...center, ...north, ...south];
        all.forEach((u, i) => {
          const t = all.length > 1 ? i / (all.length - 1) : 0.5;
          const spread = (t - 0.5) * (gH * 0.8);
          u.playerCommand = {
            x: Math.max(0.5, Math.min(gW - 0.5, anchorX + fwdX * (-5) + perpX * spread)),
            y: Math.max(0.5, Math.min(gH - 0.5, anchorY + fwdY * (-5) + perpY * spread)),
          };
          u.path = [];
        });
        break;
      }

      case 'KARSI_BASKI':
        aimRel(center, 30,   0);
        aimRel(north,  30,  35);
        aimRel(south,  30, -35);
        break;

      case 'YIPRATMA':
        aimRel(center, 10,   0);
        if (this.yipratmaPhase === 0) {
          aimRel(north, 35,  25);
          aimRel(south, 10, -25);
        } else {
          aimRel(north, 10,  25);
          aimRel(south, 35, -25);
        }
        break;

      case 'PUSU_HAZIRLIGI':
        aimRel(center,  5,   0);
        aimRel(north,  30,  60);
        aimRel(south,  30, -60);
        break;
    }
  }
}

// ─── Engine ───────────────────────────────────────────────────────────────────

function lordBiasFromKey(cityId: string): { bias: number; neverDefensive: boolean } {
  const idx = parseInt(cityId.replace('city_', ''), 10);
  const lordKeys = ['maren', 'sera', 'keth', 'durran', 'silas', 'ashra'];
  const lordId = lordKeys[isNaN(idx) ? 0 : idx] ?? 'maren';
  const table: Record<string, { bias: number; neverDefensive: boolean }> = {
    maren:  { bias:  0.0, neverDefensive: false }, // balanced
    sera:   { bias: -0.2, neverDefensive: false }, // slightly aggressive
    keth:   { bias:  0.2, neverDefensive: false }, // cautious
    durran: { bias: -0.5, neverDefensive: true  }, // always attacks
    silas:  { bias:  0.3, neverDefensive: false }, // defensive
    ashra:  { bias: -0.3, neverDefensive: false }, // aggressive
  };
  return table[lordId] ?? { bias: 0.0, neverDefensive: false };
}

export class BattleEngine {
  private state: IBattleState;
  private lordCommander?: LordCommander;
  private banditAI      = false;
  private banditTimer   = 0;
  private readonly BANDIT_MARCH_INTERVAL = 4.0;
  private _flagMode     = false;

  constructor(state: IBattleState, enemyAI?: 'bandit' | 'lord', lordCityId?: string) {
    this.state = state;
    if (enemyAI === 'lord') {
      const { bias, neverDefensive } = lordBiasFromKey(lordCityId ?? '');
      this.lordCommander = new LordCommander(state, bias, neverDefensive);
    }
    if (enemyAI === 'bandit') this.banditAI = true;
  }

  getState(): IBattleState { return this.state; }

  private marchBandits(): void {
    const { units, gridH } = this.state;
    for (const u of units) {
      if (u.faction !== Faction.ENEMY || u.hp <= 0 || u.target) continue;
      const tx = Math.max(2, u.position.x - 15);
      const ty = Math.max(1, Math.min(gridH - 1, u.position.y + (Math.random() - 0.5) * 4));
      u.playerCommand = { x: tx, y: ty };
      u.path = [];
    }
  }

  update(dt: number): void {
    if (this.state.phase !== 'BATTLE') return;

    const { units, hero, grid, gridW, gridH } = this.state;

    // AI systems
    if (this.lordCommander) this.lordCommander.update(dt, this.state);
    if (this.banditAI) {
      this.banditTimer += dt;
      if (this.banditTimer >= this.BANDIT_MARCH_INTERVAL) {
        this.banditTimer = 0;
        this.marchBandits();
      }
    }

    // Flag mode: continuously mark units in charisma radius as followers
    if (this._flagMode) {
      const r2 = hero.charismaRadius * hero.charismaRadius;
      for (const unit of units) {
        if (unit.faction !== Faction.PLAYER || unit.hp <= 0) continue;
        const dx = unit.position.x - hero.position.x;
        const dy = unit.position.y - hero.position.y;
        unit.followHero = (dx * dx + dy * dy) <= r2;
      }
    }

    // followHero: units with flag move toward hero each tick (skips ATTACK/FLEE)
    for (const unit of units) {
      if (unit.followHero && unit.faction === Faction.PLAYER &&
          unit.state !== BehaviorState.FLEE && unit.state !== BehaviorState.ATTACK) {
        unit.playerCommand = { x: hero.position.x, y: hero.position.y };
      }
    }

    for (const unit of units) this.updateCourage(unit, units, hero, dt);
    for (const unit of units) this.updateBehavior(unit, units, hero);
    for (const unit of units) this.moveUnit(unit, dt, grid, gridW, gridH, units, hero);
    this.moveHero(hero, dt, grid, gridW, gridH);
    this.processRest(units, dt);
    this.processCombat(units, hero, dt);
    this.processHeroAttack(hero, units, dt);
    this.removeDead();
    this.checkResult();

    for (const u of this.state.units) {
      if (u.hitFlash && u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
    }

    this.state.elapsedTime += dt;
  }

  setHeroTarget(tile: Position): void {
    const { grid, gridW, gridH } = this.state;
    if (Pathfinder.isBlocked(grid, Math.floor(tile.x), Math.floor(tile.y), gridW, gridH)) return;
    this.state.hero.targetTile = { x: Math.floor(tile.x), y: Math.floor(tile.y) };
    this.state.hero.path = [];
  }

  setUnitCommands(ids: string[], dest: Position): void {
    const { grid, gridW, gridH } = this.state;
    const tx = Math.floor(dest.x), ty = Math.floor(dest.y);
    if (Pathfinder.isBlocked(grid, tx, ty, gridW, gridH)) return;
    for (const unit of this.state.units) {
      if (ids.includes(unit.id) && unit.faction === Faction.PLAYER) {
        unit.playerCommand = { x: tx + 0.5, y: ty + 0.5 };
        unit.path = [];
      }
    }
  }

  getSelectedUnitsAt(worldX: number, worldY: number, tileW: number, tileH: number): string[] {
    const gx = worldX / tileW, gy = worldY / tileH;
    return this.state.units
      .filter(u => u.faction === Faction.PLAYER && u.hp > 0
        && Math.abs(u.position.x - gx) < 0.7
        && Math.abs(u.position.y - gy) < 0.7)
      .map(u => u.id);
  }

  getSquadUnits(squadId: string): IUnit[] {
    return this.state.units.filter(u => u.squadId === squadId && u.faction === Faction.PLAYER && u.hp > 0);
  }

  setSquadPositions(squadId: string, positions: Position[]): void {
    const units = this.getSquadUnits(squadId);
    units.forEach((unit, i) => {
      const pos = positions[i] ?? positions[positions.length - 1];
      unit.playerCommand = pos;
      unit.path = [];
    });
  }

  setSquadFormation(squadId: string, formation: FormationType): void {
    const units = this.getSquadUnits(squadId);
    if (!units.length) return;
    const cx = units.reduce((s, u) => s + u.position.x, 0) / units.length;
    const cy = units.reduce((s, u) => s + u.position.y, 0) / units.length;
    const positions = calcFormationPositions({ x: cx, y: cy }, { x: 1, y: 0 }, units.length, formation);
    units.forEach((unit, i) => {
      unit.formationType = formation;
      unit.playerCommand = positions[i];
      unit.path = [];
    });
  }

  getArmyMorale(): number {
    const pl = this.state.units.filter(u => u.faction === Faction.PLAYER && u.hp > 0);
    if (!pl.length) return 0;
    return Math.round(pl.reduce((s, u) => s + u.courage, 0) / pl.length);
  }

  /** Toggles flag mode. When active, all units within charisma radius follow hero continuously. */
  setFlagMode(active: boolean): void {
    this._flagMode = active;
    if (!active) {
      for (const unit of this.state.units) unit.followHero = false;
    }
  }

  get flagModeActive(): boolean { return this._flagMode; }

  // ─── Courage (smoothly lerps toward target at 20pts/sec) ─────────────────

  private updateCourage(unit: IUnit, all: IUnit[], hero: IHero, dt: number): void {
    const base = RACE_BASE_STATS[unit.race].courage;

    const hpLostFrac   = 1 - unit.hp / unit.maxHp;
    const woundPenalty = -Math.floor(hpLostFrac / 0.2) * 10;

    const sight2 = unit.sight * unit.sight;
    let allies = 0, enemies = 0;
    for (const o of all) {
      if (o.hp <= 0) continue;
      const dx = o.position.x - unit.position.x;
      const dy = o.position.y - unit.position.y;
      if (dx * dx + dy * dy > sight2) continue;
      o.faction === unit.faction ? allies++ : enemies++;
    }

    let ratioMod = 0;
    const total = allies + enemies;
    if (total > 0) {
      const r = allies / total;
      if      (r > 0.6) ratioMod =  15;
      else if (r < 0.2) ratioMod = -30;
      else if (r < 0.4) ratioMod = -15;
    }

    let heroBonus = 0;
    if (unit.faction === Faction.PLAYER && hero.hp > 0) {
      const dx = hero.position.x - unit.position.x;
      const dy = hero.position.y - unit.position.y;
      if (dx * dx + dy * dy <= hero.charismaRadius * hero.charismaRadius) {
        heroBonus = hero.courageBonus;
      }
    }

    // Lerp toward target — prevents instant courage spikes from kills/reinforcements
    const target = Math.max(0, Math.min(100, base + woundPenalty + ratioMod + heroBonus));
    const diff   = target - unit.courage;
    const step   = 20 * dt;
    unit.courage  = Math.abs(diff) <= step ? target : unit.courage + Math.sign(diff) * step;
  }

  // ─── Behavior ─────────────────────────────────────────────────────────────

  private updateBehavior(unit: IUnit, all: IUnit[], hero: IHero): void {
    const enemy = this.findNearestEnemy(unit, all, hero);

    // FLEE exit
    if (unit.state === BehaviorState.FLEE) {
      if (!enemy || unit.courage > FLEE_THRESHOLD) {
        unit.state = BehaviorState.IDLE;
        unit.target = null;
        unit.path   = [];
        // playerCommand preserved — moveUnit will resume it
      }
      return;
    }

    // REST exit
    if (unit.state === BehaviorState.REST) {
      if (enemy || unit.hp >= unit.maxHp) {
        unit.state = BehaviorState.IDLE;
        unit.target = null;
      }
      return;
    }

    // FLEE entry
    if (enemy && unit.courage <= FLEE_THRESHOLD) {
      unit.state = BehaviorState.FLEE;
      unit.target = null;
      unit.path   = [];
      return;
    }

    // REST entry (thesis: flat 50 HP trigger)
    if (!enemy && unit.hp < REST_TRIGGER_HP) {
      unit.state = BehaviorState.REST;
      unit.target = null;
      unit.path   = [];
      return;
    }

    if (!enemy) {
      // Defensive formations hold position
      if (unit.formationType === 'shield_wall' || unit.formationType === 'square') {
        unit.state  = BehaviorState.IDLE;
        unit.target = null;
        unit.path   = [];
        return;
      }
      unit.state  = BehaviorState.IDLE;
      unit.target = null;
      return;
    }

    // Player units drop their move command when engaging — companions keep theirs (player can redirect them).
    // Enemy units keep their AI-issued command so they resume their group march after each kill.
    if (unit.faction === Faction.PLAYER && !unit.spriteKey) {
      unit.playerCommand = undefined;
    }

    const targetPos = this.getTargetPos(enemy, all, hero);
    if (!targetPos) { unit.state = BehaviorState.IDLE; unit.target = null; return; }

    const dx = targetPos.x - unit.position.x;
    const dy = targetPos.y - unit.position.y;
    const d2 = dx * dx + dy * dy;

    if (d2 <= COMBAT_RANGE * COMBAT_RANGE) {
      unit.state  = BehaviorState.ATTACK;
      unit.target = enemy;
      unit.path   = [];
    } else {
      unit.state  = BehaviorState.IDLE; // moveUnit handles chase
      unit.target = enemy;
    }
  }

  private findNearestEnemy(unit: IUnit, all: IUnit[], hero: IHero): string | null {
    const sight2 = unit.sight * unit.sight;
    let nearestId: string | null = null;
    let minD2 = Infinity;

    for (const o of all) {
      if (o.faction === unit.faction || o.hp <= 0) continue;
      const dx = o.position.x - unit.position.x;
      const dy = o.position.y - unit.position.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= sight2 && d2 < minD2) { minD2 = d2; nearestId = o.id; }
    }

    // Enemy units can see hero
    if (unit.faction === Faction.ENEMY && hero.hp > 0) {
      const dx = hero.position.x - unit.position.x;
      const dy = hero.position.y - unit.position.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= sight2 && d2 < minD2) { minD2 = d2; nearestId = HERO_TARGET_ID; }
    }

    return nearestId;
  }

  private getTargetPos(targetId: string, all: IUnit[], hero: IHero): Position | null {
    if (targetId === HERO_TARGET_ID) return hero.position;
    const t = all.find(u => u.id === targetId);
    return t && t.hp > 0 ? t.position : null;
  }

  // ─── Movement ─────────────────────────────────────────────────────────────

  private moveUnit(
    unit: IUnit, dt: number,
    grid: TerrainType[][], gridW: number, gridH: number,
    all: IUnit[], hero: IHero,
  ): void {
    if (unit.state === BehaviorState.REST || unit.state === BehaviorState.ATTACK) return;

    if (unit.state === BehaviorState.FLEE) {
      this.moveFlee(unit, dt, grid, gridW, gridH, all, hero);
      return;
    }

    let dest: Position | null = null;

    // Companions with an active command prioritize reaching their target position
    // over chasing enemies — enemy chasing only kicks in once the command is cleared
    if (unit.target && !(unit.spriteKey && unit.playerCommand)) {
      dest = this.getTargetPos(unit.target, all, hero);
      if (!dest) { unit.target = null; unit.path = []; }
    }

    if (!dest) {
      // Only player units move via playerCommand — enemies hold until they see someone
      if (unit.playerCommand) {
        const pc = unit.playerCommand;
        const dx = pc.x - unit.position.x, dy = pc.y - unit.position.y;
        if (Math.sqrt(dx * dx + dy * dy) < 0.9) {
          unit.playerCommand = undefined;
          unit.path = [];
          return;
        }
        dest = pc;
      } else {
        unit.path = [];
        return;
      }
    }

    const dtx = Math.floor(dest.x);
    const dty = Math.floor(dest.y);
    const pathEnd = unit.path.length > 0 ? unit.path[unit.path.length - 1] : null;

    if (!pathEnd || pathEnd.x !== dtx || pathEnd.y !== dty) {
      unit.path = Pathfinder.findPath(grid, unit.position, { x: dtx, y: dty }, gridW, gridH);
    }

    this.followPath(unit, dt, grid, gridW, gridH);
  }

  private moveHero(hero: IHero, dt: number, grid: TerrainType[][], gridW: number, gridH: number): void {
    if (!hero.targetTile && hero.path.length === 0) return;

    if (hero.targetTile) {
      const tt = hero.targetTile;
      const pathEnd = hero.path.length > 0 ? hero.path[hero.path.length - 1] : null;
      if (!pathEnd || pathEnd.x !== tt.x || pathEnd.y !== tt.y) {
        hero.path = Pathfinder.findPath(grid, hero.position, tt, gridW, gridH);
      }
      if (hero.path.length === 0) hero.targetTile = null;
    }

    if (!hero.path.length) return;

    const wp  = hero.path[0];
    const wpx = wp.x + 0.5, wpy = wp.y + 0.5;
    const spd = this.heroSpeed(hero, grid);
    if (spd === 0) return;

    const dx = wpx - hero.position.x;
    const dy = wpy - hero.position.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const step = spd * dt;

    if (dist <= step) {
      hero.position.x = wpx;
      hero.position.y = wpy;
      hero.path.shift();
    } else {
      hero.position.x += (dx / dist) * step;
      hero.position.y += (dy / dist) * step;
    }
  }

  private moveFlee(
    unit: IUnit, dt: number,
    grid: TerrainType[][], gridW: number, gridH: number,
    all: IUnit[], hero: IHero,
  ): void {
    let threatPos: Position | null = null;
    let minD2 = Infinity;

    for (const o of all) {
      if (o.faction === unit.faction || o.hp <= 0) continue;
      const dx = o.position.x - unit.position.x;
      const dy = o.position.y - unit.position.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD2) { minD2 = d2; threatPos = o.position; }
    }
    if (unit.faction === Faction.ENEMY && hero.hp > 0) {
      const dx = hero.position.x - unit.position.x;
      const dy = hero.position.y - unit.position.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD2) threatPos = hero.position;
    }

    if (!threatPos) return;

    const dx   = unit.position.x - threatPos.x;
    const dy   = unit.position.y - threatPos.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist === 0) return;

    // Thesis: flee speed uses base speed only — HP penalty is negated by adrenaline
    const xi  = Math.floor(unit.position.x);
    const yi  = Math.floor(unit.position.y);
    const ter = grid[yi]?.[xi] ?? TerrainType.MOUNTAIN;
    const tm  = TERRAIN_SPEED[TerrainType[ter]] ?? 0;
    const spd  = unit.baseSpeed * tm * FLEE_SPEED_MULT;
    const step = spd * dt;
    const base = Math.atan2(dy, dx);
    const halfW = gridW - 0.5;
    const halfH = gridH - 0.5;

    for (const off of [0, Math.PI / 8, -Math.PI / 8, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
      const a   = base + off;
      const raw_x = unit.position.x + Math.cos(a) * step;
      const raw_y = unit.position.y + Math.sin(a) * step;
      // Unit reaches map edge → fled off the battlefield
      if (raw_x < 0.5 || raw_x > halfW || raw_y < 0.5 || raw_y > halfH) {
        unit.hp = 0;
        return;
      }
      const nx = Math.max(0.5, Math.min(halfW, raw_x));
      const ny = Math.max(0.5, Math.min(halfH, raw_y));
      if (!Pathfinder.isBlocked(grid, Math.floor(nx), Math.floor(ny), gridW, gridH)) {
        unit.position.x = nx;
        unit.position.y = ny;
        return;
      }
    }
  }

  private followPath(unit: IUnit, dt: number, grid: TerrainType[][], gridW: number, gridH: number): void {
    void gridW; void gridH; // bounds already checked by Pathfinder
    if (!unit.path.length) return;
    const wp   = unit.path[0];
    const wpx  = wp.x + 0.5, wpy = wp.y + 0.5;
    const spd  = this.unitSpeed(unit, grid);
    if (spd === 0) return;

    const dx   = wpx - unit.position.x;
    const dy   = wpy - unit.position.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const step = spd * dt;

    if (dist <= step) {
      unit.position.x = wpx;
      unit.position.y = wpy;
      unit.path.shift();
    } else {
      unit.position.x += (dx / dist) * step;
      unit.position.y += (dy / dist) * step;
    }
  }

  // ─── Combat ───────────────────────────────────────────────────────────────

  private processRest(units: IUnit[], dt: number): void {
    for (const u of units) {
      if (u.state === BehaviorState.REST) u.hp = Math.min(u.maxHp, u.hp + 10 * dt);
    }
  }

  private processCombat(units: IUnit[], hero: IHero, dt: number): void {
    const pending = new Map<string, number>();

    for (const unit of units) {
      if (unit.state !== BehaviorState.ATTACK || !unit.target) continue;
      unit.attackCooldown -= dt;
      if (unit.attackCooldown > 0) continue;
      unit.attackCooldown = ATTACK_INTERVAL;

      // Attacking hero
      if (unit.target === HERO_TARGET_ID) {
        const dx = unit.position.x - hero.position.x;
        const dy = unit.position.y - hero.position.y;
        if (dx * dx + dy * dy <= COMBAT_RANGE * COMBAT_RANGE) {
          hero.hp = Math.max(0, hero.hp - unit.damage);
        }
        continue;
      }

      const target = units.find(u => u.id === unit.target);
      if (!target || target.hp <= 0) {
        unit.target = null;
        unit.state  = BehaviorState.IDLE;
        continue;
      }

      // Range check: target may have moved since updateBehavior ran this frame
      const tdx = unit.position.x - target.position.x;
      const tdy = unit.position.y - target.position.y;
      if (tdx * tdx + tdy * tdy > COMBAT_RANGE * COMBAT_RANGE) {
        unit.state = BehaviorState.IDLE;
        unit.path  = [];
        continue;
      }

      pending.set(target.id, (pending.get(target.id) ?? 0) + unit.damage);
    }

    // Simultaneous damage application
    for (const [id, dmg] of pending) {
      const t = units.find(u => u.id === id);
      if (t) { t.hp = Math.max(0, t.hp - dmg); t.hitFlash = 0.12; }
    }
  }

  private processHeroAttack(hero: IHero, units: IUnit[], dt: number): void {
    hero.attackCooldown -= dt;
    if (hero.attackCooldown > 0) return;

    let nearest: IUnit | null = null;
    let minD2 = COMBAT_RANGE * COMBAT_RANGE;

    for (const u of units) {
      if (u.faction === Faction.PLAYER || u.hp <= 0) continue;
      const dx = u.position.x - hero.position.x;
      const dy = u.position.y - hero.position.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= minD2) { minD2 = d2; nearest = u; }
    }

    if (nearest) {
      nearest.hp = Math.max(0, nearest.hp - hero.damage);
      nearest.hitFlash = 0.12;
      hero.attackCooldown = ATTACK_INTERVAL;
    }
  }

  private removeDead(): void {
    this.state.units = this.state.units.filter(u => u.hp > 0);
  }

  private checkResult(): void {
    const enemies = this.state.units.filter(u => u.faction === Faction.ENEMY);
    const players = this.state.units.filter(u => u.faction === Faction.PLAYER);

    if (enemies.length === 0) {
      this.state.phase = 'RESULT'; this.state.result = 'WIN'; return;
    }
    if (this.state.hero.hp <= 0 || players.length === 0) {
      this.state.phase = 'RESULT'; this.state.result = 'LOSE';
    }
  }

  // ─── Speed helpers ────────────────────────────────────────────────────────

  private unitSpeed(unit: IUnit, grid: TerrainType[][]): number {
    const xi  = Math.floor(unit.position.x);
    const yi  = Math.floor(unit.position.y);
    const ter = grid[yi]?.[xi] ?? TerrainType.MOUNTAIN;
    const tm  = TERRAIN_SPEED[TerrainType[ter]] ?? 0;
    const hpm = 0.5 + 0.5 * (unit.hp / unit.maxHp);
    return unit.baseSpeed * hpm * tm * BATTLE_SPEED_SCALE;
  }

  private heroSpeed(hero: IHero, grid: TerrainType[][]): number {
    const xi  = Math.floor(hero.position.x);
    const yi  = Math.floor(hero.position.y);
    const ter = grid[yi]?.[xi] ?? TerrainType.MOUNTAIN;
    const tm  = TERRAIN_SPEED[TerrainType[ter]] ?? 0;
    return hero.baseSpeed * tm * BATTLE_SPEED_SCALE;
  }
}

// ─── Factory ──────────────────────────────────────────────────────────────────

export interface CompanionBonuses {
  courageBonus:   number;
  speedBonus:     number;
  armyLimitBonus: number;
}

export interface BattleSetup {
  gridW: number;
  gridH: number;
  playerUnits: Array<{ race: RaceType; level: number; count: number }>;
  enemyUnits:  Array<{ race: RaceType; level: number; count: number }>;
  hero: { hp: number; maxHp: number; damage: number; speed: number; sight: number; charismaRadius: number; courageBonus: number };
  terrainContext?: TerrainType[];
  overworldDensity?: 'edge' | 'mid' | 'core';
  prebuiltGrid?: TerrainType[][];
  spawnCenters?: Array<{ groupIdx: number; cx: number; cy: number }>;
  squads?: Squad[];
  companionBonuses?: CompanionBonuses;
  companionIds?: string[];         // joined companion ids → spawned as special units in battle
  heroAppearance?: HeroAppearance; // for rendering only — passed to BattleScene
  returnScene?: string;
  campId?: string;
  enemyAI?: 'bandit' | 'lord';
  lordCityId?: string;             // for tracking lord recovery on win
}

export function createBattleState(setup: BattleSetup): IBattleState {
  const { gridW, gridH } = setup;
  const grid = setup.prebuiltGrid ?? generateBattleGrid(gridW, gridH, setup.terrainContext, setup.overworldDensity);
  const units: IUnit[] = [];
  let uid = 0;

  const cb = setup.companionBonuses;
  const squadsToSpawn = setup.squads && setup.squads.length > 0 ? setup.squads : null;

  if (squadsToSpawn) {
    let squadIdx = 0;
    for (const squad of squadsToSpawn) {
      const center = setup.spawnCenters?.find(sc => sc.groupIdx === squadIdx);
      const totalCount = squad.units.reduce((s, u) => s + u.count, 0);
      const formPositions = center
        ? calcFormationPositions(
            { x: center.cx, y: center.cy },
            { x: 1, y: 0 },
            totalCount,
            squad.formation,
          )
        : null;

      let posIdx = 0;
      for (const group of squad.units) {
        const stats       = unitStats(group.race, group.level);
        const unitCourage = cb ? Math.min(100, stats.courage + cb.courageBonus) : stats.courage;
        const unitSpeed   = cb ? stats.speed + cb.speedBonus : stats.speed;
        for (let i = 0; i < group.count; i++) {
          const formPos = formPositions?.[posIdx];
          const pos = formPos
            ? spawnNear(grid, formPos.x, formPos.y, gridW, gridH, uid)
            : center
              ? spawnNear(grid, center.cx, center.cy, gridW, gridH, uid)
              : spawnTile(grid, gridW, gridH, 'player', uid);
          units.push({
            id: `p_${uid++}`, race: group.race, faction: Faction.PLAYER,
            level: group.level, hp: stats.hp, maxHp: stats.hp,
            damage: stats.damage, baseSpeed: unitSpeed,
            sight: stats.sight, courage: unitCourage,
            state: BehaviorState.IDLE, target: null,
            position: { ...pos }, path: [], attackCooldown: 0,
            squadId: squad.id, formationType: squad.formation,
          });
          posIdx++;
        }
      }
      squadIdx++;
    }
  } else {
    for (let gi = 0; gi < setup.playerUnits.length; gi++) {
      const group  = setup.playerUnits[gi];
      const center = setup.spawnCenters?.find(sc => sc.groupIdx === gi);
      const stats  = unitStats(group.race, group.level);
      const unitCourage = cb ? Math.min(100, stats.courage + cb.courageBonus) : stats.courage;
      const unitSpeed   = cb ? stats.speed + cb.speedBonus : stats.speed;
      for (let i = 0; i < group.count; i++) {
        const pos = center
          ? spawnNear(grid, center.cx, center.cy, gridW, gridH, uid)
          : spawnTile(grid, gridW, gridH, 'player', uid);
        units.push({
          id: `p_${uid++}`, race: group.race, faction: Faction.PLAYER,
          level: group.level, hp: stats.hp, maxHp: stats.hp,
          damage: stats.damage, baseSpeed: unitSpeed,
          sight: stats.sight, courage: unitCourage,
          state: BehaviorState.IDLE, target: null,
          position: { ...pos }, path: [], attackCooldown: 0,
        });
      }
    }
  }

  for (const group of setup.enemyUnits) {
    const stats = unitStats(group.race, group.level);
    for (let i = 0; i < group.count; i++) {
      const pos = spawnTile(grid, gridW, gridH, 'enemy', uid);
      units.push({
        id: `e_${uid++}`, race: group.race, faction: Faction.ENEMY,
        level: group.level, hp: stats.hp, maxHp: stats.hp,
        damage: stats.damage, baseSpeed: stats.speed,
        sight: stats.sight, courage: stats.courage,
        state: BehaviorState.IDLE, target: null,
        position: { ...pos }, path: [], attackCooldown: 0,
      });
    }
  }

  // Assign lord group tags and mark commander
  if (setup.enemyAI === 'lord') {
    const enemyUnits = units.filter(u => u.faction === Faction.ENEMY);
    enemyUnits.sort((a, b) => a.position.y - b.position.y);
    const northCount = Math.floor(enemyUnits.length * 0.25);
    const southCount = Math.floor(enemyUnits.length * 0.25);
    enemyUnits.forEach((u, i) => {
      u.groupTag = i < northCount ? 'north'
        : i >= enemyUnits.length - southCount ? 'south'
        : 'center';
    });
    // First center unit becomes the commander (boosted stats + lord sprite)
    const commander = enemyUnits.find(u => u.groupTag === 'center');
    if (commander) {
      commander.isCommander = true;
      commander.hp     = Math.round(commander.hp     * 1.5);
      commander.maxHp  = commander.hp;
      commander.damage = Math.round(commander.damage * 1.3);
      if (setup.lordCityId) {
        const lordIdx  = parseInt(setup.lordCityId.replace('city_', ''), 10);
        const lordKeys = ['maren', 'sera', 'keth', 'durran', 'silas', 'ashra'];
        const lk = lordKeys[isNaN(lordIdx) ? 0 : lordIdx];
        if (lk) commander.spriteKey = `lord_${lk}`;
      }
    }
  }

  // Companion units — one strong fighter per joined companion
  if (setup.companionIds && setup.companionIds.length > 0) {
    for (const cid of setup.companionIds) {
      const pos = spawnTile(grid, gridW, gridH, 'player', uid);
      units.push({
        id: `companion_${uid++}`, race: RaceType.LEGATES, faction: Faction.PLAYER,
        level: 5, hp: 180, maxHp: 180,
        damage: 30, baseSpeed: 7,
        sight: 6, courage: 100,
        state: BehaviorState.IDLE, target: null,
        position: { ...pos }, path: [], attackCooldown: 0,
        spriteKey: `companion_${cid}`,
      });
    }
  }

  const hero: IHero = {
    hp: setup.hero.hp, maxHp: setup.hero.maxHp,
    damage: setup.hero.damage, baseSpeed: setup.hero.speed,
    sight: setup.hero.sight, charismaRadius: setup.hero.charismaRadius,
    courageBonus: setup.hero.courageBonus,
    faction: Faction.PLAYER,
    position: { x: 2, y: gridH / 2 },  // left side, vertical center (landscape layout)
    path: [], targetTile: null, attackCooldown: 0, attackTargetId: null,
  };

  return {
    grid, gridW, gridH, units, hero,
    elapsedTime: 0, phase: 'BATTLE', result: null,
    initialEnemyCount: units.filter(u => u.faction === Faction.ENEMY).length,
  };
}

function unitStats(race: RaceType, level: number) {
  const b = RACE_BASE_STATS[race];
  const l = Math.max(0, level - 1);
  return {
    hp:      Math.round(b.hp * (1 + 0.11 * l)),
    damage:  Math.round(b.damage * (1 + 0.11 * l)),
    speed:   b.speed + Math.floor(l / 2) * 0.5,
    courage: Math.min(100, b.courage + l * 2),
    sight:   b.sight,
  };
}

export function generateBattleGrid(
  w: number,
  h: number,
  contextTiles?: TerrainType[],
  overworldDensity?: 'edge' | 'mid' | 'core',
): TerrainType[][] {
  let forestW = 0.20, swampW = 0.15, mountainW = 0.08;

  if (contextTiles?.length) {
    const total = contextTiles.length;
    forestW   = contextTiles.filter(t => t === TerrainType.FOREST).length   / total;
    swampW    = contextTiles.filter(t => t === TerrainType.SWAMP).length    / total;
    mountainW = Math.min(0.15, contextTiles.filter(t => t === TerrainType.MOUNTAIN).length / total);
  }

  const densityMult = overworldDensity === 'core' ? 1.35
                    : overworldDensity === 'mid'  ? 1.00
                    :                               0.60;
  forestW   = Math.min(0.45, forestW   * densityMult);
  swampW    = Math.min(0.30, swampW    * densityMult);
  mountainW = Math.min(0.18, mountainW * densityMult);

  const grid: TerrainType[][] = Array.from({ length: h }, () =>
    new Array(w).fill(TerrainType.OPEN) as TerrainType[],
  );

  const inner = (w - 2) * (h - 2);
  const plant = (ter: TerrainType, n: number) => {
    for (let i = 0; i < n; i++) {
      const sx = 1 + Math.floor(Math.random() * (w - 2));
      const sy = 1 + Math.floor(Math.random() * (h - 2));
      grid[sy][sx] = ter;
    }
  };
  plant(TerrainType.FOREST,   Math.max(2, Math.round(forestW   * inner * 0.04)));
  plant(TerrainType.SWAMP,    Math.max(1, Math.round(swampW    * inner * 0.04)));
  plant(TerrainType.MOUNTAIN, Math.max(1, Math.round(mountainW * inner * 0.04)));

  const DIRS4 = [[0,1],[0,-1],[1,0],[-1,0]] as const;
  const growthChance: Partial<Record<TerrainType, number>> = {
    [TerrainType.FOREST]: 0.50, [TerrainType.SWAMP]: 0.45, [TerrainType.MOUNTAIN]: 0.38,
  };
  for (let iter = 0; iter < 8; iter++) {
    const next = grid.map(r => [...r]) as TerrainType[][];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const t = grid[y][x];
        if (t === TerrainType.OPEN) continue;
        const ch = growthChance[t] ?? 0.3;
        for (const [dx, dy] of DIRS4) {
          const nx = x + dx, ny = y + dy;
          if (nx < 1 || nx >= w - 1 || ny < 1 || ny >= h - 1) continue;
          if (next[ny][nx] === TerrainType.OPEN && Math.random() < ch) next[ny][nx] = t;
        }
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) grid[y][x] = next[y][x];
  }

  const trim = (ter: TerrainType, maxFrac: number) => {
    let cnt = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (grid[y][x] === ter) cnt++;
    let rem = cnt - Math.round(maxFrac * inner);
    if (rem <= 0) return;
    for (let y = 1; y < h - 1 && rem > 0; y++)
      for (let x = 1; x < w - 1 && rem > 0; x++)
        if (grid[y][x] === ter && Math.random() < 0.5) { grid[y][x] = TerrainType.OPEN; rem--; }
  };
  trim(TerrainType.FOREST, forestW);
  trim(TerrainType.SWAMP, swampW);
  trim(TerrainType.MOUNTAIN, mountainW);

  // Clear spawn corridors (x-axis landscape: player left, enemy right)
  // Corridors at vertical center to ensure clear paths at the spawn zones
  const midH = Math.floor(h / 2);
  for (let x = 1; x < Math.floor(w * 0.47); x++)
    for (let dy = -2; dy <= 2; dy++) { const cy = midH + dy; if (cy > 0 && cy < h - 1) grid[cy][x] = TerrainType.OPEN; }
  for (let x = Math.floor(w * 0.53); x < w - 1; x++)
    for (let dy = -2; dy <= 2; dy++) { const cy = midH + dy; if (cy > 0 && cy < h - 1) grid[cy][x] = TerrainType.OPEN; }

  return grid;
}

function spawnNear(grid: TerrainType[][], cx: number, cy: number, gridW: number, gridH: number, seed: number): Position {
  for (let r = 0; r <= 4; r++) {
    const steps = Math.max(1, r * 8);
    for (let s = 0; s < steps; s++) {
      const angle = (s / steps) * Math.PI * 2;
      const x = Math.round(cx + Math.cos(angle) * r);
      const y = Math.round(cy + Math.sin(angle) * r);
      if (x < 1 || x >= gridW - 1 || y < 1 || y >= gridH - 1) continue;
      if (grid[y]?.[x] !== TerrainType.MOUNTAIN) return { x: x + 0.5, y: y + 0.5 };
    }
  }
  return spawnTile(grid, gridW, gridH, 'player', seed);
}

function spawnTile(grid: TerrainType[][], gridW: number, gridH: number, side: 'player' | 'enemy', seed: number): Position {
  // Landscape x-axis: player LEFT (x < 45%), enemy RIGHT (x > 55%)
  // Zones are intentionally close — front-row units see each other immediately
  const xMin = side === 'player' ? 1                         : Math.floor(gridW * 0.55);
  const xMax = side === 'player' ? Math.floor(gridW * 0.44) : gridW - 2;
  const row  = 1 + (seed % (gridH - 2));
  for (let d = 0; d <= xMax - xMin; d++) {
    const x = xMin + ((seed + d) % (xMax - xMin + 1));
    const y = Math.max(1, Math.min(gridH - 2, row));
    if (grid[y]?.[x] !== TerrainType.MOUNTAIN) return { x: x + 0.5, y: y + 0.5 };
  }
  return { x: (side === 'player' ? 2 : gridW - 2) + 0.5, y: Math.floor(gridH / 2) + 0.5 };
}

// ─── Formation position calculator ────────────────────────────────────────────

export function calcFormationPositions(
  center: Position,
  facingDir: Position,
  count: number,
  formation: FormationType,
): Position[] {
  const len  = Math.sqrt(facingDir.x ** 2 + facingDir.y ** 2) || 1;
  const fd   = { x: facingDir.x / len, y: facingDir.y / len };
  const perp = { x: -fd.y, y: fd.x };
  const sp   = 1.0;

  switch (formation) {
    case 'line':
    case 'shield_wall': {
      return Array.from({ length: count }, (_, i) => {
        const off = (i - (count - 1) / 2) * sp;
        return { x: center.x + perp.x * off, y: center.y + perp.y * off };
      });
    }
    case 'square': {
      const side = Math.ceil(Math.sqrt(count));
      return Array.from({ length: count }, (_, i) => {
        const col = i % side;
        const row = Math.floor(i / side);
        return {
          x: center.x + perp.x * (col - side / 2) * sp + fd.x * row * sp,
          y: center.y + perp.y * (col - side / 2) * sp + fd.y * row * sp,
        };
      });
    }
    case 'skirmish': {
      return Array.from({ length: count }, (_, i) => {
        const off     = (i - (count - 1) / 2) * sp * 1.5;
        const scatter = ((i % 3) - 1) * sp * 0.5;
        return {
          x: center.x + perp.x * off + fd.x * scatter,
          y: center.y + perp.y * off + fd.y * scatter,
        };
      });
    }
    default:
      return Array.from({ length: count }, (_, i) => {
        const off = (i - (count - 1) / 2) * sp;
        return { x: center.x + perp.x * off, y: center.y + perp.y * off };
      });
  }
}
