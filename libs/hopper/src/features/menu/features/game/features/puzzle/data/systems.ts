import { GROUND, LEVEL_H, widthOf } from '../../../../../../../shared/data/constants';
import {
  endHop,
  hopOf,
  isHopping,
  overlaps,
  overlapsAny,
  pushedAside,
  setSlide,
  slideOf,
  startHop,
  startPushing,
  stopPushing,
} from '../../../../../../../shared/data/rules';
import type { Box } from '../../../../../../../shared/data/types';
import * as ecs from '../../../../../../../shared/ecs/world';

type Cube = ReturnType<typeof ecs.cubes>[number];

const restsOn = (top: Box, bottom: Box) =>
  Math.abs(top.y + top.h - bottom.y) <= 2 && top.x < bottom.x + bottom.w && top.x + top.w > bottom.x;

function stackFrom(cubes: Cube[], bottom: Cube) {
  const stack = [bottom];
  for (let top = bottom; ;) {
    const next = cubes.find(cube => !stack.includes(cube) && restsOn(cube, top));
    if (!next) return stack;
    stack.push(next);
    top = next;
  }
}

const heldStack = (sim: ecs.Sim) => ecs.fillHeld(sim).sort((a, b) => b.y - a.y);

export const MAX_HELD = 2;

function pickOf(sim: ecs.Sim, held: Cube[]) {
  if (held.length >= MAX_HELD) return undefined;
  const player = ecs.player(sim);
  const cubes = sim.lists.cubes.filter(cube => !cube.held);
  const near = { x: player.x - 10, y: player.y, w: player.w + 20, h: player.h };
  const underfoot = cubes.find(cube => restsOn(player, cube));
  const beside = cubes.filter(cube => player.y + player.h > cube.y + 2 && overlaps(near, cube));
  const reach = underfoot && !beside.length ? [underfoot] : beside;
  reach.sort((a, b) => b.y - a.y);
  return reach[0];
}

export const grabAction = (sim: ecs.Sim) => {
  const held = heldStack(sim);
  return pickOf(sim, held) || !held.length ? 'grab' : 'drop';
};

function toggleGrab(sim: ecs.Sim, blocked: (box: Box) => boolean) {
  const player = ecs.player(sim);
  const cubes = ecs.cubes(sim);
  const held = heldStack(sim);
  const pick = pickOf(sim, held);
  if (pick) {
    for (const cube of stackFrom(cubes, pick).slice(0, MAX_HELD - held.length)) cube.held = true;
    return;
  }
  if (!held.length) return;
  const cube = held.at(-1);
  if (!cube) return;
  const drop = {
    ...cube,
    x: player.facing > 0 ? player.x + player.w + 2 : player.x - cube.w - 2,
    y: player.y + player.h - cube.h,
  };
  for (let under = sim.lists.cubes.find(other => !other.held && overlaps(drop, other)); under;) {
    drop.y = under.y - drop.h;
    under = sim.lists.cubes.find(other => !other.held && overlaps(drop, other));
  }
  if (!blocked(drop)) Object.assign(cube, drop, { held: false, vy: 0 });
}

function pushCube(sim: ecs.Sim, cube: Box, blocked: (cube: Box) => boolean) {
  const player = ecs.player(sim);
  if (!player.vx || !overlaps(player, cube) || player.y + player.h <= cube.y + 4) return;
  startPushing(player);
  const x = cube.x;
  cube.x = Math.min(Math.max(cube.x + player.vx, 0), widthOf(sim.state) - cube.w);
  if (blocked(cube)) cube.x = x;
}

const blockedBy = (box: Box, fixed: readonly Box[], others?: Box[]) =>
  overlapsAny(box, fixed) || (!!others && overlapsAny(box, others));

export function cubeSystem(sim: ecs.Sim, grab: boolean, others?: Box[]) {
  const player = ecs.player(sim);
  const cubes = ecs.cubes(sim);
  const fixed = ecs.fixedOf(sim);
  const blocked = (box: Box) => blockedBy(box, fixed, others);
  if (grab && !sim.state.grabbed) toggleGrab(sim, blocked);
  sim.state.grabbed = grab;
  stopPushing(player);
  let top = player.y - 2;
  for (const cube of heldStack(sim)) {
    top -= cube.h;
    Object.assign(cube, { x: player.x + player.w / 2 - cube.w / 2, y: top, vy: 0 });
  }
  for (const cube of cubes) {
    if (cube.held) {
      endHop(cube);
      setSlide(cube, 0);
      continue;
    }
    if (!isHopping(cube)) pushCube(sim, cube, blocked);
    slide(cube, blocked, widthOf(sim.state));
    settleCube(cube, fixed, cubes);
    hopOut(sim, cube, blocked);
  }
}

const SLIDE_FRICTION = 0.85;

function slide(cube: Cube, blocked: (box: Box) => boolean, levelW: number) {
  const vx = slideOf(cube);
  if (!vx) return;
  const x = cube.x;
  cube.x = Math.min(Math.max(cube.x + vx, 0), levelW - cube.w);
  setSlide(cube, blocked(cube) || cube.x === x ? 0 : vx * SLIDE_FRICTION);
  if (blocked(cube)) cube.x = x;
}

const GRAVITY = 0.5;
const HOP_SPEED = 12;

function hopOut(sim: ecs.Sim, cube: Cube, blocked: (box: Box) => boolean) {
  if (cube.y > LEVEL_H) fallOut(sim, cube);
  else driftHop(sim, cube, blocked);
}

function fallOut(sim: ecs.Sim, cube: Cube) {
  setSlide(cube, 0);
  const to = pitEdge(sim, cube);
  if (to === undefined) {
    endHop(cube);
    const shelf = ecs.shelf(sim);
    if (shelf) Object.assign(cube, { x: shelf.x - 60, y: shelf.y - 100, vy: 0 });
    return;
  }
  Object.assign(cube, { y: LEVEL_H, vy: -HOP_SPEED });
  startHop(cube, to);
}

function driftHop(sim: ecs.Sim, cube: Cube, blocked: (box: Box) => boolean) {
  const hop = hopOf(cube);
  if (hop && hop.drift === undefined && cube.y + cube.h <= GROUND)
    hop.drift = ((hop.to - cube.x) * GRAVITY) / (-2 * cube.vy);
  if (hop?.drift === undefined) return;
  const x = cube.x;
  cube.x += Math.abs(hop.to - cube.x) < Math.abs(hop.drift) ? hop.to - cube.x : hop.drift;
  if (blocked(cube)) cube.x = x;
  if (cube.vy > 0) hop.falling = true;
  else if (hop.falling && cube.vy === 0 && !overlaps(cube, ecs.player(sim))) endHop(cube);
}

function pitEdge(sim: ecs.Sim, cube: Cube) {
  const mid = cube.x + cube.w / 2;
  let left: (typeof sim.lists.floors)[number] | undefined;
  let right: (typeof sim.lists.floors)[number] | undefined;
  for (const piece of sim.lists.floors) {
    if (piece.x + piece.w <= mid && (!left || piece.x + piece.w > left.x + left.w)) left = piece;
    if (piece.x >= mid && (!right || piece.x < right.x)) right = piece;
  }
  if (!left && !right) return undefined;
  const leftX = left && left.x + left.w - cube.w - 4;
  const rightX = right && right.x + 4;
  if (leftX === undefined) return rightX;
  if (rightX === undefined) return leftX;
  return mid - (left.x + left.w) <= right.x - mid ? leftX : rightX;
}

const landedOn = (cube: Cube, solid: Box) => overlaps(cube, solid) && cube.y + cube.h - cube.vy <= solid.y + 1;

function settleCube(cube: Cube, fixed: readonly Box[], cubes: readonly Cube[]) {
  cube.vy += 0.5;
  cube.y += cube.vy;
  for (const solid of fixed) {
    if (!overlaps(cube, solid)) continue;
    if (landedOn(cube, solid)) {
      cube.y = solid.y - cube.h;
      cube.vy = 0;
    } else cube.x = pushedAside(cube, solid);
  }
  for (const other of cubes)
    if (other !== cube && !other.held && landedOn(cube, other)) {
      cube.y = other.y - cube.h;
      cube.vy = 0;
    }
}

export const platesPressed = (sim: ecs.Sim) =>
  sim.lists.plates.every(plate => {
    for (const cube of sim.lists.cubes) if (!cube.held && overlaps(cube, plate)) return true;
    return false;
  });
