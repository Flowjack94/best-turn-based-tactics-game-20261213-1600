// main.js — Penjaga Teras: game state, turn flow, combat, HUD, demo
// presets for the screenshots and a scripted self-test (?selftest=1).
import { TILE, COLS, ROWS, PLAYER_DEFS, ENEMY_DEFS, PLAYER_START, ENEMY_START } from './config.js';
import { inBounds, terrainAt, terrainInfo, reachableFrom, tilesInRange, hitChance, missReasons, damageOf, manhattan, key } from './world.js';
import { createUnit, buildSquad, aliveUnits, unitLabel } from './units.js';
import { planEnemyTurn } from './ai.js';
import { SoundFX } from './audio.js';
import { drawBoard } from './render.js';
import { attachInput } from './input.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const sfx = new SoundFX();

export const game = {
  units: [],
  round: 1,
  phase: 'player', // 'player' | 'enemy' | 'over'
  selected: null,
  hover: null,
  cursor: { x: 5, y: 4 },
  targeting: null, // ability id awaiting a target, e.g. 'dorong'
  reachable: new Map(),
  aim: null,
  log: [],
  winner: null,
  busy: false,
  fast: false, // self-test: skip animation delays
  turnOrder: [],
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, game.fast ? 0 : ms));
}

function logMsg(text, kind) {
  game.log.unshift({ text, kind: kind || 'info' });
  if (game.log.length > 30) game.log.pop();
  renderLog();
}

function unitAt(x, y) {
  return game.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

function refreshTurnOrder() {
  game.turnOrder = [...game.units]
    .filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.side === 'player' ? -1 : 1));
}

function selectUnit(unit) {
  game.selected = unit;
  game.targeting = null;
  game.reachable = unit && unit.side === 'player' && !unit.moved
    ? reachableFrom(game, unit)
    : new Map();
  game.aim = null;
  renderUnitPanel();
  renderTurnOrder();
  game.draw();
}

function applyDamage(unit, amount, sourceName) {
  let left = amount;
  if (unit.shield > 0) {
    const absorbed = Math.min(unit.shield, left);
    unit.shield -= absorbed;
    left -= absorbed;
    if (absorbed > 0) logMsg('Perisai ' + unit.name + ' menahan ' + absorbed + ' dmg.', 'info');
  }
  if (left > 0) {
    unit.hp -= left;
    if (unit.hp <= 0) {
      unit.hp = 0;
      unit.alive = false;
      logMsg(unit.name + ' gugur!' + (sourceName ? ' (' + sourceName + ')' : ''), 'bad');
      if (game.selected === unit) selectUnit(null);
    }
  }
  return unit.alive;
}

// One attack. forcedRoll (0..99) exists only for the screenshot demo so a
// miss can be shown on demand; real play always rolls at random.
function attack(attacker, defender, forcedRoll) {
  if (attacker.acted || !defender.alive) return false;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (dist > attacker.range) return false;
  const chance = hitChance(attacker, defender, dist);
  const roll = forcedRoll !== undefined ? forcedRoll : Math.random() * 100;
  const dmg = damageOf(attacker);
  attacker.acted = true;
  if (attacker.jitu) attacker.jitu = false;
  if (roll < chance) {
    const wasAlive = applyDamage(defender, dmg, attacker.name);
    logMsg(
      attacker.name + ' menyerang ' + defender.name + ': ' + dmg + ' dmg (' + chance + '% kena).',
      attacker.side === 'player' ? 'good' : 'bad',
    );
    sfx.hit();
    // Jaka the spear-guard answers every melee hit against him.
    if (wasAlive && defender.kind === 'tombak' && dist === 1 && attacker.side === 'enemy') {
      logMsg('Jaka membalas dengan tombak: 4 dmg!', 'good');
      applyDamage(attacker, 4, 'Serangan balasan Jaka');
    }
  } else {
    const reasons = missReasons(attacker, defender, dist);
    logMsg(
      'Meleset! ' + (attacker.kind === 'pemanah' ? 'Panah ' : 'Serangan ') + attacker.name +
      ' meleset — ' + defender.name + ' ' + (reasons.join(', ') || 'menghindar') + '.',
      'warn',
    );
    sfx.miss();
  }
  game.aim = null;
  checkEnd();
  renderUnitPanel();
  renderTurnOrder();
  game.draw();
  return true;
}

function doPush(attacker, enemy) {
  const dx = Math.sign(enemy.x - attacker.x);
  const dy = Math.sign(enemy.y - attacker.y);
  const nx = enemy.x + dx;
  const ny = enemy.y + dy;
  attacker.acted = true;
  game.targeting = null;
  if (!inBounds(nx, ny) || unitAt(nx, ny)) {
    applyDamage(enemy, 3, 'Dorongan Bara');
    logMsg('Dorongan! ' + enemy.name + ' terhantam tembok: 3 dmg.', 'good');
  } else if (terrainAt(nx, ny) === 'W') {
    applyDamage(enemy, 6, 'Dorongan Bara');
    logMsg('Dorongan! ' + enemy.name + ' terpeleset ke air: 6 dmg.', 'good');
  } else {
    enemy.x = nx;
    enemy.y = ny;
    logMsg('Dorongan! ' + enemy.name + ' terdorong ke ' + terrainInfo(nx, ny).name + '.', 'good');
  }
  sfx.hit();
  checkEnd();
  renderUnitPanel();
  game.draw();
}

function useAbility(unit) {
  if (!unit.ability || unit.acted || game.phase !== 'player') return;
  const id = unit.ability.id;
  if (id === 'dorong') {
    game.targeting = 'dorong';
    logMsg('Pilih musuh di sebelah Bara untuk didorong.', 'info');
    game.draw();
    return;
  }
  unit.acted = true;
  if (id === 'jitu') {
    unit.jitu = true;
    logMsg('Kirana membidik dengan tenang: serangan berikut +25% kena, +3 dmg.', 'good');
    sfx.select();
  } else if (id === 'berkah') {
    let healed = 0;
    for (const ally of aliveUnits(game.units, 'player')) {
      if (ally === unit) continue;
      if (manhattan(unit.x, unit.y, ally.x, ally.y) <= 2 && ally.hp < ally.maxHp) {
        ally.hp = Math.min(ally.maxHp, ally.hp + 4);
        ally.buff += 2;
        healed++;
      }
    }
    unit.buff += 2;
    logMsg('Berkah Padi! ' + healed + ' sekutu pulih 4 HP dan mendapat +2 dmg.', 'good');
    sfx.heal();
  } else if (id === 'perisai') {
    unit.shield += 6;
    logMsg('Jaka mengangkat perisai: +6 perisai sampai giliran berikut.', 'good');
    sfx.select();
  }
  renderUnitPanel();
  renderTurnOrder();
  game.draw();
}

function checkEnd() {
  if (game.phase === 'over') return;
  if (aliveUnits(game.units, 'enemy').length === 0) {
    game.winner = 'player';
    game.phase = 'over';
    logMsg('MENANG! Semua Tikus Rawa berhasil diusir dari teras.', 'good');
    sfx.win();
    showOverlay(true);
  } else if (aliveUnits(game.units, 'player').length === 0) {
    game.winner = 'enemy';
    game.phase = 'over';
    logMsg('KALAH! Semua penjaga teras gugur. Coba lagi.', 'bad');
    sfx.lose();
    showOverlay(false);
  }
  refreshTurnOrder();
  renderTurnOrder();
}

function showOverlay(won) {
  const ov = document.getElementById('overlay');
  ov.classList.remove('hidden');
  document.getElementById('overlayTitle').textContent = won ? 'MENANG!' : 'KALAH!';
  document.getElementById('overlayText').textContent = won
    ? 'Semua Tikus Rawa berhasil diusir. Teras sawah aman — sampai gerombolan berikutnya datang. Ronde ' + game.round + ' selesai.'
    : 'Semua penjaga teras gugur. Tikus Rawa menguasai sawah… untuk sekarang. Tekan Enter untuk mencoba lagi.';
  document.getElementById('overlayTitle').className = won ? 'win' : 'lose';
}

function hideOverlay() {
  document.getElementById('overlay').classList.add('hidden');
}

async function runEnemyPhase() {
  game.phase = 'enemy';
  game.selected = null;
  game.targeting = null;
  game.reachable = new Map();
  game.aim = null;
  renderUnitPanel();
  renderTurnOrder();
  updateHeader();
  game.draw();
  logMsg('Giliran musuh — Tikus Rawa menyerbu!', 'bad');
  for (const enemy of aliveUnits(game.units, 'enemy')) {
    if (game.phase === 'over') break;
    await sleep(450);
    const plan = planEnemyTurn(game, enemy);
    if (plan.moveTo) {
      enemy.x = plan.moveTo.x;
      enemy.y = plan.moveTo.y;
      enemy.moved = true;
      logMsg(enemy.name + ' bergerak mendekat.', 'info');
      sfx.move();
      game.draw();
      await sleep(250);
    }
    if (plan.target && plan.target.alive) {
      attack(enemy, plan.target);
      await sleep(300);
    }
    if (game.phase === 'over') break;
  }
  if (game.phase === 'over') return;
  game.round++;
  for (const u of game.units) {
    u.moved = false;
    u.acted = false;
    u.shield = 0;
  }
  game.phase = 'player';
  logMsg('Ronde ' + game.round + ' — Giliranmu. Pilih penjaga, gerakkan, serang!', 'info');
  refreshTurnOrder();
  const first = aliveUnits(game.units, 'player')[0];
  if (first) selectUnit(first);
  updateHeader();
  renderTurnOrder();
  game.draw();
}

game.newGame = function newGame() {
  game.units = [
    ...buildSquad(PLAYER_START, PLAYER_DEFS, 'player'),
    ...buildSquad(ENEMY_START, ENEMY_DEFS, 'enemy'),
  ];
  game.round = 1;
  game.phase = 'player';
  game.selected = null;
  game.hover = null;
  game.targeting = null;
  game.reachable = new Map();
  game.aim = null;
  game.log = [];
  game.winner = null;
  game.busy = false;
  game.cursor = { x: 5, y: 4 };
  hideOverlay();
  refreshTurnOrder();
  logMsg('Penjaga Teras — Ronde 1. Usir semua Tikus Rawa dari sawah!', 'info');
  logMsg('Pilih penjaga (klik / Tab), gerakkan ke petak biru, serang musuh dalam jangkauan merah.', 'info');
  const first = aliveUnits(game.units, 'player')[0];
  if (first) selectUnit(first);
  updateHeader();
  game.draw();
};

game.handleTileClick = function handleTileClick(x, y) {
  if (game.phase !== 'player' || game.busy) return;
  sfx.ensure();
  const clicked = unitAt(x, y);
  if (game.targeting === 'dorong') {
    const sel = game.selected;
    if (clicked && clicked.side === 'enemy' && sel && manhattan(sel.x, sel.y, clicked.x, clicked.y) === 1) {
      doPush(sel, clicked);
    } else {
      logMsg('Dorongan hanya bisa ke musuh yang berdiri di sebelah Bara.', 'warn');
    }
    game.targeting = null;
    game.draw();
    return;
  }
  if (clicked && clicked.side === 'player') {
    sfx.select();
    selectUnit(clicked);
    return;
  }
  const sel = game.selected;
  if (!sel || sel.side !== 'player') return;
  if (clicked && clicked.side === 'enemy') {
    if (sel.acted) {
      logMsg(sel.name + ' sudah menyerang ronde ini.', 'warn');
      return;
    }
    const dist = manhattan(sel.x, sel.y, clicked.x, clicked.y);
    if (dist > sel.range) {
      logMsg(clicked.name + ' di luar jangkauan ' + sel.name + ' (' + dist + ' petak, jangkauan ' + sel.range + ').', 'warn');
      return;
    }
    attack(sel, clicked);
    return;
  }
  // Move onto an empty tile inside the blue range.
  if (!clicked && !sel.moved && game.reachable.has(key(x, y))) {
    sel.x = x;
    sel.y = y;
    sel.moved = true;
    game.reachable = new Map();
    const t = terrainInfo(x, y);
    logMsg(sel.name + ' bergerak ke ' + t.name + (t.name === 'Sawah' ? ' (lambat, -1 gerak)' : t.name === 'Bukit' ? ' (+15% kena, +2 dmg)' : '') + '.', 'info');
    sfx.move();
    renderUnitPanel();
    game.draw();
    return;
  }
  if (!clicked && sel.moved) logMsg(sel.name + ' sudah bergerak ronde ini.', 'warn');
};

game.handleHover = function handleHover(x, y) {
  game.cursor = { x, y };
  if (x < 0) {
    game.hover = null;
    game.aim = null;
    renderPreview();
    game.draw();
    return;
  }
  game.hover = { x, y };
  const sel = game.selected;
  const hovered = unitAt(x, y);
  if (sel && sel.side === 'player' && !sel.acted && hovered && hovered.side === 'enemy') {
    const dist = manhattan(sel.x, sel.y, hovered.x, hovered.y);
    if (dist <= sel.range) {
      game.aim = { target: hovered, dmg: damageOf(sel), chance: hitChance(sel, hovered, dist) };
    } else {
      game.aim = null;
    }
  } else {
    game.aim = null;
  }
  renderPreview();
  game.draw();
};

game.cancelTargeting = function cancelTargeting() {
  game.targeting = null;
  game.draw();
};

game.cycleUnit = function cycleUnit() {
  const ready = aliveUnits(game.units, 'player').filter((u) => !u.moved || !u.acted);
  if (ready.length === 0) return;
  const idx = ready.indexOf(game.selected);
  selectUnit(ready[(idx + 1) % ready.length]);
  sfx.select();
};

game.endTurn = async function endTurn() {
  if (game.phase !== 'player' || game.busy) return;
  game.busy = true;
  updateButtons();
  await runEnemyPhase();
  game.busy = false;
  updateButtons();
};

game.draw = function draw() {
  drawBoard(ctx, game);
  updateHeader();
};

// ---- HUD ----
function updateHeader() {
  document.getElementById('roundLabel').textContent = 'Ronde ' + game.round;
  const phase = document.getElementById('phaseLabel');
  phase.textContent = game.phase === 'player' ? 'Giliranmu' : game.phase === 'enemy' ? 'Giliran Musuh' : game.winner === 'player' ? 'Menang!' : 'Kalah!';
  phase.className = game.phase === 'player' ? 'phase-you' : game.phase === 'enemy' ? 'phase-foe' : 'phase-over';
  document.getElementById('enemyCount').textContent = 'Musuh tersisa: ' + aliveUnits(game.units, 'enemy').length + ' / 6';
  document.getElementById('heroCount').textContent = 'Penjaga tersisa: ' + aliveUnits(game.units, 'player').length + ' / 4';
}

function renderTurnOrder() {
  const list = document.getElementById('turnOrder');
  list.innerHTML = '';
  for (const u of game.turnOrder) {
    const li = document.createElement('li');
    li.className = 'order-row' + (u === game.selected ? ' order-current' : '') + (u.side === 'enemy' ? ' order-foe' : '');
    const done = u.moved && u.acted;
    li.innerHTML =
      '<span class="dot" style="background:' + u.color + '"></span>' +
      '<span class="order-name">' + unitLabel(u) + '</span>' +
      '<span class="order-hp">' + u.hp + '/' + u.maxHp + ' HP</span>' +
      '<span class="order-state">' + (u === game.selected ? '▶ giliran' : done ? 'sudah jalan' : u.side === 'enemy' ? 'musuh' : 'siap') + '</span>';
    list.appendChild(li);
  }
}

function renderUnitPanel() {
  const panel = document.getElementById('unitPanel');
  const u = game.selected;
  if (!u) {
    panel.innerHTML = '<p class="muted">Klik seorang penjaga untuk melihat kemampuannya.</p>';
    return;
  }
  const terrain = terrainInfo(u.x, u.y);
  let html =
    '<h3><span class="dot" style="background:' + u.color + '"></span> ' + unitLabel(u) + '</h3>' +
    '<p class="stats">HP ' + u.hp + '/' + u.maxHp + ' · Gerak ' + u.move + ' · Jangkauan ' + u.range +
    ' · Dmg ' + u.dmg + ' · Kena ' + u.hit + '% · Berdiri di ' + terrain.name + '</p>' +
    '<p class="status-line">' + (u.moved ? '✓ sudah bergerak' : '○ belum bergerak') + ' · ' +
    (u.acted ? '✓ sudah beraksi' : '○ belum beraksi') + (u.buff ? ' · Buff + ' + u.buff + ' dmg' : '') +
    (u.shield ? ' · Perisai ' + u.shield : '') + (u.jitu ? ' · Tembakan Jitu siap' : '') + '</p>';
  if (u.ability && u.side === 'player') {
    html += '<button id="abilityBtn" ' + (u.acted || game.phase !== 'player' ? 'disabled' : '') + '>' +
      u.ability.name + ' — ' + u.ability.desc + '</button>';
  }
  panel.innerHTML = html;
  const btn = document.getElementById('abilityBtn');
  if (btn) btn.addEventListener('click', () => useAbility(u));
}

function renderPreview() {
  const panel = document.getElementById('previewPanel');
  const aim = game.aim;
  if (!aim) {
    panel.innerHTML = '<p class="muted">Arahkan kursor ke musuh dalam jangkauan merah untuk melihat pratinjau serangan.</p>';
    return;
  }
  const sel = game.selected;
  const t = aim.target;
  const dist = manhattan(sel.x, sel.y, t.x, t.y);
  const mods = [];
  if (terrainAt(sel.x, sel.y) === 'H') mods.push('Bukit +15% kena, +2 dmg');
  if (terrainAt(t.x, t.y) === 'S') mods.push('Sawah musuh -15% kena');
  if (sel.kind === 'pemanah' && dist >= 4) mods.push('Jarak terjauh -10%');
  if (sel.jitu) mods.push('Tembakan Jitu +25%, +3 dmg');
  panel.innerHTML =
    '<h3>Pratinjau Serangan</h3>' +
    '<p class="preview-line">' + sel.name + ' → ' + t.name + ': <b>' + aim.dmg + ' dmg</b> · <b>' + aim.chance + '% kena</b></p>' +
    (mods.length ? '<p class="mods">' + mods.join(' · ') + '</p>' : '<p class="mods">Tidak ada pengubah medan.</p>');
}

function renderLog() {
  const ol = document.getElementById('log');
  ol.innerHTML = '';
  for (const entry of game.log.slice(0, 9)) {
    const li = document.createElement('li');
    li.className = 'log-' + entry.kind;
    li.textContent = entry.text;
    ol.appendChild(li);
  }
}

function updateButtons() {
  document.getElementById('endTurn').disabled = game.phase !== 'player' || game.busy;
}

// ---- Demo presets: real game states for the screenshots ----
function applyDemo(n) {
  const byKind = (kind, side) => game.units.find((u) => u.kind === kind && u.side === side);
  const tikus = game.units.filter((u) => u.kind === 'tikus');
  if (n === 2) {
    game.round = 2;
    const bara = byKind('pendekar', 'player');
    const kirana = byKind('pemanah', 'player');
    const jaka = byKind('tombak', 'player');
    bara.x = 3; bara.y = 5; bara.moved = true;
    kirana.x = 7; kirana.y = 1; kirana.moved = true;
    jaka.x = 5; jaka.y = 6; jaka.moved = true;
    tikus[0].x = 2; tikus[0].y = 3;
    tikus[1].x = 6; tikus[1].y = 4; tikus[1].hp = 6;
    tikus[2].x = 8; tikus[2].y = 2;
    const boss = byKind('boss', 'enemy');
    boss.x = 5; boss.y = 2;
    game.log = [];
    logMsg('Ronde 2 — Giliranmu. Pilih penjaga, gerakkan, serang!', 'info');
    logMsg('Kirana naik ke Bukit (+15% kena, +2 dmg).', 'good');
    logMsg('Bara menyerang Tikus Rawa: 7 dmg!', 'good');
    logMsg('Tikus Rawa menyerang Jaka: 4 dmg.', 'bad');
    selectUnit(kirana);
    game.handleHover(6, 4);
    game.cursor = { x: 6, y: 4 };
  } else if (n === 3) {
    game.round = 3;
    const kirana = byKind('pemanah', 'player');
    const bara = byKind('pendekar', 'player');
    const dukun = byKind('dukun', 'player');
    kirana.x = 7; kirana.y = 2; kirana.moved = true;
    bara.x = 5; bara.y = 5; bara.moved = true;
    dukun.x = 6; dukun.y = 5; dukun.moved = true; dukun.hp = 14;
    tikus[0].x = 8; tikus[0].y = 4; // in the sawah
    tikus[1].x = 6; tikus[1].y = 3; tikus[1].hp = 5;
    tikus[2].x = 9; tikus[2].y = 3;
    const boss = byKind('boss', 'enemy');
    boss.x = 5; boss.y = 2; boss.hp = 19;
    game.log = [];
    logMsg('Ronde 3 — Giliranmu.', 'info');
    selectUnit(kirana);
    attack(kirana, tikus[0], 90); // forced miss, for the feedback shot
    // After the forced miss, aim at the wounded rat to show the preview.
    kirana.acted = false;
    game.handleHover(6, 3);
    game.cursor = { x: 6, y: 3 };
    renderUnitPanel();
  } else if (n === 4) {
    game.round = 4;
    const bara = byKind('pendekar', 'player');
    const kirana = byKind('pemanah', 'player');
    bara.x = 4; bara.y = 2;
    kirana.x = 7; kirana.y = 1;
    for (const e of aliveUnits(game.units, 'enemy')) {
      e.hp = 0;
      e.alive = false;
    }
    game.log = [];
    logMsg('Kirana menyerang Raja Tikus: 7 dmg (95% kena).', 'good');
    logMsg('Raja Tikus gugur! (Kirana)', 'bad');
    checkEnd();
    logMsg('Teras sawah aman — sampai gerombolan berikutnya datang.', 'good');
    selectUnit(bara);
  }
  refreshTurnOrder();
  renderTurnOrder();
  updateHeader();
  game.draw();
}

// ---- Self-test (?selftest=1): play a scripted game headlessly ----
async function runSelfTest() {
  const out = [];
  const fail = (msg) => { out.push('FAIL: ' + msg); };
  try {
    game.fast = true;
    const bara = game.units.find((u) => u.kind === 'pendekar');
    const kirana = game.units.find((u) => u.kind === 'pemanah');
    const tikus = game.units.find((u) => u.kind === 'tikus');
    selectUnit(bara);
    const reach = reachableFrom(game, bara);
    if (reach.size === 0) fail('pendekar has no reachable tiles');
    const dest = [...reach.values()][0];
    game.handleTileClick(dest.x, dest.y);
    if (!bara.moved || bara.x !== dest.x) fail('pendekar did not move');
    // Walk Kirana next to a rat and shoot it with a forced hit.
    kirana.x = tikus.x + 1;
    kirana.y = tikus.y;
    selectUnit(kirana);
    const hpBefore = tikus.hp;
    attack(kirana, tikus, 0);
    if (tikus.hp >= hpBefore) fail('attack did no damage');
    if (!kirana.acted) fail('attacker not marked acted');
    // End the turn: the enemy phase must run and a new round must start.
    await game.endTurn();
    if (game.round !== 2) fail('round did not advance, round=' + game.round);
    if (game.phase !== 'player') fail('phase is ' + game.phase + ' after enemy phase');
    // Win path: wipe the enemy and check the overlay.
    for (const e of aliveUnits(game.units, 'enemy')) { e.hp = 0; e.alive = false; }
    checkEnd();
    if (game.winner !== 'player') fail('win not detected');
    if (document.getElementById('overlay').classList.contains('hidden')) fail('win overlay hidden');
    // Lose path: wipe the heroes, restart, check the overlay.
    game.newGame();
    for (const h of aliveUnits(game.units, 'player')) { h.hp = 0; h.alive = false; }
    checkEnd();
    if (game.winner !== 'enemy') fail('loss not detected');
    game.newGame();
    if (game.phase !== 'player' || game.round !== 1) fail('restart failed');
    out.push(out.some((l) => l.startsWith('FAIL')) ? 'SELFTEST DONE WITH FAILURES' : 'SELFTEST OK');
  } catch (e) {
    out.push('FAIL: exception ' + e.message);
  }
  document.getElementById('selftest').textContent = out.join(' | ');
}

// ---- Boot ----
window.addEventListener('error', (ev) => {
  const el = document.getElementById('errlog');
  el.textContent += 'JS ERROR: ' + ev.message + ' @ ' + (ev.filename || '') + ':' + (ev.lineno || '') + ' | ';
});

document.getElementById('endTurn').addEventListener('click', () => game.endTurn());
document.getElementById('restart').addEventListener('click', () => game.newGame());
document.getElementById('sound').addEventListener('click', (ev) => {
  sfx.enabled = !sfx.enabled;
  ev.target.textContent = 'Suara: ' + (sfx.enabled ? 'Nyala' : 'Mati');
});

attachInput(canvas, game);
game.newGame();
const demo = parseInt(params.get('demo') || '0', 10);
if (demo >= 2 && demo <= 4) applyDemo(demo);
if (params.get('selftest') === '1') runSelfTest();
