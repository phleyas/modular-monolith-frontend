import { HANG_DROP, overlapsAny } from '../../../../shared/level/rules';
import type { Box, Input } from '../../../../shared/level/types';
import * as ecs from '../../data/world';
import { climbStep } from '../climb/system';

export function holdsOn(sim: ecs.Sim, hero: ecs.Entity, dir: number) {
  const climb = ecs.climb(sim.state, hero);
  if (climb) {
    climbStep(sim, hero, climb);
    return true;
  }
  if (dir && dir !== ecs.facing(sim.state, hero).value) {
    ecs.hang(sim.state, hero).frames = 0;
    return false;
  }
  ecs.hang(sim.state, hero).frames++;
  const velocity = ecs.velocity(sim.state, hero);
  velocity.vx = 0;
  velocity.vy = 0;
  ecs.locomotion(sim.state, hero).run = 0;
  return true;
}

const ledgesOf = (sim: ecs.Sim): ecs.Body[] => ecs.ledgeBodies(sim);

export function hangHold(sim: ecs.Sim) {
  const input = sim.input;
  if (!input) return;
  const owned = ecs.begin(sim);
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  for (const hero of sim.queries.walkers)
    if (!ecs.climb(sim.state, hero) && ecs.hang(sim.state, hero).frames) holdsOn(sim, hero, dir);
  ecs.end(sim, owned);
}

export function mantle(sim: ecs.Sim, input: Input) {
  const owned = ecs.begin(sim);
  const solids = ledgesOf(sim);
  for (const hero of sim.queries.walkers) mantleHero(sim, hero, input, solids);
  ecs.end(sim, owned);
}

function mantleHero(sim: ecs.Sim, hero: ecs.Entity, input: Input, solids: readonly Box[]) {
  const body = ecs.body(sim.state, hero);
  const facing = ecs.facing(sim.state, hero).value;
  if (ecs.hang(sim.state, hero).frames < 6 || !(input.jump || (facing > 0 ? input.right : input.left))) return;
  const ledge = solids.find(
    platform =>
      body.y === platform.y + HANG_DROP &&
      Math.abs(facing > 0 ? platform.x - body.x - body.w : body.x - platform.x - platform.w) <= 1
  );
  if (!ledge) return;
  const up = {
    x: facing > 0 ? ledge.x : ledge.x + ledge.w - body.w,
    y: ledge.y - body.h,
    w: body.w,
    h: body.h,
  };
  if (overlapsAny(up, solids)) return;
  ecs.addComponent(sim, hero, 'climb', { x0: body.x, y0: body.y, x: up.x, y: up.y, t: 0 });
}

const inReach = (gap: number, reach: number, vy: number) => gap >= -6 && gap <= 14 && reach >= -14 && reach <= 10 + vy;

const coveredTop = (solids: readonly Box[], platform: Box) => {
  for (const other of solids)
    if (other.y + other.h === platform.y && other.x < platform.x + platform.w && other.x + other.w > platform.x)
      return true;
  return false;
};

function tryHang(sim: ecs.Sim, hero: ecs.Entity, platform: Box, side: number, solids: readonly Box[]) {
  const body = ecs.body(sim.state, hero);
  const probe = sim.scratch.probe;
  probe.x = side > 0 ? platform.x - body.w : platform.x + platform.w;
  probe.y = platform.y + HANG_DROP;
  probe.w = body.w;
  probe.h = body.h;
  if (overlapsAny(probe, solids)) return false;
  ecs.hang(sim.state, hero).frames = 1;
  ecs.facing(sim.state, hero).value = side;
  const velocity = ecs.velocity(sim.state, hero);
  velocity.vx = 0;
  velocity.vy = 0;
  body.x = probe.x;
  body.y = platform.y + HANG_DROP;
  return true;
}

export function grabLedge(sim: ecs.Sim, dir: number) {
  const owned = ecs.begin(sim);
  const solids = ledgesOf(sim);
  for (const hero of sim.queries.walkers) grabHero(sim, hero, dir, solids);
  ecs.end(sim, owned);
}

export function hangSystem(sim: ecs.Sim) {
  const input = sim.input;
  if (!input) return;
  const owned = ecs.begin(sim);
  const solids = ledgesOf(sim);
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  for (const hero of sim.queries.walkers) {
    if (ecs.climb(sim.state, hero)) continue;
    if (ecs.hang(sim.state, hero).frames) mantleHero(sim, hero, input, solids);
    else if (
      !ecs.cling(sim.state, hero)?.frames &&
      !ecs.grounded(sim.state, hero).on &&
      ecs.velocity(sim.state, hero).vy > 0
    )
      grabHero(sim, hero, dir, solids);
  }
  ecs.end(sim, owned);
}

function grabHero(sim: ecs.Sim, hero: ecs.Entity, dir: number, solids: readonly Box[]) {
  const body = ecs.body(sim.state, hero);
  const velocity = ecs.velocity(sim.state, hero);
  if (ecs.grounded(sim.state, hero).on || velocity.vy <= 0) return;
  for (const platform of solids) {
    const side = dir || ecs.facing(sim.state, hero).value;
    const gap = side > 0 ? platform.x - (body.x + body.w) : body.x - (platform.x + platform.w);
    const reach = body.y - platform.y - HANG_DROP;
    if (!inReach(gap, reach, velocity.vy) || coveredTop(solids, platform)) continue;
    if (tryHang(sim, hero, platform, side, solids)) return;
  }
}
