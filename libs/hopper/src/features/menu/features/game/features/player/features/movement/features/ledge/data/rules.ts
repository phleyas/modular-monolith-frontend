import { CLIMB_FRAMES, HANG_DROP, overlapsAny } from '../../../../../../../../../../../shared/data/rules';
import type { GameState, Input, Player } from '../../../../../../../../../../../shared/data/types';

const ease = (progress: number) => {
  const clamped = Math.min(1, Math.max(0, progress));
  return clamped * clamped * (3 - 2 * clamped);
};

function climbStep(player: Player, climb: NonNullable<Player['climb']>) {
  const progress = ++climb.t / CLIMB_FRAMES;
  player.y = climb.y0 + (climb.y - climb.y0) * ease(progress / 0.7);
  player.x = climb.x0 + (climb.x - climb.x0) * ease((progress - 0.55) / 0.45);
  if (progress >= 1) Object.assign(player, { hang: 0, climb: undefined, ground: true });
  player.vx = player.vy = 0;
}

export function holdsOn(player: Player, dir: number) {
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

export function mantle(state: GameState, input: Input) {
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

export function grabLedge(state: GameState, dir: number) {
  const player = state.player;
  if (player.ground || player.vy <= 0) return;
  const solids = [...state.platforms, state.shelf];
  for (const platform of solids) {
    const side = dir || player.facing;
    const gap = side > 0 ? platform.x - (player.x + player.w) : player.x - (platform.x + platform.w);
    const reach = player.y - platform.y - HANG_DROP;
    // a top covered by more solid (a rock face going on up) is no ledge to hang from
    const covered = solids.some(
      other => other.y + other.h === platform.y && other.x < platform.x + platform.w && other.x + other.w > platform.x
    );
    if (!covered && gap >= -6 && gap <= 14 && reach >= -14 && reach <= 10 + player.vy) {
      const x = side > 0 ? platform.x - player.w : platform.x + platform.w;
      if (overlapsAny({ x, y: platform.y + HANG_DROP, w: player.w, h: player.h }, solids)) continue;
      Object.assign(player, { hang: 1, facing: side, vx: 0, vy: 0, x, y: platform.y + HANG_DROP });
      return;
    }
  }
}
