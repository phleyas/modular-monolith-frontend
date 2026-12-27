import { GROUND, LEVEL_H, widthOf } from '../../../../shared/level/constants';
import { overlaps, overlapsAny, pushedAside } from '../../../../shared/level/rules';
import type { Box } from '../../../../shared/level/types';
import * as ecs from '../../data/world';

const restsOn = (top: Box, bottom: Box) =>
  Math.abs(top.y + top.h - bottom.y) <= 2 && top.x < bottom.x + bottom.w && top.x + top.w > bottom.x;

function stackFrom(sim: ecs.Sim, crates: readonly ecs.Entity[], bottom: ecs.Entity) {
  const stack = [bottom];
  for (let top = bottom; ;) {
    const next = crates.find(
      crate => !stack.includes(crate) && restsOn(ecs.body(sim.state, crate), ecs.body(sim.state, top))
    );
    if (next === undefined) return stack;
    stack.push(next);
    top = next;
  }
}

const heldBy = (sim: ecs.Sim, holder: ecs.Entity) =>
  sim.queries.crates.entities
    .filter(crate => ecs.crate(sim.state, crate).held && ecs.crate(sim.state, crate).holder === holder)
    .sort((a, b) => ecs.body(sim.state, b).y - ecs.body(sim.state, a).y);

export const MAX_HELD = 2;

const slideOf = (sim: ecs.Sim, crate: ecs.Entity) => ecs.crate(sim.state, crate).slide ?? 0;
function setSlide(sim: ecs.Sim, crate: ecs.Entity, vx: number) {
  const item = ecs.crate(sim.state, crate);
  if (Math.abs(vx) < 0.1) delete item.slide;
  else item.slide = vx;
}
const hopOf = (sim: ecs.Sim, crate: ecs.Entity) => ecs.crate(sim.state, crate).hop;
const isHopping = (sim: ecs.Sim, crate: ecs.Entity) => ecs.crate(sim.state, crate).hop !== undefined;
function startHop(sim: ecs.Sim, crate: ecs.Entity, to: number) {
  ecs.crate(sim.state, crate).hop = { to };
}
function endHop(sim: ecs.Sim, crate: ecs.Entity) {
  delete ecs.crate(sim.state, crate).hop;
}

function pickOf(sim: ecs.Sim, hero: ecs.Entity, held: ecs.Entity[]) {
  if (held.length >= MAX_HELD) return undefined;
  const crates = sim.queries.crates.entities.filter(crate => !ecs.crate(sim.state, crate).held);
  const body = ecs.body(sim.state, hero);
  const near = { x: body.x - 10, y: body.y, w: body.w + 20, h: body.h };
  const underfoot = crates.find(crate => restsOn(body, ecs.body(sim.state, crate)));
  const beside = crates.filter(
    crate => body.y + body.h > ecs.body(sim.state, crate).y + 2 && overlaps(near, ecs.body(sim.state, crate))
  );
  const reach = underfoot && !beside.length ? [underfoot] : beside;
  reach.sort((a, b) => ecs.body(sim.state, b).y - ecs.body(sim.state, a).y);
  return reach[0];
}

export const grabAction = (sim: ecs.Sim) => {
  const owned = ecs.begin(sim);
  const hero = sim.queries.players.entities[0];
  if (hero === undefined) {
    ecs.end(sim, owned);
    return 'grab';
  }
  const held = heldBy(sim, hero);
  const action = pickOf(sim, hero, held) || !held.length ? 'grab' : 'drop';
  ecs.end(sim, owned);
  return action;
};

function holdCrate(sim: ecs.Sim, crate: ecs.Entity, hero: ecs.Entity) {
  const item = ecs.crate(sim.state, crate);
  item.held = true;
  item.holder = hero;
}

function dropCrate(sim: ecs.Sim, crate: ecs.Entity) {
  const item = ecs.crate(sim.state, crate);
  item.held = false;
  delete item.holder;
  ecs.velocity(sim.state, crate).vy = 0;
}

function toggleGrab(sim: ecs.Sim, hero: ecs.Entity, blocked: (box: Box) => boolean) {
  const crates = sim.queries.crates.entities;
  const held = heldBy(sim, hero);
  const pick = pickOf(sim, hero, held);
  if (pick !== undefined) {
    for (const crate of stackFrom(sim, crates, pick).slice(0, MAX_HELD - held.length)) holdCrate(sim, crate, hero);
    return;
  }
  if (!held.length) return;
  const crate = held.at(-1);
  if (crate === undefined) return;
  const body = ecs.body(sim.state, crate);
  const heroBody = ecs.body(sim.state, hero);
  const facing = ecs.facing(sim.state, hero).value;
  const drop = {
    x: facing > 0 ? heroBody.x + heroBody.w + 2 : heroBody.x - body.w - 2,
    y: heroBody.y + heroBody.h - body.h,
    w: body.w,
    h: body.h,
  };
  for (
    let under = crates.find(other => !ecs.crate(sim.state, other).held && overlaps(drop, ecs.body(sim.state, other)));
    under !== undefined;
  ) {
    drop.y = ecs.body(sim.state, under).y - drop.h;
    under = crates.find(other => !ecs.crate(sim.state, other).held && overlaps(drop, ecs.body(sim.state, other)));
  }
  if (!blocked(drop)) {
    body.x = drop.x;
    body.y = drop.y;
    dropCrate(sim, crate);
  }
}

function pushCube(sim: ecs.Sim, crate: ecs.Entity, blocked: (cube: Box) => boolean) {
  const crateBody = ecs.body(sim.state, crate);
  for (const hero of sim.queries.players) {
    const heroBody = ecs.body(sim.state, hero);
    const velocity = ecs.velocity(sim.state, hero);
    if (!velocity.vx || !overlaps(heroBody, crateBody) || heroBody.y + heroBody.h <= crateBody.y + 4) continue;
    ecs.addComponent(sim, hero, 'push', true);
    const x = crateBody.x;
    crateBody.x = Math.min(Math.max(crateBody.x + velocity.vx, 0), widthOf(ecs.session(sim.state)) - crateBody.w);
    if (blocked(crateBody)) crateBody.x = x;
  }
}

const blockedBy = (box: Box, fixed: readonly Box[], others?: readonly Box[]) =>
  overlapsAny(box, fixed) || (!!others && overlapsAny(box, others));

function carryStack(sim: ecs.Sim, crates: readonly ecs.Entity[], body: Box) {
  let top = body.y - 2;
  for (const crate of crates) {
    const cube = ecs.body(sim.state, crate);
    top -= cube.h;
    cube.x = body.x + body.w / 2 - cube.w / 2;
    cube.y = top;
    ecs.velocity(sim.state, crate).vy = 0;
  }
}

function carryHeld(sim: ecs.Sim, hero: ecs.Entity) {
  if (ecs.has(sim.state, hero, 'push')) ecs.removeComponent(sim, hero, 'push');
  carryStack(sim, heldBy(sim, hero), ecs.body(sim.state, hero));
}

function dropLoose(sim: ecs.Sim, crates: readonly ecs.Entity[], others?: Box[]) {
  const hero = sim.queries.players.entities[0];
  for (const crate of crates) {
    const item = ecs.crate(sim.state, crate);
    if (!item.held) {
      delete item.holder;
      continue;
    }
    const playing = ecs.session(sim.state).status === 'play';
    const local = playing && hero !== undefined && item.holder !== ecs.REMOTE_HOLDER;
    const remote = item.holder === ecs.REMOTE_HOLDER && !!others?.length;
    if (!local && !remote) dropCrate(sim, crate);
  }
}

export function crateSystem(sim: ecs.Sim, grab: boolean, others?: Box[]) {
  const owned = ecs.begin(sim);
  const crates = sim.queries.crates.entities;
  const fixed = ecs.fixedOf(sim);
  const blocked = (box: Box) => blockedBy(box, fixed, others);
  dropLoose(sim, crates, others);
  if (grab && !ecs.session(sim.state).grabbed) for (const hero of sim.queries.players) toggleGrab(sim, hero, blocked);
  ecs.session(sim.state).grabbed = grab;
  for (const hero of sim.queries.players) carryHeld(sim, hero);
  if (others?.[0]) carryStack(sim, heldBy(sim, ecs.REMOTE_HOLDER), others[0]);
  for (const crate of crates) {
    if (ecs.crate(sim.state, crate).held) {
      endHop(sim, crate);
      setSlide(sim, crate, 0);
      continue;
    }
    if (!isHopping(sim, crate)) pushCube(sim, crate, blocked);
    slide(sim, crate, blocked, widthOf(ecs.session(sim.state)));
    settleCube(sim, crate, fixed, crates);
    hopOut(sim, crate, blocked);
  }
  ecs.end(sim, owned);
}

export function cubeSystem(sim: ecs.Sim, grab: boolean, others?: Box[]) {
  crateSystem(sim, grab, others);
}

const SLIDE_FRICTION = 0.85;

function slide(sim: ecs.Sim, crate: ecs.Entity, blocked: (box: Box) => boolean, levelW: number) {
  const vx = slideOf(sim, crate);
  if (!vx) return;
  const body = ecs.body(sim.state, crate);
  const x = body.x;
  body.x = Math.min(Math.max(body.x + vx, 0), levelW - body.w);
  setSlide(sim, crate, blocked(body) || body.x === x ? 0 : vx * SLIDE_FRICTION);
  if (blocked(body)) body.x = x;
}

const GRAVITY = 0.5;
const HOP_SPEED = 12;

function hopOut(sim: ecs.Sim, crate: ecs.Entity, blocked: (box: Box) => boolean) {
  if (ecs.body(sim.state, crate).y > LEVEL_H) fallOut(sim, crate);
  else driftHop(sim, crate, blocked);
}

function fallOut(sim: ecs.Sim, crate: ecs.Entity) {
  setSlide(sim, crate, 0);
  const to = pitEdge(sim, crate);
  const body = ecs.body(sim.state, crate);
  if (to === undefined) {
    endHop(sim, crate);
    const shelf = sim.queries.shelves.entities[0];
    if (shelf !== undefined) {
      const shelfBody = ecs.body(sim.state, shelf);
      body.x = shelfBody.x - 60;
      body.y = shelfBody.y - 100;
      ecs.velocity(sim.state, crate).vy = 0;
    }
    return;
  }
  body.y = LEVEL_H;
  ecs.velocity(sim.state, crate).vy = -HOP_SPEED;
  startHop(sim, crate, to);
}

function overlapsPlayer(sim: ecs.Sim, body: Box) {
  for (const hero of sim.queries.players) if (overlaps(body, ecs.body(sim.state, hero))) return true;
  return false;
}

function driftHop(sim: ecs.Sim, crate: ecs.Entity, blocked: (box: Box) => boolean) {
  const hop = hopOf(sim, crate);
  const body = ecs.body(sim.state, crate);
  const velocity = ecs.velocity(sim.state, crate);
  if (hop && hop.drift === undefined && body.y + body.h <= GROUND)
    hop.drift = ((hop.to - body.x) * GRAVITY) / (-2 * velocity.vy);
  if (hop?.drift === undefined) return;
  const x = body.x;
  body.x += Math.abs(hop.to - body.x) < Math.abs(hop.drift) ? hop.to - body.x : hop.drift;
  if (blocked(body)) body.x = x;
  if (velocity.vy > 0) hop.falling = true;
  else if (hop.falling && velocity.vy === 0 && !overlapsPlayer(sim, body)) endHop(sim, crate);
}

function pitEdge(sim: ecs.Sim, crate: ecs.Entity) {
  const body = ecs.body(sim.state, crate);
  const mid = body.x + body.w / 2;
  let left: ecs.Body | undefined;
  let right: ecs.Body | undefined;
  for (const piece of ecs.floorBodies(sim)) {
    if (piece.x + piece.w <= mid && (!left || piece.x + piece.w > left.x + left.w)) left = piece;
    if (piece.x >= mid && (!right || piece.x < right.x)) right = piece;
  }
  if (!left && !right) return undefined;
  const leftX = left && left.x + left.w - body.w - 4;
  const rightX = right && right.x + 4;
  if (leftX === undefined) return rightX;
  if (rightX === undefined) return leftX;
  return mid - (left!.x + left!.w) <= right!.x - mid ? leftX : rightX;
}

const landedOn = (sim: ecs.Sim, crate: ecs.Entity, solid: Box) => {
  const body = ecs.body(sim.state, crate);
  return overlaps(body, solid) && body.y + body.h - ecs.velocity(sim.state, crate).vy <= solid.y + 1;
};

function settleCube(sim: ecs.Sim, crate: ecs.Entity, fixed: readonly Box[], crates: readonly ecs.Entity[]) {
  const body = ecs.body(sim.state, crate);
  const velocity = ecs.velocity(sim.state, crate);
  velocity.vy += 0.5;
  body.y += velocity.vy;
  for (const solid of fixed) {
    if (!overlaps(body, solid)) continue;
    if (landedOn(sim, crate, solid)) {
      body.y = solid.y - body.h;
      velocity.vy = 0;
    } else body.x = pushedAside(body, solid);
  }
  for (const other of crates)
    if (other !== crate && !ecs.crate(sim.state, other).held && landedOn(sim, crate, ecs.body(sim.state, other))) {
      body.y = ecs.body(sim.state, other).y - body.h;
      velocity.vy = 0;
    }
}
