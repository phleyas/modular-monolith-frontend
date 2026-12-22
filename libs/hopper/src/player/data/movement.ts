import { LEVEL_W } from '../../shared/data/constants';
import { CLIMB_FRAMES, HANG_DROP, overlaps, overlapsAny, SWING } from '../../shared/data/rules';
import type { Box, GameState, Input, Player } from '../../shared/data/types';

export const MAX_HEARTS = 3;
const ease = (progress: number) => {
  const clamped = Math.min(1, Math.max(0, progress));
  return clamped * clamped * (3 - 2 * clamped);
};
const swordBox = (player: Player): Box => ({
  x: player.facing > 0 ? player.x + player.w : player.x - 34,
  y: player.y + 6,
  w: 34,
  h: 14,
});

function climbStep(player: Player, climb: NonNullable<Player['climb']>) {
  const progress = ++climb.t / CLIMB_FRAMES;
  player.y = climb.y0 + (climb.y - climb.y0) * ease(progress / 0.7);
  player.x = climb.x0 + (climb.x - climb.x0) * ease((progress - 0.55) / 0.45);
  if (progress >= 1) Object.assign(player, { hang: 0, climb: undefined, ground: true });
  player.vx = player.vy = 0;
}

function holdsOn(player: Player, dir: number) {
  if (player.climb) {
    climbStep(player, player.climb);
    return true;
  }
  if (dir && dir !== player.facing) {
    player.hang = 0;
    return false;
  }
  player.hang++;
  Object.assign(player, { vx: 0, vy: 0, run: 0 });
  return true;
}

export function updateRun(player: Player, input: Input) {
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (player.hang && holdsOn(player, dir)) return;
  if (dir) player.run += (1 - player.run) * 0.05;
  else if (player.ground) player.run = 0;
  player.vx = dir * 3.5 * (0.4 + 0.6 * player.run);
  if (player.vx) player.facing = Math.sign(player.vx);
  player.walk += ((player.ground && player.vx !== 0 ? 1 : 0) - player.walk) * 0.2;
  if (input.jump && player.ground) {
    player.vy = -11;
    player.ground = false;
  }
  player.vy += 0.5;
}

export const stepX = (player: Player) => {
  player.x = Math.min(Math.max(0, player.x + player.vx), LEVEL_W - player.w);
};

export function collidePlayer(state: GameState, input: Input) {
  const player = state.player;
  if (player.climb) return;
  const solids = [
    ...state.platforms,
    state.shelf,
    ...state.cubes.filter(cube => !cube.held),
    ...(state.open ? [] : [state.gate]),
  ];
  for (const solid of solids)
    if (overlaps(player, solid)) player.x = player.vx > 0 ? solid.x - player.w : solid.x + solid.w;
  moveVertically(player, solids);
  if (player.hang) mantle(state, input);
  else grabLedge(state, (input.right ? 1 : 0) - (input.left ? 1 : 0));
}

function moveVertically(player: Player, solids: Box[]) {
  player.y += player.vy;
  player.ground = false;
  for (const solid of solids) {
    if (!overlaps(player, solid)) continue;
    if (player.vy > 0) {
      player.y = solid.y - player.h;
      player.ground = true;
    } else player.y = solid.y + solid.h;
    player.vy = 0;
  }
}

function mantle(state: GameState, input: Input) {
  const player = state.player;
  if (player.hang < 6 || !(input.jump || (player.facing > 0 ? input.right : input.left))) return;
  const ledge = [...state.platforms, state.shelf].find(
    platform =>
      player.y === platform.y + HANG_DROP &&
      Math.abs(player.facing > 0 ? platform.x - player.x - player.w : player.x - platform.x - platform.w) <= 1
  );
  if (!ledge) return;
  const up = {
    x: player.facing > 0 ? ledge.x : ledge.x + ledge.w - player.w,
    y: ledge.y - player.h,
    w: player.w,
    h: player.h,
  };
  if (overlapsAny(up, [...state.platforms, state.shelf])) return;
  player.climb = { x0: player.x, y0: player.y, x: up.x, y: up.y, t: 0 };
}

function grabLedge(state: GameState, dir: number) {
  const player = state.player;
  if (player.ground || player.vy <= 0) return;
  for (const platform of [...state.platforms, state.shelf]) {
    const side = dir || player.facing;
    const gap = side > 0 ? platform.x - (player.x + player.w) : player.x - (platform.x + platform.w);
    const reach = player.y - platform.y - HANG_DROP;
    if (gap >= -6 && gap <= 14 && reach >= -14 && reach <= 10 + player.vy) {
      const x = side > 0 ? platform.x - player.w : platform.x + platform.w;
      Object.assign(player, { hang: 1, facing: side, vx: 0, vy: 0, x, y: platform.y + HANG_DROP });
      return;
    }
  }
}

export function swingSword(state: GameState, attack: boolean) {
  state.cooldown--;
  if (attack && state.cooldown <= 0) state.cooldown = SWING * 2;
  if (state.cooldown <= SWING) return;
  const blade = swordBox(state.player);
  for (const enemy of state.enemies)
    if (!enemy.dead && overlaps(blade, enemy)) {
      enemy.dead = true;
      state.score += 50;
    }
}
