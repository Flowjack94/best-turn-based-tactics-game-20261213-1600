// units.js — unit factory and small unit helpers.
import { PLAYER_DEFS, ENEMY_DEFS } from './config.js';

let nextId = 1;

export function createUnit(def, side, x, y) {
  return {
    id: nextId++,
    kind: def.kind,
    name: def.name,
    title: def.title || def.name,
    side,
    x,
    y,
    hp: def.hp,
    maxHp: def.hp,
    move: def.move,
    range: def.range,
    dmg: def.dmg,
    hit: def.hit,
    speed: def.speed,
    color: def.color,
    ability: def.ability || null,
    alive: true,
    moved: false,
    acted: false,
    buff: 0,
    shield: 0,
    jitu: false,
  };
}

export function buildSquad(startList, defs, side) {
  return startList.map((spot) => {
    const def = defs.find((d) => d.kind === spot.kind);
    return createUnit(def, side, spot.x, spot.y);
  });
}

export function aliveUnits(units, side) {
  return units.filter((u) => u.alive && (!side || u.side === side));
}

export function unitLabel(unit) {
  return unit.side === 'player' ? unit.name + ' · ' + unit.title : unit.name;
}
