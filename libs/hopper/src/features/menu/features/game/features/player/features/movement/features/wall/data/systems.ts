import { HANG_DROP, overlapsAny } from '../../../../../../../../../../../shared/data/rules';
import type { Input, Platform, Player } from '../../../../../../../../../../../shared/data/types';
import * as ecs from '../../../../../../../../../../../shared/ecs/world';

export const CLIMB_SPEED = 2.2;
export const SLIDE_SPEED = 0.8;
const LEAP_SPEED = 9;

const onFace = (player: Player, wall: Platform) =>
  wall.kind === 'rock' && (player.facing > 0 ? wall.x === player.x + player.w : wall.x + wall.w === player.x);

// the rock beside the player, followed up through any rock stacked on it, so the face climbs past the joins
const wallBeside = (sim: ecs.Sim, player: Player): Platform | undefined => {
  const platforms = ecs.platforms(sim);
  let wall = platforms.find(
    rock => onFace(player, rock) && player.y + player.h > rock.y && player.y + player.h / 2 < rock.y + rock.h
  );
  const above = (top: Platform) => platforms.find(rock => onFace(player, rock) && rock.y + rock.h === top.y);
  for (let next = wall && above(wall); next; next = above(next)) wall = next;
  return wall;
};

// on the wall: ↑ (jump) climbs, toward holds still, nothing slides down slowly, away lets go, away + jump leaps off
export function holdsWall(player: Player, input: Input) {
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir === -player.facing) {
    player.cling = 0;
    if (input.jump) player.vy = -LEAP_SPEED;
    return false;
  }
  player.cling = (player.cling ?? 0) + 1;
  const slide = dir ? 0 : SLIDE_SPEED;
  Object.assign(player, { vx: 0, run: 0, vy: input.jump ? -CLIMB_SPEED : slide });
  return true;
}

export function gripWall(sim: ecs.Sim, dir: number) {
  const player = ecs.player(sim);
  if (player.ground || player.hang || !dir || dir !== player.facing) return;
  const wall = wallBeside(sim, player);
  if (wall && player.y >= wall.y + HANG_DROP) player.cling = 1;
}

export function followWall(sim: ecs.Sim) {
  const player = ecs.player(sim);
  const wall = !player.ground && wallBeside(sim, player);
  if (!wall) {
    player.cling = 0;
    return;
  }
  if (player.y >= wall.y + HANG_DROP) return;
  player.y = wall.y + HANG_DROP;
  const above = {
    x: player.facing > 0 ? wall.x : wall.x + wall.w - player.w,
    y: wall.y - player.h,
    w: player.w,
    h: player.h,
  };
  // at the top the wall turns into a ledge, so the normal mantle pulls the player up
  if (!overlapsAny(above, ecs.ledges(sim)))
    Object.assign(player, { cling: 0, hang: 1, vy: 0 });
}
