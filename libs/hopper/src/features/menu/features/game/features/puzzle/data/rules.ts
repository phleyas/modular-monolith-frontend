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
import type { Box, GameState } from '../../../../../../../shared/data/types';
import { isFloor } from '../../../../../../../shared/data/level';

type Cube = GameState['cubes'][number];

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

const heldStack = (state: GameState) => state.cubes.filter(cube => cube.held).sort((a, b) => b.y - a.y);

export const MAX_HELD = 2;

function pickOf(state: GameState, held: Cube[]) {
  if (held.length >= MAX_HELD) return undefined;
  const player = state.player;
  const near = { x: player.x - 10, y: player.y, w: player.w + 20, h: player.h };
  const underfoot = state.cubes.find(cube => !cube.held && restsOn(player, cube));
  const beside = state.cubes.filter(cube => !cube.held && player.y + player.h > cube.y + 2 && overlaps(near, cube));
  const reach = underfoot && !beside.length ? [underfoot] : beside;
  return reach.sort((a, b) => b.y - a.y)[0];
}

export const grabAction = (state: GameState) => {
  const held = heldStack(state);
  return pickOf(state, held) || !held.length ? 'grab' : 'drop';
};

function toggleGrab(state: GameState, blocked: (box: Box) => boolean) {
  const player = state.player;
  const held = heldStack(state);
  const pick = pickOf(state, held);
  if (pick) {
    for (const cube of stackFrom(state.cubes, pick).slice(0, MAX_HELD - held.length)) cube.held = true;
    return;
  }
  if (!held.length) return;
  const cube = held[held.length - 1];
  const drop = {
    ...cube,
    x: player.facing > 0 ? player.x + player.w + 2 : player.x - cube.w - 2,
    y: player.y + player.h - cube.h,
  };
  for (let under = state.cubes.find(other => !other.held && overlaps(drop, other)); under;) {
    drop.y = under.y - drop.h;
    under = state.cubes.find(other => !other.held && overlaps(drop, other));
  }
  if (!blocked(drop)) Object.assign(cube, drop, { held: false, vy: 0 });
}

function pushCube(state: GameState, cube: Box, blocked: (cube: Box) => boolean) {
  const player = state.player;
  if (!player.vx || !overlaps(player, cube) || player.y + player.h <= cube.y + 4) return;
  startPushing(player);
  const x = cube.x;
  cube.x = Math.min(Math.max(cube.x + player.vx, 0), widthOf(state) - cube.w);
  if (blocked(cube)) cube.x = x;
}

export function updateCubes(state: GameState, grab: boolean, others: Box[] = []) {
  const player = state.player;
  const fixed = [...state.platforms, state.shelf, ...(state.open ? [] : [state.gate])];
  const blocked = (box: Box) => overlapsAny(box, fixed) || overlapsAny(box, others);
  if (grab && !state.grabbed) toggleGrab(state, blocked);
  state.grabbed = grab;
  stopPushing(player);
  let top = player.y - 2;
  for (const cube of heldStack(state)) {
    top -= cube.h;
    Object.assign(cube, { x: player.x + player.w / 2 - cube.w / 2, y: top, vy: 0 });
  }
  for (const cube of state.cubes) {
    if (cube.held) {
      endHop(cube);
      setSlide(cube, 0);
      continue;
    }
    if (!isHopping(cube)) pushCube(state, cube, blocked);
    slide(cube, blocked, widthOf(state));
    settleCube(
      cube,
      fixed,
      state.cubes.filter(other => other !== cube && !other.held)
    );
    hopOut(state, cube, blocked);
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

function hopOut(state: GameState, cube: Cube, blocked: (box: Box) => boolean) {
  if (cube.y > LEVEL_H) fallOut(state, cube);
  else driftHop(state, cube, blocked);
}

function fallOut(state: GameState, cube: Cube) {
  setSlide(cube, 0);
  const to = pitEdge(state, cube);
  if (to === undefined) {
    endHop(cube);
    Object.assign(cube, { x: state.shelf.x - 60, y: state.shelf.y - 100, vy: 0 });
    return;
  }
  Object.assign(cube, { y: LEVEL_H, vy: -HOP_SPEED });
  startHop(cube, to);
}

function driftHop(state: GameState, cube: Cube, blocked: (box: Box) => boolean) {
  const hop = hopOf(cube);
  if (hop && hop.drift === undefined && cube.y + cube.h <= GROUND)
    hop.drift = ((hop.to - cube.x) * GRAVITY) / (-2 * cube.vy);
  if (hop?.drift === undefined) return;
  const x = cube.x;
  cube.x += Math.abs(hop.to - cube.x) < Math.abs(hop.drift) ? hop.to - cube.x : hop.drift;
  if (blocked(cube)) cube.x = x;
  if (cube.vy > 0) hop.falling = true;
  else if (hop.falling && cube.vy === 0 && !overlaps(cube, state.player)) endHop(cube);
}

function pitEdge(state: GameState, cube: Cube) {
  const mid = cube.x + cube.w / 2;
  const floor = state.platforms.filter(isFloor);
  const left = floor.filter(piece => piece.x + piece.w <= mid).sort((a, b) => b.x + b.w - (a.x + a.w))[0];
  const right = floor.filter(piece => piece.x >= mid).sort((a, b) => a.x - b.x)[0];
  if (!left && !right) return undefined;
  const leftX = left && left.x + left.w - cube.w - 4;
  const rightX = right && right.x + 4;
  if (leftX === undefined) return rightX;
  if (rightX === undefined) return leftX;
  return mid - (left.x + left.w) <= right.x - mid ? leftX : rightX;
}

function settleCube(cube: Cube, fixed: Box[], cubes: Box[]) {
  cube.vy += 0.5;
  cube.y += cube.vy;
  const landedOn = (solid: Box) => overlaps(cube, solid) && cube.y + cube.h - cube.vy <= solid.y + 1;
  for (const solid of fixed) {
    if (!overlaps(cube, solid)) continue;
    if (landedOn(solid)) {
      cube.y = solid.y - cube.h;
      cube.vy = 0;
    } else cube.x = pushedAside(cube, solid);
  }
  for (const other of cubes)
    if (landedOn(other)) {
      cube.y = other.y - cube.h;
      cube.vy = 0;
    }
}

export const platesPressed = (state: GameState) =>
  state.plates.every(plate => state.cubes.some(cube => !cube.held && overlaps(cube, plate)));
