import { overlapsAny } from '../../../../shared/level/rules';
import type { Box, Hole } from '../../../../shared/level/types';
import { HOLE_W } from '../../../../shared/level/level';
import * as ecs from '../../data/world';

const HOLE_POP_SPEED = 9;

type Launch = (sim: ecs.Sim, body: Box, exit: Box) => void;

export function holeSystem(sim: ecs.Sim, launch: Launch) {
  const owned = ecs.begin(sim);
  if (!sim.queries.holes.entities.length) {
    ecs.end(sim, owned);
    return;
  }
  const walls = ecs.ledgeBodies(sim);
  for (const hero of sim.queries.players) enterHoles(sim, hero, walls, launch);
  for (const crate of sim.queries.crates) if (!ecs.crate(sim.state, crate).held) enterHoles(sim, crate, walls, launch);
  for (const enemy of sim.queries.enemies)
    if (!ecs.has(sim.state, enemy, 'dead') && ecs.brain(sim.state, enemy).mode === 'patrol')
      enterHoles(sim, enemy, walls, launch);
  ecs.end(sim, owned);
}

function enterHoles(sim: ecs.Sim, traveler: ecs.Entity, walls: Box[], launch: Launch) {
  for (const hole of sim.queries.holes) {
    const item = ecs.hole(sim.state, hole);
    tryMouth(sim, traveler, item.from, item.to, walls, launch);
    tryMouth(sim, traveler, item.to, item.from, walls, launch);
  }
}

function tryMouth(
  sim: ecs.Sim,
  traveler: ecs.Entity,
  from: Hole['from'],
  to: Hole['to'],
  walls: Box[],
  launch: Launch
) {
  if (onMouth(sim, traveler, from)) teleport(sim, traveler, exitSpot(sim, traveler, from, to, walls), to, launch);
}

const onMouth = (sim: ecs.Sim, traveler: ecs.Entity, from: Hole['from']) => {
  const body = ecs.body(sim.state, traveler);
  const mid = body.x + body.w / 2;
  return (
    ecs.velocity(sim.state, traveler).vy === 0 && body.y + body.h === from.y && mid >= from.x && mid <= from.x + HOLE_W
  );
};

function exitSpot(sim: ecs.Sim, traveler: ecs.Entity, from: Hole['from'], to: Hole['to'], walls: Box[]) {
  const body = ecs.body(sim.state, traveler);
  const side = body.x + body.w / 2 < from.x + HOLE_W / 2 ? 1 : -1;
  const out = (direction: number) => ({
    x: direction > 0 ? to.x + HOLE_W + 2 : to.x - body.w - 2,
    y: to.y - body.h,
    w: body.w,
    h: body.h,
  });
  return overlapsAny(out(side), walls) ? out(-side) : out(side);
}

function teleport(sim: ecs.Sim, traveler: ecs.Entity, spot: Box, to: Hole['to'], launch: Launch) {
  const body = ecs.body(sim.state, traveler);
  body.x = spot.x;
  body.y = spot.y;
  ecs.velocity(sim.state, traveler).vy = -HOLE_POP_SPEED;
  launch(sim, body, { x: Math.min(to.x, spot.x), y: spot.y, w: HOLE_W + body.w + 2, h: body.h });
  const hero = sim.queries.players.entities.find(player => ecs.body(sim.state, player) === body);
  if (hero === undefined) return;
  ecs.grounded(sim.state, hero).on = false;
  ecs.hang(sim.state, hero).frames = 0;
  if (ecs.cling(sim.state, hero)) ecs.removeComponent(sim, hero, 'cling');
  if (ecs.climb(sim.state, hero)) ecs.removeComponent(sim, hero, 'climb');
  const held = sim.queries.crates.entities.find(
    crate => ecs.crate(sim.state, crate).held && ecs.crate(sim.state, crate).holder === hero
  );
  if (held !== undefined) {
    const crateBody = ecs.body(sim.state, held);
    crateBody.x = body.x + body.w / 2 - crateBody.w / 2;
    crateBody.y = body.y - crateBody.h - 2;
  }
}
