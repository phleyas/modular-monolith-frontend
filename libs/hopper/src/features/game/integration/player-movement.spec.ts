import fc from 'fast-check';
import { initialState, tick } from '../sim/game';
import { GROUND } from '../../../shared/level/constants';
import { idle, seed, place, setPlatforms } from '../../../test-helpers';
import * as ecs from '../data/world';
import { cycleOf } from '../features/player/data/pose';

describe('player movement', () => {
  it('a player embedded in a wide solid is settled on top, not flung sideways across it', () => {
    const state = initialState(1);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    ecs.setHoles(state, []);
    setPlatforms(state, [{ x: 0, y: GROUND, w: 4800, h: 30, kind: 'ground' }]);
    place(state, { x: 1054, y: GROUND - 20, vx: 0, vy: 0, ground: false, hang: 0 });
    tick(state, idle);
    expect(ecs.body(state, ecs.playerOf(state)).x).toBe(1054);
    expect(ecs.body(state, ecs.playerOf(state)).y + ecs.body(state, ecs.playerOf(state)).h).toBe(GROUND);
  });

  it('the walk blend eases in while walking on the ground and out when stopping, never snapping', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        place(state, { x: 40, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true });
        let last = 0;
        for (let i = 0; i < 40; i++) {
          tick(state, { ...idle, right: true });
          const w = ecs.locomotion(state, ecs.playerOf(state)).walk;
          expect(w).toBeGreaterThanOrEqual(last);
          expect(w - last).toBeLessThanOrEqual(0.2 + 1e-9);
          last = w;
        }
        expect(last).toBeGreaterThan(0.95);
        for (let i = 0; i < 40; i++) {
          tick(state, idle);
          expect(ecs.locomotion(state, ecs.playerOf(state)).walk).toBeLessThanOrEqual(last + 1e-9);
          last = ecs.locomotion(state, ecs.playerOf(state)).walk;
        }
        expect(last).toBeLessThan(0.05);
      })
    );
  });

  it('starts at a walk and builds into a run, and stopping resets it', () => {
    fc.assert(
      fc.property(seed, levelSeed => {
        const state = initialState(levelSeed);
        ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
        place(state, { x: 40, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true });
        tick(state, { ...idle, right: true });
        expect(Math.abs(ecs.velocity(state, ecs.playerOf(state)).vx)).toBeLessThan(2);
        let last = 0;
        for (let i = 0; i < 120; i++) {
          tick(state, { ...idle, right: true });
          expect(Math.abs(ecs.velocity(state, ecs.playerOf(state)).vx)).toBeGreaterThanOrEqual(last - 1e-9);
          last = Math.abs(ecs.velocity(state, ecs.playerOf(state)).vx);
        }
        expect(last).toBeGreaterThan(3.4);
        tick(state, idle);
        expect(ecs.locomotion(state, ecs.playerOf(state)).run).toBe(0);
      })
    );
  });

  it('moves a slime that has taken the player aspects', () => {
    const state = initialState(1);
    const slime = ecs.enemiesOf(state)[0];
    ecs.brain(state, slime).speed = 0;
    ecs.velocity(state, slime).vx = 0;
    ecs.brain(state, slime).mode = 'patrol';
    ecs.brain(state, slime).alert = 0;
    place(state, { x: 40, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true });
    tick(state, idle);
    const sim = ecs.simOf(state);
    const entity = sim.queries.enemies.entities[0];
    ecs.addComponent(sim, entity, 'facing', { value: 1 });
    ecs.addComponent(sim, entity, 'grounded', { on: true });
    ecs.addComponent(sim, entity, 'locomotion', { walk: 0, run: 0 });
    ecs.addComponent(sim, entity, 'health', { hearts: 3, hurt: 0 });
    ecs.addComponent(sim, entity, 'hang', { frames: 0 });
    ecs.addComponent(sim, entity, 'player', true);
    const start = ecs.body(state, entity).x;
    for (let i = 0; i < 20; i++) tick(state, { ...idle, right: true });
    expect(ecs.body(state, ecs.simOf(state).queries.enemies.entities[0]).x).toBeGreaterThan(start);
  });

  it('keeps the same player view so the run cycle can advance across frames', () => {
    const state = initialState(1);
    ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
    place(state, { x: 40, y: GROUND - ecs.body(state, ecs.playerOf(state)).h, ground: true });
    for (let i = 0; i < 20; i++) tick(state, { ...idle, right: true });
    const hero = ecs.player(ecs.simOf(state));
    const before = cycleOf(hero);
    for (let i = 0; i < 10; i++) tick(state, { ...idle, right: true });
    expect(ecs.player(ecs.simOf(state))).toBe(hero);
    expect(cycleOf(hero)).toBeGreaterThan(before);
  });
});
