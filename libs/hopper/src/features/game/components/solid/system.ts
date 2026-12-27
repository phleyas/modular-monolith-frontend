import { overlaps, pushedAside } from '../../../../shared/level/rules';
import type { Box, Input } from '../../../../shared/level/types';
import * as ecs from '../../data/world';
import { grabLedge, mantle } from '../hang/system';
import { followWall, gripWall } from '../cling/system';

const standingCube = (sim: ecs.Sim, crate: ecs.Entity) =>
  !ecs.crate(sim.state, crate).held && ecs.crate(sim.state, crate).hop === undefined;

function hitSolid(sim: ecs.Sim, hero: ecs.Entity, before: Box, solid: Box, cube: boolean) {
  if (overlaps(ecs.body(sim.state, hero), solid)) pushOut(sim, hero, solid, overlaps(before, solid) && !cube);
}

function landOn(sim: ecs.Sim, hero: ecs.Entity, solid: Box) {
  const body = ecs.body(sim.state, hero);
  const velocity = ecs.velocity(sim.state, hero);
  if (!overlaps(body, solid)) return;
  if (velocity.vy > 0) {
    body.y = solid.y - body.h;
    ecs.grounded(sim.state, hero).on = true;
  } else body.y = solid.y + solid.h;
  velocity.vy = 0;
}

function hitWorld(sim: ecs.Sim, hero: ecs.Entity, before: Box) {
  for (const solid of ecs.ledgeBodies(sim)) hitSolid(sim, hero, before, solid, false);
  for (const crate of sim.queries.crates)
    if (standingCube(sim, crate)) hitSolid(sim, hero, before, ecs.body(sim.state, crate), true);
  const gate = ecs.gate(sim);
  if (!ecs.session(sim.state).open && gate) hitSolid(sim, hero, before, gate, false);
}

function landWorld(sim: ecs.Sim, hero: ecs.Entity) {
  const body = ecs.body(sim.state, hero);
  const velocity = ecs.velocity(sim.state, hero);
  body.y += velocity.vy;
  ecs.grounded(sim.state, hero).on = false;
  for (const solid of ecs.ledgeBodies(sim)) landOn(sim, hero, solid);
  for (const crate of sim.queries.crates) if (standingCube(sim, crate)) landOn(sim, hero, ecs.body(sim.state, crate));
  const gate = ecs.gate(sim);
  if (!ecs.session(sim.state).open && gate) landOn(sim, hero, gate);
}

export function solidSystem(sim: ecs.Sim) {
  const input = sim.input;
  if (!input) return;
  const owned = ecs.begin(sim);
  for (const hero of sim.queries.walkers) collideHero(sim, hero, input);
  ecs.end(sim, owned);
}

export function collisionSystem(sim: ecs.Sim, input: Input) {
  sim.input = input;
  solidSystem(sim);
}

function collideHero(sim: ecs.Sim, hero: ecs.Entity, input: Input) {
  if (ecs.climb(sim.state, hero)) return;
  const body = ecs.body(sim.state, hero);
  const velocity = ecs.velocity(sim.state, hero);
  const before = sim.scratch.before;
  before.x = body.x - velocity.vx;
  before.y = body.y;
  before.w = body.w;
  before.h = body.h;
  hitWorld(sim, hero, before);
  landWorld(sim, hero);
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (ecs.hang(sim.state, hero).frames) mantle(sim, input);
  else if (ecs.cling(sim.state, hero)?.frames) followWall(sim);
  else {
    grabLedge(sim, dir);
    gripWall(sim, dir);
  }
}

function pushOut(sim: ecs.Sim, hero: ecs.Entity, solid: Box, stuck: boolean) {
  const body = ecs.body(sim.state, hero);
  const velocity = ecs.velocity(sim.state, hero);
  const dx = (velocity.vx > 0 ? solid.x - body.w : solid.x + solid.w) - body.x;
  if (!stuck) {
    body.x += dx;
    return;
  }
  const aside = pushedAside(body, solid) - body.x;
  const dy = (body.y + body.h / 2 < solid.y + solid.h / 2 ? solid.y - body.h : solid.y + solid.h) - body.y;
  if (Math.abs(aside) <= Math.abs(dy)) body.x += aside;
  else body.y += dy;
}
