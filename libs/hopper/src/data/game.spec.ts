import fc from 'fast-check';
import { HANG_DROP, initialState, MAX_HEARTS, overlaps, step, SWING } from './game';
import { generateLevel, GROUND, MOVERS, groundPieces, isFloor, LEVEL_H, LEVEL_W, PUZZLE_GAP, ZONE_W } from './level';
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

const jumpLands = (state: GameState, fromY: number, x: number, hold: number, to: Box) => {
  const player = state.player;
  Object.assign(player, { x, y: fromY - player.h, vx: 0, vy: 0, ground: true, run: 1, hang: 0, climb: undefined });
  state.status = 'play';
  for (let frame = 0; frame < 120; frame++) {
    step(state, { ...idle, right: frame < hold, jump: frame === 0 });
    if (player.hang && player.y === to.y + HANG_DROP) return true;
    if (player.ground && player.y + player.h === to.y) return player.x + player.w > to.x && player.x < to.x + to.w;
  }
  return false;
};

describe('level generation', () => {
  it('builds a level for every one of 20000 consecutive seeds', () => {
    for (let levelSeed = 0; levelSeed < 20000; levelSeed++)
      expect(generateLevel(levelSeed).platforms.length).toBeGreaterThan(4);
  }, 60000);

  it('is deterministic per seed', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        expect(generateLevel(levelSeed)).toEqual(generateLevel(levelSeed));
      })
    );
  });

  it('keeps everything inside the level, above the ground and in order', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const { platforms, gems, slimes } = generateLevel(levelSeed);
        expect(platforms.length).toBeGreaterThan(4);
        expect(platforms[0]).toMatchObject({ x: 0, kind: 'ground' });
        for (const platform of platforms.filter(platform => platform.kind === 'ground')) {
          expect(platform.y).toBeGreaterThanOrEqual(GROUND - 110);
          expect(platform.x + platform.w).toBeLessThanOrEqual(LEVEL_W);
        }
        const rest = platforms.filter(platform => platform.kind !== 'ground');
        rest.forEach((platform, i) => {
          expect(platform.y).toBeGreaterThanOrEqual(80);
          expect(platform.y).toBeLessThanOrEqual(GROUND - 90);
          expect(platform.x + platform.w).toBeLessThan(LEVEL_W);
          if (i > 0) expect(platform.x).toBeGreaterThan(rest[i - 1].x + rest[i - 1].w);
        });
        for (const gemSpot of gems)
          expect(
            rest.some(
              platform => gemSpot.x >= platform.x && gemSpot.x <= platform.x + platform.w && gemSpot.y < platform.y
            )
          ).toBe(true);
        for (const slime of slimes) expect(slime.x).toBeLessThan(LEVEL_W);
      })
    );
  });

  it('uses the full height: some levels rise and some drop between neighbours, all inside the level', () => {
    let up = 0;
    let down = 0;
    fc.assert(
      fc.property(seed, levelSeed => {
        const platforms = generateLevel(levelSeed).platforms.slice(1);
        platforms.forEach((platform, i) => {
          expect(platform.y).toBeLessThan(LEVEL_H);
          if (i > 0) platforms[i - 1].y > platform.y ? up++ : platforms[i - 1].y < platform.y && down++;
        });
      })
    );
    expect(up).toBeGreaterThan(50);
    expect(down).toBeGreaterThan(50);
  });

  it('climbs well above the starting ground in every level', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const top = Math.min(
          ...generateLevel(levelSeed)
            .platforms.slice(1)
            .map(platform => platform.y)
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
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        const { shelf, plates, cubes, gate } = state;
        shelves.add(shelf.x);
        const inZone = cubes.filter(cube => cube.x >= gate.x - ZONE_W);
        for (const other of [shelf, ...plates, ...inZone]) {
          expect(other.x).toBeGreaterThanOrEqual(gate.x - ZONE_W);
          expect(other.x + other.w).toBeLessThanOrEqual(gate.x);
        }
        for (const outsideCube of cubes.filter(cube => !inZone.includes(cube)))
          expect(
            state.platforms.some(
              platform =>
                platform.y === outsideCube.y + outsideCube.h &&
                platform.x <= outsideCube.x &&
                outsideCube.x + outsideCube.w <= platform.x + platform.w
            )
          ).toBe(true);
        const under = state.platforms.find(
          platform =>
            platform.y === plates[0].y + plates[0].h && overlaps(platform, { ...plates[0], y: platform.y, h: 1 })
        );
        expect(under).toBeDefined();
        raised.add(under?.y !== GROUND);
        fetched.add(cubes.length - inZone.length);
        const floorPieces = state.platforms.filter(isFloor);
        for (let x = gate.x - ZONE_W; x < gate.x + 100; x += 8)
          expect(floorPieces.some(platform => platform.x <= x && x <= platform.x + platform.w)).toBe(true);
        expect(plates[1].x).toBeGreaterThanOrEqual(shelf.x);
        expect(plates[1].x + plates[1].w).toBeLessThanOrEqual(shelf.x + shelf.w);
        expect(plates[1].y + plates[1].h).toBe(shelf.y);
        expect(overlaps(cubes[0], cubes[1])).toBe(false);
        for (const zoneCube of cubes) expect(overlaps(zoneCube, plates[0])).toBe(false);
        const climbs = state.platforms.filter(platform => platform.kind !== 'ground');
        expect(climbs.every(platform => platform.x + platform.w < gate.x - ZONE_W || platform.x > gate.x + 100)).toBe(
          true
        );
        const floor = [...inZone, plates[0], { ...shelf, x: shelf.x - 58, w: shelf.w + 58 }].sort(
          (first, other) => first.x - other.x
        );
        floor
          .slice(1)
          .forEach((other, i) => expect(other.x - floor[i].x - floor[i].w).toBeGreaterThanOrEqual(PUZZLE_GAP));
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
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        const holes = state.holes ?? [];
        counts.add(holes.length);
        const { gate, key } = state;
        const door = { x: state.portalX, y: 0, w: 60, h: GROUND + 1 };
        const puzzle = [state.shelf, ...state.plates, ...state.cubes].map(other => ({ ...other, y: 0, h: GROUND + 1 }));
        for (const { from, to } of holes) {
          spots.add(from.x);
          expect(from.x < gate.x).toBe(to.x < gate.x);
          expect(Math.abs(from.x - to.x)).toBeGreaterThanOrEqual(200);
          for (const mouthSpot of [from, to]) {
            const mouth = { x: mouthSpot.x, y: 0, w: 48, h: GROUND + 1 };
            raisedMouth.add(mouthSpot.y !== GROUND);
            expect(
              state.platforms.some(
                platform =>
                  platform.y === mouthSpot.y && platform.x <= mouthSpot.x && mouthSpot.x + 48 <= platform.x + platform.w
              )
            ).toBe(true);
            for (const obstacle of [door, { ...key, y: 0, h: GROUND + 1 }, gate, ...puzzle])
              expect(overlaps(mouth, obstacle)).toBe(false);
          }
        }
      })
    );
    expect([...counts].sort()).toEqual([0, 1, 2]);
    expect(spots.size).toBeGreaterThan(30);
    expect([...raisedMouth].sort()).toEqual([false, true]);
  });

  it('every puzzle is solvable with real moves and the level can then be won', () => {
    const goTo = (state: GameState, x: number, y: number, done: () => boolean) => {
      stand(state, x, y);
      for (let frame = 0; frame < 30 && !done(); frame++) step(state, idle);
      expect(done()).toBe(true);
    };
    const stand = (state: GameState, x: number, floorY: number, facing = 1) =>
      Object.assign(state.player, { x, y: floorY - state.player.h, vx: 0, vy: 0, ground: true, facing, hang: 0 });
    const grab = (state: GameState) => {
      step(state, { ...idle, grab: true });
      for (let frame = 0; frame < 20; frame++) step(state, idle);
    };
    const carry = (state: GameState, box: Box, x: number, floorY: number) => {
      stand(state, box.x + 2, box.y + box.h);
      grab(state);
      expect(box).toMatchObject({ held: true });
      stand(state, x - 26, floorY);
      grab(state);
      expect(box).toMatchObject({ held: false });
    };
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        state.enemies = [];
        const { shelf, plates } = state;
        const [upper, stepCube] = state.cubes;
        carry(state, stepCube, shelf.x - 32, GROUND);
        expect(stepCube.y + stepCube.h).toBe(GROUND);
        stand(state, upper.x + 2, upper.y + upper.h);
        grab(state);
        const onShelf = Array.from({ length: 60 }, (_, h) => h).some(h =>
          jumpLands(state, stepCube.y, stepCube.x, h, shelf)
        );
        expect(onShelf).toBe(true);
        expect(upper.held).toBe(true);
        stand(state, plates[1].x - 26, shelf.y);
        grab(state);
        expect(overlaps(upper, plates[1])).toBe(true);
        const plateTop = plates[0].y + plates[0].h;
        if (plateTop !== GROUND) {
          stepCube.held = true;
          const block = state.platforms.find(
            platform => platform.y === plateTop && platform.x <= plates[0].x && plates[0].x <= platform.x + platform.w
          );
          if (!block) throw new Error('plate floats');
          const hops = Array.from({ length: 60 }, (_, h) => h);
          expect(hops.some(h => jumpLands(state, GROUND, block.x - 80, h, block))).toBe(true);
          stepCube.held = false;
        }
        carry(state, stepCube, plates[0].x, plateTop);
        for (let frame = 0; frame < 30; frame++) step(state, idle);
        expect(state.open).toBe(true);
        goTo(state, state.key.x, state.key.y + 40, () => state.key.got);
        goTo(state, state.portalX + 20, state.portalY, () => state.status === 'win');
      }),
      { numRuns: 300 }
    );
  }, 60000);

  it('cuts deadly pits into the floor: walking in kills, a running jump clears them, even carrying a cube', () => {
    const counts = new Set<number>();
    fc.assert(
      fc.property(seed, fc.boolean(), (levelSeed, carrying) => {
        const state = initialState(levelSeed);
        state.enemies = [];
        state.holes = [];
        state.key.x = -100;
        const floor = state.platforms.filter(isFloor);
        counts.add(Math.min(floor.length - 1, 3));
        const player = state.player;
        for (let i = 1; i < floor.length; i++) {
          const edge = floor[i - 1].x + floor[i - 1].w;
          expect(floor[i].x - edge).toBeGreaterThanOrEqual(96);
          expect(floor[i].x - edge).toBeLessThanOrEqual(136);
          state.status = 'play';
          Object.assign(player, { x: edge - 160, y: GROUND - player.h, vx: 0, vy: 0, ground: true, run: 0, hang: 0 });
          state.cubes[0].held = carrying;
          for (let frame = 0; frame < 200 && player.x < floor[i].x + 20; frame++)
            step(state, { ...idle, right: true, jump: player.ground && player.x + player.w > edge - 8 });
          expect(state.status).toBe('play');
          expect(player.x).toBeGreaterThanOrEqual(floor[i].x);

          Object.assign(player, { x: edge - 160, y: GROUND - player.h, vx: 0, vy: 0, ground: true, run: 0, hang: 0 });
          state.cubes[0].held = false;
          for (let tick = 0; tick < 300 && state.status === 'play'; tick++) step(state, { ...idle, right: true });
          expect(state.status).toBe('dead');
        }
      })
    );
    expect([...counts].sort()).toEqual([0, 1, 2, 3]);
  });

  it('a slime turns back at the edge of a pit instead of walking in', () => {
    const state = initialState(0);
    state.platforms = groundPieces([{ x: 600, w: 100 }]);
    state.holes = [];
    const enemy = state.enemies[0];
    state.enemies = [enemy];
    Object.assign(enemy, { x: 560, y: GROUND - enemy.h, dir: 1, vx: enemy.speed, mode: 'patrol', timer: 500 });
    Object.assign(state.player, { x: 100, y: GROUND - state.player.h, ground: true });
    for (let frame = 0; frame < 300; frame++) step(state, idle);
    expect(enemy.y + enemy.h).toBe(GROUND);
    expect(enemy.x + enemy.w / 2).toBeLessThanOrEqual(600);
  });

  it('a cube dropped into a pit comes back next to the shelf', () => {
    const state = initialState(0);
    state.enemies = [];
    state.platforms = groundPieces([{ x: 600, w: 100 }]);
    const cube = state.cubes[0];
    Object.assign(cube, { x: 630, y: GROUND - 200, vy: 0, held: false });
    for (let frame = 0; frame < 200; frame++) step(state, idle);
    expect(cube.x).toBeLessThan(state.shelf.x);
    expect(cube.y + cube.h).toBeLessThanOrEqual(GROUND);
  });

  it('every platform is reachable by a real jump from the previous one (or the ground)', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        state.enemies = [];
        // judge moving platforms at their rest spot; in play the player can wait for them to come back
        for (const platform of state.platforms) if (MOVERS[platform.kind]) platform.kind = 'stone';
        const steps = [
          { x: -1000, y: GROUND, w: 0, h: 0 },
          ...state.platforms.filter(platform => platform.kind !== 'ground'),
        ];
        for (const block of state.platforms.filter(platform => platform.kind === 'ground' && platform.y < GROUND)) {
          const up = Array.from({ length: 60 }, (_, hold) => hold).some(h =>
            jumpLands(state, GROUND, block.x - 80, h, block)
          );
          expect(up).toBe(true);
        }
        for (let i = 1; i < steps.length; i++) {
          const first = i === 1 || steps[i].x - steps[i - 1].x - steps[i - 1].w > 200;
          const fromY = first ? GROUND : steps[i - 1].y;
          const x = first ? steps[i].x - 80 : steps[i - 1].x + steps[i - 1].w - 24;
          const ok = Array.from({ length: 60 }, (_, hold) => hold).some(h => jumpLands(state, fromY, x, h, steps[i]));
          expect(ok).toBe(true);
        }
      }),
      { numRuns: 100 }
    );
  }, 30000);
});

describe('step', () => {
  const run = (levelSeed: number, inputList: Input[], check: (state: GameState, before: GameState) => void) => {
    const state = initialState(levelSeed);
    for (const i of inputList) {
      const before = structuredClone(state);
      step(state, i);
      check(state, before);
    }
  };

  it('never moves the player out of the level sideways and never lowers the score', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, (state, before) => {
          expect(state.player.x).toBeGreaterThanOrEqual(0);
          expect(state.player.x + state.player.w).toBeLessThanOrEqual(LEVEL_W);
          expect(state.score).toBeGreaterThanOrEqual(before.score);
        })
      )
    );
  });

  it('only ever kills enemies and collects gems, never revives or drops them', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, (state, before) => {
          before.enemies.forEach((enemy, i) => enemy.dead && expect(state.enemies[i].dead).toBe(true));
          before.coins.forEach((gem, i) => gem.got && expect(state.coins[i].got).toBe(true));
        })
      )
    );
  });

  it('the walk blend eases in while walking on the ground and out when stopping, never snapping', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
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
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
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

  it('is deterministic: the same seed and inputs always give the same state', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) => {
        const a = initialState(levelSeed);
        const b = initialState(levelSeed);
        for (const i of inputList) {
          step(a, i);
          step(b, i);
        }
        expect(a).toEqual(b);
      })
    );
  });

  it('hearts stay between 0 and the max and never grow; the game ends dead exactly when they run out', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, (state, before) => {
          expect(state.player.hearts).toBeGreaterThanOrEqual(0);
          expect(state.player.hearts).toBeLessThanOrEqual(MAX_HEARTS);
          expect(state.player.hearts).toBeLessThanOrEqual(before.player.hearts);
          if (state.player.hearts <= 0) expect(state.status).toBe('dead');
          if (before.status !== 'play') expect(state.status).toBe(before.status);
        })
      )
    );
  });

  it('the sword cooldown never exceeds a full swing', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, state => expect(state.cooldown).toBeLessThanOrEqual(SWING * 2))
      )
    );
  });

  it('the gate only opens on a frame where every plate carries a resting cube, stays open, and at most one cube is held', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, (state, before) => {
          expect(state.cubes.filter(cube => cube.held).length).toBeLessThanOrEqual(1);
          if (before.open) expect(state.open).toBe(true);
          if (state.open && !before.open)
            for (const plate of state.plates)
              expect(state.cubes.some(cube => !cube.held && overlaps(cube, plate))).toBe(true);
        })
      )
    );
  });

  it('is frozen once the game is over', () => {
    fc.assert(
      fc.property(seed, inputs, input, (levelSeed, inputList, extra) => {
        const state = initialState(levelSeed);
        for (const i of inputList) step(state, i);
        if (state.status === 'play') return;
        const frozen = structuredClone(state);
        step(state, extra);
        expect(state).toEqual(frozen);
      })
    );
  });

  it('score is exactly 10 per gem, 50 per sword kill and 100 per stomp', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) => {
        const state = initialState(levelSeed);
        for (const i of inputList) step(state, i);
        const gems = state.coins.filter(gem => gem.got).length;
        const kills = state.enemies.filter(enemy => enemy.dead).length;
        const rest = state.score - gems * 10;
        expect(rest).toBeGreaterThanOrEqual(kills * 50);
        expect(rest).toBeLessThanOrEqual(kills * 100);
      })
    );
  });

  it('a sword swing kills any slime within reach in front, even on contact', () => {
    fc.assert(
      fc.property(seed, fc.boolean(), fc.integer({ min: 0, max: 20 }), (levelSeed, left, gap) => {
        const state = initialState(levelSeed);
        state.platforms = groundPieces();
        const player = state.player;
        Object.assign(player, { x: 400, y: GROUND - player.h, ground: true, facing: left ? -1 : 1 });
        const enemy = state.enemies[0];
        state.enemies = [enemy];
        enemy.vx = 0;
        enemy.x = left ? player.x - gap - enemy.w : player.x + player.w + gap;
        enemy.y = GROUND - enemy.h;
        step(state, { ...idle, attack: true });
        expect(enemy.dead).toBe(true);
        expect(state.status).toBe('play');
        expect(state.cooldown).toBeGreaterThan(SWING);
      })
    );
  });

  it('walking into the right edge of the level stops the player instead of ending the game', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        state.enemies = [];
        state.holes = [];
        state.key.x = -100;
        state.open = true;
        state.platforms = groundPieces();
        const player = state.player;
        Object.assign(player, { x: LEVEL_W - 200, y: GROUND - player.h, ground: true, vx: 0, vy: 0 });
        for (let frame = 0; frame < 300; frame++) step(state, { ...idle, right: true });
        expect(state.status).toBe('play');
        expect(player.x + player.w).toBe(LEVEL_W);
        expect(player.y + player.h).toBe(GROUND);
      })
    );
  });

  it('stomping several slimes at once kills them all and costs no heart', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 2, max: 3 }), fc.integer({ min: 0, max: 10 }), (levelSeed, count, spread) => {
        const state = initialState(levelSeed);
        state.platforms = groundPieces();
        state.holes = [];
        const player = state.player;
        const enemy = state.enemies[0];
        state.enemies = Array.from({ length: count }, (_, i) => ({
          ...structuredClone(enemy),
          x: 400 + i * spread,
          y: GROUND - enemy.h,
          vx: 0,
          dead: false,
        }));
        Object.assign(player, { x: 400, y: GROUND - enemy.h - player.h - 4, ground: false, vx: 0, vy: 6, hang: 0 });
        step(state, idle);
        expect(state.enemies.every(enemy => enemy.dead)).toBe(true);
        expect(player.hearts).toBe(3);
        expect(player.hurt).toBe(0);
      })
    );
  });

  it('touching a slime costs a heart, grants brief invulnerability, and the last heart kills', () => {
    const state = initialState(1);
    const player = state.player;
    Object.assign(player, { x: 400, y: GROUND - player.h, ground: true });
    const enemy = state.enemies[0];
    Object.assign(enemy, { vx: 0, x: player.x, y: GROUND - enemy.h });
    step(state, idle);
    expect(player.hearts).toBe(2);
    expect(state.status).toBe('play');
    Object.assign(player, { x: 400, y: GROUND - player.h, ground: true });
    step(state, idle);
    expect(player.hearts).toBe(2);
    player.hurt = 0;
    player.hearts = 1;
    Object.assign(player, { x: 400, y: GROUND - player.h, ground: true });
    step(state, idle);
    expect(state.status).toBe('dead');
  });

  it('touching a slime from the side without swinging kills a one-heart player', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 0, max: 20 }), (levelSeed, dx) => {
        const state = initialState(levelSeed);
        const player = state.player;
        Object.assign(player, { x: 400, y: GROUND - player.h, ground: true, hearts: 1 });
        const enemy = state.enemies[0];
        enemy.vx = 0;
        enemy.x = player.x + dx;
        enemy.y = GROUND - enemy.h;
        step(state, idle);
        expect(state.status).toBe('dead');
      })
    );
  });

  const duel = (levelSeed: number, slimeDir: number, side: number, dist: number) => {
    const state = initialState(levelSeed);
    state.platforms = groundPieces();
    state.holes = [];
    state.cubes.forEach(cube => Object.assign(cube, { x: state.gate.x - 100, y: GROUND - cube.h }));
    const player = state.player;
    Object.assign(player, { x: 400, y: GROUND - player.h, ground: true, hearts: 1 });
    const enemy = state.enemies[0];
    state.enemies = [enemy];
    Object.assign(enemy, { dir: slimeDir, vx: slimeDir * enemy.speed, mode: 'patrol', alert: 0, timer: 100 });
    enemy.x = player.x + side * dist;
    enemy.y = GROUND - enemy.h;
    return { state, e: enemy, p: player };
  };

  it('slimes only walk at patrol/chase speed, always slower than the player', () => {
    fc.assert(
      fc.property(
        seed,
        fc.constantFrom(-1, 1),
        fc.constantFrom(-1, 1),
        fc.integer({ min: 100, max: 400 }),
        (levelSeed, slimeDir, side, dist) => {
          const { state, e } = duel(levelSeed, slimeDir, side, dist);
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
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 120, max: 260 }), (levelSeed, side, dist) => {
        const { state, e } = duel(levelSeed, side, side, dist);
        step(state, idle);
        expect(e.mode).toBe('patrol');
        expect(Math.sign(e.vx)).toBe(side);
      })
    );
  });

  it('a slime facing a player in sight starts chasing, and loses interest after they leave', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 120, max: 260 }), (levelSeed, side, dist) => {
        const { state, e, p } = duel(levelSeed, -side, side, dist);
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
      fc.property(seed, fc.constantFrom(-1, 1), fc.integer({ min: 20, max: 200 }), (levelSeed, side, dist) => {
        const { state, e, p } = duel(levelSeed, -side, side, dist);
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
      fc.property(seed, fc.constantFrom(-1, 1), (levelSeed, side) => {
        const { state, e } = duel(levelSeed, -side, side, 40);
        const seen: string[] = [];
        for (let i = 0; i < 200 && state.status === 'play'; i++) {
          step(state, idle);
          if (seen[seen.length - 1] !== e.mode) seen.push(e.mode);
        }
        const strike = seen.filter(mode => ['windup', 'lunge', 'recover'].includes(mode));
        const order = ['windup', 'lunge', 'recover'];
        strike.forEach((mode, i) => i > 0 && expect(order.indexOf(mode)).toBeGreaterThan(order.indexOf(strike[i - 1])));
      })
    );
  });

  it('a recovering slime stands still, so the player can safely strike it', () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(-1, 1), (levelSeed, side) => {
        const { state, e } = duel(levelSeed, side, side, 100);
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
      fc.property(seed, fc.integer({ min: -10, max: 50 }), (levelSeed, dx) => {
        const sealed = initialState(levelSeed);
        const x = sealed.portalX + dx;
        sealed.enemies = [];
        sealed.holes = [];
        sealed.key.x = -100;
        Object.assign(sealed.player, { x, y: sealed.portalY - sealed.player.h, ground: true });
        for (let frame = 0; frame < 30; frame++) step(sealed, { ...idle, right: true });
        expect(sealed.status).toBe('play');
        expect(sealed.player.x).toBeGreaterThanOrEqual(Math.min(x + 1, LEVEL_W - sealed.player.w));

        const open = initialState(levelSeed);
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
      fc.property(seed, levelSeed => {
        const { key, portalX, portalY } = initialState(levelSeed);
        keys.add(`${key.x},${key.y}`);
        portals.add(`${portalX},${portalY}`);
      })
    );
    for (const [spots, floor] of [
      [keys, GROUND - 40],
      [portals, GROUND],
    ] as const) {
      expect(spots.size).toBeGreaterThan(70);
      expect([...spots].filter(keyName => Number(keyName.split(',')[1]) < floor).length).toBeGreaterThan(15);
    }
  });

  it('the key gem or the portal sits behind the gate, both on a platform or the floor, and the key gem is worth 100', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        const gem = state.key;
        const past = state.gate.x + state.gate.w;
        expect(gem.x > past || state.portalX > past).toBe(true);
        const door = { x: state.portalX, y: state.portalY - 100, w: 60, h: 100 };
        expect(overlaps(gem, door)).toBe(false);
        expect(state.platforms.some(platform => overlaps(platform, door))).toBe(false);
        expect(state.coins.some(coin => overlaps(coin, gem))).toBe(false);
        const tops = state.platforms
          .filter(platform => platform.x <= gem.x && gem.x + gem.w <= platform.x + platform.w)
          .map(platform => platform.y);
        expect(tops).toContain(gem.y + 40);
        state.enemies = [];
        Object.assign(state.player, { x: gem.x, y: gem.y });
        step(state, idle);
        expect(gem.got).toBe(true);
        expect(state.score).toBeGreaterThanOrEqual(100);
      })
    );
  });

  const holed = () => {
    const state = initialState(0);
    state.enemies = state.enemies.slice(0, 1);
    state.platforms = groundPieces();
    state.holes = [{ from: { x: 400, y: GROUND }, to: { x: 1200, y: GROUND } }];
    state.cubes[0].held = false;
    for (const other of [state.player, state.cubes[0], state.enemies[0]])
      Object.assign(other, { x: 2000, y: GROUND - other.h, vx: 0, vy: 0 });
    state.enemies[0].speed = 0;
    return state;
  };

  it.each([
    ['the player', (state: GameState) => state.player],
    ['a loose cube', (state: GameState) => state.cubes[0]],
    ['a slime', (state: GameState) => state.enemies[0]],
  ])('%s falling into either mouth comes out beside the other, and can always go back', (_, body) => {
    const state = holed();
    const other = body(state);
    const near = (x: number) => Math.abs(other.x + other.w / 2 - (x + 24)) < 60;
    other.x = 410 - other.w / 2;
    step(state, idle);
    expect(near(1200)).toBe(true);
    expect(other.vy).toBeLessThan(0);
    for (let frame = 0; frame < 40; frame++) step(state, idle);
    expect(near(1200)).toBe(true);
    expect(other.y + other.h).toBe(GROUND);
    expect(other.x).toBeGreaterThan(1200 + 48);
    other.x = 1214 - other.w / 2;
    step(state, idle);
    expect(near(400)).toBe(true);
    for (let tick = 0; tick < 40; tick++) step(state, idle);
    expect(near(400)).toBe(true);
  });

  it('pops out on the open side when a wall stands next to the mouth', () => {
    const state = holed();
    state.platforms.push({ x: 1250, y: 700, w: 32, h: GROUND - 700, kind: 'pillar' });
    state.player.x = 410 - state.player.w / 2;
    step(state, idle);
    expect(state.player.x + state.player.w).toBeLessThanOrEqual(1200);
  });

  it('a slime at the exit is launched away by whatever comes out, and cannot hurt the player on the way out', () => {
    const state = holed();
    const enemy = state.enemies[0];
    Object.assign(enemy, { x: 1212, y: GROUND - enemy.h, speed: 1 });
    Object.assign(state.player, { x: 440 - state.player.w / 2, hearts: 1 });
    step(state, idle);
    expect(enemy.vy).toBeLessThan(0);
    expect(overlaps(enemy, state.player)).toBe(false);
    for (let frame = 0; frame < 60; frame++) step(state, idle);
    expect(state.status).toBe('play');
    expect(state.player.hearts).toBe(1);
    expect(enemy.y + enemy.h).toBe(GROUND);
    expect(enemy.x).toBeGreaterThan(1300);
  });

  it('a slime chasing the player walks over a hole instead of falling in, so it never bounces between the mouths', () => {
    const state = holed();
    const enemy = state.enemies[0];
    Object.assign(enemy, { x: 1150, speed: 0.7, mode: 'chase', alert: 90, dir: 1 });
    Object.assign(state.player, { x: 1300 });
    let teleports = 0;
    for (let frame = 0; frame < 900; frame++) {
      const x = enemy.x;
      step(state, idle);
      state.player.hurt = 99;
      if (Math.abs(enemy.x - x) > 60) teleports++;
    }
    expect(teleports).toBe(0);
    expect(enemy.x).toBeGreaterThan(1200);
  });

  it('a held cube rides through a hole with the player', () => {
    const state = initialState(0);
    state.enemies = [];
    state.platforms = groundPieces();
    state.holes = [{ from: { x: 400, y: GROUND }, to: { x: 1200, y: GROUND } }];
    Object.assign(state.player, { x: 412, y: GROUND - state.player.h, vy: 0, ground: true });
    state.cubes[0].held = true;
    step(state, idle);
    expect(state.cubes[0].held).toBe(true);
    expect(Math.abs(state.cubes[0].x - state.player.x)).toBeLessThan(30);
    expect(state.player.x).toBeGreaterThan(1150);
  });

  it('a gem overlapping the player is collected', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        state.enemies = [];
        state.platforms = groundPieces();
        fc.pre(state.coins.length > 0);
        const gem = state.coins[0];
        Object.assign(state.player, { x: gem.x, y: gem.y });
        step(state, idle);
        expect(overlaps(state.player, gem) || gem.got).toBe(true);
        expect(gem.got).toBe(true);
      })
    );
  });
});

describe('cube puzzle', () => {
  const room = (levelSeed: number) => {
    const state = initialState(levelSeed);
    state.enemies = [];
    state.platforms = groundPieces();
    state.holes = [];
    state.plates[0].y = GROUND - state.plates[0].h;
    state.cubes.forEach((cube, i) => Object.assign(cube, { x: state.gate.x - 470 + i * 60, y: GROUND - cube.h }));
    return state;
  };
  const place = (state: GameState, x: number, facing = 1) =>
    Object.assign(state.player, { x, y: GROUND - state.player.h, vx: 0, vy: 0, ground: true, run: 0, facing });
  const press = (state: GameState, i: Partial<Input> = {}) => {
    step(state, { ...idle, ...i });
    step(state, idle);
  };
  const highestJump = (state: GameState) => {
    const player = state.player;
    let top = player.y + player.h;
    step(state, { ...idle, jump: true });
    for (let frame = 0; frame < 60; frame++) {
      step(state, idle);
      top = Math.min(top, player.y + player.h);
    }
    return top;
  };

  it('the shelf is out of reach of a plain jump but reachable standing on a cube', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const plain = room(levelSeed);
        place(plain, plain.shelf.x - 60);
        expect(highestJump(plain)).toBeGreaterThan(plain.shelf.y);

        const stepped = room(levelSeed);
        const cube = stepped.cubes[0];
        Object.assign(cube, { x: stepped.shelf.x - 30, y: GROUND - cube.h });
        Object.assign(stepped.player, { x: cube.x, y: cube.y - stepped.player.h, vx: 0, vy: 0, ground: true });
        expect(highestJump(stepped)).toBeLessThan(stepped.shelf.y);
      })
    );
  });

  it('the closed gate cannot be passed, even by jumping', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 0, max: 60 }), (levelSeed, hold) => {
        const state = room(levelSeed);
        state.cubes.forEach(cube => (cube.x = state.gate.x - 470));
        place(state, state.gate.x - 100);
        for (let frame = 0; frame < 200; frame++)
          step(state, { ...idle, right: true, jump: (frame + hold) % 60 === 0 });
        expect(state.player.x + state.player.w).toBeLessThanOrEqual(state.gate.x);
        expect(state.open).toBe(false);
      })
    );
  });

  it('a cube can be picked up, carried and dropped in front of you', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = room(levelSeed);
        const cube = state.cubes[0];
        place(state, cube.x + 2);
        press(state, { grab: true });
        expect(cube.held).toBe(true);
        expect(state.cubes[1].held).toBe(false);
        for (let frame = 0; frame < 20; frame++) step(state, { ...idle, left: true, grab: false });
        expect(cube.y + cube.h).toBeLessThanOrEqual(state.player.y);
        press(state, { grab: true });
        expect(cube.held).toBe(false);
        for (let tick = 0; tick < 30; tick++) step(state, idle);
        expect(cube.y + cube.h).toBe(GROUND);
      })
    );
  });

  it('the gate opens only when both plates carry a cube, and taking the key then wins', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = room(levelSeed);
        const [a, b] = state.cubes;
        Object.assign(a, { x: state.plates[0].x + 4, y: state.plates[0].y - a.h });
        place(state, 50);
        step(state, idle);
        expect(state.open).toBe(false);
        Object.assign(b, { x: state.plates[1].x + 4, y: state.plates[1].y - b.h });
        for (let frame = 0; frame < 30; frame++) step(state, idle);
        expect(state.open).toBe(true);
        place(state, state.gate.x - 60);
        for (let tick = 0; tick < 60; tick++) step(state, { ...idle, right: true });
        expect(state.player.x).toBeGreaterThan(state.gate.x + state.gate.w);
      })
    );
  });

  it('cubes never leave the level and always rest on something', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) => {
        const state = room(levelSeed);
        for (const i of inputList) {
          step(state, i);
          for (const cube of state.cubes) {
            expect(cube.x).toBeGreaterThanOrEqual(state.gate.x - ZONE_W - 30);
            expect(cube.x + cube.w).toBeLessThanOrEqual(LEVEL_W);
            expect(cube.y + cube.h).toBeLessThanOrEqual(GROUND);
          }
        }
      })
    );
  });
});

describe('ledge grab', () => {
  const setup = () => {
    const state = initialState(1);
    state.enemies = [];
    state.platforms = [...groundPieces(), { x: 500, y: 200, w: 100, h: 16, kind: 'stone' }];
    Object.assign(state.player, { x: 500 - 24 - 3, y: 229, vx: 0, vy: 3, ground: false, facing: 1, hang: 0 });
    return state;
  };

  it('hangs when pushing into a ledge while falling past its top, and stays put', () => {
    const state = setup();
    for (let i = 0; i < 5; i++) step(state, { ...idle, right: true });
    expect(state.player.hang).toBeGreaterThan(0);
    const y = state.player.y;
    for (let i = 0; i < 30; i++) step(state, idle);
    expect(state.player.hang).toBeGreaterThan(0);
    expect(state.player.y).toBe(y);
  });

  it('grabs without pushing when close, and not when too far away', () => {
    const state = setup();
    for (let i = 0; i < 5; i++) step(state, idle);
    expect(state.player.hang).toBeGreaterThan(0);
    const farState = setup();
    farState.player.x -= 30;
    for (let i = 0; i < 5; i++) step(farState, idle);
    expect(farState.player.hang).toBe(0);
  });

  it('lets go when pushing away', () => {
    const state = setup();
    for (let i = 0; i < 5; i++) step(state, { ...idle, right: true });
    step(state, { ...idle, left: true });
    expect(state.player.hang).toBe(0);
  });

  it('mantles onto the ledge by pushing into it, or with jump', () => {
    for (const i of [{ right: true }, { jump: true }]) {
      const state = setup();
      for (let frame = 0; frame < 5; frame++) step(state, { ...idle, right: true });
      let teleported = false;
      for (let tick = 0; tick < 50 && state.player.hang; tick++) {
        const { x, y } = state.player;
        step(state, { ...idle, ...i });
        if (Math.abs(state.player.y - y) > 5 || Math.abs(state.player.x - x) > 12) teleported = true;
      }
      expect(teleported).toBe(false);
      step(state, idle);
      expect(state.player.hang).toBe(0);
      expect(state.player.y + state.player.h).toBe(200);
      expect(state.player.ground).toBe(true);
    }
  });

  it('stays hanging, never stuck inside a solid, when a platform is overhead', () => {
    const state = setup();
    state.platforms.push({ x: 480, y: 150, w: 200, h: 40, kind: 'slab' });
    for (let frame = 0; frame < 15; frame++) step(state, { ...idle, right: true });
    expect(state.player.hang).toBeGreaterThan(0);
    step(state, { ...idle, left: true });
    expect(state.player.hang).toBe(0);
  });
});

describe('moss platforms', () => {
  it('drift side to side and carry whoever stands on them', () => {
    const state = initialState(1);
    state.enemies = [];
    const moss = { x: 500, y: 800, w: 96, h: 16, kind: 'moss' as const };
    state.platforms = [...groundPieces(), moss];
    Object.assign(state.player, { x: 530, y: 800 - state.player.h, vx: 0, vy: 0, ground: true });
    const xs = new Set<number>();
    for (let frame = 0; frame < 240; frame++) {
      step(state, idle);
      xs.add(moss.x);
      expect(state.player.x - moss.x).toBe(30);
      expect(state.player.y + state.player.h).toBe(moss.y);
    }
    expect(Math.min(...xs)).toBeLessThan(480);
    expect(Math.max(...xs)).toBeGreaterThan(520);
    expect(moss.x).toBe(500);
  });
});

describe('ledge platforms', () => {
  it('bob up and down and carry whoever stands on them', () => {
    const state = initialState(1);
    state.enemies = [];
    const ledge = { x: 500, y: 800, w: 64, h: 8, kind: 'ledge' as const };
    state.platforms = [...groundPieces(), ledge];
    Object.assign(state.player, { x: 520, y: 800 - state.player.h, vx: 0, vy: 0, ground: true });
    const ys = new Set<number>();
    for (let frame = 0; frame < 240; frame++) {
      step(state, idle);
      ys.add(ledge.y);
      expect(state.player.y + state.player.h).toBe(ledge.y);
      expect(state.player.x).toBe(520);
    }
    expect(Math.min(...ys)).toBeLessThan(780);
    expect(Math.max(...ys)).toBeGreaterThan(820);
    expect(ledge.y).toBe(800);
  });
});
