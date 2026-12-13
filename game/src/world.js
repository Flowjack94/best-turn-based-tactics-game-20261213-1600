// world.js — grid, terrain, movement reach and combat odds.
import { COLS, ROWS, MAP, TERRAIN } from './config.js';

export function inBounds(x, y) {
  return x >= 0 && x < COLS && y >= 0 && y < ROWS;
}

export function terrainAt(x, y) {
  return inBounds(x, y) ? MAP[y][x] : 'W';
}

export function terrainInfo(x, y) {
  return TERRAIN[terrainAt(x, y)];
}

export function moveCostAt(x, y) {
  return terrainInfo(x, y).cost;
}

export function key(x, y) {
  return x + ',' + y;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

function unitAt(game, x, y) {
  return game.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Breadth-first reach: every tile the unit can walk to with its move
// points, paying terrain costs (sawah costs 2, air is impassable).
// Returns a Map key -> { x, y, cost }.
export function reachableFrom(game, unit) {
  const seen = new Map();
  const start = key(unit.x, unit.y);
  seen.set(start, { x: unit.x, y: unit.y, cost: 0 });
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length > 0) {
    const cur = queue.shift();
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const cost = moveCostAt(nx, ny);
      if (!Number.isFinite(cost)) continue;
      const total = cur.cost + cost;
      if (total > unit.move) continue;
      const other = unitAt(game, nx, ny);
      if (other && other !== unit) continue;
      const k = key(nx, ny);
      if (!seen.has(k) || seen.get(k).cost > total) {
        seen.set(k, { x: nx, y: ny, cost: total });
        queue.push({ x: nx, y: ny, cost: total });
      }
    }
  }
  seen.delete(start);
  return seen;
}

// Tiles within Manhattan range of (x, y), excluding the origin tile.
export function tilesInRange(x, y, range) {
  const out = [];
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d > 0 && d <= range) out.push({ x: tx, y: ty, dist: d });
    }
  }
  return out;
}

// Hit chance: base, +15% from high ground, -15% when the target hides
// in sawah, -10% for an archer shooting at max range. Clamped 5..95.
export function hitChance(attacker, defender, dist) {
  let chance = attacker.hit;
  if (terrainAt(attacker.x, attacker.y) === 'H') chance += TERRAIN.H.hitBonus;
  if (terrainAt(defender.x, defender.y) === 'S') chance -= TERRAIN.S.cover;
  if (attacker.kind === 'pemanah' && dist >= 4) chance -= 10;
  if (attacker.jitu) chance += 25;
  return Math.max(5, Math.min(95, chance));
}

// Why a shot would miss: the human-readable part of the feedback.
export function missReasons(attacker, defender, dist) {
  const reasons = [];
  if (terrainAt(defender.x, defender.y) === 'S') reasons.push('bersembunyi di sawah (-15%)');
  if (attacker.kind === 'pemanah' && dist >= 4) reasons.push('tembakan jarak terjauh (-10%)');
  if (terrainAt(attacker.x, attacker.y) !== 'H' && attacker.kind === 'pemanah') {
    reasons.push('bukan dari bukit (naik ke bukit +15%)');
  }
  return reasons;
}

// Damage: base + buff, +2 from high ground, +3 from Tembakan Jitu.
export function damageOf(attacker) {
  let dmg = attacker.dmg + (attacker.buff || 0);
  if (terrainAt(attacker.x, attacker.y) === 'H') dmg += TERRAIN.H.dmgBonus;
  if (attacker.jitu) dmg += 3;
  return dmg;
}
