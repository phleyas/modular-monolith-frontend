import { initialState, step } from '../game';
import { groundPieces } from '../../../../../shared/data/level';
import { idle } from '../../../../../test-helpers';

describe('moss platforms', () => {
  it('drift side to side and carry whoever stands on them', () => {
    const state = initialState(1);
    state.enemies = [];
    const moss = { x: 500, y: 800, w: 96, h: 16, kind: 'moss' as const };
    state.platforms = [...groundPieces(), moss];
    Object.assign(state.player, { x: 530, y: 800 - state.player.h, vx: 0, vy: 0, ground: true });
    const xs = new Set<number>();
    for (let frame = 0; frame < 240; frame++) {
      step(state, idle);
      xs.add(moss.x);
      expect(state.player.x - moss.x).toBe(30);
      expect(state.player.y + state.player.h).toBe(moss.y);
    }
    expect(Math.min(...xs)).toBeLessThan(480);
    expect(Math.max(...xs)).toBeGreaterThan(520);
    expect(moss.x).toBe(500);
  });
});

describe('ledge platforms', () => {
  it('bob up and down and carry whoever stands on them', () => {
    const state = initialState(1);
    state.enemies = [];
    const ledge = { x: 500, y: 800, w: 64, h: 8, kind: 'ledge' as const };
    state.platforms = [...groundPieces(), ledge];
    Object.assign(state.player, { x: 520, y: 800 - state.player.h, vx: 0, vy: 0, ground: true });
    const ys = new Set<number>();
    for (let frame = 0; frame < 240; frame++) {
      step(state, idle);
      ys.add(ledge.y);
      expect(state.player.y + state.player.h).toBe(ledge.y);
      expect(state.player.x).toBe(520);
    }
    expect(Math.min(...ys)).toBeLessThan(780);
    expect(Math.max(...ys)).toBeGreaterThan(820);
    expect(ledge.y).toBe(800);
  });
});
