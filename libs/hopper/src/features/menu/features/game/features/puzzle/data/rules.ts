import { LEVEL_H, LEVEL_W } from '../../../../../../../shared/data/constants';
import { overlaps, overlapsAny, pushedAside, pushing } from '../../../../../../../shared/data/rules';
import type { Box, GameState } from '../../../../../../../shared/data/types';

type Cube = GameState['cubes'][number];

const restsOn = (top: Box, bottom: Box) =>
  Math.abs(top.y + top.h - bottom.y) <= 2 && top.x < bottom.x + bottom.w && top.x + top.w > bottom.x;

// the cube within reach and every cube stacked on it, bottom first
function stackFrom(cubes: Cube[], bottom: Cube) {
  const stack = [bottom];
  for (let top = stack[0]; top; top = stack[stack.length - 1]) {
    const next = cubes.find(cube => !stack.includes(cube) && restsOn(cube, top));
    if (!next) break;
    stack.push(next);
  }
  return stack;
}

// held cubes, bottom first; they keep their order because each is placed above the one before
const heldStack = (state: GameState) => state.cubes.filter(cube => cube.held).sort((a, b) => b.y - a.y);

export const MAX_HELD = 2;

// the free cube a grab would pick up now, if any
function pickOf(state: GameState, held: Cube[]) {
  if (held.length >= MAX_HELD) return undefined;
  const player = state.player;
  const near = { x: player.x - 10, y: player.y, w: player.w + 20, h: player.h };
  // the cube underfoot counts too: lifting it drops the player down onto whatever it stood on
  const underfoot = state.cubes.find(cube => !cube.held && restsOn(player, cube));
  const beside = state.cubes.filter(cube => !cube.held && player.y + player.h > cube.y + 2 && overlaps(near, cube));
  const reach = underfoot && !beside.length ? [underfoot] : beside;
  return reach.sort((a, b) => b.y - a.y)[0];
}

// what pressing grab would do now, for the touch button label
export const grabAction = (state: GameState) => {
  const held = heldStack(state);
  return pickOf(state, held) || !held.length ? 'grab' : 'drop';
};

function toggleGrab(state: GameState, blocked: (box: Box) => boolean) {
  const player = state.player;
  const held = heldStack(state);
  const pick = pickOf(state, held);
  // a free cube in reach (and what is stacked on it) goes on top of the held stack while there is room
  if (pick) {
    for (const cube of stackFrom(state.cubes, pick).slice(0, MAX_HELD - held.length)) cube.held = true;
    return;
  }
  if (!held.length) return;
  // nothing to pick up: drop one cube per press, the top one first, onto whatever cube stands in front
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
  pushing.add(player);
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
  pushing.delete(player);
  let top = player.y - 2;
  for (const cube of heldStack(state)) {
    top -= cube.h;
    Object.assign(cube, { x: player.x + player.w / 2 - cube.w / 2, y: top, vy: 0 });
  }
  for (const cube of state.cubes) {
    if (cube.held) continue;
    pushCube(state, cube, blocked);
    settleCube(
      cube,
      fixed,
      state.cubes.filter(other => other !== cube && !other.held)
    );
    if (cube.y > LEVEL_H) Object.assign(cube, { x: state.shelf.x - 60, y: state.shelf.y - 100, vy: 0 });
  }
}

// other cubes only catch a cube falling onto them; cubes side by side never shove each other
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
