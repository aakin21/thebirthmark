import Phaser from 'phaser';
import {
  GameState, defaultGameState, defaultStatSheet,
  RaceType, CITY_CONFIGS, CityConfig, COMPANIONS,
  BATTLE_GRID_SIZE, RECRUIT_COST, xpToNextLevel, BUSINESSES,
  HeroAppearance,
} from '../types/types';
import type { BattleSetup } from '../engine/BattleEngine';
import type { DlgSceneData } from './DialogueScene';
import { t, setLang, getLang } from '../i18n';

// ─── World constants ──────────────────────────────────────────────────────────
const WORLD_W    = 4760;
const WORLD_H    = 3800;
const HERO_SPEED = 280;   // world px / second
const DAY_DIST   = 600;   // px of travel per game day
const CAMP_HIT_R  =  70;  // px — click detection for camps
const ENTITY_HIT_R = 40;  // px — proximity required to interact with roamers / lords

// Navigation grid for A* pathfinding (80px cells → 60×48 grid)
const NAV_CELL = 80;
const NAV_W    = Math.ceil(WORLD_W / NAV_CELL); // 60
const NAV_H    = Math.ceil(WORLD_H / NAV_CELL); // 48

// ─── City positions & zone radii ─────────────────────────────────────────────
// Measured from annotated image (500×375 thumbnail → ×9.52 x, ×10.13 y → 4760×3800).
// Order matches CITY_CONFIGS: 0=Valdor 1=Esmera 2=Kethara 3=Durr 4=Silon 5=Angara
const CITY_POS: { wx: number; wy: number; zr: number }[] = [
  { wx: 1146, wy: 2820, zr: 145 }, // 0 Valdor   (-30%)
  { wx: 2048, wy: 2157, zr: 136 }, // 1 Esmera   (-30%)
  { wx: 3135, wy: 1489, zr: 160 }, // 2 Kethara  (-30%)
  { wx: 3326, wy: 2798, zr: 143 }, // 3 Durr     (-30%)
  { wx:  597, wy: 2133, zr: 130 }, // 4 Silon    (-30%)
  { wx:  611, wy: 1002, zr: 176 }, // 5 Angara   (-10%)
];

// ─── Navigation grid (pre-computed from annotated image via analyze_map.py) ───
// 60×48 grid, row-major. 1 = blocked (mountain/sea), 0 = walkable.
const NAV_GRID_DATA: number[] = [
  1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,1,1,1,1,1,1,1,1,1,
  1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,1,1,1,0,0,0,1,1,1,1,1,1,1,1,1,
  1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,1,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,1,1,1,1,1,1,1,1,1,
  1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,1,1,1,1,1,1,1,1,1,
  1,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,0,1,1,1,1,1,1,1,1,
  1,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,1,1,1,1,1,1,
  1,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,1,1,1,1,1,
  1,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,
  1,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,0,1,1,1,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,0,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,1,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,1,0,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,
  1,0,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,1,1,
  1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,0,0,0,1,1,
  1,0,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,1,1,
  1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,1,1,1,1,1,1,1,1,1,1,
  1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,0,0,1,0,1,
  1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,0,0,0,1,
  1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,0,0,1,
  1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,0,0,1,
  1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,0,0,1,
  1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,0,0,0,1,
  1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,0,0,0,1,
  1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,0,1,1,0,0,1,
  1,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,0,1,1,0,0,1,
  1,1,1,1,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,0,0,0,1,0,0,1,
  1,1,1,1,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,1,1,1,1,1,0,0,0,0,0,0,0,1,
  1,1,1,1,0,0,0,0,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,1,1,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,1,1,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,1,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,1,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
  1,1,0,0,0,0,0,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,
  1,1,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,1,1,1,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,1,1,1,
  1,1,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,1,1,1,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,
  1,1,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,
  1,1,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,
  1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
  1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,
  1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,
  1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,
  1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,
  1,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,
];

function isBlocked(wx: number, wy: number): boolean {
  const cx = Math.max(0, Math.min(NAV_W - 1, Math.floor(wx / NAV_CELL)));
  const cy = Math.max(0, Math.min(NAV_H - 1, Math.floor(wy / NAV_CELL)));
  return NAV_GRID_DATA[cy * NAV_W + cx] === 1;
}

// ─── Navigation grid & A* ────────────────────────────────────────────────────
function buildNavGrid(): boolean[][] {
  return Array.from({ length: NAV_H }, (_, cy) =>
    Array.from({ length: NAV_W }, (_, cx) =>
      NAV_GRID_DATA[cy * NAV_W + cx] === 1,
    ),
  );
}

function worldToNav(wx: number, wy: number) {
  return {
    cx: Math.max(0, Math.min(NAV_W - 1, Math.floor(wx / NAV_CELL))),
    cy: Math.max(0, Math.min(NAV_H - 1, Math.floor(wy / NAV_CELL))),
  };
}

function navToWorld(cx: number, cy: number) {
  return { wx: cx * NAV_CELL + NAV_CELL / 2, wy: cy * NAV_CELL + NAV_CELL / 2 };
}

type NavNode = { cx: number; cy: number; g: number; f: number; parent: NavNode | null };

function findPath(
  grid: boolean[][],
  startWX: number, startWY: number,
  endWX: number, endWY: number,
): { wx: number; wy: number }[] {
  const s = worldToNav(startWX, startWY);
  const e = worldToNav(endWX, endWY);

  if (grid[e.cy]?.[e.cx]) return [];   // destination blocked
  if (s.cx === e.cx && s.cy === e.cy) return [{ wx: endWX, wy: endWY }];

  const open: NavNode[] = [];
  const gMap  = new Map<string, number>();
  const key   = (cx: number, cy: number) => `${cx},${cy}`;

  const h = (cx: number, cy: number) => Math.hypot(e.cx - cx, e.cy - cy);
  const start: NavNode = { cx: s.cx, cy: s.cy, g: 0, f: h(s.cx, s.cy), parent: null };
  open.push(start);
  gMap.set(key(s.cx, s.cy), 0);

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift()!;

    if (cur.cx === e.cx && cur.cy === e.cy) {
      const path: { wx: number; wy: number }[] = [];
      let n: NavNode | null = cur;
      while (n) { path.unshift(navToWorld(n.cx, n.cy)); n = n.parent; }
      if (path.length > 0) path[path.length - 1] = { wx: endWX, wy: endWY };
      return path;
    }

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cur.cx + dx, ny = cur.cy + dy;
        if (nx < 0 || nx >= NAV_W || ny < 0 || ny >= NAV_H) continue;
        if (grid[ny]?.[nx]) continue;
        // Diagonal: also check cardinal neighbors to avoid corner-cutting
        if (dx !== 0 && dy !== 0 && (grid[cur.cy]?.[nx] || grid[ny]?.[cur.cx])) continue;

        const g  = cur.g + (dx !== 0 && dy !== 0 ? 1.414 : 1);
        const nk = key(nx, ny);
        if ((gMap.get(nk) ?? Infinity) <= g) continue;
        gMap.set(nk, g);
        open.push({ cx: nx, cy: ny, g, f: g + h(nx, ny), parent: cur });
      }
    }

    if (gMap.size > 4000) break; // safety cap
  }

  return [];
}

// ─── World entity types ───────────────────────────────────────────────────────
export interface OWCity extends CityConfig {
  id: string;
  wx: number;
  wy: number;
  zr: number; // zone radius in world px
}

interface OWCamp {
  id: string;
  wx: number;
  wy: number;
  level: number;
  race: RaceType;
  unitCount: number;
  scouted: boolean;
  defeated: boolean;
}

const CAMP_RACES   = [RaceType.RAVENS, RaceType.BLADES, RaceType.WOLVES];
const ROAMER_RACES = [RaceType.RAVENS, RaceType.BLADES, RaceType.WOLVES];

const ROAMER_SPEED_BASE = 70;  // world px/sec at minimum unit count
const ROAMER_SPEED_MIN  = 32;  // world px/sec at maximum unit count (40)
const LORD_SPEED_BASE   = 52;  // lords move faster but carry more
const LORD_SPEED_MIN    = 28;  // lord at peak unit count (~200)
const ROAMER_HIT_R = 90;    // px — click/proximity trigger radius
const LORD_CHASE_R  = 380;   // px — lord detects roamer and starts chasing
const LORD_ENGAGE_R = 55;    // px — lord and roamer are close enough to fight

interface OWRoamer {
  id:        string;
  wx:        number; wy: number;
  destWX:    number; destWY: number;
  race:      RaceType;
  level:     number;
  unitCount: number;
  defeated:  boolean;
  fleeing:   boolean;
  path:      { wx: number; wy: number }[]; // A* waypoints
}

interface OWLord {
  id:             string;
  cityIdx:        number;
  name:           string;
  wx:             number; wy: number;
  destWX:         number; destWY: number;
  restDaysLeft:   number;
  chasedRoamerId?: string;
  path:           { wx: number; wy: number }[]; // A* waypoints
  pathDestWX?:    number; // dest when path was last computed (for chase recompute threshold)
  pathDestWY?:    number;
}

interface OWLordBattle {
  lordId:   string;
  roamerId: string;
  wx:       number; // midpoint — where the fight is rendered
  wy:       number;
  lordHp:   number; // lord army strength (30 + cityIdx×25)
  roamerHp: number; // roamer unit count
}

function randomWalkablePos(): { wx: number; wy: number } | null {
  for (let i = 0; i < 300; i++) {
    const wx = NAV_CELL * 2 + Math.floor(Math.random() * (WORLD_W - NAV_CELL * 4));
    const wy = NAV_CELL * 2 + Math.floor(Math.random() * (WORLD_H - NAV_CELL * 4));
    if (!isBlocked(wx, wy)) return { wx, wy };
  }
  return null;
}

function placeRoamers(): OWRoamer[] {
  const out: OWRoamer[] = [];
  while (out.length < 20) {
    const p = randomWalkablePos(); if (!p) break;
    const level = 1 + Math.floor(Math.random() * 3);
    out.push({
      id: `roamer_${out.length}`, ...p,
      destWX: p.wx, destWY: p.wy,
      race: ROAMER_RACES[Math.floor(Math.random() * ROAMER_RACES.length)],
      level, unitCount: 3 + level * 4,
      defeated: false, fleeing: false, path: [],
    });
  }
  return out;
}

function initLords(cities: OWCity[]): OWLord[] {
  return cities.map((c, i) => ({
    id: `lord_${i}`, cityIdx: i,
    name: CITY_CONFIGS[i].lordName,
    wx: c.wx, wy: c.wy,
    destWX: c.wx, destWY: c.wy,
    restDaysLeft: 5 + Math.floor(Math.random() * 8),
    path: [],
  }));
}

function initCompanionLocations(cities: OWCity[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const cid of Object.keys(COMPANIONS)) {
    out[cid] = cities[Math.floor(Math.random() * cities.length)].id;
  }
  return out;
}

function initCities(): OWCity[] {
  return CITY_CONFIGS.map((cfg, i) => ({
    id: `city_${i}`,
    wx: CITY_POS[i].wx,
    wy: CITY_POS[i].wy,
    zr: CITY_POS[i].zr,
    ...cfg,
  }));
}

function placeCamps(cities: OWCity[]): OWCamp[] {
  const camps: OWCamp[] = [];
  let att = 0;
  while (camps.length < 10 && att++ < 1000) {
    const wx = NAV_CELL + Math.floor(Math.random() * (WORLD_W - NAV_CELL * 2));
    const wy = NAV_CELL + Math.floor(Math.random() * (WORLD_H - NAV_CELL * 2));
    if (isBlocked(wx, wy)) continue;
    if (cities.some(c => Math.hypot(c.wx - wx, c.wy - wy) < 400)) continue;
    if (camps.some(c  => Math.hypot(c.wx - wx, c.wy - wy) < 280)) continue;
    const level = 1 + Math.floor(Math.random() * 5);
    camps.push({
      id: `camp_${camps.length}`, wx, wy, level,
      race: CAMP_RACES[Math.floor(Math.random() * CAMP_RACES.length)],
      unitCount: 15 + level * 10, scouted: false, defeated: false,
    });
  }
  return camps;
}

// ─── Persistent world state ───────────────────────────────────────────────────
export interface WorldPersist {
  gameState:   GameState;
  cities:      OWCity[];
  camps:       OWCamp[];
  heroWX:      number;
  heroWY:      number;
  tavernaLayouts: number[];
  heroAppearance?: HeroAppearance;
  companionLocations:       Record<string, string>; // compId → cityId
  lastCompanionShuffleDay:  number;
  roamers:     OWRoamer[];
  lords:       OWLord[];
  lordBattles: OWLordBattle[];
}
let _world: WorldPersist | null = null;

export function getWorld(): WorldPersist | null { return _world; }

export interface OverworldReturn {
  campDefeated?:        string;
  lordCityDefeated?:    string;
  loot?:                number;
  fameGained?:          number;
  xpGained?:            number;
  heroAppearance?:      HeroAppearance;
  companionsScattered?: boolean;
}

// ─── Scene ────────────────────────────────────────────────────────────────────
export class OverworldScene extends Phaser.Scene {
  private cities!:  OWCity[];
  private camps!:   OWCamp[];
  private gs!:      GameState;
  private navGrid!: boolean[][];

  private markerGfx!:   Phaser.GameObjects.Graphics;
  private heroGfx!:     Phaser.GameObjects.Graphics;
  private hoverGfx!:    Phaser.GameObjects.Graphics;
  private campImgs:     Map<string, Phaser.GameObjects.Image> = new Map();
  private campLvlTexts: Map<string, Phaser.GameObjects.Text>  = new Map();

  private heroWX = CITY_POS[0].wx;
  private heroWY = CITY_POS[0].wy - 120;
  private freshTavernaLayouts: number[] = [];
  private pendingHeroAppearance?: HeroAppearance;
  private heroLayers: Phaser.GameObjects.Sprite[] = [];

  private heroPath:      { wx: number; wy: number }[] = [];
  private pendingCityId: string | null = null;
  private pendingCampId: string | null = null;
  private travelDist = 0;
  private heroFacing  = 's';
  private heroMoving  = false;
  private companionSprites: Phaser.GameObjects.Sprite[] = [];
  private pendingRoamerId: string | null = null;
  private pendingLordId:   string | null = null;
  private roamingGfx!: Phaser.GameObjects.Graphics;
  private txtLangBtn!: Phaser.GameObjects.Text;
  private roamingLabels: Map<string, Phaser.GameObjects.Text> = new Map();

  private static readonly OW_HERO_SCALE = 0.55;

  private cityZones: Phaser.GameObjects.Zone[] = [];

  private isDragging = false;
  private dragMoved  = false;
  private dragSX = 0; private dragSY = 0;
  private camSX = 0;  private camSY = 0;
  private readonly DRAG_THRESHOLD = 12;
  private readonly ZOOM_MIN = 0.08;
  private readonly ZOOM_MAX = 2.0;

  private menuVisible = false;
  private menuGfx!:   Phaser.GameObjects.Graphics;
  private menuTitle!: Phaser.GameObjects.Text;
  private menuBtns:   Phaser.GameObjects.Text[] = [];

  private hudGfx!:     Phaser.GameObjects.Graphics;
  private txtDay!:     Phaser.GameObjects.Text;
  private txtGold!:    Phaser.GameObjects.Text;
  private txtArmy!:    Phaser.GameObjects.Text;
  private txtFame!:    Phaser.GameObjects.Text;
  private txtStatBtn!: Phaser.GameObjects.Text;
  private txtArmyBtn!: Phaser.GameObjects.Text;

  constructor() { super({ key: 'OverworldScene' }); }

  // ── init ────────────────────────────────────────────────────────────────────

  init(data: OverworldReturn) {
    if (data?.heroAppearance) this.pendingHeroAppearance = data.heroAppearance;

    if (_world) {
      this.cities = _world.cities;
      this.camps  = _world.camps;
      this.gs     = _world.gameState;
      this.heroWX = _world.heroWX;
      this.heroWY = _world.heroWY;
      if (this.pendingHeroAppearance) _world.heroAppearance = this.pendingHeroAppearance;

      if (data?.campDefeated) {
        const c = this.camps.find(c => c.id === data.campDefeated);
        if (c) { c.defeated = true; }
        else {
          const r = _world.roamers?.find(r => r.id === data.campDefeated);
          if (r) r.defeated = true;
        }
      }
      if (data?.companionsScattered) {
        for (const cid of [...this.gs.companionIds]) {
          const randCity = this.cities[Math.floor(Math.random() * this.cities.length)];
          if (_world.companionLocations) _world.companionLocations[cid] = randCity.id;
        }
        this.gs.companionIds = [];
      }
      if (data?.lordCityDefeated) {
        this.gs.lordRecoveryDay[data.lordCityDefeated] = this.gs.day + 7;
      }
      if (data?.loot)       this.gs.gold += data.loot;
      if (data?.fameGained) this.gs.fame += data.fameGained;
      if (data?.xpGained)   this.applyXP(data.xpGained);
    } else {
      this.cities = initCities();
      this.camps  = placeCamps(this.cities);
      this.gs     = defaultGameState(defaultStatSheet());
      this.gs.army = [
        { id: 'a1', race: RaceType.WOLVES, level: 1, count: 15 },
        { id: 'a2', race: RaceType.RAVENS, level: 1, count: 20 },
      ];
      this.heroWX = CITY_POS[0].wx + 50;
      this.heroWY = CITY_POS[0].wy - 180;
      // Shuffle taverna layouts: [0,1,2,0,1,2] → each image used exactly twice
      const tav = [0, 1, 2, 0, 1, 2];
      for (let i = tav.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [tav[i], tav[j]] = [tav[j], tav[i]];
      }
      this.freshTavernaLayouts = tav;
    }

    this.heroPath        = [];
    this.pendingCityId   = null;
    this.pendingCampId   = null;
    this.pendingRoamerId = null;
    this.pendingLordId   = null;
    this.travelDist      = 0;
    this.cityZones       = [];
  }

  // ── create ──────────────────────────────────────────────────────────────────

  create() {
    const { width, height } = this.scale;

    this.navGrid = buildNavGrid();

    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    const fitZoom = Math.min(width / WORLD_W, height / WORLD_H);
    this.cameras.main.setZoom(Math.max(this.ZOOM_MIN, Math.min(this.ZOOM_MAX, fitZoom * 1.1)));
    this.cameras.main.centerOn(this.heroWX, this.heroWY);

    this.add.image(0, 0, 'overworld_map')
      .setOrigin(0, 0)
      .setDisplaySize(WORLD_W, WORLD_H)
      .setDepth(0);

    this.hoverGfx  = this.add.graphics().setDepth(1);
    this.markerGfx = this.add.graphics().setDepth(2);
    this.roamingGfx = this.add.graphics().setDepth(2);
    this.heroGfx   = this.add.graphics().setDepth(4);

    this.drawMarkers();
    this.buildCityZones();

    // ── HUD ──
    const HUD_H = 36;
    const ts = { fontFamily: 'monospace', fontSize: '13px', color: '#ffffff', stroke: '#000', strokeThickness: 2 };
    this.hudGfx = this.add.graphics().setDepth(10).setScrollFactor(0);
    this.hudGfx.fillStyle(0x000000, 0.6);
    this.hudGfx.fillRect(0, 0, width, HUD_H);

    this.txtDay     = this.add.text(10,           HUD_H / 2, '', ts).setOrigin(0,   0.5).setDepth(11).setScrollFactor(0);
    this.txtGold    = this.add.text(width / 4,    HUD_H / 2, '', ts).setOrigin(0.5, 0.5).setDepth(11).setScrollFactor(0);
    this.txtArmy    = this.add.text(width / 2,    HUD_H / 2, '', ts).setOrigin(0.5, 0.5).setDepth(11).setScrollFactor(0);
    this.txtFame    = this.add.text(width * 0.75, HUD_H / 2, '', ts).setOrigin(0.5, 0.5).setDepth(11).setScrollFactor(0);

    this.txtStatBtn = this.add.text(width - 10, HUD_H / 2, '', {
      fontFamily: 'monospace', fontSize: '12px', color: '#ffd700',
      stroke: '#000', strokeThickness: 2, backgroundColor: '#0a0a22', padding: { x: 8, y: 3 },
    }).setOrigin(1, 0.5).setDepth(11).setScrollFactor(0).setInteractive({ useHandCursor: true });
    this.txtStatBtn.on('pointerdown', () => {
      if (this.menuVisible) return;
      this.heroPath = []; this.scene.pause(); this.scene.launch('HeroStatScene');
    });

    this.txtArmyBtn = this.add.text(width - 10, HUD_H / 2 + 22, t('hud_army_btn'), {
      fontFamily: 'monospace', fontSize: '12px', color: '#88ddff',
      stroke: '#000', strokeThickness: 2, backgroundColor: '#041018', padding: { x: 8, y: 3 },
    }).setOrigin(1, 0.5).setDepth(11).setScrollFactor(0).setInteractive({ useHandCursor: true });
    this.txtArmyBtn.on('pointerdown', () => {
      if (this.menuVisible) return;
      this.heroPath = []; this.scene.pause(); this.scene.launch('ArmyScene', { gameState: this.gs });
    });

    this.txtLangBtn = this.add.text(10, HUD_H / 2 + 22, t('hud_lang'), {
      fontFamily: 'monospace', fontSize: '11px', color: '#aabbcc',
      stroke: '#000', strokeThickness: 2, backgroundColor: '#0a1018', padding: { x: 6, y: 3 },
    }).setOrigin(0, 0.5).setDepth(11).setScrollFactor(0).setInteractive({ useHandCursor: true });
    this.txtLangBtn.on('pointerdown', () => {
      setLang(getLang() === 'tr' ? 'en' : 'tr');
      this.txtLangBtn.setText(t('hud_lang'));
      this.txtArmyBtn.setText(t('hud_army_btn'));
      this.updateHUD();
    });

    this.menuGfx   = this.add.graphics().setDepth(20).setScrollFactor(0).setVisible(false);
    this.menuTitle = this.add.text(width / 2, 0, '', {
      fontFamily: 'monospace', fontSize: '17px', color: '#ffd700',
      stroke: '#000000', strokeThickness: 3, align: 'center',
    }).setOrigin(0.5, 0).setDepth(21).setScrollFactor(0).setVisible(false);

    _world = {
      gameState: this.gs, cities: this.cities, camps: this.camps,
      heroWX: this.heroWX, heroWY: this.heroWY,
      tavernaLayouts:           _world?.tavernaLayouts ?? this.freshTavernaLayouts,
      heroAppearance:           this.pendingHeroAppearance ?? _world?.heroAppearance,
      companionLocations:       _world?.companionLocations ?? initCompanionLocations(this.cities),
      lastCompanionShuffleDay:  _world?.lastCompanionShuffleDay ?? 0,
      roamers:     _world?.roamers     ?? placeRoamers(),
      lords:       _world?.lords       ?? initLords(this.cities),
      lordBattles: _world?.lordBattles ?? [],
    };

    this.heroLayers = [];
    const app = _world.heroAppearance;
    const OW_WALK_DIRS: [string, number][] = [['n', 8], ['w', 9], ['s', 10], ['e', 11]];
    const OW_IDLE_FRAME = 10 * 13; // row 10, col 0 = walk south facing camera
    const HERO_SCALE    = OverworldScene.OW_HERO_SCALE;

    if (app) {
      // Depth stack (higher = in front): long hair(6) → body/clothes(7) → short hair(8)
      // Companions sit at depth 4 (front row) and 4.5 (back row) — behind the hero
      const layerKeys = [app.bodyKey, app.shirtKey, app.pantsKey, app.shoeKey, app.hairKey];
      for (const key of layerKeys) {
        if (!key) continue;
        const isLong = key.includes('long');
        const depth  = isLong ? 6 : 7;
        const spr = this.add.sprite(this.heroWX, this.heroWY, key, OW_IDLE_FRAME)
          .setScale(HERO_SCALE).setDepth(depth);
        this.heroLayers.push(spr);
        for (const [dir, row] of OW_WALK_DIRS) {
          const animKey = `ow_hero_${key}_walk_${dir}`;
          if (!this.anims.exists(animKey)) {
            this.anims.create({
              key: animKey,
              frames: this.anims.generateFrameNumbers(key, { start: row * 13, end: row * 13 + 8 }),
              frameRate: 8, repeat: -1,
            });
          }
        }
      }
    }

    // Companion sprites in overworld — follow behind hero
    this.companionSprites = [];
    for (const compId of this.gs.companionIds) {
      const texKey = `companion_${compId}`;
      if (!this.textures.exists(texKey)) continue;
      const spr = this.add.sprite(this.heroWX, this.heroWY, texKey, OW_IDLE_FRAME)
        .setScale(HERO_SCALE).setDepth(4); // updated per-row in renderCompanions
      this.companionSprites.push(spr);
      for (const [dir, row] of OW_WALK_DIRS) {
        const animKey = `ow_comp_${compId}_walk_${dir}`;
        if (!this.anims.exists(animKey)) {
          this.anims.create({
            key: animKey,
            frames: this.anims.generateFrameNumbers(texKey, { start: row * 13, end: row * 13 + 8 }),
            frameRate: 8, repeat: -1,
          });
        }
      }
    }

    this.updateHUD();

    document.addEventListener('contextmenu', e => e.preventDefault());

    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (this.menuVisible) return;
      this.isDragging = true;
      this.dragMoved  = false;
      this.dragSX = ptr.x; this.dragSY = ptr.y;
      this.camSX  = this.cameras.main.scrollX;
      this.camSY  = this.cameras.main.scrollY;
    });

    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (!this.isDragging) return;
      const dx = ptr.x - this.dragSX, dy = ptr.y - this.dragSY;
      if (Math.abs(dx) > this.DRAG_THRESHOLD || Math.abs(dy) > this.DRAG_THRESHOLD) this.dragMoved = true;
      const zoom = this.cameras.main.zoom;
      this.cameras.main.setScroll(this.camSX - dx / zoom, this.camSY - dy / zoom);
    });

    this.input.on('pointerup', (ptr: Phaser.Input.Pointer) => {
      if (!this.dragMoved && !this.menuVisible) this.handleMapClick(ptr.worldX, ptr.worldY);
      this.isDragging = false;
    });

    this.input.on('wheel',
      (_p: unknown, _o: unknown, _dx: unknown, dy: number) => this.adjustZoom(dy > 0 ? -0.08 : 0.08),
    );

    this.input.keyboard!.on('keydown-F', () => this.zoomToFit());
    this.input.keyboard!.on('keydown-H', () => this.cameras.main.centerOn(this.heroWX, this.heroWY));
    this.input.keyboard!.on('keydown-PLUS',             () => this.adjustZoom(0.12));
    this.input.keyboard!.on('keydown-MINUS',            () => this.adjustZoom(-0.12));
    this.input.keyboard!.on('keydown-NUMPAD_ADD',       () => this.adjustZoom(0.12));
    this.input.keyboard!.on('keydown-NUMPAD_SUBTRACT',  () => this.adjustZoom(-0.12));

    this.events.on('resume',     () => this.updateHUD());
    this.events.on('armyClosed', () => this.updateHUD());
  }

  // ── update ──────────────────────────────────────────────────────────────────

  update(_t: number, delta: number) {
    if (this.menuVisible) return;
    const dt = delta / 1000;
    this.moveHero(dt);
    this.moveRoamers(dt);
    this.moveLords(dt);
    this.updateLordBattles(dt);
    this.checkPendingRoamer();
    this.checkPendingLord();
    this.renderHero();
    this.renderCompanions();
    this.renderRoaming();
    this.updateHUD();
    if (_world) { _world.heroWX = this.heroWX; _world.heroWY = this.heroWY; }
  }

  // ─── Markers ─────────────────────────────────────────────────────────────────

  private drawMarkers() {
    this.markerGfx.clear();
    const CAMP_SIZE = 88; // display size in world px

    for (const camp of this.camps) {
      const { id, wx: x, wy: y, defeated, level } = camp;

      // ── Camp sprite ──
      if (!this.campImgs.has(id)) {
        const img = this.add.image(x, y, 'camp_marker')
          .setDisplaySize(CAMP_SIZE, CAMP_SIZE)
          .setDepth(3)
          .setOrigin(0.5, 0.75); // isometric sprite — anchor at base
        this.campImgs.set(id, img);

        // Level label just above the sprite
        const lvlTxt = this.add.text(x, y - CAMP_SIZE * 0.72, `Lv${level}`, {
          fontFamily: 'monospace', fontSize: '11px',
          color: '#ffdd88', stroke: '#000000', strokeThickness: 3,
        }).setOrigin(0.5, 1).setDepth(4);
        this.campLvlTexts.set(id, lvlTxt);
      }

      const img = this.campImgs.get(id)!;
      const txt = this.campLvlTexts.get(id)!;
      img.setVisible(!defeated);
      txt.setVisible(!defeated);
    }

    // Clean up sprites for camps no longer in list (shouldn't happen but safety)
    for (const [id, img] of this.campImgs) {
      if (!this.camps.find(c => c.id === id)) {
        img.destroy();
        this.campImgs.delete(id);
        this.campLvlTexts.get(id)?.destroy();
        this.campLvlTexts.delete(id);
      }
    }
  }

  // ─── City interactive zones ───────────────────────────────────────────────────

  private buildCityZones() {
    for (const z of this.cityZones) z.destroy();
    this.cityZones = [];

    for (const city of this.cities) {
      const zone = this.add.zone(city.wx, city.wy, city.zr * 2, city.zr * 2)
        .setDepth(5)
        .setInteractive({ useHandCursor: true });

      zone.on('pointerover', () => {
        this.hoverGfx.clear();
        this.hoverGfx.lineStyle(2, 0xffd700, 0.7);
        this.hoverGfx.strokeCircle(city.wx, city.wy, city.zr);
      });
      zone.on('pointerout', () => this.hoverGfx.clear());

      zone.on('pointerdown', () => {
        this.isDragging = false;
        this.dragMoved  = false;
      });

      zone.on('pointerup', () => {
        if (this.menuVisible) return;
        this.walkTo(city.wx, city.wy, city.id, null);
      });

      this.cityZones.push(zone);
    }
  }

  // ─── Hero movement ───────────────────────────────────────────────────────────

  private walkTo(wx: number, wy: number, cityId: string | null, campId: string | null) {
    const path = findPath(this.navGrid, this.heroWX, this.heroWY, wx, wy);
    if (path.length === 0) return;
    this.heroPath      = path;
    this.pendingCityId = cityId;
    this.pendingCampId = campId;
  }

  private moveHero(dt: number) {
    if (this.heroPath.length === 0) {
      this.heroMoving = false;
      return;
    }

    // Check city zone proximity while walking
    if (this.pendingCityId) {
      const city = this.cities.find(c => c.id === this.pendingCityId);
      if (city && Math.hypot(city.wx - this.heroWX, city.wy - this.heroWY) <= city.zr) {
        this.heroPath  = [];
        this.heroMoving = false;
        this.pendingCityId = null;
        this.openCityMenu(city);
        return;
      }
    }

    const target = this.heroPath[0];
    const dx = target.wx - this.heroWX, dy = target.wy - this.heroWY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const step = HERO_SPEED * dt;

    // Update facing based on dominant axis
    if (Math.abs(dx) >= Math.abs(dy)) {
      this.heroFacing = dx > 0 ? 'e' : 'w';
    } else {
      this.heroFacing = dy > 0 ? 's' : 'n';
    }
    this.heroMoving = true;

    if (dist <= step) {
      this.heroWX = target.wx;
      this.heroWY = target.wy;
      this.heroPath.shift();
      this.travelDist += dist;
      if (this.travelDist >= DAY_DIST) { this.travelDist -= DAY_DIST; this.advanceDay(); }
      if (this.heroPath.length === 0) { this.heroMoving = false; this.onArrival(); }
    } else {
      this.heroWX += (dx / dist) * step;
      this.heroWY += (dy / dist) * step;
      this.travelDist += step;
      if (this.travelDist >= DAY_DIST) { this.travelDist -= DAY_DIST; this.advanceDay(); }
    }
  }

  // ─── Roamers ─────────────────────────────────────────────────────────────────

  private moveRoamers(dt: number) {
    if (!_world) return;
    const heroArmy = this.gs.army.reduce((s, u) => s + u.count, 0);

    for (const r of _world.roamers) {
      if (r.defeated) continue;
      r.path ??= []; // safety for old save data

      // Frozen while in a lord battle
      const inBattle = _world.lordBattles.some(b => b.roamerId === r.id);
      if (inBattle) continue;

      const baseSpd = Math.max(ROAMER_SPEED_MIN, ROAMER_SPEED_BASE - r.unitCount * 2.5);

      // Flee from a chasing lord
      const chasingLord = _world.lords.find(l => l.chasedRoamerId === r.id);
      if (chasingLord) {
        const ax = r.wx - chasingLord.wx, ay = r.wy - chasingLord.wy;
        const len = Math.hypot(ax, ay) || 1;
        r.fleeing = true;
        // Fleeing: straight-line panic, only move if target cell is walkable
        const spd = baseSpd * 1.6;
        const nx = r.wx + (ax / len) * spd * dt;
        const ny = r.wy + (ay / len) * spd * dt;
        const cx = Math.max(NAV_CELL, Math.min(WORLD_W - NAV_CELL, nx));
        const cy = Math.max(NAV_CELL, Math.min(WORLD_H - NAV_CELL, ny));
        if (!isBlocked(cx, cy)) { r.wx = cx; r.wy = cy; }
        r.path = []; // clear path while fleeing
        continue;
      }

      // Flee from hero if outmatched
      const dHero = Math.hypot(this.heroWX - r.wx, this.heroWY - r.wy);
      if (heroArmy > r.unitCount * 2 && dHero < 500) {
        const ax = r.wx - this.heroWX, ay = r.wy - this.heroWY;
        const len = Math.hypot(ax, ay) || 1;
        r.fleeing = true;
        const spd = baseSpd * 1.6;
        const nx = r.wx + (ax / len) * spd * dt;
        const ny = r.wy + (ay / len) * spd * dt;
        const cx = Math.max(NAV_CELL, Math.min(WORLD_W - NAV_CELL, nx));
        const cy = Math.max(NAV_CELL, Math.min(WORLD_H - NAV_CELL, ny));
        if (!isBlocked(cx, cy)) { r.wx = cx; r.wy = cy; }
        r.path = [];
        continue;
      }
      r.fleeing = false;

      // Normal wandering — A* path following
      const lastWP = r.path.length > 0 ? r.path[r.path.length - 1] : null;
      const destChanged = !lastWP
        || Math.hypot(lastWP.wx - r.destWX, lastWP.wy - r.destWY) > NAV_CELL;

      if (destChanged) {
        r.path = findPath(this.navGrid, r.wx, r.wy, r.destWX, r.destWY);
      }

      if (r.path.length > 0) {
        const wp = r.path[0];
        const dx = wp.wx - r.wx, dy = wp.wy - r.wy;
        const dist = Math.hypot(dx, dy);
        if (dist < NAV_CELL * 0.6) {
          r.path.shift();
        } else {
          r.wx += (dx / dist) * Math.min(baseSpd * dt, dist);
          r.wy += (dy / dist) * Math.min(baseSpd * dt, dist);
        }
      } else {
        // Reached dest — pick new random wander target
        const p = randomWalkablePos();
        if (p) { r.destWX = p.wx; r.destWY = p.wy; }
      }
    }
  }

  private moveLords(dt: number) {
    if (!_world) return;
    for (const lord of _world.lords) {
      lord.path ??= []; // safety for old save data

      // Frozen while in an active battle
      const inBattle = _world.lordBattles.some(b => b.lordId === lord.id);
      if (inBattle) continue;

      // Chase: scan for nearby roamers
      let chaseTarget: OWRoamer | null = null;
      if (lord.chasedRoamerId) {
        const prev = _world.roamers.find(r => r.id === lord.chasedRoamerId && !r.defeated);
        if (prev && Math.hypot(prev.wx - lord.wx, prev.wy - lord.wy) < LORD_CHASE_R * 1.4) {
          chaseTarget = prev;
        } else {
          lord.chasedRoamerId = undefined;
          lord.path = [];
        }
      }
      if (!chaseTarget) {
        let best = LORD_CHASE_R, bestR: OWRoamer | null = null;
        for (const r of _world.roamers) {
          if (r.defeated) continue;
          const d = Math.hypot(r.wx - lord.wx, r.wy - lord.wy);
          if (d < best) { best = d; bestR = r; }
        }
        if (bestR) { lord.chasedRoamerId = bestR.id; chaseTarget = bestR; }
      }

      if (chaseTarget) {
        lord.destWX = chaseTarget.wx;
        lord.destWY = chaseTarget.wy;

        // Close enough → start battle
        const engaged = Math.hypot(chaseTarget.wx - lord.wx, chaseTarget.wy - lord.wy) < LORD_ENGAGE_R;
        const alreadyFighting = _world.lordBattles.some(b => b.roamerId === chaseTarget!.id);
        if (engaged && !alreadyFighting) {
          const armySize = 30 + lord.cityIdx * 25;
          _world.lordBattles.push({
            lordId:   lord.id,
            roamerId: chaseTarget.id,
            wx: (lord.wx + chaseTarget.wx) / 2,
            wy: (lord.wy + chaseTarget.wy) / 2,
            lordHp:   armySize,
            roamerHp: chaseTarget.unitCount,
          });
        }

        // Recompute path only when target has moved significantly
        const pDist = Math.hypot(
          (lord.pathDestWX ?? -9999) - chaseTarget.wx,
          (lord.pathDestWY ?? -9999) - chaseTarget.wy,
        );
        if (pDist > NAV_CELL) {
          lord.path = findPath(this.navGrid, lord.wx, lord.wy, chaseTarget.wx, chaseTarget.wy);
          lord.pathDestWX = chaseTarget.wx;
          lord.pathDestWY = chaseTarget.wy;
        }
      } else {
        // Normal travel — recompute path if dest changed
        const lastWP = lord.path.length > 0 ? lord.path[lord.path.length - 1] : null;
        if (!lastWP || Math.hypot(lastWP.wx - lord.destWX, lastWP.wy - lord.destWY) > NAV_CELL) {
          lord.path = findPath(this.navGrid, lord.wx, lord.wy, lord.destWX, lord.destWY);
          lord.pathDestWX = lord.destWX;
          lord.pathDestWY = lord.destWY;
        }
      }

      // Follow path
      const armySize = 30 + lord.cityIdx * 25;
      const spd = Math.max(LORD_SPEED_MIN, LORD_SPEED_BASE - armySize * 0.18);

      if (lord.path.length > 0) {
        const wp = lord.path[0];
        const dx = wp.wx - lord.wx, dy = wp.wy - lord.wy;
        const dist = Math.hypot(dx, dy);
        if (dist < NAV_CELL * 0.6) {
          lord.path.shift();
        } else {
          lord.wx += (dx / dist) * Math.min(spd * dt, dist);
          lord.wy += (dy / dist) * Math.min(spd * dt, dist);
        }
      }
    }
  }

  private updateLordBattles(dt: number) {
    if (!_world) return;
    const finished: string[] = [];

    for (const battle of _world.lordBattles) {
      const roamer = _world.roamers.find(r => r.id === battle.roamerId);
      const lord   = _world.lords.find(l => l.id === battle.lordId);
      if (!roamer || !lord) { finished.push(battle.roamerId); continue; }

      // Damage tick: lord army is stronger per-unit, roamer hits back
      const lordDmg   = (30 + lord.cityIdx * 25) * 0.04 * dt; // ~6–10% of army/sec
      const roamerDmg = roamer.unitCount * 0.12 * dt;          // ~12% of count/sec

      battle.roamerHp -= lordDmg;
      battle.lordHp   -= roamerDmg;

      // Keep battle position updated to midpoint
      battle.wx = (lord.wx + roamer.wx) / 2;
      battle.wy = (lord.wy + roamer.wy) / 2;

      if (battle.roamerHp <= 0) {
        // Lord wins
        roamer.defeated = true;
        lord.chasedRoamerId = undefined;
        finished.push(battle.roamerId);
      } else if (battle.lordHp <= 0) {
        // Roamer wins — lord retreats, gains rest days
        lord.chasedRoamerId = undefined;
        lord.restDaysLeft = Math.max(lord.restDaysLeft, 2);
        // Pick a new dest away from the roamer
        const p = randomWalkablePos();
        if (p) { lord.destWX = p.wx; lord.destWY = p.wy; }
        finished.push(battle.roamerId);
      }
    }

    _world.lordBattles = _world.lordBattles.filter(b => !finished.includes(b.roamerId));
  }

  private checkPendingRoamer() {
    if (!this.pendingRoamerId || !_world) return;
    const r = _world.roamers.find(r => r.id === this.pendingRoamerId);
    if (!r || r.defeated) { this.pendingRoamerId = null; return; }
    if (Math.hypot(r.wx - this.heroWX, r.wy - this.heroWY) < ENTITY_HIT_R) {
      this.heroPath = [];
      this.heroMoving = false;
      this.pendingRoamerId = null;
      this.openRoamerMenu(r);
    }
  }

  private checkPendingLord() {
    if (!this.pendingLordId || !_world) return;
    const lord = _world.lords.find(l => l.id === this.pendingLordId);
    if (!lord) { this.pendingLordId = null; return; }
    if (Math.hypot(lord.wx - this.heroWX, lord.wy - this.heroWY) < ENTITY_HIT_R) {
      this.heroPath = [];
      this.heroMoving = false;
      this.pendingLordId = null;
      this.openLordMenu(lord);
    }
  }

  private openLordMenu(lord: OWLord) {
    const cfg = CITY_CONFIGS[lord.cityIdx];
    if (!cfg) return;

    this.events.once('dialogueChoice', (key: string) => {
      if (key === 'attack') {
        // Lord battle from overworld — same setup as CityCenterScene challenge
        const gs = _world!.gameState;
        const enemyUnits = [{ race: cfg.recruits[0]?.race ?? RaceType.WOLVES, level: 5, count: 30 + lord.cityIdx * 10 }];
        this.scene.start('BattleScene', {
          gridW: BATTLE_GRID_SIZE.LORD.w, gridH: BATTLE_GRID_SIZE.LORD.h,
          playerUnits: gs.army.map(u => ({ race: u.race, level: u.level, count: u.count })),
          enemyUnits,
          hero: {
            hp: gs.hero.hp, maxHp: gs.hero.maxHp,
            damage: gs.hero.damage, speed: gs.hero.baseSpeed,
            sight: gs.hero.sight, charismaRadius: gs.hero.charismaRadius,
            courageBonus: gs.hero.courageBonus,
          },
          heroAppearance: _world!.heroAppearance,
          squads: gs.squads?.length > 0 ? gs.squads : undefined,
          companionIds: gs.companionIds?.length > 0 ? gs.companionIds : undefined,
          overworldDensity: 'mid',
          enemyAI: 'lord',
          lordCityId: `city_${lord.cityIdx}`,
          returnScene: 'OverworldScene',
        } as BattleSetup);
      }
      // talk / flee → just close (no action)
    });

    this.scene.launch('DialogueScene', {
      returnScene: 'OverworldScene',
      speakerName: lord.name,
      portraitKey: `portrait_lord_${cfg.lordId}`,
      backgroundKey: 'dialogue_bg_overworld',
      text: cfg.lordGreeting,
      choices: [
        { key: 'attack', label: t('menu_attack'), color: '#ff6666' },
        { key: 'talk',   label: t('menu_talk'),   color: '#88ccff' },
        { key: 'flee',   label: t('menu_flee'),   color: '#888888' },
      ],
    } as DlgSceneData);
  }

  private getOrCreateRoamingLabel(id: string, color: string): Phaser.GameObjects.Text {
    let lbl = this.roamingLabels.get(id);
    if (!lbl) {
      lbl = this.add.text(0, 0, '', {
        fontFamily: 'monospace', fontSize: '9px', color,
        stroke: '#000000', strokeThickness: 2,
      }).setDepth(3).setOrigin(0.5, 0);
      this.roamingLabels.set(id, lbl);
    }
    lbl.setColor(color).setVisible(true);
    return lbl;
  }

  private renderRoaming() {
    if (!_world) return;
    this.roamingGfx.clear();

    // Hide all labels; we'll re-show the visible ones below
    for (const lbl of this.roamingLabels.values()) lbl.setVisible(false);

    const fightingLords   = new Set(_world.lordBattles.map(b => b.lordId));
    const fightingRoamers = new Set(_world.lordBattles.map(b => b.roamerId));

    // Roaming bandit groups — red triangles + unit count
    for (const r of _world.roamers) {
      if (r.defeated || fightingRoamers.has(r.id)) continue;
      const { wx: x, wy: y } = r;
      this.roamingGfx.fillStyle(r.fleeing ? 0xff8800 : 0xcc2222, 0.75);
      this.roamingGfx.fillTriangle(x, y - 9, x - 6, y + 5, x + 6, y + 5);
      this.roamingGfx.lineStyle(1, 0xff6666, 0.8);
      this.roamingGfx.strokeTriangle(x, y - 9, x - 6, y + 5, x + 6, y + 5);
      const lbl = this.getOrCreateRoamingLabel(r.id, r.fleeing ? '#ff8800' : '#ff6666');
      lbl.setText(String(r.unitCount)).setPosition(x, y + 7);
    }

    // Lords — purple square + crown dot + army count
    for (const lord of _world.lords) {
      if (fightingLords.has(lord.id)) continue;
      const { wx: x, wy: y } = lord;
      this.roamingGfx.fillStyle(0x8833cc, 0.8);
      this.roamingGfx.fillRect(x - 6, y - 6, 12, 12);
      this.roamingGfx.lineStyle(1.5, 0xcc88ff, 0.9);
      this.roamingGfx.strokeRect(x - 6, y - 6, 12, 12);
      this.roamingGfx.fillStyle(0xffd700, 1);
      this.roamingGfx.fillCircle(x, y - 12, 3);
      const armySize = 30 + lord.cityIdx * 25;
      const lbl = this.getOrCreateRoamingLabel(lord.id, '#cc88ff');
      lbl.setText(String(armySize)).setPosition(x, y + 8);
    }

    // Active battles — side-by-side icons + crossed swords + decreasing unit counts
    for (const battle of _world.lordBattles) {
      const { wx: bx, wy: by } = battle;
      const sep = 16;

      // Lord icon (left)
      this.roamingGfx.fillStyle(0x8833cc, 0.9);
      this.roamingGfx.fillRect(bx - sep - 6, by - 6, 12, 12);
      // Roamer icon (right)
      this.roamingGfx.fillStyle(0xcc2222, 0.9);
      this.roamingGfx.fillTriangle(bx + sep, by - 9, bx + sep - 6, by + 5, bx + sep + 6, by + 5);

      // Crossed swords
      this.roamingGfx.lineStyle(2, 0xffd700, 0.95);
      this.roamingGfx.lineBetween(bx - 8, by - 10, bx + 8, by + 4);
      this.roamingGfx.lineBetween(bx + 8, by - 10, bx - 8, by + 4);

      // Unit dots
      const lordTotal   = 30 + (_world.lords.find(l => l.id === battle.lordId)?.cityIdx ?? 0) * 25;
      const roamerTotal = _world.roamers.find(r => r.id === battle.roamerId)?.unitCount ?? 5;
      const lordDots    = Math.max(1, Math.round(3 * battle.lordHp   / lordTotal));
      const roamerDots  = Math.max(1, Math.round(3 * battle.roamerHp / roamerTotal));
      const seed = battle.lordId + battle.roamerId;
      let hash = 0; for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
      for (let i = 0; i < lordDots; i++) {
        const angle = ((hash * (i * 7 + 1)) % 628) / 100 - Math.PI;
        const rad   = 12 + ((hash * (i * 3 + 5)) % 10);
        this.roamingGfx.fillStyle(0x9944dd, 0.7);
        this.roamingGfx.fillCircle(bx - sep + Math.cos(angle) * rad, by + Math.sin(angle) * rad * 0.6, 2);
      }
      for (let i = 0; i < roamerDots; i++) {
        const angle = ((hash * (i * 11 + 3)) % 628) / 100;
        const rad   = 12 + ((hash * (i * 5 + 7)) % 10);
        this.roamingGfx.fillStyle(0xff4444, 0.7);
        this.roamingGfx.fillCircle(bx + sep + Math.cos(angle) * rad, by + Math.sin(angle) * rad * 0.6, 2);
      }

      // Decreasing unit count numbers (lord left, roamer right)
      const lordLbl   = this.getOrCreateRoamingLabel(`btl_lord_${battle.lordId}`,   '#cc88ff');
      const roamerLbl = this.getOrCreateRoamingLabel(`btl_roamer_${battle.roamerId}`, '#ff6666');
      lordLbl.setText(String(Math.ceil(battle.lordHp))).setPosition(bx - sep, by + 8);
      roamerLbl.setText(String(Math.ceil(battle.roamerHp))).setPosition(bx + sep, by + 8);
    }
  }

  private openRoamerMenu(r: OWRoamer) {
    this.showMenu(t('menu_roamer_title', { race: r.race, count: r.unitCount, lv: r.level }), [
      { label: t('menu_attack'), cb: () => { this.hideMenu(); this.launchRoamerBattle(r); } },
      { label: t('menu_flee'),   cb: () => { this.hideMenu(); } },
    ]);
  }

  private launchRoamerBattle(r: OWRoamer) {
    if (!_world) return;
    _world.heroWX = this.heroWX; _world.heroWY = this.heroWY;
    const ids = this.gs.companionIds;
    const setup: BattleSetup = {
      gridW: BATTLE_GRID_SIZE.BANDIT.w, gridH: BATTLE_GRID_SIZE.BANDIT.h,
      playerUnits: this.gs.army.map(u => ({ race: u.race, level: u.level, count: u.count })),
      enemyUnits:  [{ race: r.race, level: r.level, count: r.unitCount }],
      hero: {
        hp: this.gs.hero.hp, maxHp: this.gs.hero.maxHp,
        damage: this.gs.hero.damage, speed: this.gs.hero.baseSpeed,
        sight: this.gs.hero.sight, charismaRadius: this.gs.hero.charismaRadius,
        courageBonus: this.gs.hero.courageBonus,
      },
      companionBonuses: {
        courageBonus:  (ids.includes('voss') ? 15 : 0) + (ids.includes('ihanetci') ? 5 : 0),
        speedBonus:     ids.includes('kael') ? 5 : 0,
        armyLimitBonus: ids.includes('ihanetci') ? 25 : 0,
      },
      companionIds:    ids.length > 0 ? ids : undefined,
      heroAppearance:  _world.heroAppearance,
      overworldDensity: 'mid',
      squads:          this.gs.squads.length > 0 ? this.gs.squads : undefined,
      returnScene:     'OverworldScene',
      campId:          r.id,
    };
    this.scene.start('BattleScene', setup);
  }

  private renderCompanions() {
    if (this.companionSprites.length === 0) return;

    // 2-column formation: pairs side-by-side, rows stacking behind hero
    // bx/by = unit vector pointing AWAY from hero (back direction)
    // px/py = unit vector perpendicular (side direction)
    const BACK  = 22;  // px between rows along movement axis
    const SIDE  = 18;  // px between the two companions within a row

    let bx = 0, by = 0, px = 0, py = 0;
    switch (this.heroFacing) {
      case 'e': bx = -1; by =  0; px =  0; py = 1; break;
      case 'w': bx =  1; by =  0; px =  0; py = 1; break;
      case 's': bx =  0; by = -1; px =  1; py = 0; break;
      case 'n': bx =  0; by =  1; px =  1; py = 0; break;
    }

    const BASE_SCALE = OverworldScene.OW_HERO_SCALE;

    this.companionSprites.forEach((spr, i) => {
      const row  = Math.floor(i / 2);         // 0 = closest row, 1 = further row
      const col  = i % 2;                     // 0 = left side, 1 = right side
      const side = (col === 0 ? -1 : 1) * SIDE / 2;

      const cx = this.heroWX + bx * BACK * (row + 1) + px * side;
      const cy = this.heroWY + by * BACK * (row + 1) + py * side;
      spr.setPosition(cx, cy);

      // Depth: front row in front of back row, both behind hero layers (depth 6-7)
      spr.setDepth(5 - row * 0.6);
      spr.setScale(BASE_SCALE);

      const compId = this.gs.companionIds[i];
      if (!compId) return;
      if (this.heroMoving) {
        const animKey = `ow_comp_${compId}_walk_${this.heroFacing}`;
        if (spr.anims.currentAnim?.key !== animKey) spr.play(animKey, true);
      } else {
        if (spr.anims.isPlaying) spr.stop();
        spr.setFrame(10 * 13);
      }
    });
  }

  private onArrival() {
    if (this.pendingCampId) {
      const camp = this.camps.find(c => c.id === this.pendingCampId && !c.defeated);
      this.pendingCampId = null;
      if (camp) this.openCampMenu(camp);
    }
  }

  private renderHero() {
    this.heroGfx.clear();
    const x = this.heroWX, y = this.heroWY;

    if (this.heroLayers.length > 0) {
      for (const spr of this.heroLayers) {
        spr.setPosition(x, y);
        const texKey = spr.texture.key;
        if (this.heroMoving) {
          const animKey = `ow_hero_${texKey}_walk_${this.heroFacing}`;
          if (spr.anims.currentAnim?.key !== animKey) spr.play(animKey, true);
        } else {
          if (spr.anims.isPlaying) spr.stop();
          spr.setFrame(10 * 13); // row 10 col 0 = south idle
        }
      }
    } else {
      // Fallback pixel-art placeholder
      this.heroGfx.fillStyle(0x5c6bc0, 1);
      this.heroGfx.fillRect(x - 7, y - 1, 6, 9);
      this.heroGfx.fillRect(x + 1, y - 1, 6, 9);

      this.heroGfx.fillStyle(0x90a4ae, 1);
      this.heroGfx.fillRect(x - 8, y - 16, 16, 16);
      this.heroGfx.fillStyle(0xeceff1, 0.45);
      this.heroGfx.fillRect(x - 5, y - 14, 4, 7);

      this.heroGfx.fillStyle(0xb71c1c, 0.85);
      this.heroGfx.fillTriangle(x - 8, y - 15, x - 14, y + 4, x - 8, y - 2);

      this.heroGfx.fillStyle(0x78909c, 1);
      this.heroGfx.fillEllipse(x, y - 22, 16, 12);
      this.heroGfx.fillStyle(0x37474f, 1);
      this.heroGfx.fillRect(x - 5, y - 23, 10, 5);
      this.heroGfx.fillStyle(0xffd700, 1);
      this.heroGfx.fillTriangle(x, y - 30, x - 3, y - 23, x + 3, y - 23);

      this.heroGfx.lineStyle(2, 0xbdbdbd, 1);
      this.heroGfx.lineBetween(x + 9, y - 18, x + 14, y - 2);
      this.heroGfx.fillStyle(0xffd700, 1);
      this.heroGfx.fillRect(x + 7, y - 10, 8, 2);
    }

    if (this.heroPath.length > 0) {
      const dest = this.heroPath[this.heroPath.length - 1];
      this.heroGfx.lineStyle(1.5, 0xffd700, 0.55);
      this.heroGfx.strokeCircle(dest.wx, dest.wy, 10);
      this.heroGfx.lineStyle(1, 0xffd700, 0.2);
      this.heroGfx.lineBetween(x, y, dest.wx, dest.wy);
    }
  }

  // ─── Encounters ──────────────────────────────────────────────────────────────

  private openCityMenu(city: OWCity) {
    if (_world) { _world.heroWX = this.heroWX; _world.heroWY = this.heroWY; }
    this.heroPath = [];
    this.scene.start('CityCenterScene', { cityId: city.id });
  }

  private openCampMenu(camp: OWCamp) {
    const infoLine = camp.scouted
      ? t('menu_camp_known', { race: camp.race, count: camp.unitCount, lv: camp.level })
      : t('menu_camp_unknown', { lv: camp.level });
    this.showMenu(`${t('menu_camp_title')}\n${infoLine}`, [
      { label: t('menu_attack'),  cb: () => { this.hideMenu(); this.launchBattle(camp); } },
      { label: t('menu_scout'),   cb: () => { camp.scouted = true; this.hideMenu(); this.openCampMenu(camp); } },
      { label: t('menu_retreat'), cb: () => this.hideMenu() },
    ]);
  }

  private launchBattle(camp: OWCamp) {
    if (!_world) return;
    _world.heroWX = this.heroWX; _world.heroWY = this.heroWY;
    const ids = this.gs.companionIds;
    const setup: BattleSetup = {
      gridW: BATTLE_GRID_SIZE.BANDIT.w,
      gridH: BATTLE_GRID_SIZE.BANDIT.h,
      playerUnits: this.gs.army.map(u => ({ race: u.race, level: u.level, count: u.count })),
      enemyUnits:  [{ race: camp.race, level: camp.level, count: camp.unitCount }],
      hero: {
        hp: this.gs.hero.hp, maxHp: this.gs.hero.maxHp,
        damage: this.gs.hero.damage, speed: this.gs.hero.baseSpeed,
        sight: this.gs.hero.sight, charismaRadius: this.gs.hero.charismaRadius,
        courageBonus: this.gs.hero.courageBonus,
      },
      companionBonuses: {
        courageBonus:   (ids.includes('voss') ? 15 : 0) + (ids.includes('ihanetci') ? 5 : 0),
        speedBonus:      ids.includes('kael') ? 5 : 0,
        armyLimitBonus:  ids.includes('ihanetci') ? 25 : 0,
      },
      companionIds:  ids.length > 0 ? ids : undefined,
      heroAppearance: _world?.heroAppearance,
      overworldDensity: 'mid',
      squads: this.gs.squads.length > 0 ? this.gs.squads : undefined,
      returnScene: 'OverworldScene',
      campId: camp.id,
    };
    this.scene.start('BattleScene', setup);
  }

  launchLordBattle(cityId: string, cityName: string, lordRace: RaceType, lordLevel: number, unitCount: number) {
    if (!_world) return;
    _world.heroWX = this.heroWX; _world.heroWY = this.heroWY;
    const ids = this.gs.companionIds;
    const setup: BattleSetup = {
      gridW: BATTLE_GRID_SIZE.LORD.w,
      gridH: BATTLE_GRID_SIZE.LORD.h,
      playerUnits: this.gs.army.map(u => ({ race: u.race, level: u.level, count: u.count })),
      enemyUnits:  [{ race: lordRace, level: lordLevel, count: unitCount }],
      hero: {
        hp: this.gs.hero.hp, maxHp: this.gs.hero.maxHp,
        damage: this.gs.hero.damage, speed: this.gs.hero.baseSpeed,
        sight: this.gs.hero.sight, charismaRadius: this.gs.hero.charismaRadius,
        courageBonus: this.gs.hero.courageBonus,
      },
      companionBonuses: {
        courageBonus:   (ids.includes('voss') ? 15 : 0) + (ids.includes('ihanetci') ? 5 : 0),
        speedBonus:      ids.includes('kael') ? 5 : 0,
        armyLimitBonus:  ids.includes('ihanetci') ? 25 : 0,
      },
      companionIds:     ids.length > 0 ? ids : undefined,
      heroAppearance:   _world?.heroAppearance,
      overworldDensity: 'mid',
      squads:           this.gs.squads.length > 0 ? this.gs.squads : undefined,
      returnScene:      'OverworldScene',
      enemyAI:          'lord',
      lordCityId:       cityId,
    };
    this.scene.start('BattleScene', setup);
  }

  // ─── Day system ───────────────────────────────────────────────────────────────

  private advanceDay() {
    this.gs.day++;
    const wageReduction = this.gs.heroSheet ? (this.gs.heroSheet.armyMaintenancePoints * 3) / 100 : 0;
    const dailyWage = this.gs.army.reduce((sum, u) => {
      const base = RECRUIT_COST[u.race]?.wage ?? 3;
      return sum + u.count * Math.ceil(base * (1 - wageReduction));
    }, 0);
    this.gs.gold = Math.max(0, this.gs.gold - dailyWage);

    const hasDagan = this.gs.companionIds.includes('dagan');
    const bizIncome = this.gs.businesses.reduce((sum, ob) => {
      const def = BUSINESSES.find(b => b.id === ob.type);
      return sum + (def ? Math.round(def.dailyNet * (hasDagan ? 1.2 : 1)) : 0);
    }, 0);
    if (bizIncome > 0) this.gs.gold += bizIncome;

    const decay = this.gs.heroSheet ? 2 + this.gs.heroSheet.ghostPoints : 2;
    if (this.gs.wanted > 0) this.gs.wanted = Math.max(0, this.gs.wanted - decay);

    if (_world) {
      // ── Weekly companion location shuffle ──
      if (this.gs.day - _world.lastCompanionShuffleDay >= 7) {
        _world.lastCompanionShuffleDay = this.gs.day;
        for (const cid of Object.keys(_world.companionLocations)) {
          if (this.gs.companionIds.includes(cid)) continue; // in party
          if (Math.random() < 0.4) {
            _world.companionLocations[cid] = this.cities[Math.floor(Math.random() * this.cities.length)].id;
          }
        }
      }

      // ── Lord rest / travel logic ──
      for (const lord of _world.lords) {
        const atDest = Math.hypot(lord.wx - lord.destWX, lord.wy - lord.destWY) < 20;
        if (atDest && lord.restDaysLeft > 0) {
          lord.restDaysLeft--;
          if (lord.restDaysLeft === 0) {
            // Pick new destination (another city, or home)
            const dest = this.cities[Math.floor(Math.random() * this.cities.length)];
            lord.destWX = dest.wx; lord.destWY = dest.wy;
            lord.restDaysLeft = 5 + Math.floor(Math.random() * 9);
          }
        }
      }
    }
  }

  private applyXP(xp: number) {
    const sheet = this.gs.heroSheet;
    if (!sheet) return;
    sheet.xp += xp;
    while (sheet.xp >= xpToNextLevel(sheet.level) && sheet.level < 20) {
      sheet.xp -= xpToNextLevel(sheet.level);
      sheet.level++;
      sheet.totalPoints += 3;
    }
    this.gs.armyLimit = 50 + sheet.armyLimitPoints * 5;
  }

  // ─── Menu ─────────────────────────────────────────────────────────────────────

  private showMenu(title: string, buttons: { label: string; cb: () => void }[]) {
    const { width, height } = this.scale;
    const bw = 260, bh = buttons.length * 50 + 80;
    const bx = (width - bw) / 2, by = (height - bh) / 2;
    this.menuGfx.clear().setVisible(true);
    this.menuGfx.fillStyle(0x000000, 0.82);
    this.menuGfx.fillRect(bx, by, bw, bh);
    this.menuGfx.lineStyle(1.5, 0xffd700, 0.9);
    this.menuGfx.strokeRect(bx, by, bw, bh);
    this.menuTitle.setText(title).setPosition(bx + bw / 2, by + 14).setVisible(true);
    for (const old of this.menuBtns) old.destroy();
    this.menuBtns = [];
    buttons.forEach(({ label, cb }, i) => {
      const btn = this.add.text(bx + bw / 2, by + 64 + i * 50, label, {
        fontFamily: 'monospace', fontSize: '14px', color: '#ffd700',
        backgroundColor: '#0a0a22', padding: { x: 16, y: 8 },
      }).setOrigin(0.5, 0).setDepth(21).setScrollFactor(0).setInteractive({ useHandCursor: true });
      btn.on('pointerover', () => btn.setColor('#ffffff'));
      btn.on('pointerout',  () => btn.setColor('#ffd700'));
      btn.on('pointerdown', () => cb());
      this.menuBtns.push(btn);
    });
    this.menuVisible = true;
  }

  private hideMenu() {
    this.menuGfx.setVisible(false);
    this.menuTitle.setVisible(false);
    for (const b of this.menuBtns) b.destroy();
    this.menuBtns = []; this.menuVisible = false;
    this.drawMarkers();
  }

  // ─── HUD ─────────────────────────────────────────────────────────────────────

  private updateHUD() {
    const armyTotal  = this.gs.army.reduce((s, u) => s + u.count, 0);
    const sheet      = this.gs.heroSheet;
    const freePoints = sheet ? sheet.totalPoints - sheet.usedPoints : 0;
    this.txtDay.setText(t('hud_day',   { n: this.gs.day }));
    this.txtGold.setText(t('hud_gold', { n: this.gs.gold }));
    this.txtArmy.setText(t('hud_army', { n: armyTotal }));
    this.txtFame.setText(t('hud_fame', { fame: this.gs.fame, wanted: this.gs.wanted }));
    if (sheet) {
      const label = freePoints > 0
        ? t('hud_stat_pts', { lv: sheet.level, pts: freePoints })
        : t('hud_stat_btn', { lv: sheet.level });
      this.txtStatBtn.setText(label);
      this.txtStatBtn.setColor(freePoints > 0 ? '#ffd700' : '#7777aa');
    }
    this.txtArmyBtn.setText(t('hud_army_btn'));
    this.txtLangBtn.setText(t('hud_lang'));
  }

  // ─── Input ────────────────────────────────────────────────────────────────────

  private handleMapClick(worldX: number, worldY: number) {
    const wx = Math.max(NAV_CELL, Math.min(WORLD_W - NAV_CELL, worldX));
    const wy = Math.max(NAV_CELL, Math.min(WORLD_H - NAV_CELL, worldY));
    if (isBlocked(wx, wy)) return;

    // City proximity (backup for zone clicks)
    const city = this.cities.find(c => Math.hypot(c.wx - wx, c.wy - wy) < c.zr * 1.3);
    if (city) { this.walkTo(city.wx, city.wy, city.id, null); return; }

    // Camp proximity
    const camp = this.camps.find(c => !c.defeated && Math.hypot(c.wx - wx, c.wy - wy) < CAMP_HIT_R);
    if (camp) { this.walkTo(camp.wx, camp.wy, null, camp.id); return; }

    // Roamer proximity — click detection uses generous radius, actual interaction needs ENTITY_HIT_R
    const roamer = _world?.roamers.find(r => !r.defeated && Math.hypot(r.wx - wx, r.wy - wy) < 80);
    if (roamer) {
      this.pendingRoamerId = roamer.id;
      this.pendingLordId   = null;
      this.walkTo(roamer.wx, roamer.wy, null, null);
      return;
    }

    // Lord proximity
    const lord = _world?.lords.find(l => Math.hypot(l.wx - wx, l.wy - wy) < 80);
    if (lord) {
      this.pendingLordId   = lord.id;
      this.pendingRoamerId = null;
      this.walkTo(lord.wx, lord.wy, null, null);
      return;
    }

    this.walkTo(wx, wy, null, null);
  }

  private adjustZoom(delta: number) {
    const z = this.cameras.main.zoom;
    this.cameras.main.setZoom(Math.max(this.ZOOM_MIN, Math.min(this.ZOOM_MAX, z + delta)));
  }

  private zoomToFit() {
    const { width, height } = this.scale;
    const fit = Math.min(width / WORLD_W, height / WORLD_H);
    this.cameras.main.setZoom(Math.max(this.ZOOM_MIN, Math.min(this.ZOOM_MAX, fit)));
    this.cameras.main.centerOn(WORLD_W / 2, WORLD_H / 2);
  }
}
