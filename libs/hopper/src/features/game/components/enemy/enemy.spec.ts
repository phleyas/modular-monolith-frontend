import fc from 'fast-check';
import type { Box } from '../../../../shared/level/types';
import { seedState } from '../../../../test-helpers';
import * as ecs from '../../data/world';
import { LUNGE_SPEED, updateEnemy } from './brain';

type EnemyMode = ecs.EnemyMode;

type Enemy = Box & {
  vx: number;
  vy: number;
  speed: number;
  dir: number;
  mode: EnemyMode;
  timer: number;
  alert: number;
  dead: boolean;
};

const NEXT: Record<EnemyMode, EnemyMode[]> = {
  patrol: ['patrol', 'chase', 'windup'],
  chase: ['patrol', 'chase', 'windup'],
  windup: ['windup', 'lunge'],
  lunge: ['lunge', 'recover'],
  recover: ['recover', 'patrol'],
};

const pos = fc.integer({ min: 0, max: 3000 });
const enemy = fc.record({
  x: pos,
  y: fc.integer({ min: 100, max: 1000 }),
  w: fc.constant(24),
  h: fc.constant(18),
  vx: fc.constant(0),
  vy: fc.constant(0),
  speed: fc.double({ min: 0.3, max: 1.5, noNaN: true }),
  dir: fc.constantFrom(-1, 1),
  mode: fc.constantFrom<EnemyMode>('patrol', 'chase', 'windup', 'lunge', 'recover'),
  timer: fc.integer({ min: 0, max: 200 }),
  alert: fc.integer({ min: 0, max: 90 }),
  dead: fc.constant(false),
});
const player = (x: number, y: number) => ({ x, y, w: 20, h: 44 });
const frame = fc.record({ x: pos, y: fc.integer({ min: 0, max: 1100 }), ready: fc.boolean() });

const entityOf = (slime: Enemy) => {
  const state = seedState({
    player: { x: 0, y: 0, w: 20, h: 44 },
    enemies: [slime],
    platforms: [],
  });
  const sim = ecs.spawnWorld(state);
  return { state, sim, entity: ecs.enemiesOf(state)[0] };
};

describe('updateEnemy', () => {
  it('only follows the patrol/chase -> windup -> lunge -> recover -> patrol cycle, never skipping a step', () => {
    fc.assert(
      fc.property(enemy, fc.array(frame, { maxLength: 300 }), (start, frames) => {
        const { state, sim, entity } = entityOf({ ...start });
        for (const { x, y, ready } of frames) {
          const before = ecs.brain(state, entity).mode;
          updateEnemy(sim, entity, player(x, y), ready);
          expect(NEXT[before]).toContain(ecs.brain(state, entity).mode);
        }
      })
    );
  });

  it('moves by exactly its speed, never faster than its own pace or a lunge, and keeps a unit direction', () => {
    fc.assert(
      fc.property(enemy, fc.array(frame, { maxLength: 300 }), (start, frames) => {
        const { state, sim, entity } = entityOf({ ...start });
        for (const { x, y, ready } of frames) {
          const before = ecs.body(state, entity).x;
          updateEnemy(sim, entity, player(x, y), ready);
          expect(ecs.body(state, entity).x - before).toBeCloseTo(ecs.velocity(state, entity).vx, 9);
          expect(Math.abs(ecs.velocity(state, entity).vx)).toBeLessThanOrEqual(
            Math.max(ecs.brain(state, entity).speed, LUNGE_SPEED) + 1e-9
          );
          expect([-1, 1]).toContain(ecs.brain(state, entity).dir);
          expect(ecs.brain(state, entity).alert).toBeGreaterThanOrEqual(0);
          expect(ecs.brain(state, entity).alert).toBeLessThanOrEqual(90);
        }
      })
    );
  });

  it('a started strike always plays out in full and ends back on patrol', () => {
    fc.assert(
      fc.property(enemy, frame, (start, { x, y, ready }) => {
        const { state, sim, entity } = entityOf({ ...start, mode: 'windup', timer: 25 });
        const seen: EnemyMode[] = [];
        for (let i = 0; i < 200 && ecs.brain(state, entity).mode !== 'patrol'; i++) {
          updateEnemy(sim, entity, player(x, y), ready);
          if (seen.at(-1) !== ecs.brain(state, entity).mode) seen.push(ecs.brain(state, entity).mode);
        }
        expect(seen).toEqual(['windup', 'lunge', 'recover', 'patrol']);
      })
    );
  });

  it('with the player far away and out of sight, it eventually just patrols', () => {
    fc.assert(
      fc.property(enemy, start => {
        const { state, sim, entity } = entityOf({ ...start, x: 100 });
        for (let i = 0; i < 400; i++)
          updateEnemy(sim, entity, player(ecs.body(state, entity).x + 2000, ecs.body(state, entity).y), true);
        expect(ecs.brain(state, entity).mode).toBe('patrol');
        expect(ecs.brain(state, entity).alert).toBe(0);
      })
    );
  });
});
