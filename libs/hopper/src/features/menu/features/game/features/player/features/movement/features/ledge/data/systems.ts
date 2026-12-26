import { CLIMB_FRAMES, HANG_DROP, overlapsAny } from '../../../../../../../../../../../shared/data/rules';
import type { Box, Input, Player } from '../../../../../../../../../../../shared/data/types';
import * as ecs from '../../../../../../../../../../../shared/ecs/world';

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

const ledgesOf = (sim: ecs.Sim) => ecs.ledges(sim);

export function mantle(sim: ecs.Sim, input: Input) {
  const solids = ledgesOf(sim);
  const player = ecs.player(sim);
  if (player.hang < 6 || !(input.jump || (player.facing > 0 ? input.right : input.left))) return;
  const ledge = solids.find(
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
  if (overlapsAny(up, solids)) return;
  player.climb = { x0: player.x, y0: player.y, x: up.x, y: up.y, t: 0 };
}

const inReach = (gap: number, reach: number, vy: number) => gap >= -6 && gap <= 14 && reach >= -14 && reach <= 10 + vy;

const coveredTop = (solids: readonly Box[], platform: Box) => {
  for (const other of solids)
    if (other.y + other.h === platform.y && other.x < platform.x + platform.w && other.x + other.w > platform.x)
      return true;
  return false;
};

function tryHang(sim: ecs.Sim, player: Player, platform: Box, side: number, solids: readonly Box[]) {
  const probe = sim.scratch.probe;
  probe.x = side > 0 ? platform.x - player.w : platform.x + platform.w;
  probe.y = platform.y + HANG_DROP;
  probe.w = player.w;
  probe.h = player.h;
  if (overlapsAny(probe, solids)) return false;
  Object.assign(player, { hang: 1, facing: side, vx: 0, vy: 0, x: probe.x, y: platform.y + HANG_DROP });
  return true;
}

export function grabLedge(sim: ecs.Sim, dir: number) {
  const solids = ledgesOf(sim);
  const player = ecs.player(sim);
  if (player.ground || player.vy <= 0) return;
  for (const platform of solids) {
    const side = dir || player.facing;
    const gap = side > 0 ? platform.x - (player.x + player.w) : player.x - (platform.x + platform.w);
    const reach = player.y - platform.y - HANG_DROP;
    if (!inReach(gap, reach, player.vy) || coveredTop(solids, platform)) continue;
    if (tryHang(sim, player, platform, side, solids)) return;
  }
}
