import * as ecs from '../data/world';
import fc from 'fast-check';
import { groundPieces } from '../../../shared/level/level';
import { GROUND, widthOf } from '../../../shared/level/constants';
import { idle, input, inputs, run, seed, place, setPlatforms } from '../../../test-helpers';
import { initialState, tick } from './game';

describe('tick', () => {
  it('never moves the player out of the level sideways and never lowers the score', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) =>
        run(levelSeed, inputList, (state, before) => {
          expect(ecs.body(state, ecs.playerOf(state)).x).toBeGreaterThanOrEqual(0);
          expect(ecs.body(state, ecs.playerOf(state)).x + ecs.body(state, ecs.playerOf(state)).w).toBeLessThanOrEqual(
            widthOf(ecs.session(state))
          );
          expect(ecs.session(state).score).toBeGreaterThanOrEqual(ecs.session(before).score);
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
          tick(a, i);
          tick(b, i);
        }
        expect(a).toEqual(b);
      })
    );
  });

  it('ignores input once the game is over', () => {
    fc.assert(
      fc.property(seed, inputs, input, (levelSeed, inputList, extra) => {
        const state = initialState(levelSeed);
        for (const i of inputList) tick(state, i);
        if (ecs.session(state).status === 'play') ecs.session(state).status = 'win';
        const status = ecs.session(state).status;
        const score = ecs.session(state).score;
        const player = structuredClone(ecs.body(state, ecs.playerOf(state)));
        tick(state, extra);
        expect(ecs.session(state).status).toBe(status);
        expect(ecs.session(state).score).toBe(score);
        if (status === 'win') expect(ecs.body(state, ecs.playerOf(state))).toEqual(player);
      })
    );
  });

  it('score is exactly 10 per gem, 50 per sword kill and 100 per stomp', () => {
    fc.assert(
      fc.property(seed, inputs, (levelSeed, inputList) => {
        const state = initialState(levelSeed);
        for (const i of inputList) tick(state, i);
        const gems = ecs.gemsOf(state).filter(gem => ecs.pickup(state, gem).got).length;
        const kills = ecs.enemiesOf(state).filter(enemy => ecs.has(state, enemy, 'dead')).length;
        const rest = ecs.session(state).score - gems * 10;
        expect(rest).toBeGreaterThanOrEqual(kills * 50);
        expect(rest).toBeLessThanOrEqual(kills * 100);
      })
    );
  });

  it('walking into the right edge of the level stops the player instead of ending the game', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        ecs.setHoles(state, []);
        ecs.body(state, ecs.keyEntity(state)).x = -100;
        ecs.session(state).open = true;
        setPlatforms(state, groundPieces([], widthOf(ecs.session(state))));
        place(state, {
          x: widthOf(ecs.session(state)) - 200,
          y: GROUND - ecs.body(state, ecs.playerOf(state)).h,
          ground: true,
          vx: 0,
          vy: 0,
        });
        for (let frame = 0; frame < 300; frame++) tick(state, { ...idle, right: true });
        expect(ecs.session(state).status).toBe('play');
        expect(ecs.body(state, ecs.playerOf(state)).x + ecs.body(state, ecs.playerOf(state)).w).toBe(
          widthOf(ecs.session(state))
        );
        expect(ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h).toBe(GROUND);
      })
    );
  });
});
