import fc from 'fast-check';
import { initialState, step } from '../game';
import { caveLevel, openLevel } from '../../../../../shared/data/generate';
import { MOVERS } from '../../../../../shared/data/level';
import { GROUND } from '../../../../../shared/data/constants';
import { BAND, CELL, SPUR } from '../../../../../shared/data/cave';
import type { GameState, Platform } from '../../../../../shared/data/types';
import { idle, seed, jumpLands } from '../../../../../test-helpers';
import { runs } from '../../../../../test-runs';

const climbsIn = (state: GameState, spur: Platform) => {
  const player = state.player;
  const side = (spur.x + spur.w) % CELL.w === 0 ? -1 : 1;
  const x = side > 0 ? spur.x - 70 : spur.x + spur.w + 46;
  for (let hold = 0; hold < 40; hold++) {
    Object.assign(player, { x, y: GROUND - player.h, vx: 0, vy: 0, ground: true, facing: side, hang: 0, cling: 0 });
    Object.assign(player, { climb: undefined });
    state.status = 'play';
    const toward = { right: side > 0, left: side < 0 };
    for (let frame = 0; frame < 60 && !player.cling; frame++)
      step(state, { ...idle, ...(frame < hold + 20 ? toward : {}), jump: frame === 0 });
    if (!player.cling) continue;
    for (let frame = 0; frame < 1200 && !player.ground; frame++) step(state, { ...idle, ...toward, jump: true });
    return player.ground && player.y + player.h < GROUND - BAND;
  }
  return false;
};

describe('platform reachability', () => {
  it('every raised block can be jumped onto, and every way into the cave can be gripped and climbed', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed, caveLevel(levelSeed));
        state.enemies = [];
        state.holes = [];
        for (const block of state.platforms.filter(platform => platform.kind === 'ground' && platform.y < GROUND)) {
          const up = Array.from({ length: 60 }, (_, hold) => hold).some(h =>
            jumpLands(state, GROUND, block.x - 80, h, 1, block)
          );
          expect(up).toBe(true);
        }
        const spurs = state.platforms.filter(platform => platform.kind === 'rock' && platform.w === SPUR.w);
        expect(spurs.length).toBeGreaterThan(0);
        for (const spur of spurs)
          expect({ spur, ok: climbsIn(structuredClone(state), spur) }).toEqual({ spur, ok: true });
      }),
      { numRuns: runs(30) }
    );
  });

  it('in open-air levels every platform is reachable by a real jump from the previous one (or the ground)', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed, openLevel(levelSeed));
        state.enemies = [];
        // judge moving platforms at their rest spot; in play the player can wait for them to come back
        for (const platform of state.platforms) if (MOVERS[platform.kind]) platform.kind = 'stone';
        const steps = [
          { x: -1000, y: GROUND, w: 0, h: 0 },
          ...state.platforms.filter(platform => platform.kind !== 'ground'),
        ];
        for (const block of state.platforms.filter(platform => platform.kind === 'ground' && platform.y < GROUND)) {
          const up = Array.from({ length: 60 }, (_, hold) => hold).some(h =>
            jumpLands(state, GROUND, block.x - 80, h, 1, block)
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
  });
});
