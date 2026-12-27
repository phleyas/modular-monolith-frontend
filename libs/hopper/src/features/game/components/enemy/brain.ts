import type { Box } from '../../../../shared/level/types';
import * as ecs from '../../data/world';

const SIGHT = 280;
const HEARING = 70;
const MEMORY = 90;
const STRIKE_RANGE = 70;
const PATIENCE = 90;
const WINDUP = 25;
const LUNGE = 18;
export const RECOVER = 40;
export const LUNGE_SPEED = 3;

const STRIKE_MODES = new Set(['windup', 'lunge', 'recover']);

function advanceStrike(sim: ecs.Sim, enemy: ecs.Entity) {
  const brain = ecs.brain(sim.state, enemy);
  if (--brain.timer > 0) return;
  if (brain.mode === 'windup') {
    brain.mode = 'lunge';
    brain.timer = LUNGE;
    ecs.velocity(sim.state, enemy).vx = brain.dir * LUNGE_SPEED;
  } else if (brain.mode === 'lunge') {
    brain.mode = 'recover';
    brain.timer = RECOVER;
    ecs.velocity(sim.state, enemy).vx = 0;
  } else {
    brain.mode = 'patrol';
    brain.alert = 0;
    brain.timer = 0;
  }
}

function patrol(sim: ecs.Sim, enemy: ecs.Entity) {
  const brain = ecs.brain(sim.state, enemy);
  if (brain.mode !== 'patrol') {
    brain.mode = 'patrol';
    brain.timer = 0;
  }
  if (--brain.timer <= 0) {
    brain.dir = -brain.dir;
    brain.timer = 120 + ((Math.abs(Math.round(ecs.body(sim.state, enemy).x)) * 7) % 120);
  }
  ecs.velocity(sim.state, enemy).vx = brain.dir * brain.speed;
}

function chase(sim: ecs.Sim, enemy: ecs.Entity, toward: number, dist: number, swordReady: boolean) {
  const brain = ecs.brain(sim.state, enemy);
  brain.dir = toward;
  brain.mode = 'chase';
  if (dist < STRIKE_RANGE && (!swordReady || brain.timer > PATIENCE)) {
    brain.mode = 'windup';
    brain.timer = WINDUP;
    ecs.velocity(sim.state, enemy).vx = 0;
  } else if (dist < STRIKE_RANGE + 20 && swordReady) {
    brain.timer++;
    ecs.velocity(sim.state, enemy).vx = 0;
  } else {
    ecs.velocity(sim.state, enemy).vx = brain.dir * brain.speed;
  }
}

export function updateEnemy(sim: ecs.Sim, enemy: ecs.Entity, player: Box, swordReady: boolean): void {
  const brain = ecs.brain(sim.state, enemy);
  const body = ecs.body(sim.state, enemy);
  const dx = player.x + player.w / 2 - (body.x + body.w / 2);
  const toward = Math.sign(dx) || brain.dir;
  const dist = Math.abs(dx);
  const above = player.y + player.h < body.y - 40;
  const sees = !above && (dist < HEARING || (toward === brain.dir && dist < SIGHT));

  if (STRIKE_MODES.has(brain.mode)) advanceStrike(sim, enemy);
  else {
    brain.alert = sees ? MEMORY : Math.max(0, brain.alert - 1);
    if (brain.alert === 0) patrol(sim, enemy);
    else chase(sim, enemy, toward, dist, swordReady);
  }
  body.x += ecs.velocity(sim.state, enemy).vx;
}
