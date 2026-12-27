import * as ecs from '../data/world';
import fc from 'fast-check';
import { initialState, tick } from '../sim/game';
import { GROUND } from '../../../shared/level/constants';
import { overlaps } from '../../../shared/level/rules';
import { idle, seed, jumpLands, place } from '../../../test-helpers';
import { runs } from '../../../test-runs';
import type { GameState } from '../data/world';

describe('puzzle solvability', () => {
  it('every puzzle is solvable with real moves and the level can then be won', () => {
    const goTo = (state: GameState, x: number, y: number, done: () => boolean) => {
      stand(state, x, y);
      for (let frame = 0; frame < 30 && !done(); frame++) tick(state, idle);
      expect(done()).toBe(true);
    };
    const stand = (state: GameState, x: number, floorY: number, facing = 1) =>
      place(state, {
        x,
        y: floorY - ecs.body(state, ecs.playerOf(state)).h,
        vx: 0,
        vy: 0,
        ground: true,
        facing,
        hang: 0,
      });
    const grab = (state: GameState) => {
      tick(state, { ...idle, grab: true });
      for (let frame = 0; frame < 20; frame++) tick(state, idle);
    };
    const carry = (state: GameState, crate: ecs.Entity, x: number, floorY: number) => {
      stand(state, ecs.body(state, crate).x + 2, ecs.body(state, crate).y + ecs.body(state, crate).h);
      grab(state);
      expect(ecs.crate(state, crate).held).toBe(true);
      stand(state, x - 26, floorY);
      grab(state);
      expect(ecs.crate(state, crate).held).toBe(false);
    };
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        const [upper, stepCube] = ecs.cratesOf(state);
        carry(state, stepCube, ecs.body(state, ecs.shelfOf(state)).x - 32, GROUND);
        expect(ecs.body(state, stepCube).y + ecs.body(state, stepCube).h).toBe(GROUND);
        stand(state, ecs.body(state, upper).x + 2, ecs.body(state, upper).y + ecs.body(state, upper).h);
        grab(state);
        const onShelf = Array.from({ length: 60 }, (_, h) => h).some(h =>
          jumpLands(
            state,
            ecs.body(state, stepCube).y,
            ecs.body(state, stepCube).x,
            h,
            1,
            ecs.body(state, ecs.shelfOf(state))
          )
        );
        expect(onShelf).toBe(true);
        expect(ecs.crate(state, upper).held).toBe(true);
        stand(state, ecs.body(state, ecs.platesOf(state)[1]).x - 26, ecs.body(state, ecs.shelfOf(state)).y);
        grab(state);
        expect(overlaps(ecs.body(state, upper), ecs.body(state, ecs.platesOf(state)[1]))).toBe(true);
        const plateTop = ecs.body(state, ecs.platesOf(state)[0]).y + ecs.body(state, ecs.platesOf(state)[0]).h;
        if (plateTop !== GROUND) {
          ecs.crate(state, stepCube).held = true;
          const block = ecs
            .platformsOf(state)
            .find(
              platform =>
                ecs.body(state, platform).y === plateTop &&
                ecs.body(state, platform).x <= ecs.body(state, ecs.platesOf(state)[0]).x &&
                ecs.body(state, ecs.platesOf(state)[0]).x <= ecs.body(state, platform).x + ecs.body(state, platform).w
            );
          if (!block) throw new Error('plate floats');
          const hops = Array.from({ length: 60 }, (_, h) => h);
          expect(
            hops.some(h => jumpLands(state, GROUND, ecs.body(state, block).x - 80, h, 1, ecs.body(state, block)))
          ).toBe(true);
          ecs.crate(state, stepCube).held = false;
        }
        carry(state, stepCube, ecs.body(state, ecs.platesOf(state)[0]).x, plateTop);
        for (let frame = 0; frame < 30; frame++) tick(state, idle);
        expect(ecs.session(state).open).toBe(true);
        goTo(
          state,
          ecs.body(state, ecs.keyEntity(state)).x,
          ecs.body(state, ecs.keyEntity(state)).y + 40,
          () => ecs.pickup(state, ecs.keyEntity(state)).got
        );
        goTo(state, ecs.portalX(state) + 20, ecs.portalY(state), () => ecs.session(state).status === 'win');
      }),
      { numRuns: runs(300) }
    );
  }, 120000);
});
