import { TerrainType, Position } from '../types/types';

interface AStarNode {
  x: number;
  y: number;
  g: number;
  h: number;
  f: number;
  parent: AStarNode | null;
}

export class Pathfinder {
  static findPath(
    grid: TerrainType[][], start: Position, end: Position,
    gridW: number, gridH: number,
  ): Position[] {
    const sx = Math.floor(start.x);
    const sy = Math.floor(start.y);
    const ex = Math.floor(end.x);
    const ey = Math.floor(end.y);

    if (sx === ex && sy === ey) return [];
    if (Pathfinder.isBlocked(grid, ex, ey, gridW, gridH)) return [];

    const key = (x: number, y: number): number => y * gridW + x;
    const heuristic = (x: number, y: number): number => Math.abs(x - ex) + Math.abs(y - ey);

    const open: AStarNode[] = [];
    const closed = new Set<number>();
    const map = new Map<number, AStarNode>();

    const sh = heuristic(sx, sy);
    const startNode: AStarNode = { x: sx, y: sy, g: 0, h: sh, f: sh, parent: null };
    open.push(startNode);
    map.set(key(sx, sy), startNode);

    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

    while (open.length > 0) {
      let li = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[li].f) li = i;
      }
      const cur = open[li];
      open[li] = open[open.length - 1];
      open.pop();

      const ck = key(cur.x, cur.y);
      if (closed.has(ck)) continue;
      closed.add(ck);

      if (cur.x === ex && cur.y === ey) {
        const raw = Pathfinder.rebuild(cur);
        return Pathfinder.smoothPath(grid, { x: sx, y: sy }, raw, gridW, gridH);
      }

      for (const [dx, dy] of DIRS) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (nx < 0 || nx >= gridW || ny < 0 || ny >= gridH) continue;
        if (Pathfinder.isBlocked(grid, nx, ny, gridW, gridH)) continue;

        const nk = key(nx, ny);
        if (closed.has(nk)) continue;

        const ng = cur.g + 1;
        const existing = map.get(nk);
        if (!existing) {
          const nh = heuristic(nx, ny);
          const node: AStarNode = { x: nx, y: ny, g: ng, h: nh, f: ng + nh, parent: cur };
          open.push(node);
          map.set(nk, node);
        } else if (ng < existing.g) {
          existing.g = ng;
          existing.f = ng + existing.h;
          existing.parent = cur;
        }
      }
    }

    return [];
  }

  private static rebuild(node: AStarNode): Position[] {
    const path: Position[] = [];
    let cur: AStarNode | null = node;
    while (cur) {
      path.push({ x: cur.x, y: cur.y });
      cur = cur.parent;
    }
    path.reverse();
    path.shift();
    return path;
  }

  private static smoothPath(
    grid: TerrainType[][], start: Position, path: Position[],
    gridW: number, gridH: number,
  ): Position[] {
    if (path.length <= 1) return path;

    const result: Position[] = [];
    let fromX = Math.floor(start.x) + 0.5;
    let fromY = Math.floor(start.y) + 0.5;
    let i = 0;

    while (i < path.length) {
      let furthest = i;
      for (let j = path.length - 1; j > i; j--) {
        if (Pathfinder.hasLOS(grid, fromX, fromY, path[j].x + 0.5, path[j].y + 0.5, gridW, gridH)) {
          furthest = j;
          break;
        }
      }
      result.push(path[furthest]);
      fromX = path[furthest].x + 0.5;
      fromY = path[furthest].y + 0.5;
      i = furthest + 1;
    }

    return result;
  }

  private static hasLOS(
    grid: TerrainType[][], ax: number, ay: number, bx: number, by: number,
    gridW: number, gridH: number,
  ): boolean {
    const dx = bx - ax;
    const dy = by - ay;
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))) * 2 + 2;

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const xi = Math.floor(ax + dx * t);
      const yi = Math.floor(ay + dy * t);
      if (Pathfinder.isBlocked(grid, xi, yi, gridW, gridH)) return false;
    }

    return true;
  }

  static isBlocked(grid: TerrainType[][], x: number, y: number, gridW: number, gridH: number): boolean {
    if (x < 0 || x >= gridW || y < 0 || y >= gridH) return true;
    if (grid[y]?.[x] === TerrainType.MOUNTAIN) return true;
    return (
      grid[y]?.[x + 1] === TerrainType.MOUNTAIN ||
      grid[y]?.[x - 1] === TerrainType.MOUNTAIN ||
      grid[y + 1]?.[x] === TerrainType.MOUNTAIN ||
      grid[y - 1]?.[x] === TerrainType.MOUNTAIN
    );
  }
}
