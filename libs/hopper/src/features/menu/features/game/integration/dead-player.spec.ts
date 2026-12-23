import { initialState, step } from '../game';
import { groundPieces } from '../../../../../shared/data/level';
import { idle } from '../../../../../test-helpers';

describe('dead player', () => {
  it('is knocked clear of the slime and stays put', () => {
    const state = initialState(1);
    state.platforms = groundPieces();
    state.holes = [];
    const player = state.player;
    Object.assign(player, { x: 400, y: state.platforms[0].y - player.h, ground: true, hearts: 1, hurt: 0 });
    state.enemies = [{ ...state.enemies[0], x: 400, y: state.platforms[0].y - state.enemies[0].h, vx: 0, dead: false }];
    for (let i = 0; i < 5 && state.status === 'play'; i++) step(state, idle);
    expect(state.status).toBe('dead');
    const heartsAtDeath = player.hearts;
    for (let i = 0; i < 60; i++) step(state, idle);
    expect(player.hearts).toBe(heartsAtDeath);
    expect(state.enemies.every(enemy => enemy.mode === 'patrol' && enemy.vx === 0)).toBe(true);
    expect(Math.abs(player.x - 400)).toBeGreaterThan(state.enemies[0].w);
  });
});
