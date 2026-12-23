import fc from 'fast-check';
import { LUNGE_SPEED, updateEnemy } from './enemy';
import type { Enemy, EnemyMode, Player } from '../../../../../../shared/data/types';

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
const player = (x: number, y: number): Player => ({
  x,
  y,
  w: 20,
  h: 44,
  vx: 0,
  vy: 0,
  ground: true,
  facing: 1,
  walk: 0,
  run: 0,
  hearts: 3,
  hurt: 0,
  hang: 0,
});
const frame = fc.record({ x: pos, y: fc.integer({ min: 0, max: 1100 }), ready: fc.boolean() });

describe('updateEnemy', () => {
  it('only follows the patrol/chase -> windup -> lunge -> recover -> patrol cycle, never skipping a step', () => {
    fc.assert(
      fc.property(enemy, fc.array(frame, { maxLength: 300 }), (start, frames) => {
        const slime: Enemy = { ...start };
        for (const { x, y, ready } of frames) {
          const before = slime.mode;
          updateEnemy(slime, player(x, y), ready);
          expect(NEXT[before]).toContain(slime.mode);
        }
      })
    );
  });

  it('moves by exactly its speed, never faster than its own pace or a lunge, and keeps a unit direction', () => {
    fc.assert(
      fc.property(enemy, fc.array(frame, { maxLength: 300 }), (start, frames) => {
        const slime: Enemy = { ...start };
        for (const { x, y, ready } of frames) {
          const before = slime.x;
          updateEnemy(slime, player(x, y), ready);
          expect(slime.x - before).toBeCloseTo(slime.vx, 9);
          expect(Math.abs(slime.vx)).toBeLessThanOrEqual(Math.max(slime.speed, LUNGE_SPEED) + 1e-9);
          expect([-1, 1]).toContain(slime.dir);
          expect(slime.alert).toBeGreaterThanOrEqual(0);
          expect(slime.alert).toBeLessThanOrEqual(90);
        }
      })
    );
  });

  it('a started strike always plays out in full and ends back on patrol', () => {
    fc.assert(
      fc.property(enemy, frame, (start, { x, y, ready }) => {
        const slime: Enemy = { ...start, mode: 'windup', timer: 25 };
        const seen: EnemyMode[] = [];
        for (let i = 0; i < 200 && slime.mode !== 'patrol'; i++) {
          updateEnemy(slime, player(x, y), ready);
          if (seen.at(-1) !== slime.mode) seen.push(slime.mode);
        }
        expect(seen).toEqual(['windup', 'lunge', 'recover', 'patrol']);
      })
    );
  });

  it('with the player far away and out of sight, it eventually just patrols', () => {
    fc.assert(
      fc.property(enemy, start => {
        const slime: Enemy = { ...start, x: 100 };
        for (let i = 0; i < 400; i++) updateEnemy(slime, player(slime.x + 2000, slime.y), true);
        expect(slime.mode).toBe('patrol');
        expect(slime.alert).toBe(0);
      })
    );
  });
});
