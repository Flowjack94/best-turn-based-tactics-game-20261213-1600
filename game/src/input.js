// input.js — mouse and keyboard for the board.
// Click: select a hero, walk to a blue tile, strike a red-ringed enemy.
// Arrows move the cursor, Enter confirms, Space ends the turn, Esc cancels.
import { TILE, COLS, ROWS } from './config.js';
import { inBounds } from './world.js';

export function attachInput(canvas, game) {
  canvas.addEventListener('click', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((ev.clientX - rect.left) / (rect.width / COLS));
    const y = Math.floor((ev.clientY - rect.top) / (rect.height / ROWS));
    if (inBounds(x, y)) game.handleTileClick(x, y);
  });

  canvas.addEventListener('mousemove', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((ev.clientX - rect.left) / (rect.width / COLS));
    const y = Math.floor((ev.clientY - rect.top) / (rect.height / ROWS));
    if (inBounds(x, y)) game.handleHover(x, y);
  });

  canvas.addEventListener('mouseleave', () => {
    game.handleHover(-1, -1);
  });

  window.addEventListener('keydown', (ev) => {
    if (game.phase === 'over') {
      if (ev.key === 'Enter') game.newGame();
      return;
    }
    const cur = game.cursor;
    if (ev.key === 'ArrowLeft') { cur.x = Math.max(0, cur.x - 1); game.handleHover(cur.x, cur.y); }
    else if (ev.key === 'ArrowRight') { cur.x = Math.min(COLS - 1, cur.x + 1); game.handleHover(cur.x, cur.y); }
    else if (ev.key === 'ArrowUp') { cur.y = Math.max(0, cur.y - 1); game.handleHover(cur.x, cur.y); }
    else if (ev.key === 'ArrowDown') { cur.y = Math.min(ROWS - 1, cur.y + 1); game.handleHover(cur.x, cur.y); }
    else if (ev.key === 'Enter') { game.handleTileClick(cur.x, cur.y); }
    else if (ev.key === ' ') { ev.preventDefault(); game.endTurn(); }
    else if (ev.key === 'Escape') { game.cancelTargeting(); }
    else if (ev.key === 'Tab') {
      ev.preventDefault();
      game.cycleUnit();
    }
    game.draw();
  });
}
