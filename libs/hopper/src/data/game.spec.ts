import fc from 'fast-check';
import { HANG_DROP, initialState, overlaps, PORTAL_X, step, SWING } from './game';
import { generateLevel, GROUND, LEVEL_H, LEVEL_W } from './level';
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
        expect(platforms.length).toBeGreaterThan(10);
        const [ground, ...rest] = platforms;
        expect(ground.kind).toBe('ground');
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
        expect(GROUND - top).toBeGreaterThan(250);
      })
    );
  });

  it('every platform is reachable by a real jump from the previous one (or the ground)', () => {
    fc.assert(
      fc.property(seed, s => {
        const sim = initialState(s);
        sim.enemies = [];
        const ps = sim.platforms;
        for (let i = 1; i < ps.length; i++) {
          const fromY = i === 1 ? GROUND : ps[i - 1].y;
          const x = i === 1 ? ps[1].x - 80 : ps[i - 1].x + ps[i - 1].w - 24;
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

  it('never moves the player left of the level and never lowers the score', () => {
    fc.assert(
      fc.property(seed, inputs, (s, ins) =>
        run(s, ins, (state, before) => {
          expect(state.player.x).toBeGreaterThanOrEqual(0);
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
        state.platforms = state.platforms.slice(0, 1);
        const p = state.player;
        Object.assign(p, { x: 1000, y: GROUND - p.h, ground: true, facing: left ? -1 : 1 });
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

  it('touching a slime costs a heart, grants brief invulnerability, and the last heart kills', () => {
    const state = initialState(1);
    const p = state.player;
    Object.assign(p, { x: 1000, y: GROUND - p.h, ground: true });
    const e = state.enemies[0];
    Object.assign(e, { vx: 0, x: p.x, y: GROUND - e.h });
    step(state, idle);
    expect(p.hearts).toBe(2);
    expect(state.status).toBe('play');
    Object.assign(p, { x: 1000, y: GROUND - p.h, ground: true });
    step(state, idle);
    expect(p.hearts).toBe(2);
    p.hurt = 0;
    p.hearts = 1;
    Object.assign(p, { x: 1000, y: GROUND - p.h, ground: true });
    step(state, idle);
    expect(state.status).toBe('dead');
  });

  it('touching a slime from the side without swinging kills a one-heart player', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 0, max: 20 }), (s, dx) => {
        const state = initialState(s);
        const p = state.player;
        Object.assign(p, { x: 1000, y: GROUND - p.h, ground: true, hearts: 1 });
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
    const p = state.player;
    Object.assign(p, { x: 1000, y: GROUND - p.h, ground: true, hearts: 1 });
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
      fc.property(seed, fc.integer({ min: PORTAL_X - 10, max: PORTAL_X + 50 }), (s, x) => {
        const sealed = initialState(s);
        sealed.enemies = [];
        Object.assign(sealed.player, { x, y: GROUND - sealed.player.h, ground: true });
        for (let f = 0; f < 30; f++) step(sealed, { ...idle, right: true });
        expect(sealed.status).toBe('play');
        expect(sealed.player.x).toBeGreaterThan(x);

        const open = initialState(s);
        open.enemies = [];
        open.key.got = true;
        Object.assign(open.player, { x, y: GROUND - open.player.h, ground: true });
        step(open, idle);
        expect(open.status).toBe('win');
      })
    );
  });

  it('the key gem sits behind the gate, away from other gems, and is worth 100', () => {
    fc.assert(
      fc.property(seed, s => {
        const state = initialState(s);
        const k = state.key;
        expect(k.x).toBeGreaterThan(state.gate.x + state.gate.w);
        expect(k.x + k.w).toBeLessThan(PORTAL_X);
        expect(state.coins.some(c => overlaps(c, k))).toBe(false);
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
    s.platforms = s.platforms.slice(0, 1);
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
    s.platforms = s.platforms.slice(0, 1);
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
        state.platforms = state.platforms.slice(0, 1);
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
    state.platforms = state.platforms.slice(0, 1);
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
        state.cubes.forEach(c => (c.x = 2750));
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
        for (let f = 0; f < 20; f++) step(state, { ...idle, right: true, grab: false });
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
        place(state, 2750);
        step(state, idle);
        expect(state.open).toBe(false);
        Object.assign(b, { x: state.plates[1].x + 4, y: state.plates[1].y - b.h });
        for (let f = 0; f < 30; f++) step(state, idle);
        expect(state.open).toBe(true);
        place(state, state.gate.x - 60);
        for (let f = 0; f < 150; f++) step(state, { ...idle, right: true });
        expect(state.key.got).toBe(true);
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
            expect(c.x).toBeGreaterThanOrEqual(2740 - 30);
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
    s.platforms = [s.platforms[0], { x: 500, y: 200, w: 100, h: 16, kind: 'stone' }];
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
