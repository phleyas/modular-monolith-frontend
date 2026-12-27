import { seedState } from '../../../../test-helpers';
import * as ecs from '../../data/world';
import { renderSystem } from './system';
import { nearView, viewOf } from './view';

describe('render system', () => {
  it('marks drawable entities as renderable', () => {
    const state = seedState({
      player: { x: 50, y: 820, w: 24, h: 30 },
      platforms: [{ x: 0, y: 1050, w: 400, h: 30, kind: 'ground' }],
      enemies: [{ x: 200, y: 1026, w: 24, h: 24, vx: -0.5, vy: 0 }],
      coins: [{ x: 80, y: 1000, w: 16, h: 16 }],
      cubes: [{ x: 120, y: 1022, w: 28, h: 28 }],
      plates: [{ x: 200, y: 1042, w: 40, h: 8 }],
    });
    const sim = ecs.simOf(state);
    expect(ecs.has(state, ecs.playerOf(state), 'render')).toBe(true);
    expect(sim.queries.renderables.entities.length).toBeGreaterThan(1);
    expect(ecs.has(state, ecs.sessionEntity(state), 'render')).toBe(false);
    for (const entity of [
      ...ecs.platformsOf(state),
      ecs.shelfOf(state),
      ...ecs.enemiesOf(state),
      ...ecs.gemsOf(state),
      ecs.keyEntity(state),
      ...ecs.cratesOf(state),
      ...ecs.platesOf(state),
      ecs.gateOf(state),
    ])
      expect(ecs.has(state, entity, 'render')).toBe(true);
  });

  it('advances the camera when renderable entities exist', () => {
    const state = seedState({ player: { x: 50, y: 820, w: 24, h: 30 } });
    const before = viewOf(state).cam;
    ecs.body(state, ecs.playerOf(state)).x = 400;
    expect(renderSystem(ecs.simOf(state))).toBe(false);
    expect(viewOf(state).cam).not.toBe(before);
  });

  it('leaves the camera still when nothing is renderable', () => {
    const state = seedState({ player: { x: 50, y: 820, w: 24, h: 30 } });
    const sim = ecs.simOf(state);
    const before = viewOf(state).cam;
    for (const entity of [...sim.queries.renderables.entities]) ecs.removeComponent(sim, entity, 'render');
    ecs.body(state, ecs.playerOf(state)).x = 400;
    expect(renderSystem(sim)).toBe(false);
    expect(viewOf(state).cam).toBe(before);
  });
});

describe('nearView', () => {
  const near = nearView(1000, 200);

  it('keeps things on screen or just past its edge', () => {
    expect(near({ x: 1300, y: 400, w: 20, h: 20 })).toBe(true);
    expect(near({ x: 900, y: 400, w: 64, h: 16 })).toBe(true);
    expect(near({ x: 1000 + 640 + 50, y: 400 })).toBe(true);
  });

  it('drops things far off screen', () => {
    expect(near({ x: 0, y: 400, w: 64, h: 16 })).toBe(false);
    expect(near({ x: 3000, y: 400, w: 64, h: 16 })).toBe(false);
    expect(near({ x: 1300, y: 900, w: 64, h: 16 })).toBe(false);
  });

  it('keeps a long platform whose middle crosses the screen', () => {
    expect(near({ x: 0, y: 400, w: 4800, h: 32 })).toBe(true);
  });
});
