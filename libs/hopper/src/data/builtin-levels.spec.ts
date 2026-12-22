import { BUILTIN_LEVELS } from './builtin-levels';
import { HANG_DROP, initialState, overlaps, step } from './game';
import { customLevel, GROUND, PORTAL_H, PORTAL_W } from './level';
import type { Box, GameState, LevelDef } from './types';

const idle = { left: false, right: false, jump: false, attack: false, grab: false };

const jumpLands = (sim: GameState, fromY: number, x: number, hold: number, dir: number, to: Box) => {
  const p = sim.player;
  Object.assign(p, { x, y: fromY - p.h, vx: 0, vy: 0, ground: true, run: 1, hang: 0, climb: undefined });
  sim.status = 'play';
  for (let f = 0; f < 120; f++) {
    step(sim, { ...idle, right: dir > 0 && f < hold, left: dir < 0 && f < hold, jump: f === 0 });
    if (p.hang && p.y === to.y + HANG_DROP) return true;
    if (p.ground && p.y + p.h === to.y) return p.x + p.w > to.x && p.x < to.x + to.w;
  }
  return false;
};

const reach = (s: GameState, from: Box, to: Box) => {
  for (const x of [from.x + from.w - 24, from.x + from.w / 2, from.x])
    for (let hold = 0; hold < 60; hold++)
      for (const dir of [1, -1]) {
        const t = structuredClone(s);
        if (jumpLands(t, from.y, x, hold, dir, to)) {
          if (t.player.hang)
            for (let f = 0; f < 40 && !t.player.ground; f++)
              step(t, { ...idle, jump: f % 2 === 0, right: dir > 0, left: dir < 0 });
          Object.assign(s, t);
          return true;
        }
      }
  return false;
};
const floor = (x: number) => ({ x, y: GROUND, w: 24, h: 0 });

describe.each(BUILTIN_LEVELS)('built-in level $name', def => {
  it('each platform can be reached by a real jump from the one before (or the ground)', () => {
    const sim = initialState(0, customLevel(def));
    sim.enemies = [];
    const ps = sim.platforms;
    const viaHole = (b: Box) => (sim.holes ?? []).some(({ to }) => to.y === b.y && to.x >= b.x && to.x <= b.x + b.w);
    for (let i = 1; i < ps.length; i++) {
      if (ps[i].h > 200 || viaHole(ps[i])) continue;
      const froms = [ps[i - 1], floor(ps[i].x - 80), floor(ps[i].x + ps[i].w + 56), sim.shelf];
      const ok = froms.some(from => reach(structuredClone(sim), from, ps[i]));
      expect({ platform: i, ok }).toEqual({ platform: i, ok: true });
    }
  }, 30000);

  it('slimes start on a platform or the ground, and nothing overlaps the puzzle', () => {
    const s = initialState(0, customLevel(def));
    for (let f = 0; f < 30; f++) step(s, idle);
    const tops = s.platforms.map(p => p.y);
    for (const e of s.enemies) expect(tops).toContain(e.y + e.h);
    const portal = { x: s.portalX, y: s.portalY - PORTAL_H, w: PORTAL_W, h: PORTAL_H };
    const pieces = [s.shelf, { ...s.gate, y: s.gate.y + 1 }, ...s.plates, ...s.cubes, portal, s.key];
    for (const p of s.platforms.slice(1)) for (const b of pieces) expect(overlaps(p, b)).toBe(false);
  });

  it('every plate rests on top of a platform or the shelf, so a cube set on it presses it', () => {
    const s = initialState(0, customLevel(def));
    const tops = [...s.platforms, s.shelf].map(p => p.y);
    for (const pl of s.plates) expect(tops).toContain(pl.y + pl.h);
  });

  it('the puzzle opens the gate, and the key gem and portal then win', () => {
    const s = initialState(0, customLevel(def));
    s.enemies = [];
    s.cubes.forEach((c, i) => Object.assign(c, { x: s.plates[i].x + 4, y: s.plates[i].y - c.h }));
    Object.assign(s.player, { x: s.gate.x - 60, y: GROUND - s.player.h, ground: true });
    for (let f = 0; f < 30; f++) step(s, idle);
    expect(s.open).toBe(true);
    for (let f = 0; f < 300 && s.status === 'play'; f++) step(s, { ...idle, right: true });
    expect(s.status).toBe('win');
  });
});

const start = (def: LevelDef) => {
  const s = initialState(0, customLevel(def));
  s.enemies = [];
  return s;
};
const hold = (s: GameState, i: number) => {
  s.cubes.forEach((c, j) => (c.held = i === j));
  return s;
};
const dropAt = (s: GameState, on: Box, x: number) => {
  Object.assign(s.player, {
    x,
    y: on.y - s.player.h,
    vx: 0,
    vy: 0,
    ground: true,
    facing: 1,
    hang: 0,
    climb: undefined,
  });
  for (let f = 0; f < 30; f++) step(s, { ...idle, grab: f === 1 });
};
const plateOf = (s: GameState, i: number) => s.cubes.some(c => !c.held && overlaps(c, s.plates[i]));

describe('Sky Tower puzzle', () => {
  const def = BUILTIN_LEVELS[1];
  const stone = () => start(def).platforms.find(p => p.x === 2290 && p.y === 734) as Box;

  it('has no shortcut: the shelf needs a cube to step on, and the high cube is reached only from the shelf', () => {
    const s = start(def);
    for (const x of [2140, 2180, 2210, 2330, 2370]) expect(reach(start(def), floor(x), s.shelf)).toBe(false);
    for (const from of [floor(2260), floor(2370), ...s.platforms.slice(1).filter(p => p.x !== 2290)])
      expect(reach(start(def), from, stone())).toBe(false);
  }, 60000);

  it('is solved by stepping on one cube, pushing the high one onto the shelf plate, then plating the step', () => {
    const s = hold(start(def), 0);
    dropAt(s, floor(0), s.shelf.x - 66);
    const step0 = s.cubes[0];
    expect(step0.x + step0.w).toBeLessThanOrEqual(s.shelf.x);
    expect(reach(s, step0, s.shelf)).toBe(true);
    expect(reach(s, s.shelf, stone())).toBe(true);
    for (let f = 0; f < 120 && !plateOf(s, 1); f++) step(s, { ...idle, left: f < 40, right: f >= 40 && f < 60 });
    expect(plateOf(s, 1)).toBe(true);
    hold(s, 0);
    dropAt(s, floor(0), s.plates[0].x - 26);
    for (let f = 0; f < 30; f++) step(s, idle);
    expect(s.open).toBe(true);
  }, 60000);
});

describe('Slime Gauntlet puzzle', () => {
  const def = BUILTIN_LEVELS[2];
  const pillar = () => start(def).platforms.find(p => p.x === 2880) as Box;

  it('has no shortcut: the shelf needs a cube to step on', () => {
    const s = start(def);
    for (const from of [floor(2580), floor(2620), floor(2740), ...s.platforms.slice(1)])
      expect(reach(start(def), from, s.shelf)).toBe(false);
  }, 60000);

  it('is solved by carrying the far cube over the gaps onto the shelf and the step cube up the pillar', () => {
    const s = hold(start(def), 0);
    const ps = s.platforms;
    const path = [
      ps.find(p => p.x === 1600) as Box,
      ...[1800, 1960, 2130, 2280].map(x => ps.find(p => p.x === x) as Box),
      floor(2400),
    ];
    Object.assign(s.player, { x: 1640, y: 720 - s.player.h, ground: true });
    for (let i = 1; i < path.length; i++) expect({ i, ok: reach(s, path[i - 1], path[i]) }).toEqual({ i, ok: true });
    expect(s.cubes[0].held).toBe(true);
    s.cubes[1].x = s.shelf.x - 40;
    expect(reach(s, s.cubes[1], s.shelf)).toBe(true);
    dropAt(s, s.shelf, s.plates[1].x - 26);
    expect(plateOf(s, 1)).toBe(true);
    hold(s, 1);
    Object.assign(s.player, { x: 2820, y: GROUND - s.player.h, ground: true });
    expect(reach(s, floor(2820), pillar())).toBe(true);
    dropAt(s, pillar(), pillar().x);
    for (let f = 0; f < 30; f++) step(s, idle);
    expect(s.open).toBe(true);
  }, 60000);
});

describe('Wormholes puzzle', () => {
  const def = BUILTIN_LEVELS[3];
  const walls = () => start(def).platforms.filter(p => p.h > 200);
  const at = (x: number) => start(def).platforms.find(p => p.x === x) as Box;
  const into = (s: GameState, hole: number) => {
    const { from } = s.holes?.[hole] ?? { from: floor(0) };
    Object.assign(s.player, { x: from.x + 12, y: from.y - s.player.h, vx: 0, vy: 0, ground: true });
    for (let f = 0; f < 60; f++) step(s, idle);
  };

  it('has no shortcut: nothing in the level reaches the top of a wall', () => {
    for (const w of walls())
      for (const from of [floor(w.x - 80), floor(w.x + w.w + 56), ...start(def).platforms.filter(p => p.h <= 200)])
        expect(reach(start(def), from, w)).toBe(false);
  }, 60000);

  it('is solved by carrying each cube through the holes to the far side and back for the next', () => {
    const s = start(def);
    const past = (x: number) => expect(s.player.x).toBeGreaterThan(x);
    hold(s, 0);
    into(s, 0);
    past(760);
    expect(s.player.y + s.player.h).toBe(640);
    const stairs = [floor(1000 - 80), at(1000), at(1150), at(1300), at(1460)];
    Object.assign(s.player, { x: stairs[0].x, y: GROUND - s.player.h, ground: true });
    for (let i = 1; i < stairs.length; i++)
      expect({ i, ok: reach(s, stairs[i - 1], stairs[i]) }).toEqual({ i, ok: true });
    into(s, 2);
    past(1700);
    expect(s.cubes[0].held).toBe(true);
    dropAt(s, floor(0), s.plates[0].x - 26);
    expect(plateOf(s, 0)).toBe(true);
    into(s, 3);
    expect(s.player.x).toBeLessThan(1700);
    into(s, 1);
    expect(s.player.x).toBeLessThan(760);
    hold(s, 1);
    into(s, 0);
    Object.assign(s.player, { x: stairs[0].x, y: GROUND - s.player.h, ground: true });
    for (let i = 1; i < stairs.length; i++) expect(reach(s, stairs[i - 1], stairs[i])).toBe(true);
    into(s, 2);
    expect(s.cubes[1].held).toBe(true);
    expect(reach(s, floor(s.shelf.x - 40), s.shelf)).toBe(true);
    dropAt(s, s.shelf, s.plates[1].x - 26);
    expect(plateOf(s, 1)).toBe(true);
    for (let f = 0; f < 30; f++) step(s, idle);
    expect(s.open).toBe(true);
  }, 60000);
});
