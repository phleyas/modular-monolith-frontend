import fc from 'fast-check';
import { initialState, step } from './features/menu/features/game/game';
import { customLevel, HOLE_W } from './shared/data/level';
import { GROUND } from './shared/data/constants';
import { HANG_DROP, overlaps } from './shared/data/rules';
import type { Box, GameState, Input, LevelDef } from './shared/data/types';

export const idle: Input = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };

export const seed = fc.integer({ min: 0, max: 2 ** 32 - 1 });
export const input = fc.record({
  left: fc.boolean(),
  right: fc.boolean(),
  jump: fc.boolean(),
  attack: fc.boolean(),
  grab: fc.boolean(),
  wave: fc.boolean(),
});
export const inputs = fc.array(input, { maxLength: 300 });

export const jumpLands = (state: GameState, fromY: number, x: number, hold: number, dir: number, to: Box) => {
  const player = state.player;
  Object.assign(player, { x, y: fromY - player.h, vx: 0, vy: 0, ground: true, run: 1, hang: 0, climb: undefined });
  state.status = 'play';
  for (let frame = 0; frame < 120; frame++) {
    step(state, { ...idle, right: dir > 0 && frame < hold, left: dir < 0 && frame < hold, jump: frame === 0 });
    if (player.hang && player.y === to.y + HANG_DROP) return true;
    if (player.ground && player.y + player.h === to.y) return player.x + player.w > to.x && player.x < to.x + to.w;
  }
  return false;
};

const settle = (state: GameState, dir: number) => {
  if (!state.player.hang) return;
  for (let frame = 0; frame < 40 && !state.player.ground; frame++)
    step(state, { ...idle, jump: frame % 2 === 0, right: dir > 0, left: dir < 0 });
};

export const reach = (state: GameState, from: Box, to: Box) => {
  for (const x of [from.x + from.w - 24, from.x + from.w / 2, from.x])
    for (let hold = 0; hold < 60; hold++)
      for (const dir of [1, -1]) {
        const copy = structuredClone(state);
        if (jumpLands(copy, from.y, x, hold, dir, to)) {
          settle(copy, dir);
          Object.assign(state, copy);
          return true;
        }
      }
  return false;
};
export const floor = (x: number) => ({ x, y: GROUND, w: 24, h: 0 });

export const isWall = (platform: Box) => platform.h > 200;
export const surfacesOf = (state: GameState): Box[] => {
  const walls = state.platforms.filter(isWall);
  const grounds = state.platforms.filter(platform => platform.y === GROUND && platform.h === 30);
  const split = grounds.flatMap(piece =>
    walls
      .filter(wall => wall.x > piece.x && wall.x < piece.x + piece.w)
      .sort((first, second) => first.x - second.x)
      .reduce<Box[]>(
        (parts, wall) => {
          const last = parts[parts.length - 1];
          return [
            ...parts.slice(0, -1),
            { ...last, w: wall.x - last.x },
            { ...last, x: wall.x + wall.w, w: last.x + last.w - wall.x - wall.w },
          ];
        },
        [{ ...piece }]
      )
  );
  return [...split, ...state.platforms.filter(platform => !grounds.includes(platform)), state.shelf];
};
export const holds = (surface: Box, point: { x: number; y: number }) =>
  point.y === surface.y && point.x + HOLE_W / 2 >= surface.x && point.x + HOLE_W / 2 <= surface.x + surface.w;
export const standable = (state: GameState, point: { x: number; y: number }) =>
  ![...state.platforms, state.shelf].some(platform =>
    overlaps(platform, { x: point.x, y: point.y - state.player.h, w: HOLE_W, h: state.player.h })
  );
export const jumpable = (state: GameState, from: Box, to: Box) => {
  const gap = Math.max(to.x - (from.x + from.w), from.x - (to.x + to.w), 0);
  if (gap > 250 || from.y - to.y > 140) return false;
  const starts =
    from.w > 400
      ? [to.x - 80, to.x + to.w + 56]
          .map(x => Math.min(Math.max(x, from.x), from.x + from.w - 24))
          .map(x => ({ x, y: from.y, w: 24, h: 0 }))
      : [from];
  return starts.some(start => reach(structuredClone(state), start, to));
};

export const start = (def: LevelDef) => {
  const state = initialState(0, customLevel(def));
  state.enemies = [];
  return state;
};
export const hold = (state: GameState, i: number) => {
  state.cubes.forEach((cube, j) => (cube.held = i === j));
  return state;
};
export const dropAt = (state: GameState, support: Box, x: number) => {
  Object.assign(state.player, {
    x,
    y: support.y - state.player.h,
    vx: 0,
    vy: 0,
    ground: true,
    facing: 1,
    hang: 0,
    climb: undefined,
  });
  for (let frame = 0; frame < 30; frame++) step(state, { ...idle, grab: frame === 1 });
};
export const plateOf = (state: GameState, i: number) =>
  state.cubes.some(cube => !cube.held && overlaps(cube, state.plates[i]));

export const run = (levelSeed: number, inputList: Input[], check: (state: GameState, before: GameState) => void) => {
  const state = initialState(levelSeed);
  for (const i of inputList) {
    const before = structuredClone(state);
    step(state, i);
    check(state, before);
  }
};
