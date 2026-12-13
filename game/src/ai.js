// ai.js — the swamp-rat swarm: advance on the nearest hero, then bite.
// Plans one enemy's whole turn synchronously; main.js animates the steps.
import { reachableFrom, tilesInRange, manhattan } from './world.js';
import { aliveUnits } from './units.js';

function bestTargetInRange(game, unit) {
  const foes = aliveUnits(game.units, 'player');
  const inRange = foes.filter(
    (f) => manhattan(unit.x, unit.y, f.x, f.y) <= unit.range,
  );
  if (inRange.length === 0) return null;
  // Prefer the weakest hero, then the closest.
  inRange.sort(
    (a, b) => a.hp - b.hp || manhattan(unit.x, unit.y, a.x, a.y) - manhattan(unit.x, unit.y, b.x, b.y),
  );
  return inRange[0];
}

// Returns { moveTo: {x,y}|null, target: unit|null }.
export function planEnemyTurn(game, unit) {
  let target = bestTargetInRange(game, unit);
  if (target) return { moveTo: null, target };
  const foes = aliveUnits(game.units, 'player');
  if (foes.length === 0) return { moveTo: null, target: null };
  const reach = reachableFrom(game, unit);
  if (reach.size === 0) return { moveTo: null, target: null };
  // Walk to the tile that gets closest to the nearest hero.
  let bestTile = null;
  let bestScore = Infinity;
  for (const tile of reach.values()) {
    let nearest = Infinity;
    for (const foe of foes) {
      nearest = Math.min(nearest, manhattan(tile.x, tile.y, foe.x, foe.y));
    }
    const score = nearest * 10 + Math.abs(tile.x - unit.x) + Math.abs(tile.y - unit.y);
    if (score < bestScore) {
      bestScore = score;
      bestTile = tile;
    }
  }
  if (!bestTile) return { moveTo: null, target: null };
  // After the move, bite if a hero is now in range.
  const moved = { ...unit, x: bestTile.x, y: bestTile.y };
  const foesAfter = aliveUnits(game.units, 'player').filter(
    (f) => manhattan(moved.x, moved.y, f.x, f.y) <= moved.range,
  );
  foesAfter.sort((a, b) => a.hp - b.hp);
  return { moveTo: { x: bestTile.x, y: bestTile.y }, target: foesAfter[0] || null };
}
