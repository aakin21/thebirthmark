// ============================================================
// TERRAIN
// ============================================================

export enum TerrainType {
  OPEN     = 0,
  FOREST   = 1,
  SWAMP    = 2,
  MOUNTAIN = 3,
}

/** Tile'ın cluster içindeki yoğunluğu — komşu sayısına göre hesaplanır */
export type TileDensity = 'edge' | 'mid' | 'core';

export const TERRAIN_SPEED: Record<string, number> = {
  OPEN:     1.0,
  FOREST:   0.7,
  SWAMP:    0.5,
  MOUNTAIN: 0,
};

// Terrain tile colors for rendering
export const TERRAIN_COLOR: Record<TerrainType, number> = {
  [TerrainType.OPEN]:     0x8fae6b,
  [TerrainType.FOREST]:   0x2d5a27,
  [TerrainType.SWAMP]:    0x3d6b5a,
  [TerrainType.MOUNTAIN]: 0x6e6e6e,
};

export const TERRAIN_STROKE: Record<TerrainType, number> = {
  [TerrainType.OPEN]:     0x7a9c55,
  [TerrainType.FOREST]:   0x1e3d1a,
  [TerrainType.SWAMP]:    0x2a4d40,
  [TerrainType.MOUNTAIN]: 0x555555,
};

// ============================================================
// RACE / UNIT
// ============================================================

export enum RaceType {
  WOLVES   = 'WOLVES',
  PHARAOHS = 'PHARAOHS',
  BLADES   = 'BLADES',
  LEGATES  = 'LEGATES',
  RAVENS   = 'RAVENS',
}

export enum Faction {
  PLAYER = 'PLAYER',
  ENEMY  = 'ENEMY',
}

export enum BehaviorState {
  IDLE   = 'IDLE',
  ATTACK = 'ATTACK',
  FLEE   = 'FLEE',
  REST   = 'REST',
}

// Base stats at level 1
export const RACE_BASE_STATS: Record<RaceType, { hp: number; damage: number; speed: number; courage: number; sight: number }> = {
  [RaceType.WOLVES]:   { hp: 80,  damage: 15, speed: 8, courage: 90, sight: 14 },
  [RaceType.PHARAOHS]: { hp: 150, damage: 10, speed: 4, courage: 70, sight: 8  },
  [RaceType.BLADES]:   { hp: 60,  damage: 22, speed: 7, courage: 50, sight: 12 },
  [RaceType.LEGATES]:  { hp: 100, damage: 12, speed: 6, courage: 75, sight: 10 },
  [RaceType.RAVENS]:   { hp: 60,  damage: 8,  speed: 6, courage: 55, sight: 20 },
};

export function getScaledStats(race: RaceType, level: number) {
  const base = RACE_BASE_STATS[race];
  const l = Math.max(0, level - 1);
  return {
    hp:      Math.round(base.hp * (1 + 0.11 * l)),
    damage:  Math.round(base.damage * (1 + 0.11 * l)),
    speed:   base.speed + Math.floor(l / 2) * 0.5,
    courage: Math.min(100, base.courage + l * 2),
    sight:   base.sight,
  };
}

// Unit colors for rendering (player/enemy are tinted separately)
export const RACE_COLOR: Record<RaceType, { player: number; enemy: number }> = {
  [RaceType.WOLVES]:   { player: 0x4fc3f7, enemy: 0xf4511e },
  [RaceType.PHARAOHS]: { player: 0x80cbc4, enemy: 0xe57373 },
  [RaceType.BLADES]:   { player: 0xce93d8, enemy: 0xff8a65 },
  [RaceType.LEGATES]:  { player: 0x81d4fa, enemy: 0xef9a9a },
  [RaceType.RAVENS]:   { player: 0xb0bec5, enemy: 0xffcc02 },
};

export const RECRUIT_COST: Record<RaceType, { gold: number; wage: number }> = {
  [RaceType.RAVENS]:   { gold: 80,  wage: 3 },
  [RaceType.PHARAOHS]: { gold: 120, wage: 4 },
  [RaceType.LEGATES]:  { gold: 130, wage: 4 },
  [RaceType.BLADES]:   { gold: 150, wage: 5 },
  [RaceType.WOLVES]:   { gold: 180, wage: 6 },
};

// ============================================================
// UNIT & HERO INTERFACES
// ============================================================

export interface Position {
  x: number; // floating-point tile coordinate
  y: number;
}

export interface IUnit {
  id: string;
  race: RaceType;
  faction: Faction;
  level: number;
  hp: number;
  maxHp: number;
  damage: number;
  baseSpeed: number;
  sight: number;
  courage: number;
  state: BehaviorState;
  target: string | null;
  position: Position;
  path: Position[];
  attackCooldown: number;
  playerCommand?: Position;       // player-issued move target (overridden by combat)
  hitFlash?: number;              // seconds remaining for hit flash effect
  squadId?: string;               // which squad this unit belongs to
  formationType?: FormationType;  // inherited from squad
  spriteKey?: string;             // companion/special unit spritesheet key (overrides race color)
  isCommander?: boolean;          // lord army commander — death triggers chaos
  groupTag?: 'center' | 'north' | 'south'; // lord AI group assignment
  followHero?: boolean;           // IDLE unit tracks hero position (flag mechanic)
}

// ============================================================
// FORMATIONS & SQUADS
// ============================================================

export type FormationType = 'line' | 'shield_wall' | 'square' | 'skirmish';

export const FORMATION_LABELS: Record<FormationType, string> = {
  line:        'Hucum',
  shield_wall: 'Kalkan',
  square:      'Kare',
  skirmish:    'Dagitik',
};

export const FORMATION_COLORS: Record<FormationType, number> = {
  line:        0x4fc3f7,
  shield_wall: 0xffb74d,
  square:      0xa5d6a7,
  skirmish:    0xce93d8,
};

export interface Squad {
  id: string;
  name: string;
  color: number;
  formation: FormationType;
  units: Array<{ race: RaceType; level: number; count: number }>;
}

export interface IHero {
  hp: number;
  maxHp: number;
  damage: number;
  baseSpeed: number;
  sight: number;
  charismaRadius: number;
  courageBonus: number;
  faction: Faction.PLAYER;
  position: Position;
  path: Position[];
  targetTile: Position | null;
  attackCooldown: number;
  attackTargetId: string | null;
}

// ============================================================
// BATTLE STATE
// ============================================================

export type BattleType = 'BANDIT' | 'LORD';
// Landscape rectangle sizes: w > h (phone horizontal)
export const BATTLE_GRID_SIZE: Record<BattleType, { w: number; h: number }> = {
  BANDIT: { w: 155, h: 87 },  // ~60% of thesis (150×150)
  LORD:   { w: 165, h: 92 },  // ~67.5%
};

export interface IBattleState {
  grid: TerrainType[][];
  gridW: number;  // width  (landscape, larger dimension)
  gridH: number;  // height (shorter dimension)
  units: IUnit[];
  hero: IHero;
  elapsedTime: number;
  phase: 'DEPLOY' | 'BATTLE' | 'RESULT';
  result: 'WIN' | 'LOSE' | null;
  initialEnemyCount: number;
}

// ============================================================
// HERO APPEARANCE  (from character creation screen)
// ============================================================

export interface HeroAppearance {
  bodyKey:  string;
  hairKey:  string | null;
  shirtKey: string | null;
  pantsKey: string | null;
  shoeKey:  string | null;
}

// ============================================================
// HERO STAT SHEET (progression)
// ============================================================

export interface HeroStatSheet {
  level: number;
  xp: number;          // accumulated XP toward next level
  totalPoints: number;
  usedPoints: number;
  // Combat
  damagePoints: number;
  durabilityPoints: number;
  speedPoints: number;
  charismRadiusPoints: number;
  // Leadership
  armyLimitPoints: number;
  courageBonusPoints: number;
  leaderRadiusPoints: number;
  prestigePoints: number;
  // Diplomacy
  persuasionPoints: number;
  bargainingPoints: number;
  armyMaintenancePoints: number;
  networkPoints: number;
  // Stealth
  ghostPoints: number;
  intuitionPoints: number;
  trackingPoints: number;
  threatPoints: number;
}

/** XP required to reach the next level from the given level. */
export function xpToNextLevel(level: number): number { return level * 40; }

export function defaultStatSheet(): HeroStatSheet {
  return {
    level: 1,
    xp: 0,
    totalPoints: 3,
    usedPoints: 0,
    damagePoints: 0, durabilityPoints: 0, speedPoints: 0, charismRadiusPoints: 0,
    armyLimitPoints: 0, courageBonusPoints: 0, leaderRadiusPoints: 0, prestigePoints: 0,
    persuasionPoints: 0, bargainingPoints: 0, armyMaintenancePoints: 0, networkPoints: 0,
    ghostPoints: 0, intuitionPoints: 0, trackingPoints: 0, threatPoints: 0,
  };
}

export function computeHeroStats(sheet: HeroStatSheet) {
  return {
    maxHp:            200 + sheet.durabilityPoints * 20,
    damage:           25  + sheet.damagePoints * 5,
    speed:            7   + Math.floor(sheet.speedPoints / 2) * 0.5,
    charismaRadius:   5   + sheet.charismRadiusPoints,
    courageBonus:     sheet.courageBonusPoints * 3,
    armyLimit:        50  + sheet.armyLimitPoints * 5,
    wantedDecay:      2   + sheet.ghostPoints,
    prestigeBonus:    sheet.prestigePoints * 5,
    persuasionBonus:  sheet.persuasionPoints * 5,
    costReduction:    sheet.bargainingPoints * 3,
    wageReduction:    sheet.armyMaintenancePoints * 3,
    tavernaSlots:     sheet.networkPoints,
  };
}

// ============================================================
// GAME STATE (overworld, persisted)
// ============================================================

// ============================================================
// BUSINESSES  (spec §6)
// ============================================================

export type BusinessType = 'meyhane' | 'deri_atolyesi' | 'ahir' | 'demirci' | 'sarap';

export interface BusinessDef {
  id: BusinessType;
  name: string;
  cost: number;
  dailyNet: number; // base daily income (Dagan +20% applied on top)
}

export const BUSINESSES: BusinessDef[] = [
  { id: 'meyhane',      name: 'Meyhane',          cost: 500,  dailyNet: 40 },
  { id: 'deri_atolyesi', name: 'Deri Atolyesi',   cost: 800,  dailyNet: 50 },
  { id: 'ahir',         name: 'Ahir',              cost: 600,  dailyNet: 55 },
  { id: 'demirci',      name: 'Demirci',           cost: 1200, dailyNet: 70 },
  { id: 'sarap',        name: 'Sarap Imalathanesi', cost: 2000, dailyNet: 95 },
];

export interface OwnedBusiness {
  cityId: string;
  type: BusinessType;
}

export interface GameState {
  hero: IHero;
  heroSheet: HeroStatSheet;
  gold: number;
  fame: number;
  wanted: number;
  day: number;
  armyLimit: number;
  army: ArmyUnit[];
  squads: Squad[];
  companionIds: string[];
  lordProgress: Record<string, number>;    // cityId → checkpoint count
  lordRecoveryDay: Record<string, number>; // cityId → day when lord is available again
  purchasedInfo: string[];                 // keys of purchased taverna info items
  businesses: OwnedBusiness[];
}

export interface ArmyUnit {
  id: string;
  race: RaceType;
  level: number;
  count: number; // stacked representation for overworld
}

// ============================================================
// CITY CONFIGURATION  (spec §3.4, §3.5)
// ============================================================

export type CityEconomy = 'military' | 'trade' | 'nomadic' | 'fortress' | 'central';

export interface CityRecruit {
  race: RaceType;
  maxLevel: number;
}

export interface CityConfig {
  name: string;
  size: 'small' | 'large';
  economy: CityEconomy;
  lordName: string;
  lordId: string;         // portrait/sprite key suffix: 'maren' | 'sera' | 'keth' | 'durran' | 'silas' | 'ashra'
  lordGreeting: string;   // first line lord says on meeting
  lore: string;           // shown in taverna as flavour text
  recruits: CityRecruit[];
  companionIds: string[]; // companions findable in this city's taverna
}

// Indexed 0–5, maps to city zones
export const CITY_CONFIGS: CityConfig[] = [
  {
    // 0 – Valdor (NW, military)
    name: 'Valdor', size: 'large', economy: 'military',
    lordName: 'Lord Maren', lordId: 'maren',
    lordGreeting: 'Bu toprakları korumak için doğdum. Senden ne istiyorsun?',
    lore: 'Otuz yıl kuzey sınırında savaştı. Wolves\'a baba gibi bakar, Legates\'i makine gibi eğitir. Emeklilik diye bir kavramı yok.',
    recruits: [
      { race: RaceType.WOLVES,  maxLevel: 8 },
      { race: RaceType.LEGATES, maxLevel: 8 },
      { race: RaceType.RAVENS,  maxLevel: 5 },
    ],
    companionIds: ['aldric', 'voss'],
  },
  {
    // 1 – Esmera (NE, trade)
    name: 'Esmera', size: 'large', economy: 'trade',
    lordName: 'Lady Sera', lordId: 'sera',
    lordGreeting: 'Her ziyaretin bir bedeli vardır. Seninki nedir?',
    lore: 'Babası öldüğünde şehri iflas halinde devraldı, beş yılda üç katına çıkardı. Ravens\'ı casusluğa da kullanıyor — bunu kimse ispatlayamıyor.',
    recruits: [
      { race: RaceType.RAVENS,   maxLevel: 8 },
      { race: RaceType.BLADES,   maxLevel: 5 },
      { race: RaceType.PHARAOHS, maxLevel: 3 },
    ],
    companionIds: ['dagan'],
  },
  {
    // 2 – Kethara (SW, nomadic)
    name: 'Kethara', size: 'small', economy: 'nomadic',
    lordName: 'Lord Keth', lordId: 'keth',
    lordGreeting: '...',
    lore: 'Klanlar ona itaat eder çünkü en güçlüsü o, başka sebebi yok. Az konuşur ama konuştuğunda dinlenir. Altın değil, saygı ister.',
    recruits: [
      { race: RaceType.WOLVES,  maxLevel: 5 },
      { race: RaceType.RAVENS,  maxLevel: 5 },
      { race: RaceType.BLADES,  maxLevel: 3 },
    ],
    companionIds: ['kael'],
  },
  {
    // 3 – Durr (SE, fortress)
    name: 'Durr', size: 'large', economy: 'fortress',
    lordName: 'Lord Durran', lordId: 'durran',
    lordGreeting: 'Kalemin duvarları aşılamaz. Sen nasıl geçtin buraya?',
    lore: 'Pharaohs\'u kişisel olarak eğitti. Kalesine hiç düşman almamış — bu onun kimliğinin tamamı. Yaşlılığına rağmen tek dövüşte çoğu adamını yener.',
    recruits: [
      { race: RaceType.PHARAOHS, maxLevel: 8 },
      { race: RaceType.LEGATES,  maxLevel: 5 },
      { race: RaceType.WOLVES,   maxLevel: 3 },
    ],
    companionIds: ['serel', 'lyra'],
  },
  {
    // 4 – Silon (Centre, central)
    name: 'Silon', size: 'large', economy: 'central',
    lordName: 'Lord Silas', lordId: 'silas',
    lordGreeting: 'Seni bekliyordum. Bilgi pahalıdır — ama senin bilgin daha da pahalı.',
    lore: 'Savaşmaz, hiç savaşmamış. Ama onu devirmeye çalışan dört lord ya sürgünde ya ölü. Bilgiye, borca ve korkuya dayalı bir iktidar kurdu.',
    recruits: [
      { race: RaceType.RAVENS,   maxLevel: 5 },
      { race: RaceType.LEGATES,  maxLevel: 5 },
      { race: RaceType.BLADES,   maxLevel: 5 },
      { race: RaceType.PHARAOHS, maxLevel: 5 },
    ],
    companionIds: ['mira'],
  },
  {
    // 5 – Angara (North, frontier)
    name: 'Angara', size: 'small', economy: 'military',
    lordName: 'Lady Ashra', lordId: 'ashra',
    lordGreeting: 'Kuzeyden yeni bir yüz. Tehdit mi, yoksa müttefik mi?',
    lore: 'Klan savaşlarında babasını kaybetti, şehri kendi eliyle topladı. Wolves klanlarına eşit muamele eder — bu bölgede çok nadir. Kuzeyden gelen tehditleri herkesten önce görür.',
    recruits: [
      { race: RaceType.WOLVES, maxLevel: 6 },
      { race: RaceType.BLADES, maxLevel: 4 },
    ],
    companionIds: [],
  },
];

// ============================================================
// COMPANION DATA  (spec §7)
// ============================================================

export type CompanionJoinType = 'gold' | 'dialogue' | 'quest';

export interface CompanionData {
  id: string;
  name: string;
  passiveDesc: string;
  wage: number;            // gold/day (spec §7.2)
  joinType: CompanionJoinType;
  joinGold?: number;       // for joinType === 'gold'
  dialogueLines?: string[]; // for joinType === 'dialogue' — Voss listen-to-story
}

export const COMPANIONS: Record<string, CompanionData> = {
  ihanetci: {
    id: 'ihanetci', name: 'Rael',
    passiveDesc: 'Ordu limiti +25 · Tüm orduya cesaret +5',
    wage: 15, joinType: 'quest',
  },
  serel: {
    id: 'serel', name: 'Serel',
    passiveDesc: 'Ordu limiti +50',
    wage: 20, joinType: 'gold', joinGold: 200,
  },
  aldric: {
    id: 'aldric', name: 'Aldric',
    passiveDesc: 'Yakın birimlere +8 hasar',
    wage: 18, joinType: 'gold', joinGold: 500,
  },
  mira: {
    id: 'mira', name: 'Mira',
    passiveDesc: 'Lord konuşmalarında % tahmin gösterir',
    wage: 12, joinType: 'quest',
  },
  dagan: {
    id: 'dagan', name: 'Dagan',
    passiveDesc: 'Tüm işletme geliri +%20',
    wage: 10, joinType: 'gold', joinGold: 150,
  },
  kael: {
    id: 'kael', name: 'Kael',
    passiveDesc: 'Tüm orduya +5 hız',
    wage: 14, joinType: 'quest',
  },
  voss: {
    id: 'voss', name: 'Voss',
    passiveDesc: 'Tüm orduya +15 cesaret',
    wage: 16, joinType: 'dialogue',
    dialogueLines: [
      '"Senin gibi insanlarla zaman kaybetmem."',
      '"...Ama dursan, dinlesen — belki bir şeyler öğrenirsin."',
      '"Benim geçmişim çamurla dolu. Ama sana yalan söylemem."',
      '"Orduna katılabilirim. Ama beni bir alet gibi kullanma."',
    ],
  },
  lyra: {
    id: 'lyra', name: 'Lyra',
    passiveDesc: 'Lord konuşmalarında +15% başarı',
    wage: 13, joinType: 'quest',
  },
  akin: {
    id: 'akin', name: 'Akin',
    passiveDesc: 'Kontrol edilemez · Savaşta 1v5 yapar',
    wage: 25, joinType: 'quest',
  },
};

export function defaultGameState(sheet: HeroStatSheet): GameState {
  const stats = computeHeroStats(sheet);
  return {
    hero: {
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      damage: stats.damage,
      baseSpeed: stats.speed,
      sight: 10,
      charismaRadius: stats.charismaRadius,
      courageBonus: stats.courageBonus,
      faction: Faction.PLAYER,
      position: { x: 50, y: 50 },
      path: [],
      targetTile: null,
      attackCooldown: 0,
      attackTargetId: null,
    },
    heroSheet: sheet,
    gold: 100000,
    fame: 0,
    wanted: 0,
    day: 1,
    armyLimit: stats.armyLimit,
    army: [],
    squads: [],
    companionIds: [],
    lordProgress: {},
    lordRecoveryDay: {},
    purchasedInfo: [],
    businesses: [],
  };
}
