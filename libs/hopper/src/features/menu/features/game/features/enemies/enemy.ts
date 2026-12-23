import type { Enemy, Player } from '../../../../../../shared/data/types';

const SIGHT = 280;
const HEARING = 70;
const MEMORY = 90;
const STRIKE_RANGE = 70;
const PATIENCE = 90;
const WINDUP = 25;
const LUNGE = 18;
export const RECOVER = 40;
export const LUNGE_SPEED = 3;

const STRIKE_MODES = new Set<Enemy['mode']>(['windup', 'lunge', 'recover']);

function advanceStrike(enemy: Enemy) {
  if (--enemy.timer > 0) return;
  if (enemy.mode === 'windup') Object.assign(enemy, { mode: 'lunge', timer: LUNGE, vx: enemy.dir * LUNGE_SPEED });
  else if (enemy.mode === 'lunge') Object.assign(enemy, { mode: 'recover', timer: RECOVER, vx: 0 });
  else Object.assign(enemy, { mode: 'patrol', alert: 0, timer: 0 });
}

function patrol(enemy: Enemy) {
  if (enemy.mode !== 'patrol') Object.assign(enemy, { mode: 'patrol', timer: 0 });
  if (--enemy.timer <= 0) {
    enemy.dir = -enemy.dir;
    enemy.timer = 120 + ((Math.abs(Math.round(enemy.x)) * 7) % 120);
  }
  enemy.vx = enemy.dir * enemy.speed;
}

function chase(enemy: Enemy, toward: number, dist: number, swordReady: boolean) {
  enemy.dir = toward;
  enemy.mode = 'chase';
  if (dist < STRIKE_RANGE && (!swordReady || enemy.timer > PATIENCE)) {
    Object.assign(enemy, { mode: 'windup', timer: WINDUP, vx: 0 });
  } else if (dist < STRIKE_RANGE + 20 && swordReady) {
    enemy.timer++;
    enemy.vx = 0;
  } else {
    enemy.vx = enemy.dir * enemy.speed;
  }
}

export function updateEnemy(enemy: Enemy, player: Player, swordReady: boolean): void {
  const dx = player.x + player.w / 2 - (enemy.x + enemy.w / 2);
  const toward = Math.sign(dx) || enemy.dir;
  const dist = Math.abs(dx);
  const above = player.y + player.h < enemy.y - 40;
  const sees = !above && (dist < HEARING || (toward === enemy.dir && dist < SIGHT));

  if (STRIKE_MODES.has(enemy.mode)) advanceStrike(enemy);
  else {
    enemy.alert = sees ? MEMORY : Math.max(0, enemy.alert - 1);
    if (enemy.alert === 0) patrol(enemy);
    else chase(enemy, toward, dist, swordReady);
  }
  enemy.x += enemy.vx;
}
