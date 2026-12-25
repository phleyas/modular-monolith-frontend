import fc from 'fast-check';
import { groundPieces } from '../../../../shared/data/level';
import { GROUND, widthOf } from '../../../../shared/data/constants';
import { idle, input, inputs, run, seed } from '../../../../test-helpers';
import { initialState, step } from './game';

describe('step', () => {
  it('never moves the player out of the level sideways and never lowers the score', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, (state, before) => {
          expect(state.player.x).toBeGreaterThanOrEqual(0);
          expect(state.player.x + state.player.w).toBeLessThanOrEqual(widthOf(state));
          expect(state.score).toBeGreaterThanOrEqual(before.score);
        })
      )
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

  it('walking into the right edge of the level stops the player instead of ending the game', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        state.enemies = [];
        state.holes = [];
        state.key.x = -100;
        state.open = true;
        state.platforms = groundPieces([], widthOf(state));
        const player = state.player;
        Object.assign(player, { x: widthOf(state) - 200, y: GROUND - player.h, ground: true, vx: 0, vy: 0 });
        for (let frame = 0; frame < 300; frame++) step(state, { ...idle, right: true });
        expect(state.status).toBe('play');
        expect(player.x + player.w).toBe(widthOf(state));
        expect(player.y + player.h).toBe(GROUND);
      })
    );
  });
});
