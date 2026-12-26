import { LEVEL_W, widthOf } from '../../../../../../../../../shared/data/constants';
import { overlaps, pushedAside } from '../../../../../../../../../shared/data/rules';
import type { Box, Input, Player } from '../../../../../../../../../shared/data/types';
import * as ecs from '../../../../../../../../../shared/ecs/world';
import { grabLedge, holdsOn, mantle } from '../features/ledge/data/systems';
import { followWall, gripWall, holdsWall } from '../features/wall/data/systems';

export function updateRun(player: Player, input: Input) {
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (player.hang && holdsOn(player, dir)) return;
  if (player.cling && holdsWall(player, input)) return;
  if (dir) player.run += (1 - player.run) * 0.05;
  else if (player.ground) player.run = 0;
  player.vx = dir * 3.5 * (0.3 + 0.7 * player.run);
  if (player.vx) player.facing = Math.sign(player.vx);
  player.walk += ((player.ground && player.vx !== 0 ? 1 : 0) - player.walk) * 0.2;
  if (input.jump && player.ground) {
    player.vy = -11;
    player.ground = false;
  }
  player.vy += 0.5;
}

export const stepX = (player: Player, levelW = LEVEL_W) => {
  player.x = Math.min(Math.max(0, player.x + player.vx), levelW - player.w);
};

const standingCube = (cube: { held: boolean; hop?: unknown }) => !cube.held && cube.hop === undefined;

function hitSolid(player: Player, before: Box, solid: Box, cube: boolean) {
  if (overlaps(player, solid)) pushOut(player, solid, overlaps(before, solid) && !cube);
}

function landOn(player: Player, solid: Box) {
  if (!overlaps(player, solid)) return;
  if (player.vy > 0) {
    player.y = solid.y - player.h;
    player.ground = true;
  } else player.y = solid.y + solid.h;
  player.vy = 0;
}

function hitWorld(sim: ecs.Sim, player: Player, before: Box) {
  for (const solid of ecs.ledges(sim)) hitSolid(player, before, solid, false);
  for (const cube of sim.lists.cubes) if (standingCube(cube)) hitSolid(player, before, cube, true);
  const gate = ecs.gate(sim);
  if (!sim.state.open && gate) hitSolid(player, before, gate, false);
}

function landWorld(sim: ecs.Sim, player: Player) {
  player.y += player.vy;
  player.ground = false;
  for (const solid of ecs.ledges(sim)) landOn(player, solid);
  for (const cube of sim.lists.cubes) if (standingCube(cube)) landOn(player, cube);
  const gate = ecs.gate(sim);
  if (!sim.state.open && gate) landOn(player, gate);
}

export function collisionSystem(sim: ecs.Sim, input: Input) {
  const player = ecs.player(sim);
  if (player.climb) return;
  const before = sim.scratch.before;
  before.x = player.x - player.vx;
  before.y = player.y;
  before.w = player.w;
  before.h = player.h;
  hitWorld(sim, player, before);
  landWorld(sim, player);
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (player.hang) mantle(sim, input);
  else if (player.cling) followWall(sim);
  else {
    grabLedge(sim, dir);
    gripWall(sim, dir);
  }
}

export function deathSystem(sim: ecs.Sim) {
  const player = ecs.player(sim);
  player.vx *= 0.85;
  stepX(player, widthOf(sim.state));
  player.vy += 0.5;
  moveVertically(player, ecs.ledges(sim));
}

function pushOut(player: Player, solid: Box, stuck: boolean) {
  const dx = (player.vx > 0 ? solid.x - player.w : solid.x + solid.w) - player.x;
  if (!stuck) {
    player.x += dx;
    return;
  }
  const aside = pushedAside(player, solid) - player.x;
  const dy = (player.y + player.h / 2 < solid.y + solid.h / 2 ? solid.y - player.h : solid.y + solid.h) - player.y;
  if (Math.abs(aside) <= Math.abs(dy)) player.x += aside;
  else player.y += dy;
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
