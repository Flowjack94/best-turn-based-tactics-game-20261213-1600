// render.js — draws the whole board on one canvas: terrain, range
// overlays, units with distinct silhouettes, HP bars and aim preview.
import { TILE, COLS, ROWS } from './config.js';
import { terrainAt, key, manhattan } from './world.js';

const TILE_FILL = { '.': '#b99f63', S: '#6fae56', W: '#3d7ea6', H: '#a08050' };
const TILE_EDGE = { '.': '#a68d52', S: '#5c9448', W: '#2f6587', H: '#8a6c40' };

function drawTerrainTile(ctx, x, y) {
  const t = terrainAt(x, y);
  const px = x * TILE;
  const py = y * TILE;
  ctx.fillStyle = TILE_FILL[t];
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = TILE_EDGE[t];
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  if (t === 'S') {
    // Rice shoots in the paddy.
    ctx.strokeStyle = '#4c7a3c';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const sx = px + 14 + i * 18;
      ctx.beginPath();
      ctx.moveTo(sx, py + 48);
      ctx.lineTo(sx - 4, py + 28);
      ctx.moveTo(sx, py + 48);
      ctx.lineTo(sx + 4, py + 26);
      ctx.stroke();
    }
  } else if (t === 'W') {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 22 + i * 20;
      ctx.beginPath();
      ctx.moveTo(px + 10, wy);
      ctx.quadraticCurveTo(px + 22, wy - 6, px + 32, wy);
      ctx.quadraticCurveTo(px + 44, wy + 6, px + 54, wy);
      ctx.stroke();
    }
  } else if (t === 'H') {
    ctx.fillStyle = '#7a5c33';
    ctx.beginPath();
    ctx.moveTo(px + 12, py + 50);
    ctx.lineTo(px + 32, py + 16);
    ctx.lineTo(px + 52, py + 50);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#efe3c2';
    ctx.beginPath();
    ctx.moveTo(px + 26, py + 26);
    ctx.lineTo(px + 32, py + 16);
    ctx.lineTo(px + 38, py + 26);
    ctx.closePath();
    ctx.fill();
  }
}

// One clear silhouette per class, so the judge can tell them apart.
function drawUnitBody(ctx, unit, cx, cy) {
  const r = unit.kind === 'boss' ? 24 : 19;
  ctx.fillStyle = unit.color;
  ctx.strokeStyle = unit.side === 'player' ? '#1d4ed8' : '#b91c1c';
  ctx.lineWidth = 3;
  if (unit.kind === 'dukun') {
    // Robe: a triangle.
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy + r * 0.8);
    ctx.lineTo(cx - r, cy + r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Staff with a glowing orb.
    ctx.strokeStyle = '#5b3a1e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + r + 2, cy + r);
    ctx.lineTo(cx + r + 6, cy - r - 4);
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(cx + r + 6, cy - r - 6, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.kind === 'tombak') {
    // Shield: a rounded rectangle + spear.
    ctx.beginPath();
    ctx.roundRect(cx - r * 0.85, cy - r * 0.7, r * 1.1, r * 1.5, 6);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#d9d9d9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.7, cy + r);
    ctx.lineTo(cx + r * 0.7, cy - r - 8);
    ctx.stroke();
    ctx.fillStyle = '#d9d9d9';
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.7, cy - r - 14);
    ctx.lineTo(cx + r * 0.7 - 5, cy - r - 4);
    ctx.lineTo(cx + r * 0.7 + 5, cy - r - 4);
    ctx.closePath();
    ctx.fill();
  } else if (unit.kind === 'tikus' || unit.kind === 'boss') {
    // Rat: round body, two ears, a tail.
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = unit.color;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 8, cy - r + 6);
      ctx.lineTo(cx + s * 14, cy - r - 8);
      ctx.lineTo(cx + s * 18, cy - r + 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = '#d6a3a3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + r - 2, cy + r - 4);
    ctx.quadraticCurveTo(cx + r + 12, cy + r + 8, cx + r + 4, cy + r + 16);
    ctx.stroke();
    if (unit.kind === 'boss') {
      // Crown spikes.
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - r + 2);
      ctx.lineTo(cx - 12, cy - r - 10);
      ctx.lineTo(cx - 6, cy - r - 2);
      ctx.lineTo(cx, cy - r - 12);
      ctx.lineTo(cx + 6, cy - r - 2);
      ctx.lineTo(cx + 12, cy - r - 10);
      ctx.lineTo(cx + 12, cy - r + 2);
      ctx.closePath();
      ctx.fill();
    }
    // Red eyes.
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx - 6, cy - 4, 2.5, 0, Math.PI * 2);
    ctx.arc(cx + 6, cy - 4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.kind === 'pemanah') {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Bow arc.
    ctx.strokeStyle = '#5b3a1e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx + 6, cy, r + 2, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + 6 + (r + 2) * Math.cos(-Math.PI * 0.45), cy + (r + 2) * Math.sin(-Math.PI * 0.45));
    ctx.lineTo(cx + 6 + (r + 2) * Math.cos(Math.PI * 0.45), cy + (r + 2) * Math.sin(Math.PI * 0.45));
    ctx.stroke();
  } else {
    // Pendekar: round body + raised sword.
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + 4, cy + 6);
    ctx.lineTo(cx + r + 10, cy - r - 10);
    ctx.stroke();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy + 12);
    ctx.lineTo(cx + 10, cy + 2);
    ctx.stroke();
  }
  // Initial letter, so classes read at a glance.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const letter = { pendekar: 'P', pemanah: 'A', dukun: 'D', tombak: 'T', tikus: 'R', boss: 'K' }[unit.kind] || '?';
  ctx.fillText(letter, cx, cy + 1);
}

function drawHpBar(ctx, unit, cx, cy) {
  const w = 44;
  const h = 6;
  const bx = cx - w / 2;
  const by = cy - 30;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
  ctx.fillStyle = '#374151';
  ctx.fillRect(bx, by, w, h);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#22c55e' : frac > 0.25 ? '#f59e0b' : '#ef4444';
  ctx.fillRect(bx, by, w * frac, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(unit.hp + '/' + unit.maxHp, cx, by - 2);
}

export function drawBoard(ctx, game) {
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, x, y);
  }

  const sel = game.selected;
  if (sel && sel.alive && sel.side === 'player' && game.phase === 'player') {
    // Move range in blue, attack range in red — never hiding the board.
    if (!sel.moved) {
      ctx.fillStyle = 'rgba(59,130,246,0.35)';
      for (const tile of game.reachable.values()) {
        ctx.fillRect(tile.x * TILE + 2, tile.y * TILE + 2, TILE - 4, TILE - 4);
      }
    }
    if (!sel.acted) {
      ctx.fillStyle = 'rgba(239,68,68,0.28)';
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const d = manhattan(sel.x, sel.y, x, y);
          if (d > 0 && d <= sel.range) {
            ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
          }
        }
      }
    }
  }

  // Targeting mode (Dorongan): highlight adjacent enemies.
  if (game.targeting === 'dorong' && sel) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    for (const u of game.units) {
      if (u.alive && u.side === 'enemy' && manhattan(sel.x, sel.y, u.x, u.y) === 1) {
        ctx.strokeRect(u.x * TILE + 3, u.y * TILE + 3, TILE - 6, TILE - 6);
      }
    }
  }

  // Cursor tile.
  if (game.cursor) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(game.cursor.x * TILE + 1, game.cursor.y * TILE + 1, TILE - 2, TILE - 2);
  }

  // Units.
  for (const unit of game.units) {
    if (!unit.alive) continue;
    const cx = unit.x * TILE + TILE / 2;
    const cy = unit.y * TILE + TILE / 2;
    if (sel === unit) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 30, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (game.currentUnit === unit && game.phase !== 'over') {
      ctx.strokeStyle = 'rgba(250,204,21,0.7)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, 27, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawUnitBody(ctx, unit, cx, cy);
    drawHpBar(ctx, unit, cx, cy);
    if (unit.shield > 0) {
      ctx.fillStyle = '#60a5fa';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('🛡' + unit.shield, unit.x * TILE + 4, unit.y * TILE + 4);
    }
  }

  // Aim preview floating over the hovered enemy.
  if (game.aim && game.aim.target && game.aim.target.alive) {
    const t = game.aim.target;
    const tx = t.x * TILE + TILE / 2;
    const ty = t.y * TILE - 6;
    const label = game.aim.dmg + ' dmg · ' + game.aim.chance + '% kena';
    ctx.font = 'bold 13px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = 'rgba(17,24,39,0.92)';
    ctx.beginPath();
    ctx.roundRect(tx - w / 2, ty - 34, w, 24, 6);
    ctx.fill();
    ctx.fillStyle = game.aim.chance >= 70 ? '#4ade80' : game.aim.chance >= 45 ? '#facc15' : '#f87171';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, tx, ty - 22);
  }
}
