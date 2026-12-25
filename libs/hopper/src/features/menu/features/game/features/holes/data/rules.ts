import { overlapsAny } from '../../../../../../../shared/data/rules';
import type { Box, GameState, Hole } from '../../../../../../../shared/data/types';
import { HOLE_W } from '../../../../../../../shared/data/level';

const HOLE_POP_SPEED = 9;

type Launch = (state: GameState, body: Box, exit: Box) => void;

export function throughHoles(state: GameState, launch: Launch) {
  const wandering = state.enemies.filter(enemy => !enemy.dead && enemy.mode === 'patrol');
  const bodies = [state.player, ...state.cubes.filter(cube => !cube.held), ...wandering];
  const mouths = (state.holes ?? []).flatMap(hole => [hole, { from: hole.to, to: hole.from }]);
  const walls = [...state.platforms, state.shelf];
  for (const body of bodies)
    for (const { from, to } of mouths)
      if (onMouth(body, from)) teleport(state, body, exitSpot(body, from, to, walls), to, launch);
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

function teleport(state: GameState, body: Box & { vy: number }, spot: Box, to: Hole['to'], launch: Launch) {
  Object.assign(body, { x: spot.x, y: spot.y, vy: -HOLE_POP_SPEED });
  launch(state, body, { x: Math.min(to.x, spot.x), y: spot.y, w: HOLE_W + body.w + 2, h: body.h });
  if (body !== state.player) return;
  Object.assign(state.player, { ground: false, hang: 0, cling: 0, climb: undefined });
  const held = state.cubes.find(cube => cube.held);
  if (held) Object.assign(held, { x: body.x + body.w / 2 - held.w / 2, y: body.y - held.h - 2 });
}
