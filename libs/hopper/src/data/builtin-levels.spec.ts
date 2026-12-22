import { BUILTIN_LEVELS } from './builtin-levels';
import { HANG_DROP, initialState, overlaps, step } from './game';
import { customLevel, GROUND, PORTAL_H, PORTAL_W } from './level';
import type { Box, GameState, LevelDef } from './types';

const idle = { left: false, right: false, jump: false, attack: false, grab: false };

const jumpLands = (state: GameState, fromY: number, x: number, hold: number, dir: number, to: Box) => {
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

const reach = (state: GameState, from: Box, to: Box) => {
  for (const x of [from.x + from.w - 24, from.x + from.w / 2, from.x])
    for (let hold = 0; hold < 60; hold++)
      for (const dir of [1, -1]) {
        const copy = structuredClone(state);
        if (jumpLands(copy, from.y, x, hold, dir, to)) {
          if (copy.player.hang)
            for (let frame = 0; frame < 40 && !copy.player.ground; frame++)
              step(copy, { ...idle, jump: frame % 2 === 0, right: dir > 0, left: dir < 0 });
          Object.assign(state, copy);
          return true;
        }
      }
  return false;
};
const floor = (x: number) => ({ x, y: GROUND, w: 24, h: 0 });

describe.each(BUILTIN_LEVELS)('built-in level $name', def => {
  it('each platform can be reached by a real jump from the one before (or the ground)', () => {
    const state = initialState(0, customLevel(def));
    state.enemies = [];
    const platforms = state.platforms;
    const viaHole = (other: Box) =>
      (state.holes ?? []).some(({ to }) => to.y === other.y && to.x >= other.x && to.x <= other.x + other.w);
    for (let i = 1; i < platforms.length; i++) {
      if (platforms[i].h > 200 || viaHole(platforms[i])) continue;
      const froms = [
        platforms[i - 1],
        floor(platforms[i].x - 80),
        floor(platforms[i].x + platforms[i].w + 56),
        state.shelf,
      ];
      const ok = froms.some(from => reach(structuredClone(state), from, platforms[i]));
      expect({ platform: i, ok }).toEqual({ platform: i, ok: true });
    }
  }, 30000);

  it('slimes start on a platform or the ground, and nothing overlaps the puzzle', () => {
    const state = initialState(0, customLevel(def));
    for (let frame = 0; frame < 30; frame++) step(state, idle);
    const tops = state.platforms.map(platform => platform.y);
    for (const enemy of state.enemies) expect(tops).toContain(enemy.y + enemy.h);
    const portal = { x: state.portalX, y: state.portalY - PORTAL_H, w: PORTAL_W, h: PORTAL_H };
    const pieces = [
      state.shelf,
      { ...state.gate, y: state.gate.y + 1 },
      ...state.plates,
      ...state.cubes,
      portal,
      state.key,
    ];
    for (const extra of state.platforms.slice(1))
      for (const other of pieces) expect(overlaps(extra, other)).toBe(false);
  });

  it('every plate rests on top of a platform or the shelf, so a cube set on it presses it', () => {
    const state = initialState(0, customLevel(def));
    const tops = [...state.platforms, state.shelf].map(platform => platform.y);
    for (const plate of state.plates) expect(tops).toContain(plate.y + plate.h);
  });

  it('the puzzle opens the gate, and the key gem and portal then win', () => {
    const state = initialState(0, customLevel(def));
    state.enemies = [];
    state.cubes.forEach((cube, i) => Object.assign(cube, { x: state.plates[i].x + 4, y: state.plates[i].y - cube.h }));
    Object.assign(state.player, { x: state.gate.x - 60, y: GROUND - state.player.h, ground: true });
    for (let frame = 0; frame < 30; frame++) step(state, idle);
    expect(state.open).toBe(true);
    for (let tick = 0; tick < 300 && state.status === 'play'; tick++) step(state, { ...idle, right: true });
    expect(state.status).toBe('win');
  });
});

const start = (def: LevelDef) => {
  const state = initialState(0, customLevel(def));
  state.enemies = [];
  return state;
};
const hold = (state: GameState, i: number) => {
  state.cubes.forEach((cube, j) => (cube.held = i === j));
  return state;
};
const dropAt = (state: GameState, support: Box, x: number) => {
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
const plateOf = (state: GameState, i: number) =>
  state.cubes.some(cube => !cube.held && overlaps(cube, state.plates[i]));

describe('Sky Tower puzzle', () => {
  const def = BUILTIN_LEVELS[1];
  const stone = () => start(def).platforms.find(platform => platform.x === 2290 && platform.y === 734) as Box;

  it('has no shortcut: the shelf needs a cube to step on, and the high cube is reached only from the shelf', () => {
    const state = start(def);
    for (const x of [2140, 2180, 2210, 2330, 2370]) expect(reach(start(def), floor(x), state.shelf)).toBe(false);
    for (const from of [floor(2260), floor(2370), ...state.platforms.slice(1).filter(platform => platform.x !== 2290)])
      expect(reach(start(def), from, stone())).toBe(false);
  }, 60000);

  it('is solved by stepping on one cube, pushing the high one onto the shelf plate, then plating the step', () => {
    const state = hold(start(def), 0);
    dropAt(state, floor(0), state.shelf.x - 66);
    const step0 = state.cubes[0];
    expect(step0.x + step0.w).toBeLessThanOrEqual(state.shelf.x);
    expect(reach(state, step0, state.shelf)).toBe(true);
    expect(reach(state, state.shelf, stone())).toBe(true);
    for (let frame = 0; frame < 120 && !plateOf(state, 1); frame++)
      step(state, { ...idle, left: frame < 40, right: frame >= 40 && frame < 60 });
    expect(plateOf(state, 1)).toBe(true);
    hold(state, 0);
    dropAt(state, floor(0), state.plates[0].x - 26);
    for (let tick = 0; tick < 30; tick++) step(state, idle);
    expect(state.open).toBe(true);
  }, 60000);
});

describe('Slime Gauntlet puzzle', () => {
  const def = BUILTIN_LEVELS[2];
  const pillar = () => start(def).platforms.find(platform => platform.x === 2880) as Box;

  it('has no shortcut: the shelf needs a cube to step on', () => {
    const state = start(def);
    for (const from of [floor(2580), floor(2620), floor(2740), ...state.platforms.slice(1)])
      expect(reach(start(def), from, state.shelf)).toBe(false);
  }, 60000);

  it('is solved by carrying the far cube over the gaps onto the shelf and the step cube up the pillar', () => {
    const state = hold(start(def), 0);
    const platforms = state.platforms;
    const path = [
      platforms.find(platform => platform.x === 1600) as Box,
      ...[1800, 1960, 2130, 2280].map(x => platforms.find(platform => platform.x === x) as Box),
      floor(2400),
    ];
    Object.assign(state.player, { x: 1640, y: 720 - state.player.h, ground: true });
    for (let i = 1; i < path.length; i++)
      expect({ i, ok: reach(state, path[i - 1], path[i]) }).toEqual({ i, ok: true });
    expect(state.cubes[0].held).toBe(true);
    state.cubes[1].x = state.shelf.x - 40;
    expect(reach(state, state.cubes[1], state.shelf)).toBe(true);
    dropAt(state, state.shelf, state.plates[1].x - 26);
    expect(plateOf(state, 1)).toBe(true);
    hold(state, 1);
    Object.assign(state.player, { x: 2820, y: GROUND - state.player.h, ground: true });
    expect(reach(state, floor(2820), pillar())).toBe(true);
    dropAt(state, pillar(), pillar().x);
    for (let frame = 0; frame < 30; frame++) step(state, idle);
    expect(state.open).toBe(true);
  }, 60000);
});

describe('Wormholes puzzle', () => {
  const def = BUILTIN_LEVELS[3];
  const walls = () => start(def).platforms.filter(platform => platform.h > 200);
  const platformAt = (x: number) => start(def).platforms.find(platform => platform.x === x) as Box;
  const into = (state: GameState, hole: number) => {
    const { from } = state.holes?.[hole] ?? { from: floor(0) };
    Object.assign(state.player, { x: from.x + 12, y: from.y - state.player.h, vx: 0, vy: 0, ground: true });
    for (let frame = 0; frame < 60; frame++) step(state, idle);
  };

  it('has no shortcut: nothing in the level reaches the top of a wall', () => {
    for (const platform of walls())
      for (const from of [
        floor(platform.x - 80),
        floor(platform.x + platform.w + 56),
        ...start(def).platforms.filter(platform => platform.h <= 200),
      ])
        expect(reach(start(def), from, platform)).toBe(false);
  }, 60000);

  it('is solved by carrying each cube through the holes to the far side and back for the next', () => {
    const state = start(def);
    const past = (x: number) => expect(state.player.x).toBeGreaterThan(x);
    hold(state, 0);
    into(state, 0);
    past(760);
    expect(state.player.y + state.player.h).toBe(640);
    const stairs = [floor(1000 - 80), platformAt(1000), platformAt(1150), platformAt(1300), platformAt(1460)];
    Object.assign(state.player, { x: stairs[0].x, y: GROUND - state.player.h, ground: true });
    for (let i = 1; i < stairs.length; i++)
      expect({ i, ok: reach(state, stairs[i - 1], stairs[i]) }).toEqual({ i, ok: true });
    into(state, 2);
    past(1700);
    expect(state.cubes[0].held).toBe(true);
    dropAt(state, floor(0), state.plates[0].x - 26);
    expect(plateOf(state, 0)).toBe(true);
    into(state, 3);
    expect(state.player.x).toBeLessThan(1700);
    into(state, 1);
    expect(state.player.x).toBeLessThan(760);
    hold(state, 1);
    into(state, 0);
    Object.assign(state.player, { x: stairs[0].x, y: GROUND - state.player.h, ground: true });
    for (let i = 1; i < stairs.length; i++) expect(reach(state, stairs[i - 1], stairs[i])).toBe(true);
    into(state, 2);
    expect(state.cubes[1].held).toBe(true);
    expect(reach(state, floor(state.shelf.x - 40), state.shelf)).toBe(true);
    dropAt(state, state.shelf, state.plates[1].x - 26);
    expect(plateOf(state, 1)).toBe(true);
    for (let frame = 0; frame < 30; frame++) step(state, idle);
    expect(state.open).toBe(true);
  }, 60000);
});
