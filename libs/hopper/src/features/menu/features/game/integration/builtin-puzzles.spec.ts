import { tick } from '../game';
import { BUILTIN_LEVELS } from '../../../../../shared/data/builtin-levels';
import { GROUND } from '../../../../../shared/data/constants';
import type { Box, GameState } from '../../../../../shared/data/types';
import { idle, reach, floor, start, hold, dropAt, plateOf } from '../../../../../test-helpers';

describe('Sky Tower puzzle', () => {
  const def = BUILTIN_LEVELS[1];
  const stone = () => start(def).platforms.find(platform => platform.x === 2290 && platform.y === 734) as Box;

  it('has no shortcut: the shelf needs a cube to step on, and the high cube is reached only from the shelf', () => {
    const state = start(def);
    for (const x of [2140, 2180, 2210, 2330, 2370]) expect(reach(start(def), floor(x), state.shelf)).toBe(false);
    for (const from of [floor(2260), floor(2370), ...state.platforms.slice(1).filter(platform => platform.x !== 2290)])
      expect(reach(start(def), from, stone())).toBe(false);
  });

  it('is solved by stepping on one cube, pushing the high one onto the shelf plate, then plating the step', () => {
    const state = hold(start(def), 0);
    dropAt(state, floor(0), state.shelf.x - 66);
    const step0 = state.cubes[0];
    expect(step0.x + step0.w).toBeLessThanOrEqual(state.shelf.x);
    expect(reach(state, step0, state.shelf)).toBe(true);
    expect(reach(state, state.shelf, stone())).toBe(true);
    for (let frame = 0; frame < 120 && !plateOf(state, 1); frame++)
      tick(state, { ...idle, left: frame < 40, right: frame >= 40 && frame < 60 });
    expect(plateOf(state, 1)).toBe(true);
    hold(state, 0);
    dropAt(state, floor(0), state.plates[0].x - 26);
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    expect(state.open).toBe(true);
  });
});

describe('Slime Gauntlet puzzle', () => {
  const def = BUILTIN_LEVELS[2];
  const pillar = () => start(def).platforms.find(platform => platform.x === 2880) as Box;

  it('has no shortcut: the shelf needs a cube to step on', () => {
    const state = start(def);
    for (const from of [floor(2580), floor(2620), floor(2740), ...state.platforms.slice(1)])
      expect(reach(start(def), from, state.shelf)).toBe(false);
  });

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
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    expect(state.open).toBe(true);
  });
});

describe('Wormholes puzzle', () => {
  const def = BUILTIN_LEVELS[3];
  const walls = () => start(def).platforms.filter(platform => platform.h > 200);
  const platformAt = (x: number) => start(def).platforms.find(platform => platform.x === x) as Box;
  const into = (state: GameState, hole: number) => {
    const { from } = state.holes?.[hole] ?? { from: floor(0) };
    Object.assign(state.player, { x: from.x + 12, y: from.y - state.player.h, vx: 0, vy: 0, ground: true });
    for (let frame = 0; frame < 60; frame++) tick(state, idle);
  };

  it('has no shortcut: nothing in the level reaches the top of a wall', () => {
    for (const platform of walls())
      for (const from of [
        floor(platform.x - 80),
        floor(platform.x + platform.w + 56),
        ...start(def).platforms.filter(platform => platform.h <= 200),
      ])
        expect(reach(start(def), from, platform)).toBe(false);
  });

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
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    expect(state.open).toBe(true);
  });
});

describe('Which Way puzzle', () => {
  const def = BUILTIN_LEVELS[4];
  const room = (x: number) => {
    if (x < 1000) return 'A';
    return x < 1900 ? 'B' : 'C';
  };
  const walk = (state: GameState, dir: number, until: () => boolean) => {
    for (let frame = 0; frame < 900 && !until(); frame++) tick(state, { ...idle, right: dir > 0, left: dir < 0 });
    expect(until()).toBe(true);
  };
  const standAt = (state: GameState, x: number) =>
    Object.assign(state.player, { x, y: GROUND - state.player.h, vx: 0, vy: 0, ground: true });

  it('has no shortcut: no jump reaches the top of either wall', () => {
    const noHoles = () => Object.assign(start(def), { holes: [] });
    for (const wall of start(def).platforms.filter(platform => platform.h > 200))
      for (const from of [floor(wall.x - 80), floor(wall.x + 56), ...start(def).platforms.filter(p => p.h <= 200)])
        expect(reach(noHoles(), from, wall)).toBe(false);
  });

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
  });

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
    for (let frame = 0; frame < 5; frame++) tick(state, idle);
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
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    expect(state.open).toBe(true);
    for (let frame = 0; frame < 300 && state.status === 'play'; frame++) tick(state, { ...idle, right: true });
    expect(state.status).toBe('win');
  });
});
