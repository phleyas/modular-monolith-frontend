import * as ecs from '../data/world';
import { tick } from '../sim/game';
import { BUILTIN_LEVELS } from '../../../shared/level/builtin-levels';
import { GROUND } from '../../../shared/level/constants';
import type { Box } from '../../../shared/level/types';
import { idle, reach, floor, start, hold, dropAt, plateOf, place } from '../../../test-helpers';
import type { GameState } from '../data/world';

const bodyOf = (state: GameState, entity: number | undefined) => {
  if (entity === undefined) throw new Error('entity not found');
  return ecs.body(state, entity);
};

describe('Sky Tower puzzle', () => {
  const def = BUILTIN_LEVELS[1];
  const stone = () => {
    const state = start(def);
    const platform = ecs
      .platformsOf(state)
      .find(item => bodyOf(state, item).x === 2290 && bodyOf(state, item).y === 734);
    return bodyOf(state, platform) as Box;
  };

  it('has no shortcut: the shelf needs a cube to step on, and the high cube is reached only from the shelf', () => {
    const state = start(def);
    for (const x of [2140, 2180, 2210, 2330, 2370])
      expect(reach(start(def), floor(x), bodyOf(state, ecs.shelfOf(state)))).toBe(false);
    for (const from of [
      floor(2260),
      floor(2370),
      ...ecs
        .platformsOf(state)
        .slice(1)
        .filter(platform => bodyOf(state, platform).x !== 2290)
        .map(platform => bodyOf(state, platform)),
    ])
      expect(reach(start(def), from, stone())).toBe(false);
  }, 120000);

  it('is solved by stepping on one cube, pushing the high one onto the shelf plate, then plating the step', () => {
    const state = hold(start(def), 0);
    dropAt(state, floor(0), bodyOf(state, ecs.shelfOf(state)).x - 66);
    const step0 = ecs.cratesOf(state)[0];
    expect(bodyOf(state, step0).x + bodyOf(state, step0).w).toBeLessThanOrEqual(bodyOf(state, ecs.shelfOf(state)).x);
    expect(reach(state, bodyOf(state, step0), bodyOf(state, ecs.shelfOf(state)))).toBe(true);
    expect(reach(state, bodyOf(state, ecs.shelfOf(state)), stone())).toBe(true);
    for (let frame = 0; frame < 120 && !plateOf(state, 1); frame++)
      tick(state, { ...idle, left: frame < 40, right: frame >= 40 && frame < 60 });
    expect(plateOf(state, 1)).toBe(true);
    hold(state, 0);
    dropAt(state, floor(0), bodyOf(state, ecs.platesOf(state)[0]).x - 26);
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    expect(ecs.session(state).open).toBe(true);
  });
});

describe('Slime Gauntlet puzzle', () => {
  const def = BUILTIN_LEVELS[2];
  const pillar = () => {
    const state = start(def);
    const platform = ecs.platformsOf(state).find(item => bodyOf(state, item).x === 2880);
    return bodyOf(state, platform) as Box;
  };

  it('has no shortcut: the shelf needs a cube to step on', () => {
    const state = start(def);
    for (const from of [
      floor(2580),
      floor(2620),
      floor(2740),
      ...ecs
        .platformsOf(state)
        .slice(1)
        .map(platform => bodyOf(state, platform)),
    ])
      expect(reach(start(def), from, bodyOf(state, ecs.shelfOf(state)))).toBe(false);
  }, 90000);

  it('is solved by carrying the far cube over the gaps onto the shelf and the step cube up the pillar', () => {
    const state = hold(start(def), 0);
    const platforms = ecs.platformsOf(state);
    const at = (x: number) =>
      bodyOf(
        state,
        platforms.find(platform => bodyOf(state, platform).x === x)
      ) as Box;
    const path = [at(1600), ...[1800, 1960, 2130, 2280].map(at), floor(2400)];
    place(state, { x: 1640, y: 720 - bodyOf(state, ecs.playerOf(state)).h, ground: true });
    for (let i = 1; i < path.length; i++)
      expect({ i, ok: reach(state, path[i - 1], path[i]) }).toEqual({ i, ok: true });
    expect(ecs.crate(state, ecs.cratesOf(state)[0]).held).toBe(true);
    bodyOf(state, ecs.cratesOf(state)[1]).x = bodyOf(state, ecs.shelfOf(state)).x - 40;
    expect(reach(state, bodyOf(state, ecs.cratesOf(state)[1]), bodyOf(state, ecs.shelfOf(state)))).toBe(true);
    dropAt(state, bodyOf(state, ecs.shelfOf(state)), bodyOf(state, ecs.platesOf(state)[1]).x - 26);
    expect(plateOf(state, 1)).toBe(true);
    hold(state, 1);
    place(state, { x: 2820, y: GROUND - bodyOf(state, ecs.playerOf(state)).h, ground: true });
    expect(reach(state, floor(2820), pillar())).toBe(true);
    dropAt(state, pillar(), pillar().x);
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    expect(ecs.session(state).open).toBe(true);
  });
});

describe('Wormholes puzzle', () => {
  const def = BUILTIN_LEVELS[3];
  const walls = (state: GameState) => ecs.platformsOf(state).filter(platform => bodyOf(state, platform).h > 200);
  const platformAt = (state: GameState, x: number) =>
    bodyOf(
      state,
      ecs.platformsOf(state).find(platform => bodyOf(state, platform).x === x)
    ) as Box;
  const into = (state: GameState, hole: number) => {
    const { from } = (ecs.holeEntities(state)[hole] === undefined
      ? undefined
      : ecs.hole(state, ecs.holeEntities(state)[hole])) ?? {
      from: floor(0),
    };
    place(state, { x: from.x + 12, y: from.y - bodyOf(state, ecs.playerOf(state)).h, vx: 0, vy: 0, ground: true });
    for (let frame = 0; frame < 60; frame++) tick(state, idle);
  };

  it('has no shortcut: nothing in the level reaches the top of a wall', () => {
    const state = start(def);
    for (const platform of walls(state))
      for (const from of [
        floor(bodyOf(state, platform).x - 80),
        floor(bodyOf(state, platform).x + bodyOf(state, platform).w + 56),
        ...ecs
          .platformsOf(state)
          .filter(item => bodyOf(state, item).h <= 200)
          .map(item => bodyOf(state, item)),
      ])
        expect(reach(start(def), from, bodyOf(state, platform))).toBe(false);
  }, 90000);

  it('is solved by carrying each cube through the holes to the far side and back for the next', () => {
    const state = start(def);
    const past = (x: number) => expect(bodyOf(state, ecs.playerOf(state)).x).toBeGreaterThan(x);
    hold(state, 0);
    into(state, 0);
    past(760);
    expect(bodyOf(state, ecs.playerOf(state)).y + bodyOf(state, ecs.playerOf(state)).h).toBe(640);
    const stairs = [
      floor(1000 - 80),
      platformAt(state, 1000),
      platformAt(state, 1150),
      platformAt(state, 1300),
      platformAt(state, 1460),
    ];
    place(state, { x: stairs[0].x, y: GROUND - bodyOf(state, ecs.playerOf(state)).h, ground: true });
    for (let i = 1; i < stairs.length; i++)
      expect({ i, ok: reach(state, stairs[i - 1], stairs[i]) }).toEqual({ i, ok: true });
    into(state, 2);
    past(1700);
    expect(ecs.crate(state, ecs.cratesOf(state)[0]).held).toBe(true);
    dropAt(state, floor(0), bodyOf(state, ecs.platesOf(state)[0]).x - 26);
    expect(plateOf(state, 0)).toBe(true);
    into(state, 3);
    expect(bodyOf(state, ecs.playerOf(state)).x).toBeLessThan(1700);
    into(state, 1);
    expect(bodyOf(state, ecs.playerOf(state)).x).toBeLessThan(760);
    hold(state, 1);
    into(state, 0);
    place(state, { x: stairs[0].x, y: GROUND - bodyOf(state, ecs.playerOf(state)).h, ground: true });
    for (let i = 1; i < stairs.length; i++) expect(reach(state, stairs[i - 1], stairs[i])).toBe(true);
    into(state, 2);
    expect(ecs.crate(state, ecs.cratesOf(state)[1]).held).toBe(true);
    expect(reach(state, floor(bodyOf(state, ecs.shelfOf(state)).x - 40), bodyOf(state, ecs.shelfOf(state)))).toBe(true);
    dropAt(state, bodyOf(state, ecs.shelfOf(state)), bodyOf(state, ecs.platesOf(state)[1]).x - 26);
    expect(plateOf(state, 1)).toBe(true);
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    expect(ecs.session(state).open).toBe(true);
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
    place(state, { x, y: GROUND - bodyOf(state, ecs.playerOf(state)).h, vx: 0, vy: 0, ground: true });

  it('has no shortcut: no jump reaches the top of either wall', () => {
    const noHoles = () => Object.assign(start(def), { holes: [], holeIds: [] });
    const state = start(def);
    for (const wall of ecs.platformsOf(state).filter(platform => bodyOf(state, platform).h > 200))
      for (const from of [
        floor(bodyOf(state, wall).x - 80),
        floor(bodyOf(state, wall).x + 56),
        ...ecs
          .platformsOf(state)
          .filter(platform => bodyOf(state, platform).h <= 200)
          .map(platform => bodyOf(state, platform)),
      ])
        expect(reach(noHoles(), from, bodyOf(state, wall))).toBe(false);
  }, 90000);

  it('sends you to a different room depending on which way you walk into the hole', () => {
    const right = start(def);
    standAt(right, 560);
    walk(right, 1, () => room(bodyOf(right, ecs.playerOf(right)).x) !== 'A');
    expect(room(bodyOf(right, ecs.playerOf(right)).x)).toBe('C');
    const left = start(def);
    standAt(left, 740);
    walk(left, -1, () => room(bodyOf(left, ecs.playerOf(left)).x) !== 'A');
    expect(room(bodyOf(left, ecs.playerOf(left)).x)).toBe('B');
  });

  it('needs a cube to reach the key ledge', () => {
    const state = start(def);
    const ledge = bodyOf(
      state,
      ecs.platformsOf(state).find(platform => bodyOf(state, platform).x === 1440)
    ) as Box;
    for (const x of [1340, 1380, 1560, 1600]) expect(reach(start(def), floor(x), ledge)).toBe(false);
  });

  it('is solved by pushing one cube through, using the other as a step to the key, then carrying it over', () => {
    const state = start(def);
    const ledge = bodyOf(
      state,
      ecs.platformsOf(state).find(platform => bodyOf(state, platform).x === 1440)
    ) as Box;
    walk(
      state,
      1,
      () => room(bodyOf(state, ecs.playerOf(state)).x) === 'C' && ecs.grounded(state, ecs.playerOf(state)).on
    );
    expect(room(bodyOf(state, ecs.cratesOf(state)[0]).x)).toBe('C');
    standAt(state, 900);
    walk(
      state,
      -1,
      () => room(bodyOf(state, ecs.playerOf(state)).x) === 'B' && ecs.grounded(state, ecs.playerOf(state)).on
    );
    hold(state, 1);
    dropAt(state, floor(0), 1384);
    expect(bodyOf(state, ecs.cratesOf(state)[1]).x + bodyOf(state, ecs.cratesOf(state)[1]).w).toBeLessThanOrEqual(
      ledge.x
    );
    expect(reach(state, bodyOf(state, ecs.cratesOf(state)[1]), ledge)).toBe(true);
    for (let frame = 0; frame < 5; frame++) tick(state, idle);
    expect(ecs.pickup(state, ecs.keyEntity(state)).got).toBe(true);
    hold(state, 1);
    standAt(state, 1400);
    walk(
      state,
      -1,
      () => room(bodyOf(state, ecs.playerOf(state)).x) === 'A' && ecs.grounded(state, ecs.playerOf(state)).on
    );
    standAt(state, 560);
    walk(
      state,
      1,
      () => room(bodyOf(state, ecs.playerOf(state)).x) === 'C' && ecs.grounded(state, ecs.playerOf(state)).on
    );
    expect(ecs.crate(state, ecs.cratesOf(state)[1]).held).toBe(true);
    dropAt(state, floor(0), bodyOf(state, ecs.platesOf(state)[0]).x - 26);
    expect(plateOf(state, 0)).toBe(true);
    hold(state, 0);
    expect(reach(state, floor(bodyOf(state, ecs.shelfOf(state)).x - 40), bodyOf(state, ecs.shelfOf(state)))).toBe(true);
    dropAt(state, bodyOf(state, ecs.shelfOf(state)), bodyOf(state, ecs.platesOf(state)[1]).x - 26);
    expect(plateOf(state, 1)).toBe(true);
    for (let frame = 0; frame < 30; frame++) tick(state, idle);
    expect(ecs.session(state).open).toBe(true);
    for (let frame = 0; frame < 300 && ecs.session(state).status === 'play'; frame++)
      tick(state, { ...idle, right: true });
    expect(ecs.session(state).status).toBe('win');
  });
});
