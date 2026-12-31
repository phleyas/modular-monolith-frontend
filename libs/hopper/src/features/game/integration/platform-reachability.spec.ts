import * as ecs from '../data/world';
import fc from 'fast-check';
import { initialState, tick } from '../sim/game';
import { caveLevel, openLevel } from '../../../shared/level/generate';
import { MOVERS } from '../../../shared/level/level';
import { GROUND } from '../../../shared/level/constants';
import { BAND, CELL, SPUR } from '../../../shared/level/cave';
import type { Platform } from '../../../shared/level/types';
import { idle, seed, jumpLands, place } from '../../../test-helpers';
import { runs } from '../../../test-runs';
import type { GameState } from '../data/world';

const climbsIn = (state: GameState, spur: Platform) => {
  const side = (spur.x + spur.w) % CELL.w === 0 ? -1 : 1;
  const x = side > 0 ? spur.x - 70 : spur.x + spur.w + 46;
  for (let hold = 0; hold < 40; hold++) {
    place(state, {
      x,
      y: GROUND - ecs.body(state, ecs.playerOf(state)).h,
      vx: 0,
      vy: 0,
      ground: true,
      facing: side,
      hang: 0,
      cling: 0,
    });
    place(state, { climb: undefined });
    ecs.session(state).status = 'play';
    const toward = { right: side > 0, left: side < 0 };
    for (let frame = 0; frame < 60 && !ecs.cling(state, ecs.playerOf(state))?.frames; frame++)
      tick(state, { ...idle, ...(frame < hold + 20 ? toward : {}), jump: frame === 0 });
    if (!ecs.cling(state, ecs.playerOf(state))?.frames) continue;
    for (
      let frame = 0;
      frame < 1200 && !ecs.grounded(state, ecs.playerOf(state)).on && ecs.session(state).status === 'play';
      frame++
    )
      tick(state, { ...idle, ...toward, jump: true });
    // the exit shaft's face runs to the top: climbing it leads out of the cave
    return (
      ecs.session(state).travel?.realm === 'open' ||
      (ecs.grounded(state, ecs.playerOf(state)).on &&
        ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h < GROUND - BAND)
    );
  }
  return false;
};

describe('platform reachability', () => {
  it('every raised block can be jumped onto, and every way into the cave can be gripped and climbed', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed, caveLevel(levelSeed));
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        ecs.setHoles(state, []);
        for (const block of ecs
          .platformsOf(state)
          .filter(platform => ecs.surface(state, platform).kind === 'ground' && ecs.body(state, platform).y < GROUND)) {
          const up = Array.from({ length: 60 }, (_, hold) => hold).some(h =>
            jumpLands(state, GROUND, ecs.body(state, block).x - 80, h, 1, ecs.body(state, block))
          );
          expect(up).toBe(true);
        }
        const spurs = ecs
          .platformsOf(state)
          .filter(platform => ecs.surface(state, platform).kind === 'rock' && ecs.body(state, platform).w === SPUR.w);
        expect(spurs.length).toBeGreaterThan(0);
        for (const spur of spurs)
          expect({
            spur,
            ok: climbsIn(structuredClone(state), { ...ecs.body(state, spur), kind: ecs.surface(state, spur).kind }),
          }).toEqual({ spur, ok: true });
      }),
      { numRuns: runs(30) }
    );
  }, 120000);

  it('in open-air levels every platform is reachable by a real jump from the previous one (or the ground)', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed, openLevel(levelSeed));
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        // judge moving platforms at their rest spot; in play the player can wait for them to come back
        for (const platform of ecs.platformsOf(state))
          if (MOVERS[ecs.surface(state, platform).kind]) ecs.surface(state, platform).kind = 'stone';
        const steps = [
          { x: -1000, y: GROUND, w: 0, h: 0 },
          ...ecs
            .platformsOf(state)
            .filter(platform => ecs.surface(state, platform).kind !== 'ground')
            .map(platform => ecs.body(state, platform)),
        ];
        for (const block of ecs
          .platformsOf(state)
          .filter(platform => ecs.surface(state, platform).kind === 'ground' && ecs.body(state, platform).y < GROUND)) {
          const up = Array.from({ length: 60 }, (_, hold) => hold).some(h =>
            jumpLands(state, GROUND, ecs.body(state, block).x - 80, h, 1, ecs.body(state, block))
          );
          expect(up).toBe(true);
        }
        for (let i = 1; i < steps.length; i++) {
          const first = i === 1 || steps[i].x - steps[i - 1].x - steps[i - 1].w > 200;
          const fromY = first ? GROUND : steps[i - 1].y;
          const x = first ? steps[i].x - 80 : steps[i - 1].x + steps[i - 1].w - 24;
          const ok = Array.from({ length: 60 }, (_, hold) => hold).some(h =>
            jumpLands(state, fromY, x, h, 1, steps[i])
          );
          expect(ok).toBe(true);
        }
      }),
      { numRuns: runs(100) }
    );
  }, 300000);
});
