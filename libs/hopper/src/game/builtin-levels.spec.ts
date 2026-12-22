import { BUILTIN_LEVELS } from '../level/data/builtin-levels';
import { initialState, step } from './game';
import { HANG_DROP } from '../shared/data/rules';
import { overlaps } from '../shared/data/rules';
import { customLevel, HOLE_W, PORTAL_H, PORTAL_W } from '../level/data/level';
import { GROUND } from '../shared/data/constants';
import type { Box, GameState, LevelDef } from '../shared/data/types';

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

const isWall = (platform: Box) => platform.h > 200;
const surfacesOf = (state: GameState): Box[] => {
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
const holds = (surface: Box, point: { x: number; y: number }) =>
  point.y === surface.y && point.x + HOLE_W / 2 >= surface.x && point.x + HOLE_W / 2 <= surface.x + surface.w;
const standable = (state: GameState, point: { x: number; y: number }) =>
  ![...state.platforms, state.shelf].some(platform =>
    overlaps(platform, { x: point.x, y: point.y - state.player.h, w: HOLE_W, h: state.player.h })
  );
const jumpable = (state: GameState, from: Box, to: Box) => {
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

describe.each(BUILTIN_LEVELS)('built-in level $name', def => {
  it('no hole mouth is covered by a platform, so the player fits standing on it', () => {
    const state = initialState(0, customLevel(def));
    for (const [i, { from, to }] of (state.holes ?? []).entries())
      expect({ hole: i, open: [from, to].map(at => standable(state, at)) }).toEqual({ hole: i, open: [true, true] });
  });

  it('every hole can be reached by walking, jumping or other holes', () => {
    const state = initialState(0, customLevel(def));
    state.enemies = [];
    const surfaces = surfacesOf(state);
    const mouths = (state.holes ?? []).flatMap(({ from, to }) => [
      { at: from, out: to },
      { at: to, out: from },
    ]);
    const reached = new Set([surfaces.find(surface => holds(surface, { x: state.player.x, y: GROUND })) as Box]);
    const queue = [...reached];
    const visit = (surface: Box | undefined) => {
      if (!surface || reached.has(surface)) return;
      reached.add(surface);
      queue.push(surface);
    };
    while (queue.length) {
      const from = queue.shift() as Box;
      for (const { at, out } of mouths)
        if (holds(from, at) && standable(state, at)) visit(surfaces.find(surface => holds(surface, out)));
      for (const to of surfaces) if (!reached.has(to) && jumpable(state, from, to)) visit(to);
    }
    for (const [i, { from, to }] of (state.holes ?? []).entries()) {
      const ok = [from, to].some(at => standable(state, at) && [...reached].some(surface => holds(surface, at)));
      expect({ hole: i, ok }).toEqual({ hole: i, ok: true });
    }
  }, 60000);

  it('each platform can be reached by a real jump from the one before (or the ground, or a cube)', () => {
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
        { ...floor(platforms[i].x - 40), y: GROUND - 28 },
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

  it('the key gem floats just above a platform, so it can be picked up', () => {
    const { key, platforms } = initialState(0, customLevel(def));
    const gap = (platform: Box) => platform.y - key.y - key.h;
    expect(
      platforms.some(platform => gap(platform) >= 0 && gap(platform) <= 30 && overlaps(key, { ...platform, y: key.y }))
    ).toBe(true);
  });

  it('every plate rests on top of a platform or the shelf, so a cube set on it presses it', () => {
    const state = initialState(0, customLevel(def));
    const tops = [...state.platforms, state.shelf].map(platform => platform.y);
    for (const plate of state.plates) expect(tops).toContain(plate.y + plate.h);
  });

  it('the puzzle opens the gate, and with the key gem the portal then wins', () => {
    const state = initialState(0, customLevel(def));
    state.enemies = [];
    state.cubes.forEach((cube, i) => Object.assign(cube, { x: state.plates[i].x + 4, y: state.plates[i].y - cube.h }));
    Object.assign(state.player, { x: state.key.x, y: state.key.y, vy: 0 });
    step(state, idle);
    expect(state.key.got).toBe(true);
    Object.assign(state.player, { x: state.gate.x - 60, y: GROUND - state.player.h, vy: 0, ground: true });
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

describe('Which Way puzzle', () => {
  const def = BUILTIN_LEVELS[4];
  const room = (x: number) => (x < 1000 ? 'A' : x < 1900 ? 'B' : 'C');
  const walk = (state: GameState, dir: number, until: () => boolean) => {
    for (let frame = 0; frame < 900 && !until(); frame++) step(state, { ...idle, right: dir > 0, left: dir < 0 });
    expect(until()).toBe(true);
  };
  const standAt = (state: GameState, x: number) =>
    Object.assign(state.player, { x, y: GROUND - state.player.h, vx: 0, vy: 0, ground: true });

  it('has no shortcut: no jump reaches the top of either wall', () => {
    const noHoles = () => Object.assign(start(def), { holes: [] });
    for (const wall of start(def).platforms.filter(platform => platform.h > 200))
      for (const from of [floor(wall.x - 80), floor(wall.x + 56), ...start(def).platforms.filter(p => p.h <= 200)])
        expect(reach(noHoles(), from, wall)).toBe(false);
  }, 60000);

  it('sends you to a different room depending on which way you walk into the hole', () => {
    const right = start(def);
    standAt(right, 560);
    walk(right, 1, () => room(right.player.x) !== 'A');
    expect(room(right.player.x)).toBe('C');
    const left = start(def);
    standAt(left, 740);
    walk(left, -1, () => room(left.player.x) !== 'A');
    expect(room(left.player.x)).toBe('B');
  });

  it('needs a cube to reach the key ledge', () => {
    const ledge = start(def).platforms.find(platform => platform.x === 1440) as Box;
    for (const x of [1340, 1380, 1560, 1600]) expect(reach(start(def), floor(x), ledge)).toBe(false);
  }, 60000);

  it('is solved by pushing one cube through, using the other as a step to the key, then carrying it over', () => {
    const state = start(def);
    const ledge = state.platforms.find(platform => platform.x === 1440) as Box;
    walk(state, 1, () => room(state.player.x) === 'C' && state.player.ground);
    expect(room(state.cubes[0].x)).toBe('C');
    standAt(state, 900);
    walk(state, -1, () => room(state.player.x) === 'B' && state.player.ground);
    hold(state, 1);
    dropAt(state, floor(0), 1384);
    expect(state.cubes[1].x + state.cubes[1].w).toBeLessThanOrEqual(ledge.x);
    expect(reach(state, state.cubes[1], ledge)).toBe(true);
    for (let frame = 0; frame < 5; frame++) step(state, idle);
    expect(state.key.got).toBe(true);
    hold(state, 1);
    standAt(state, 1400);
    walk(state, -1, () => room(state.player.x) === 'A' && state.player.ground);
    standAt(state, 560);
    walk(state, 1, () => room(state.player.x) === 'C' && state.player.ground);
    expect(state.cubes[1].held).toBe(true);
    dropAt(state, floor(0), state.plates[0].x - 26);
    expect(plateOf(state, 0)).toBe(true);
    hold(state, 0);
    expect(reach(state, floor(state.shelf.x - 40), state.shelf)).toBe(true);
    dropAt(state, state.shelf, state.plates[1].x - 26);
    expect(plateOf(state, 1)).toBe(true);
    for (let frame = 0; frame < 30; frame++) step(state, idle);
    expect(state.open).toBe(true);
    for (let tick = 0; tick < 300 && state.status === 'play'; tick++) step(state, { ...idle, right: true });
    expect(state.status).toBe('win');
  }, 60000);
});
