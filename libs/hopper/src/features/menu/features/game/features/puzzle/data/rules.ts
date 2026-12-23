import { LEVEL_H, LEVEL_W } from '../../../../../../../shared/data/constants';
import { overlaps, overlapsAny, pushedAside } from '../../../../../../../shared/data/rules';
import type { Box, GameState } from '../../../../../../../shared/data/types';

function toggleGrab(state: GameState, blocked: (box: Box) => boolean) {
  const player = state.player;
  const held = state.cubes.find(cube => cube.held);
  if (!held) {
    const near = { x: player.x - 10, y: player.y, w: player.w + 20, h: player.h };
    const pick = state.cubes.find(cube => player.y + player.h > cube.y + 2 && overlaps(near, cube));
    if (pick) pick.held = true;
    return;
  }
  const drop = {
    ...held,
    x: player.facing > 0 ? player.x + player.w + 2 : player.x - held.w - 2,
    y: player.y + player.h - held.h,
  };
  if (!blocked(drop)) Object.assign(held, drop, { held: false, vy: 0 });
}

function pushCube(state: GameState, cube: Box, blocked: (cube: Box) => boolean) {
  const player = state.player;
  if (!player.vx || !overlaps(player, cube) || player.y + player.h <= cube.y + 4) return;
  const x = cube.x;
  cube.x = Math.min(Math.max(cube.x + player.vx, 0), LEVEL_W - cube.w);
  if (blocked(cube)) cube.x = x;
}

export function updateCubes(state: GameState, grab: boolean) {
  const player = state.player;
  const fixed = [...state.platforms, state.shelf, ...(state.open ? [] : [state.gate])];
  const blocked = (box: Box) => overlapsAny(box, fixed);
  if (grab && !state.grabbed) toggleGrab(state, blocked);
  state.grabbed = grab;
  for (const cube of state.cubes) {
    if (cube.held) {
      Object.assign(cube, { x: player.x + player.w / 2 - cube.w / 2, y: player.y - cube.h - 2, vy: 0 });
      continue;
    }
    pushCube(state, cube, blocked);
    settleCube(cube, fixed);
    if (cube.y > LEVEL_H) Object.assign(cube, { x: state.shelf.x - 60, y: state.shelf.y - 100, vy: 0 });
  }
}

function settleCube(cube: GameState['cubes'][number], fixed: Box[]) {
  cube.vy += 0.5;
  cube.y += cube.vy;
  for (const solid of fixed) {
    if (!overlaps(cube, solid)) continue;
    if (cube.y + cube.h - cube.vy <= solid.y + 1) {
      cube.y = solid.y - cube.h;
      cube.vy = 0;
    } else cube.x = pushedAside(cube, solid);
  }
}

export const platesPressed = (state: GameState) =>
  state.plates.every(plate => state.cubes.some(cube => !cube.held && overlaps(cube, plate)));
