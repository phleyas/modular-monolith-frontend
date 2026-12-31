import { HANG_DROP, overlapsAny } from '../../../../shared/level/rules';
import type { Input } from '../../../../shared/level/types';
import * as ecs from '../../data/world';

export const CLIMB_SPEED = 2.2;
export const SLIDE_SPEED = 0.8;
const LEAP_SPEED = 9;

const onFace = (sim: ecs.Sim, hero: ecs.Entity, wall: ecs.Entity) => {
  const body = ecs.body(sim.state, hero);
  const rock = ecs.body(sim.state, wall);
  return (
    ecs.surface(sim.state, wall).kind === 'rock' &&
    (ecs.facing(sim.state, hero).value > 0 ? rock.x === body.x + body.w : rock.x + rock.w === body.x)
  );
};

// where the hero stands after pulling up onto the top of `face`
const topOf = (sim: ecs.Sim, hero: ecs.Entity, face: ReturnType<typeof ecs.body>) => {
  const body = ecs.body(sim.state, hero);
  return {
    x: ecs.facing(sim.state, hero).value > 0 ? face.x : face.x + face.w - body.w,
    y: face.y - body.h,
    w: body.w,
    h: body.h,
  };
};

const wallBeside = (sim: ecs.Sim, hero: ecs.Entity): ecs.Entity | undefined => {
  const platforms = sim.queries.platforms.entities;
  const body = ecs.body(sim.state, hero);
  let wall = platforms.find(rock => {
    const face = ecs.body(sim.state, rock);
    return onFace(sim, hero, rock) && body.y + body.h > face.y && body.y + body.h / 2 < face.y + face.h;
  });
  const above = (top: ecs.Entity) =>
    platforms.find(
      rock =>
        onFace(sim, hero, rock) &&
        ecs.body(sim.state, rock).y + ecs.body(sim.state, rock).h === ecs.body(sim.state, top).y
    );
  for (let next = wall && above(wall); next; next = above(next)) wall = next;
  if (!wall) return undefined;
  // a ceiling over the way up, or over the top of the face, can't be climbed out of: don't grip and hang there forever
  const top = topOf(sim, hero, ecs.body(sim.state, wall));
  const shaft = { x: body.x, y: top.y, w: body.w, h: body.y - top.y };
  return overlapsAny(top, ecs.ledgeBodies(sim)) || overlapsAny(shaft, ecs.ledgeBodies(sim)) ? undefined : wall;
};

const dropCling = (sim: ecs.Sim, hero: ecs.Entity) => {
  if (ecs.cling(sim.state, hero)) ecs.removeComponent(sim, hero, 'cling');
};

export function holdsWall(sim: ecs.Sim, hero: ecs.Entity, input: Input) {
  const facing = ecs.facing(sim.state, hero);
  const velocity = ecs.velocity(sim.state, hero);
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir === -facing.value) {
    dropCling(sim, hero);
    if (input.jump) velocity.vy = -LEAP_SPEED;
    return false;
  }
  const frames = (ecs.cling(sim.state, hero)?.frames ?? 0) + 1;
  const current = ecs.cling(sim.state, hero);
  if (current) current.frames = frames;
  else ecs.addComponent(sim, hero, 'cling', { frames });
  const slide = dir ? 0 : SLIDE_SPEED;
  velocity.vx = 0;
  ecs.locomotion(sim.state, hero).run = 0;
  velocity.vy = input.jump ? -CLIMB_SPEED : slide;
  return true;
}

export function clingHold(sim: ecs.Sim) {
  const input = sim.input;
  if (!input) return;
  const owned = ecs.begin(sim);
  for (const hero of sim.queries.walkers)
    if (ecs.cling(sim.state, hero)?.frames && !ecs.climb(sim.state, hero) && !ecs.hang(sim.state, hero).frames)
      holdsWall(sim, hero, input);
  ecs.end(sim, owned);
}

export function gripWall(sim: ecs.Sim, dir: number) {
  for (const hero of sim.queries.walkers) {
    if (
      ecs.grounded(sim.state, hero).on ||
      ecs.hang(sim.state, hero).frames ||
      !dir ||
      dir !== ecs.facing(sim.state, hero).value
    )
      continue;
    const wall = wallBeside(sim, hero);
    if (wall !== undefined && ecs.body(sim.state, hero).y >= ecs.body(sim.state, wall).y + HANG_DROP) {
      const current = ecs.cling(sim.state, hero);
      if (current) current.frames = 1;
      else ecs.addComponent(sim, hero, 'cling', { frames: 1 });
    }
  }
}

export function followWall(sim: ecs.Sim) {
  for (const hero of sim.queries.walkers) if (ecs.cling(sim.state, hero)?.frames) followHero(sim, hero);
}

export function clingSystem(sim: ecs.Sim) {
  const input = sim.input;
  if (!input) return;
  const owned = ecs.begin(sim);
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const rocks = sim.queries.platforms.entities.some(platform => ecs.surface(sim.state, platform).kind === 'rock');
  for (const hero of sim.queries.walkers) {
    if (ecs.climb(sim.state, hero) || ecs.hang(sim.state, hero).frames) continue;
    if (ecs.cling(sim.state, hero)?.frames) followHero(sim, hero);
    else if (rocks) gripHero(sim, hero, dir);
  }
  ecs.end(sim, owned);
}

function gripHero(sim: ecs.Sim, hero: ecs.Entity, dir: number) {
  if (
    ecs.grounded(sim.state, hero).on ||
    ecs.hang(sim.state, hero).frames ||
    !dir ||
    dir !== ecs.facing(sim.state, hero).value
  )
    return;
  const wall = wallBeside(sim, hero);
  if (wall !== undefined && ecs.body(sim.state, hero).y >= ecs.body(sim.state, wall).y + HANG_DROP) {
    const current = ecs.cling(sim.state, hero);
    if (current) current.frames = 1;
    else ecs.addComponent(sim, hero, 'cling', { frames: 1 });
  }
}

function followHero(sim: ecs.Sim, hero: ecs.Entity) {
  const wall = !ecs.grounded(sim.state, hero).on && wallBeside(sim, hero);
  if (!wall) {
    dropCling(sim, hero);
    return;
  }
  const body = ecs.body(sim.state, hero);
  const face = ecs.body(sim.state, wall);
  if (body.y >= face.y + HANG_DROP) return;
  body.y = face.y + HANG_DROP;
  dropCling(sim, hero);
  ecs.hang(sim.state, hero).frames = 1;
  ecs.velocity(sim.state, hero).vy = 0;
}
