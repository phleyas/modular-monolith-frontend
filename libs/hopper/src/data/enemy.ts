import type { Enemy, Player } from './types';

const SIGHT = 280;
const HEARING = 70;
const MEMORY = 90;
const STRIKE_RANGE = 70;
const PATIENCE = 90;
const WINDUP = 25;
const LUNGE = 18;
const RECOVER = 40;
export const LUNGE_SPEED = 3;

// Slimes only notice the player in front of them (SIGHT) or very close (HEARING), and ignore a player
// standing well above them. They forget the player after MEMORY frames. While the player's sword is
// ready they keep their distance; they strike after a swing is spent, or when they run out of patience.
// A strike is windup (crouch) -> lunge -> recover (dazed), the player's opening.
const STRIKE_MODES = new Set<Enemy['mode']>(['windup', 'lunge', 'recover']);

// windup -> lunge -> recover -> patrol, one phase per expired timer
function advanceStrike(e: Enemy) {
  if (--e.timer > 0) return;
  if (e.mode === 'windup') Object.assign(e, { mode: 'lunge', timer: LUNGE, vx: e.dir * LUNGE_SPEED });
  else if (e.mode === 'lunge') Object.assign(e, { mode: 'recover', timer: RECOVER, vx: 0 });
  else Object.assign(e, { mode: 'patrol', alert: 0, timer: 0 });
}

function patrol(e: Enemy) {
  if (e.mode !== 'patrol') Object.assign(e, { mode: 'patrol', timer: 0 });
  if (--e.timer <= 0) {
    e.dir = -e.dir;
    e.timer = 120 + ((Math.abs(Math.round(e.x)) * 7) % 120);
  }
  e.vx = e.dir * e.speed;
}

function chase(e: Enemy, toward: number, dist: number, swordReady: boolean) {
  e.dir = toward;
  e.mode = 'chase';
  if (dist < STRIKE_RANGE && (!swordReady || e.timer > PATIENCE)) {
    Object.assign(e, { mode: 'windup', timer: WINDUP, vx: 0 });
  } else if (dist < STRIKE_RANGE + 20 && swordReady) {
    e.timer++;
    e.vx = 0;
  } else {
    e.vx = e.dir * e.speed;
  }
}

export function updateEnemy(e: Enemy, p: Player, swordReady: boolean): void {
  const dx = p.x + p.w / 2 - (e.x + e.w / 2);
  const toward = Math.sign(dx) || e.dir;
  const dist = Math.abs(dx);
  const above = p.y + p.h < e.y - 40;
  const sees = !above && (dist < HEARING || (toward === e.dir && dist < SIGHT));

  if (STRIKE_MODES.has(e.mode)) advanceStrike(e);
  else {
    e.alert = sees ? MEMORY : Math.max(0, e.alert - 1);
    if (e.alert === 0) patrol(e);
    else chase(e, toward, dist, swordReady);
  }
  e.x += e.vx;
}
