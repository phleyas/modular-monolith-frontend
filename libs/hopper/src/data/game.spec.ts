import fc from 'fast-check';
import { HANG_DROP, initialState, overlaps, step, SWING } from './game';
import { generateLevel, GROUND, groundPieces, isFloor, LEVEL_H, LEVEL_W, PUZZLE_GAP, ZONE_W } from './level';
import type { Box, GameState, Input } from './types';

const idle: Input = { left: false, right: false, jump: false, attack: false, grab: false };

const seed = fc.integer({ min: 0, max: 2 ** 32 - 1 });
const input = fc.record({
  left: fc.boolean(),
  right: fc.boolean(),
  jump: fc.boolean(),
  attack: fc.boolean(),
  grab: fc.boolean(),
});
const inputs = fc.array(input, { maxLength: 300 });

const jumpLands = (sim: GameState, fromY: number, x: number, hold: number, to: Box) => {
  const p = sim.player;
  Object.assign(p, { x, y: fromY - p.h, vx: 0, vy: 0, ground: true, run: 1, hang: 0, climb: undefined });
  sim.status = 'play';
  for (let f = 0; f < 120; f++) {
    step(sim, { ...idle, right: f < hold, jump: f === 0 });
    if (p.hang && p.y === to.y + HANG_DROP) return true;
    if (p.ground && p.y + p.h === to.y) return p.x + p.w > to.x && p.x < to.x + to.w;
  }
  return false;
};

describe('level generation', () => {
  it('builds a level for every one of 20000 consecutive seeds', () => {
    for (let s = 0; s < 20000; s++) expect(generateLevel(s).platforms.length).toBeGreaterThan(4);
  }, 60000);

  it('is deterministic per seed', () => {
    fc.assert(
      fc.property(seed, s => {
        expect(generateLevel(s)).toEqual(generateLevel(s));
      })
    );
  });

  it('keeps everything inside the level, above the ground and in order', () => {
    fc.assert(
      fc.property(seed, s => {
        const { platforms, gems, slimes } = generateLevel(s);
        expect(platforms.length).toBeGreaterThan(4);
        expect(platforms[0]).toMatchObject({ x: 0, kind: 'ground' });
        for (const b of platforms.filter(p => p.kind === 'ground')) {
          expect(b.y).toBeGreaterThanOrEqual(GROUND - 110);
          expect(b.x + b.w).toBeLessThanOrEqual(LEVEL_W);
        }
        const rest = platforms.filter(p => p.kind !== 'ground');
        rest.forEach((p, i) => {
          expect(p.y).toBeGreaterThanOrEqual(80);
          expect(p.y).toBeLessThanOrEqual(GROUND - 90);
          expect(p.x + p.w).toBeLessThan(LEVEL_W);
          if (i > 0) expect(p.x).toBeGreaterThan(rest[i - 1].x + rest[i - 1].w);
        });
        for (const g of gems) expect(rest.some(p => g.x >= p.x && g.x <= p.x + p.w && g.y < p.y)).toBe(true);
        for (const sl of slimes) expect(sl.x).toBeLessThan(LEVEL_W);
      })
    );
  });

  it('uses the full height: some levels rise and some drop between neighbours, all inside the level', () => {
    let up = 0;
    let down = 0;
    fc.assert(
      fc.property(seed, s => {
        const ps = generateLevel(s).platforms.slice(1);
        ps.forEach((p, i) => {
          expect(p.y).toBeLessThan(LEVEL_H);
          if (i > 0) ps[i - 1].y > p.y ? up++ : ps[i - 1].y < p.y && down++;
        });
      })
    );
    expect(up).toBeGreaterThan(50);
    expect(down).toBeGreaterThan(50);
  });

  it('climbs well above the starting ground in every level', () => {
    fc.assert(
      fc.property(seed, s => {
        const top = Math.min(
          ...generateLevel(s)
            .platforms.slice(1)
            .map(p => p.y)
        );
        expect(GROUND - top).toBeGreaterThan(200);
      })
    );
  });

  it('places the puzzle randomly but always in front of the gate, with nothing overlapping', () => {
    const shelves = new Set<number>();
    const sides = new Set<string>();
    const raised = new Set<boolean>();
    const fetched = new Set<number>();
    fc.assert(
      fc.property(seed, s => {
        const state = initialState(s);
        const { shelf, plates, cubes, gate } = state;
        shelves.add(shelf.x);
        const inZone = cubes.filter(c => c.x >= gate.x - ZONE_W);
        for (const b of [shelf, ...plates, ...inZone]) {
          expect(b.x).toBeGreaterThanOrEqual(gate.x - ZONE_W);
          expect(b.x + b.w).toBeLessThanOrEqual(gate.x);
        }
        for (const c of cubes.filter(c => !inZone.includes(c)))
          expect(state.platforms.some(p => p.y === c.y + c.h && p.x <= c.x && c.x + c.w <= p.x + p.w)).toBe(true);
        const under = state.platforms.find(
          p => p.y === plates[0].y + plates[0].h && overlaps(p, { ...plates[0], y: p.y, h: 1 })
        );
        expect(under).toBeDefined();
        raised.add(under?.y !== GROUND);
        fetched.add(cubes.length - inZone.length);
        const floorPieces = state.platforms.filter(isFloor);
        for (let x = gate.x - ZONE_W; x < gate.x + 100; x += 8)
          expect(floorPieces.some(p => p.x <= x && x <= p.x + p.w)).toBe(true);
        expect(plates[1].x).toBeGreaterThanOrEqual(shelf.x);
        expect(plates[1].x + plates[1].w).toBeLessThanOrEqual(shelf.x + shelf.w);
        expect(plates[1].y + plates[1].h).toBe(shelf.y);
        expect(overlaps(cubes[0], cubes[1])).toBe(false);
        for (const c of cubes) expect(overlaps(c, plates[0])).toBe(false);
        const climbs = state.platforms.filter(p => p.kind !== 'ground');
        expect(climbs.every(p => p.x + p.w < gate.x - ZONE_W || p.x > gate.x + 100)).toBe(true);
        const floor = [...inZone, plates[0], { ...shelf, x: shelf.x - 58, w: shelf.w + 58 }].sort((a, b) => a.x - b.x);
        floor.slice(1).forEach((b, i) => expect(b.x - floor[i].x - floor[i].w).toBeGreaterThanOrEqual(PUZZLE_GAP));
        const fronts = [state.key.x < gate.x, state.portalX < gate.x];
        sides.add(fronts.join());
      })
    );
    expect(shelves.size).toBeGreaterThan(5);
    expect([...raised].sort()).toEqual([false, true]);
    expect([...fetched].sort()).toEqual([0, 1, 2]);
    expect([...sides].sort()).toEqual(['false,false', 'false,true', 'true,false']);
  });

  it('places holes randomly, each pair on one side of the gate, clear of the puzzle, key gem and portal', () => {
    const counts = new Set<number>();
    const spots = new Set<number>();
    const raisedMouth = new Set<boolean>();
    fc.assert(
      fc.property(seed, s => {
        const state = initialState(s);
        const holes = state.holes ?? [];
        counts.add(holes.length);
        const { gate, key } = state;
        const door = { x: state.portalX, y: 0, w: 60, h: GROUND + 1 };
        const puzzle = [state.shelf, ...state.plates, ...state.cubes].map(b => ({ ...b, y: 0, h: GROUND + 1 }));
        for (const { from, to } of holes) {
          spots.add(from.x);
          expect(from.x < gate.x).toBe(to.x < gate.x);
          expect(Math.abs(from.x - to.x)).toBeGreaterThanOrEqual(200);
          for (const m of [from, to]) {
            const mouth = { x: m.x, y: 0, w: 48, h: GROUND + 1 };
            raisedMouth.add(m.y !== GROUND);
            expect(state.platforms.some(p => p.y === m.y && p.x <= m.x && m.x + 48 <= p.x + p.w)).toBe(true);
            for (const b of [door, { ...key, y: 0, h: GROUND + 1 }, gate, ...puzzle])
              expect(overlaps(mouth, b)).toBe(false);
          }
        }
      })
    );
    expect([...counts].sort()).toEqual([0, 1, 2]);
    expect(spots.size).toBeGreaterThan(30);
    expect([...raisedMouth].sort()).toEqual([false, true]);
  });

  it('every puzzle is solvable with real moves and the level can then be won', () => {
    const goTo = (sim: GameState, x: number, y: number, done: () => boolean) => {
      stand(sim, x, y);
      for (let f = 0; f < 30 && !done(); f++) step(sim, idle);
      expect(done()).toBe(true);
    };
    const stand = (sim: GameState, x: number, on: number, facing = 1) =>
      Object.assign(sim.player, { x, y: on - sim.player.h, vx: 0, vy: 0, ground: true, facing, hang: 0 });
    const grab = (sim: GameState) => {
      step(sim, { ...idle, grab: true });
      for (let f = 0; f < 20; f++) step(sim, idle);
    };
    const carry = (sim: GameState, c: Box, x: number, on: number) => {
      stand(sim, c.x + 2, c.y + c.h);
      grab(sim);
      expect(c).toMatchObject({ held: true });
      stand(sim, x - 26, on);
      grab(sim);
      expect(c).toMatchObject({ held: false });
    };
    fc.assert(
      fc.property(seed, s => {
        const sim = initialState(s);
        sim.enemies = [];
        const { shelf, plates } = sim;
        const [upper, stepCube] = sim.cubes;
        carry(sim, stepCube, shelf.x - 32, GROUND);
        expect(stepCube.y + stepCube.h).toBe(GROUND);
        stand(sim, upper.x + 2, upper.y + upper.h);
        grab(sim);
        const onShelf = Array.from({ length: 60 }, (_, h) => h).some(h =>
          jumpLands(sim, stepCube.y, stepCube.x, h, shelf)
        );
        expect(onShelf).toBe(true);
        expect(upper.held).toBe(true);
        stand(sim, plates[1].x - 26, shelf.y);
        grab(sim);
        expect(overlaps(upper, plates[1])).toBe(true);
        const plateTop = plates[0].y + plates[0].h;
        if (plateTop !== GROUND) {
          stepCube.held = true;
          const block = sim.platforms.find(p => p.y === plateTop && p.x <= plates[0].x && plates[0].x <= p.x + p.w);
          if (!block) throw new Error('plate floats');
          const hops = Array.from({ length: 60 }, (_, h) => h);
          expect(hops.some(h => jumpLands(sim, GROUND, block.x - 80, h, block))).toBe(true);
          stepCube.held = false;
        }
        carry(sim, stepCube, plates[0].x, plateTop);
        for (let f = 0; f < 30; f++) step(sim, idle);
        expect(sim.open).toBe(true);
        goTo(sim, sim.key.x, sim.key.y + 40, () => sim.key.got);
        goTo(sim, sim.portalX + 20, sim.portalY, () => sim.status === 'win');
      }),
      { numRuns: 300 }
    );
  }, 60000);

  it('cuts deadly pits into the floor: walking in kills, a running jump clears them, even carrying a cube', () => {
    const counts = new Set<number>();
    fc.assert(
      fc.property(seed, fc.boolean(), (s, carrying) => {
        const sim = initialState(s);
        sim.enemies = [];
        sim.holes = [];
        sim.key.x = -100;
        const floor = sim.platforms.filter(isFloor);
        counts.add(Math.min(floor.length - 1, 3));
        const p = sim.player;
        for (let i = 1; i < floor.length; i++) {
          const edge = floor[i - 1].x + floor[i - 1].w;
          expect(floor[i].x - edge).toBeGreaterThanOrEqual(96);
          expect(floor[i].x - edge).toBeLessThanOrEqual(136);
          sim.status = 'play';
          Object.assign(p, { x: edge - 160, y: GROUND - p.h, vx: 0, vy: 0, ground: true, run: 0, hang: 0 });
          sim.cubes[0].held = carrying;
          for (let f = 0; f < 200 && p.x < floor[i].x + 20; f++)
            step(sim, { ...idle, right: true, jump: p.ground && p.x + p.w > edge - 8 });
          expect(sim.status).toBe('play');
          expect(p.x).toBeGreaterThanOrEqual(floor[i].x);

          Object.assign(p, { x: edge - 160, y: GROUND - p.h, vx: 0, vy: 0, ground: true, run: 0, hang: 0 });
          sim.cubes[0].held = false;
          for (let f = 0; f < 300 && sim.status === 'play'; f++) step(sim, { ...idle, right: true });
          expect(sim.status).toBe('dead');
        }
      })
    );
    expect([...counts].sort()).toEqual([0, 1, 2, 3]);
  });

  it('a slime turns back at the edge of a pit instead of walking in', () => {
    const sim = initialState(0);
    sim.platforms = groundPieces([{ x: 600, w: 100 }]);
    sim.holes = [];
    const e = sim.enemies[0];
    sim.enemies = [e];
    Object.assign(e, { x: 560, y: GROUND - e.h, dir: 1, vx: e.speed, mode: 'patrol', timer: 500 });
    Object.assign(sim.player, { x: 100, y: GROUND - sim.player.h, ground: true });
    for (let f = 0; f < 300; f++) step(sim, idle);
    expect(e.y + e.h).toBe(GROUND);
    expect(e.x + e.w / 2).toBeLessThanOrEqual(600);
  });

  it('a cube dropped into a pit comes back next to the shelf', () => {
    const sim = initialState(0);
    sim.enemies = [];
    sim.platforms = groundPieces([{ x: 600, w: 100 }]);
    const c = sim.cubes[0];
    Object.assign(c, { x: 630, y: GROUND - 200, vy: 0, held: false });
    for (let f = 0; f < 200; f++) step(sim, idle);
    expect(c.x).toBeLessThan(sim.shelf.x);
    expect(c.y + c.h).toBeLessThanOrEqual(GROUND);
  });

  it('every platform is reachable by a real jump from the previous one (or the ground)', () => {
    fc.assert(
      fc.property(seed, s => {
        const sim = initialState(s);
        sim.enemies = [];
        const ps = [{ x: -1000, y: GROUND, w: 0, h: 0 }, ...sim.platforms.filter(p => p.kind !== 'ground')];
        for (const b of sim.platforms.filter(p => p.kind === 'ground' && p.y < GROUND)) {
          const up = Array.from({ length: 60 }, (_, hold) => hold).some(h => jumpLands(sim, GROUND, b.x - 80, h, b));
          expect(up).toBe(true);
        }
        for (let i = 1; i < ps.length; i++) {
          const first = i === 1 || ps[i].x - ps[i - 1].x - ps[i - 1].w > 200;
          const fromY = first ? GROUND : ps[i - 1].y;
          const x = first ? ps[i].x - 80 : ps[i - 1].x + ps[i - 1].w - 24;
          const ok = Array.from({ length: 60 }, (_, hold) => hold).some(h => jumpLands(sim, fromY, x, h, ps[i]));
          expect(ok).toBe(true);
        }
      }),
      { numRuns: 100 }
    );
  }, 30000);
});

describe('step', () => {
  const run = (s: number, ins: Input[], check: (state: GameState, before: GameState) => void) => {
    const state = initialState(s);
    for (const i of ins) {
      const before = structuredClone(state);
      step(state, i);
      check(state, before);
    }
  };

  it('never moves the player out of the level sideways and never lowers the score', () => {
    fc.assert(
      fc.property(seed, inputs, (s, ins) =>
        run(s, ins, (state, before) => {
          expect(state.player.x).toBeGreaterThanOrEqual(0);
          expect(state.player.x + state.player.w).toBeLessThanOrEqual(LEVEL_W);
          expect(state.score).toBeGreaterThanOrEqual(before.score);
        })
      )
    );
  });

  it('only ever kills enemies and collects gems, never revives or drops them', () => {
    fc.assert(
      fc.property(seed, inputs, (s, ins) =>
        run(s, ins, (state, before) => {
          before.enemies.forEach((e, i) => e.dead && expect(state.enemies[i].dead).toBe(true));
          before.coins.forEach((c, i) => c.got && expect(state.coins[i].got).toBe(true));
        })
      )
    );
  });

  it('the walk blend eases in while walking on the ground and out when stopping, never snapping', () => {
    fc.assert(
      fc.property(seed, s => {
        const state = initialState(s);
        state.enemies = [];
        Object.assign(state.player, { x: 40, y: GROUND - state.player.h, ground: true });
        let last = 0;
        for (let i = 0; i < 40; i++) {
          step(state, { ...idle, right: true });
          const w = state.player.walk;
          expect(w).toBeGreaterThanOrEqual(last);
          expect(w - last).toBeLessThanOrEqual(0.2 + 1e-9);
          last = w;
        }
        expect(last).toBeGreaterThan(0.95);
        for (let i = 0; i < 40; i++) {
          step(state, idle);
          expect(state.player.walk).toBeLessThanOrEqual(last + 1e-9);
          last = state.player.walk;
        }
        expect(last).toBeLessThan(0.05);
      })
    );
  });

  it('starts at a walk and builds into a run, and stopping resets it', () => {
    fc.assert(
      fc.property(seed, s => {
        const state = initialState(s);
        state.enemies = [];
        Object.assign(state.player, { x: 40, y: GROUND - state.player.h, ground: true });
        step(state, { ...idle, right: true });
        expect(Math.abs(state.player.vx)).toBeLessThan(2);
        let last = 0;
        for (let i = 0; i < 120; i++) {
          step(state, { ...idle, right: true });
          expect(Math.abs(state.player.vx)).toBeGreaterThanOrEqual(last - 1e-9);
          last = Math.abs(state.player.vx);
        }
        expect(last).toBeGreaterThan(3.4);
        step(state, idle);
        expect(state.player.run).toBe(0);
      })
    );
  });

  it('is frozen once the game is over', () => {
    fc.assert(
      fc.property(seed, inputs, input, (s, ins, extra) => {
        const state = initialState(s);
        for (const i of ins) step(state, i);
        if (state.status === 'play') return;
        const frozen = structuredClone(state);
        step(state, extra);
        expect(state).toEqual(frozen);
      })
    );
  });

  it('score is exactly 10 per gem, 50 per sword kill and 100 per stomp', () => {
    fc.assert(
      fc.property(seed, inputs, (s, ins) => {
        const state = initialState(s);
        for (const i of ins) step(state, i);
        const gems = state.coins.filter(c => c.got).length;
        const kills = state.enemies.filter(e => e.dead).length;
        const rest = state.score - gems * 10;
        expect(rest).toBeGreaterThanOrEqual(kills * 50);
        expect(rest).toBeLessThanOrEqual(kills * 100);
      })
    );
  });

  it('a sword swing kills any slime within reach in front, even on contact', () => {
    fc.assert(
      fc.property(seed, fc.boolean(), fc.integer({ min: 0, max: 20 }), (s, left, gap) => {
        const state = initialState(s);
        state.platforms = groundPieces();
        const p = state.player;
        Object.assign(p, { x: 400, y: GROUND - p.h, ground: true, facing: left ? -1 : 1 });
        const e = state.enemies[0];
        state.enemies = [e];
        e.vx = 0;
        e.x = left ? p.x - gap - e.w : p.x + p.w + gap;
        e.y = GROUND - e.h;
        step(state, { ...idle, attack: true });
        expect(e.dead).toBe(true);
        expect(state.status).toBe('play');
        expect(state.cooldown).toBeGreaterThan(SWING);
      })
    );
  });

  it('walking into the right edge of the level stops the player instead of ending the game', () => {
    fc.assert(
      fc.property(seed, s => {
        const state = initialState(s);
        state.enemies = [];
        state.holes = [];
        state.key.x = -100;
        state.open = true;
        state.platforms = groundPieces();
        const p = state.player;
        Object.assign(p, { x: LEVEL_W - 200, y: GROUND - p.h, ground: true, vx: 0, vy: 0 });
        for (let f = 0; f < 300; f++) step(state, { ...idle, right: true });
        expect(state.status).toBe('play');
        expect(p.x + p.w).toBe(LEVEL_W);
        expect(p.y + p.h).toBe(GROUND);
      })
    );
  });

  it('stomping several slimes at once kills them all and costs no heart', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 2, max: 3 }), fc.integer({ min: 0, max: 10 }), (s, n, spread) => {
        const state = initialState(s);
        state.platforms = groundPieces();
        state.holes = [];
        const p = state.player;
        const e0 = state.enemies[0];
        state.enemies = Array.from({ length: n }, (_, i) => ({
          ...structuredClone(e0),
          x: 400 + i * spread,
          y: GROUND - e0.h,
          vx: 0,
          dead: false,
        }));
        Object.assign(p, { x: 400, y: GROUND - e0.h - p.h - 4, ground: false, vx: 0, vy: 6, hang: 0 });
        step(state, idle);
        expect(state.enemies.every(e => e.dead)).toBe(true);
        expect(p.hearts).toBe(3);
        expect(p.hurt).toBe(0);
      })
    );
  });

  it('touching a slime costs a heart, grants brief invulnerability, and the last heart kills', () => {
    const state = initialState(1);
    const p = state.player;
    Object.assign(p, { x: 400, y: GROUND - p.h, ground: true });
    const e = state.enemies[0];
    Object.assign(e, { vx: 0, x: p.x, y: GROUND - e.h });
    step(state, idle);
    expect(p.hearts).toBe(2);
    expect(state.status).toBe('play');
    Object.assign(p, { x: 400, y: GROUND - p.h, ground: true });
    step(state, idle);
    expect(p.hearts).toBe(2);
    p.hurt = 0;
    p.hearts = 1;
    Object.assign(p, { x: 400, y: GROUND - p.h, ground: true });
    step(state, idle);
    expect(state.status).toBe('dead');
  });

  it('touching a slime from the side without swinging kills a one-heart player', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 0, max: 20 }), (s, dx) => {
        const state = initialState(s);
        const p = state.player;
        Object.assign(p, { x: 400, y: GROUND - p.h, ground: true, hearts: 1 });
        const e = state.enemies[0];
        e.vx = 0;
        e.x = p.x + dx;
        e.y = GROUND - e.h;
        step(state, idle);
        expect(state.status).toBe('dead');
      })
    );
  });

  const duel = (s: number, slimeDir: number, side: number, dist: number) => {
    const state = initialState(s);
    state.platforms = groundPieces();
    state.holes = [];
    state.cubes.forEach(c => Object.assign(c, { x: state.gate.x - 100, y: GROUND - c.h }));
    const p = state.player;
    Object.assign(p, { x: 400, y: GROUND - p.h, ground: true, hearts: 1 });
    const e = state.enemies[0];
    state.enemies = [e];
    Object.assign(e, { dir: slimeDir, vx: slimeDir * e.speed, mode: 'patrol', alert: 0, timer: 100 });
    e.x = p.x + side * dist;
    e.y = GROUND - e.h;
    return { state, e, p };
  };

  it('slimes only walk at patrol/chase speed, always slower than the player', () => {
    fc.assert(
      fc.property(
        seed,
        fc.constantFrom(-1, 1),
        fc.constantFrom(-1, 1),
        fc.integer({ min: 100, max: 400 }),
        (s, d, side, dist) => {
          const { state, e } = duel(s, d, side, dist);
          for (let i = 0; i < 200 && state.status === 'play'; i++) {
            step(state, idle);
            if (e.mode === 'patrol' || e.mode === 'chase') expect(Math.abs(e.vx)).toBeLessThan(1);
            expect(Math.abs(e.vx)).toBeLessThanOrEqual(3);
          }
        }
      )
    );
  });

  it('a slime facing away from a distant player does not notice or follow', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 120, max: 260 }), (s, side, dist) => {
        const { state, e } = duel(s, side, side, dist);
        step(state, idle);
        expect(e.mode).toBe('patrol');
        expect(Math.sign(e.vx)).toBe(side);
      })
    );
  });

  it('a slime facing a player in sight starts chasing, and loses interest after they leave', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 120, max: 260 }), (s, side, dist) => {
        const { state, e, p } = duel(s, -side, side, dist);
        step(state, idle);
        expect(e.mode).toBe('chase');
        expect(e.alert).toBeGreaterThan(0);
        p.x = 3000;
        for (let i = 0; i < 150; i++) step(state, { ...idle });
        expect(e.mode === 'patrol' || e.mode === 'recover').toBe(true);
        expect(e.alert).toBe(0);
      })
    );
  });

  it('a slime ignores a player standing well above it', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 20, max: 200 }), (s, side, dist) => {
        const { state, e, p } = duel(s, -side, side, dist);
        p.y = GROUND - 120;
        p.vy = 0;
        const before = e.alert;
        state.cooldown = 0;
        step(state, idle);
        expect(e.alert).toBeLessThanOrEqual(before);
        expect(e.mode).toBe('patrol');
      })
    );
  });

  it('attacks come as windup, then lunge, then a dazed recover that deals no extra speed', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), (s, side) => {
        const { state, e } = duel(s, -side, side, 40);
        const seen: string[] = [];
        for (let i = 0; i < 200 && state.status === 'play'; i++) {
          step(state, idle);
          if (seen[seen.length - 1] !== e.mode) seen.push(e.mode);
        }
        const strike = seen.filter(m => ['windup', 'lunge', 'recover'].includes(m));
        const order = ['windup', 'lunge', 'recover'];
        strike.forEach((m, i) => i > 0 && expect(order.indexOf(m)).toBeGreaterThan(order.indexOf(strike[i - 1])));
      })
    );
  });

  it('a recovering slime stands still, so the player can safely strike it', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), (s, side) => {
        const { state, e } = duel(s, side, side, 100);
        state.enemies = [e];
        Object.assign(e, { mode: 'recover', timer: 30, vx: 0 });
        const x = e.x;
        step(state, idle);
        expect(e.x).toBe(x);
      })
    );
  });

  it('the sealed portal can be walked past, and stepping into it with the key gem wins', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: -10, max: 50 }), (s, dx) => {
        const sealed = initialState(s);
        const x = sealed.portalX + dx;
        sealed.enemies = [];
        sealed.holes = [];
        sealed.key.x = -100;
        Object.assign(sealed.player, { x, y: sealed.portalY - sealed.player.h, ground: true });
        for (let f = 0; f < 30; f++) step(sealed, { ...idle, right: true });
        expect(sealed.status).toBe('play');
        expect(sealed.player.x).toBeGreaterThanOrEqual(Math.min(x + 1, LEVEL_W - sealed.player.w));

        const open = initialState(s);
        open.enemies = [];
        open.key.got = true;
        Object.assign(open.player, { x, y: open.portalY - open.player.h, ground: true });
        step(open, idle);
        expect(open.status).toBe('win');
      })
    );
  });

  it('the key gem and the portal are placed at many different spots, on the floor and up on platforms', () => {
    const keys = new Set<string>();
    const portals = new Set<string>();
    fc.assert(
      fc.property(seed, s => {
        const { key, portalX, portalY } = initialState(s);
        keys.add(`${key.x},${key.y}`);
        portals.add(`${portalX},${portalY}`);
      })
    );
    for (const [spots, floor] of [
      [keys, GROUND - 40],
      [portals, GROUND],
    ] as const) {
      expect(spots.size).toBeGreaterThan(70);
      expect([...spots].filter(k => Number(k.split(',')[1]) < floor).length).toBeGreaterThan(15);
    }
  });

  it('the key gem or the portal sits behind the gate, both on a platform or the floor, and the key gem is worth 100', () => {
    fc.assert(
      fc.property(seed, s => {
        const state = initialState(s);
        const k = state.key;
        const past = state.gate.x + state.gate.w;
        expect(k.x > past || state.portalX > past).toBe(true);
        const door = { x: state.portalX, y: state.portalY - 100, w: 60, h: 100 };
        expect(overlaps(k, door)).toBe(false);
        expect(state.platforms.some(p => overlaps(p, door))).toBe(false);
        expect(state.coins.some(c => overlaps(c, k))).toBe(false);
        const tops = state.platforms.filter(p => p.x <= k.x && k.x + k.w <= p.x + p.w).map(p => p.y);
        expect(tops).toContain(k.y + 40);
        state.enemies = [];
        Object.assign(state.player, { x: k.x, y: k.y });
        step(state, idle);
        expect(k.got).toBe(true);
        expect(state.score).toBeGreaterThanOrEqual(100);
      })
    );
  });

  const holed = () => {
    const s = initialState(0);
    s.enemies = s.enemies.slice(0, 1);
    s.platforms = groundPieces();
    s.holes = [{ from: { x: 400, y: GROUND }, to: { x: 1200, y: GROUND } }];
    s.cubes[0].held = false;
    for (const b of [s.player, s.cubes[0], s.enemies[0]]) Object.assign(b, { x: 2000, y: GROUND - b.h, vx: 0, vy: 0 });
    s.enemies[0].speed = 0;
    return s;
  };

  it.each([
    ['the player', (s: GameState) => s.player],
    ['a loose cube', (s: GameState) => s.cubes[0]],
    ['a slime', (s: GameState) => s.enemies[0]],
  ])('%s falling into either mouth comes out beside the other, and can always go back', (_, body) => {
    const s = holed();
    const b = body(s);
    const near = (x: number) => Math.abs(b.x + b.w / 2 - (x + 24)) < 60;
    b.x = 410 - b.w / 2;
    step(s, idle);
    expect(near(1200)).toBe(true);
    expect(b.vy).toBeLessThan(0);
    for (let f = 0; f < 40; f++) step(s, idle);
    expect(near(1200)).toBe(true);
    expect(b.y + b.h).toBe(GROUND);
    expect(b.x).toBeGreaterThan(1200 + 48);
    b.x = 1214 - b.w / 2;
    step(s, idle);
    expect(near(400)).toBe(true);
    for (let f = 0; f < 40; f++) step(s, idle);
    expect(near(400)).toBe(true);
  });

  it('pops out on the open side when a wall stands next to the mouth', () => {
    const s = holed();
    s.platforms.push({ x: 1250, y: 700, w: 32, h: GROUND - 700, kind: 'pillar' });
    s.player.x = 410 - s.player.w / 2;
    step(s, idle);
    expect(s.player.x + s.player.w).toBeLessThanOrEqual(1200);
  });

  it('a slime at the exit is launched away by whatever comes out, and cannot hurt the player on the way out', () => {
    const s = holed();
    const e = s.enemies[0];
    Object.assign(e, { x: 1212, y: GROUND - e.h, speed: 1 });
    Object.assign(s.player, { x: 440 - s.player.w / 2, hearts: 1 });
    step(s, idle);
    expect(e.vy).toBeLessThan(0);
    expect(overlaps(e, s.player)).toBe(false);
    for (let f = 0; f < 60; f++) step(s, idle);
    expect(s.status).toBe('play');
    expect(s.player.hearts).toBe(1);
    expect(e.y + e.h).toBe(GROUND);
    expect(e.x).toBeGreaterThan(1300);
  });

  it('a slime chasing the player walks over a hole instead of falling in, so it never bounces between the mouths', () => {
    const s = holed();
    const e = s.enemies[0];
    Object.assign(e, { x: 1150, speed: 0.7, mode: 'chase', alert: 90, dir: 1 });
    Object.assign(s.player, { x: 1300 });
    let teleports = 0;
    for (let f = 0; f < 900; f++) {
      const x = e.x;
      step(s, idle);
      s.player.hurt = 99;
      if (Math.abs(e.x - x) > 60) teleports++;
    }
    expect(teleports).toBe(0);
    expect(e.x).toBeGreaterThan(1200);
  });

  it('a held cube rides through a hole with the player', () => {
    const s = initialState(0);
    s.enemies = [];
    s.platforms = groundPieces();
    s.holes = [{ from: { x: 400, y: GROUND }, to: { x: 1200, y: GROUND } }];
    Object.assign(s.player, { x: 412, y: GROUND - s.player.h, vy: 0, ground: true });
    s.cubes[0].held = true;
    step(s, idle);
    expect(s.cubes[0].held).toBe(true);
    expect(Math.abs(s.cubes[0].x - s.player.x)).toBeLessThan(30);
    expect(s.player.x).toBeGreaterThan(1150);
  });

  it('a gem overlapping the player is collected', () => {
    fc.assert(
      fc.property(seed, s => {
        const state = initialState(s);
        state.enemies = [];
        state.platforms = groundPieces();
        fc.pre(state.coins.length > 0);
        const c = state.coins[0];
        Object.assign(state.player, { x: c.x, y: c.y });
        step(state, idle);
        expect(overlaps(state.player, c) || c.got).toBe(true);
        expect(c.got).toBe(true);
      })
    );
  });
});

describe('cube puzzle', () => {
  const room = (s: number) => {
    const state = initialState(s);
    state.enemies = [];
    state.platforms = groundPieces();
    state.holes = [];
    state.plates[0].y = GROUND - state.plates[0].h;
    state.cubes.forEach((c, i) => Object.assign(c, { x: state.gate.x - 470 + i * 60, y: GROUND - c.h }));
    return state;
  };
  const place = (state: GameState, x: number, facing = 1) =>
    Object.assign(state.player, { x, y: GROUND - state.player.h, vx: 0, vy: 0, ground: true, run: 0, facing });
  const press = (state: GameState, i: Partial<Input> = {}) => {
    step(state, { ...idle, ...i });
    step(state, idle);
  };
  const highestJump = (state: GameState) => {
    const p = state.player;
    let top = p.y + p.h;
    step(state, { ...idle, jump: true });
    for (let f = 0; f < 60; f++) {
      step(state, idle);
      top = Math.min(top, p.y + p.h);
    }
    return top;
  };

  it('the shelf is out of reach of a plain jump but reachable standing on a cube', () => {
    fc.assert(
      fc.property(seed, s => {
        const plain = room(s);
        place(plain, plain.shelf.x - 60);
        expect(highestJump(plain)).toBeGreaterThan(plain.shelf.y);

        const stepped = room(s);
        const cube = stepped.cubes[0];
        Object.assign(cube, { x: stepped.shelf.x - 30, y: GROUND - cube.h });
        Object.assign(stepped.player, { x: cube.x, y: cube.y - stepped.player.h, vx: 0, vy: 0, ground: true });
        expect(highestJump(stepped)).toBeLessThan(stepped.shelf.y);
      })
    );
  });

  it('the closed gate cannot be passed, even by jumping', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 0, max: 60 }), (s, hold) => {
        const state = room(s);
        state.cubes.forEach(c => (c.x = state.gate.x - 470));
        place(state, state.gate.x - 100);
        for (let f = 0; f < 200; f++) step(state, { ...idle, right: true, jump: (f + hold) % 60 === 0 });
        expect(state.player.x + state.player.w).toBeLessThanOrEqual(state.gate.x);
        expect(state.open).toBe(false);
      })
    );
  });

  it('a cube can be picked up, carried and dropped in front of you', () => {
    fc.assert(
      fc.property(seed, s => {
        const state = room(s);
        const c = state.cubes[0];
        place(state, c.x + 2);
        press(state, { grab: true });
        expect(c.held).toBe(true);
        expect(state.cubes[1].held).toBe(false);
        for (let f = 0; f < 20; f++) step(state, { ...idle, left: true, grab: false });
        expect(c.y + c.h).toBeLessThanOrEqual(state.player.y);
        press(state, { grab: true });
        expect(c.held).toBe(false);
        for (let f = 0; f < 30; f++) step(state, idle);
        expect(c.y + c.h).toBe(GROUND);
      })
    );
  });

  it('the gate opens only when both plates carry a cube, and taking the key then wins', () => {
    fc.assert(
      fc.property(seed, s => {
        const state = room(s);
        const [a, b] = state.cubes;
        Object.assign(a, { x: state.plates[0].x + 4, y: state.plates[0].y - a.h });
        place(state, 50);
        step(state, idle);
        expect(state.open).toBe(false);
        Object.assign(b, { x: state.plates[1].x + 4, y: state.plates[1].y - b.h });
        for (let f = 0; f < 30; f++) step(state, idle);
        expect(state.open).toBe(true);
        place(state, state.gate.x - 60);
        for (let f = 0; f < 60; f++) step(state, { ...idle, right: true });
        expect(state.player.x).toBeGreaterThan(state.gate.x + state.gate.w);
      })
    );
  });

  it('cubes never leave the level and always rest on something', () => {
    fc.assert(
      fc.property(seed, inputs, (s, ins) => {
        const state = room(s);
        for (const i of ins) {
          step(state, i);
          for (const c of state.cubes) {
            expect(c.x).toBeGreaterThanOrEqual(state.gate.x - ZONE_W - 30);
            expect(c.x + c.w).toBeLessThanOrEqual(LEVEL_W);
            expect(c.y + c.h).toBeLessThanOrEqual(GROUND);
          }
        }
      })
    );
  });
});

describe('ledge grab', () => {
  const setup = () => {
    const s = initialState(1);
    s.enemies = [];
    s.platforms = [...groundPieces(), { x: 500, y: 200, w: 100, h: 16, kind: 'stone' }];
    Object.assign(s.player, { x: 500 - 24 - 3, y: 229, vx: 0, vy: 3, ground: false, facing: 1, hang: 0 });
    return s;
  };

  it('hangs when pushing into a ledge while falling past its top, and stays put', () => {
    const s = setup();
    for (let i = 0; i < 5; i++) step(s, { ...idle, right: true });
    expect(s.player.hang).toBeGreaterThan(0);
    const y = s.player.y;
    for (let i = 0; i < 30; i++) step(s, idle);
    expect(s.player.hang).toBeGreaterThan(0);
    expect(s.player.y).toBe(y);
  });

  it('grabs without pushing when close, and not when too far away', () => {
    const s = setup();
    for (let i = 0; i < 5; i++) step(s, idle);
    expect(s.player.hang).toBeGreaterThan(0);
    const far = setup();
    far.player.x -= 30;
    for (let i = 0; i < 5; i++) step(far, idle);
    expect(far.player.hang).toBe(0);
  });

  it('lets go when pushing away', () => {
    const s = setup();
    for (let i = 0; i < 5; i++) step(s, { ...idle, right: true });
    step(s, { ...idle, left: true });
    expect(s.player.hang).toBe(0);
  });

  it('mantles onto the ledge by pushing into it, or with jump', () => {
    for (const i of [{ right: true }, { jump: true }]) {
      const s = setup();
      for (let f = 0; f < 5; f++) step(s, { ...idle, right: true });
      let teleported = false;
      for (let f = 0; f < 50 && s.player.hang; f++) {
        const { x, y } = s.player;
        step(s, { ...idle, ...i });
        if (Math.abs(s.player.y - y) > 5 || Math.abs(s.player.x - x) > 12) teleported = true;
      }
      expect(teleported).toBe(false);
      step(s, idle);
      expect(s.player.hang).toBe(0);
      expect(s.player.y + s.player.h).toBe(200);
      expect(s.player.ground).toBe(true);
    }
  });

  it('stays hanging, never stuck inside a solid, when a platform is overhead', () => {
    const s = setup();
    s.platforms.push({ x: 480, y: 150, w: 200, h: 40, kind: 'slab' });
    for (let f = 0; f < 15; f++) step(s, { ...idle, right: true });
    expect(s.player.hang).toBeGreaterThan(0);
    step(s, { ...idle, left: true });
    expect(s.player.hang).toBe(0);
  });
});
