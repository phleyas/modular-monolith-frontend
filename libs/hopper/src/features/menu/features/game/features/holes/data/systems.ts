import { overlapsAny } from '../../../../../../../shared/data/rules';
import type { Box, Hole } from '../../../../../../../shared/data/types';
import { HOLE_W } from '../../../../../../../shared/data/level';
import * as ecs from '../../../../../../../shared/ecs/world';

const HOLE_POP_SPEED = 9;

type Launch = (sim: ecs.Sim, body: Box, exit: Box) => void;

export function holeSystem(sim: ecs.Sim, launch: Launch) {
  if (!sim.lists.holes.length) return;
  const player = ecs.player(sim);
  const walls = ecs.ledges(sim);
  enterHoles(sim, player, walls, launch);
  for (const cube of sim.lists.cubes) if (!cube.held) enterHoles(sim, cube, walls, launch);
  for (const enemy of sim.lists.enemies)
    if (!enemy.dead && enemy.mode === 'patrol') enterHoles(sim, enemy, walls, launch);
}

function enterHoles(sim: ecs.Sim, body: Box & { vy: number }, walls: Box[], launch: Launch) {
  for (const { from, to } of sim.lists.mouths)
    if (onMouth(body, from)) teleport(sim, body, exitSpot(body, from, to, walls), to, launch);
}

const onMouth = (body: Box & { vy: number }, from: Hole['from']) => {
  const mid = body.x + body.w / 2;
  return body.vy === 0 && body.y + body.h === from.y && mid >= from.x && mid <= from.x + HOLE_W;
};

function exitSpot(body: Box, from: Hole['from'], to: Hole['to'], walls: Box[]) {
  const side = body.x + body.w / 2 < from.x + HOLE_W / 2 ? 1 : -1;
  const out = (direction: number) => ({
    x: direction > 0 ? to.x + HOLE_W + 2 : to.x - body.w - 2,
    y: to.y - body.h,
    w: body.w,
    h: body.h,
  });
  return overlapsAny(out(side), walls) ? out(-side) : out(side);
}

function teleport(sim: ecs.Sim, body: Box & { vy: number }, spot: Box, to: Hole['to'], launch: Launch) {
  Object.assign(body, { x: spot.x, y: spot.y, vy: -HOLE_POP_SPEED });
  launch(sim, body, { x: Math.min(to.x, spot.x), y: spot.y, w: HOLE_W + body.w + 2, h: body.h });
  const player = ecs.player(sim);
  if (body !== player) return;
  Object.assign(player, { ground: false, hang: 0, cling: 0, climb: undefined });
  const held = ecs.fillHeld(sim)[0];
  if (held) Object.assign(held, { x: body.x + body.w / 2 - held.w / 2, y: body.y - held.h - 2 });
}
