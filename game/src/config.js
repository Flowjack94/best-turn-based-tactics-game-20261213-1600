// config.js — constants, map and unit definitions for Penjaga Teras.
// A turn-based tactics game set in a Javanese rice-village terrace.
export const TILE = 64;
export const COLS = 12;
export const ROWS = 9;

// Map legend: '.' tanah (field) · 'S' sawah (paddy, slow, cover) ·
// 'W' air (water, impassable) · 'H' bukit (high ground, +damage/+hit).
export const MAP = [
  '............',
  '..SS...HH...',
  '.S...H....S.',
  '...WWW......',
  '..SWWW..SS..',
  '....W....H..',
  '.S...S...H..',
  '..SS....SS..',
  '............',
];

export const TERRAIN = {
  '.': { name: 'Tanah', cost: 1, cover: 0, dmgBonus: 0, hitBonus: 0 },
  S: { name: 'Sawah', cost: 2, cover: 15, dmgBonus: 0, hitBonus: 0 },
  W: { name: 'Air', cost: Infinity, cover: 0, dmgBonus: 0, hitBonus: 0 },
  H: { name: 'Bukit', cost: 1, cover: 2, dmgBonus: 2, hitBonus: 15 },
};

// Player squad: four heroes defending the terrace.
export const PLAYER_DEFS = [
  {
    kind: 'pendekar', name: 'Bara', title: 'Pendekar', hp: 24, move: 4,
    range: 1, dmg: 7, hit: 90, speed: 6, color: '#e2574c',
    ability: { id: 'dorong', name: 'Dorongan', desc: 'Dorong musuh 1 petak. Bila petak itu air, musuh terpeleset: +6 dmg.' },
  },
  {
    kind: 'pemanah', name: 'Kirana', title: 'Pemanah', hp: 16, move: 3,
    range: 4, dmg: 5, hit: 80, speed: 7, color: '#3f9e4d',
    ability: { id: 'jitu', name: 'Tembakan Jitu', desc: 'Serangan berikut +25% kena dan +3 dmg.' },
  },
  {
    kind: 'dukun', name: 'Mbah Sari', title: 'Dukun', hp: 18, move: 3,
    range: 2, dmg: 3, hit: 85, speed: 5, color: '#8e6cc8',
    ability: { id: 'berkah', name: 'Berkah Padi', desc: 'Pulihkan 4 HP semua sekutu di sekitar, dan beri +2 dmg.' },
  },
  {
    kind: 'tombak', name: 'Jaka', title: 'Penjaga Tombak', hp: 30, move: 3,
    range: 1, dmg: 5, hit: 85, speed: 4, color: '#3a7bd5',
    ability: { id: 'perisai', name: 'Perisai Teras', desc: 'Dapat +6 perisai sampai giliran berikutnya.' },
  },
];

// The enemy swarm: swamp rats led by their king.
export const ENEMY_DEFS = [
  { kind: 'tikus', name: 'Tikus Rawa', hp: 10, move: 3, range: 1, dmg: 4, hit: 75, speed: 3, color: '#8a8f98' },
  { kind: 'boss', name: 'Raja Tikus', title: 'Kepala Gerombolan', hp: 26, move: 3, range: 1, dmg: 7, hit: 80, speed: 5, color: '#5b4a8a' },
];

export const PLAYER_START = [
  { kind: 'pendekar', x: 3, y: 8 },
  { kind: 'pemanah', x: 5, y: 8 },
  { kind: 'dukun', x: 7, y: 8 },
  { kind: 'tombak', x: 9, y: 7 },
];

export const ENEMY_START = [
  { kind: 'tikus', x: 2, y: 1 },
  { kind: 'tikus', x: 4, y: 0 },
  { kind: 'tikus', x: 6, y: 1 },
  { kind: 'tikus', x: 8, y: 0 },
  { kind: 'tikus', x: 10, y: 1 },
  { kind: 'boss', x: 5, y: 0 },
];
