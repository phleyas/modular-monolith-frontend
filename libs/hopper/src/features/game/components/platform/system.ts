import { HANG_DROP, overlaps, pushedAside } from '../../../../shared/level/rules';
import type { Box } from '../../../../shared/level/types';
import { DRIFT, MOVERS } from '../../../../shared/level/level';
import * as ecs from '../../data/world';

const DRIFT_SPEED = (2 * Math.PI) / 240;
const SUBPIXEL = 8;
const drift = (frame: number) => Math.round(DRIFT * SUBPIXEL * Math.sin(frame * DRIFT_SPEED)) / SUBPIXEL;

function shoveOut(body: Box, platform: Box, axis: 'x' | 'y') {
  if (axis === 'x') body.x = pushedAside(body, platform);
  else body.y = body.y + body.h / 2 < platform.y + platform.h / 2 ? platform.y - body.h : platform.y + platform.h;
}

export function platformSystem(sim: ecs.Sim) {
  const owned = ecs.begin(sim);
  const frame = ecs.session(sim.state).frame ?? 0;
  ecs.session(sim.state).frame = frame + 1;
  const delta = drift(frame + 1) - drift(frame);
  if (!delta) {
    ecs.end(sim, owned);
    return;
  }
  for (const platform of sim.queries.platforms) {
    const axis = MOVERS[ecs.surface(sim.state, platform).kind];
    if (axis) movePlatform(sim, ecs.body(sim.state, platform), axis, delta);
  }
  ecs.end(sim, owned);
}

const hangsFrom = (sim: ecs.Sim, hero: ecs.Entity, platform: Box) => {
  const body = ecs.body(sim.state, hero);
  const facing = ecs.facing(sim.state, hero).value;
  return (
    ecs.hang(sim.state, hero).frames > 0 &&
    body.y === platform.y + HANG_DROP &&
    Math.abs(facing > 0 ? platform.x - body.x - body.w : body.x - platform.x - platform.w) <= 1
  );
};

const standingOn = (body: Box, platform: Box) => body.y + body.h === platform.y && acrossX(body, platform);

function collectOnTop(sim: ecs.Sim, platform: Box) {
  const onTop = sim.scratch.solids;
  onTop.length = 0;
  for (const hero of sim.queries.walkers)
    if (standingOn(ecs.body(sim.state, hero), platform)) onTop.push(ecs.body(sim.state, hero));
  for (const crate of sim.queries.crates)
    if (!ecs.crate(sim.state, crate).held && standingOn(ecs.body(sim.state, crate), platform))
      onTop.push(ecs.body(sim.state, crate));
  for (const enemy of sim.queries.enemies)
    if (!ecs.has(sim.state, enemy, 'dead') && standingOn(ecs.body(sim.state, enemy), platform))
      onTop.push(ecs.body(sim.state, enemy));
  return onTop;
}

function shoveRider(body: Box, platform: Box, axis: 'x' | 'y', onTop: readonly Box[], held: boolean) {
  if (!onTop.includes(body) && !held && overlaps(body, platform)) shoveOut(body, platform, axis);
}

function shoveRiders(sim: ecs.Sim, platform: Box, axis: 'x' | 'y', onTop: readonly Box[], held: ReadonlySet<Box>) {
  for (const hero of sim.queries.walkers)
    shoveRider(ecs.body(sim.state, hero), platform, axis, onTop, held.has(ecs.body(sim.state, hero)));
  for (const crate of sim.queries.crates)
    if (!ecs.crate(sim.state, crate).held) shoveRider(ecs.body(sim.state, crate), platform, axis, onTop, false);
  for (const enemy of sim.queries.enemies)
    if (!ecs.has(sim.state, enemy, 'dead')) shoveRider(ecs.body(sim.state, enemy), platform, axis, onTop, false);
}

function carryHero(
  sim: ecs.Sim,
  hero: ecs.Entity,
  axis: 'x' | 'y',
  delta: number,
  onTop: readonly Box[],
  held: boolean,
  climbing: boolean
) {
  const body = ecs.body(sim.state, hero);
  if (held && !onTop.includes(body)) body[axis] += delta;
  const climb = ecs.climb(sim.state, hero);
  if (climbing && climb) {
    climb[`${axis}0`] += delta;
    climb[axis] += delta;
  }
}

function movePlatform(sim: ecs.Sim, platform: Box, axis: 'x' | 'y', delta: number) {
  const onTop = collectOnTop(sim, platform);
  const held = new Set<Box>();
  const climbing = new Set<ecs.Entity>();
  for (const hero of sim.queries.walkers) {
    const climb = ecs.climb(sim.state, hero);
    const body = ecs.body(sim.state, hero);
    const ridingClimb = !!climb && climb.y === platform.y - body.h && acrossX({ x: climb.x, w: body.w }, platform);
    if (ridingClimb) climbing.add(hero);
    if (hangsFrom(sim, hero, platform) || ridingClimb) held.add(body);
  }
  platform[axis] += delta;
  for (const body of onTop) body[axis] += delta;
  for (const hero of sim.queries.walkers)
    carryHero(sim, hero, axis, delta, onTop, held.has(ecs.body(sim.state, hero)), climbing.has(hero));
  shoveRiders(sim, platform, axis, onTop, held);
}

const acrossX = (body: { x: number; w: number }, platform: Box) =>
  body.x < platform.x + platform.w && platform.x < body.x + body.w;
