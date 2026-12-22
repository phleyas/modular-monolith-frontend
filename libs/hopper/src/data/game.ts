import { RECOVER, updateEnemy } from './enemy';
import { generateLevel, GROUND, HOLE_W, LEVEL_H, LEVEL_W, PORTAL_H, PORTAL_W, PUZZLE, SLIME_H } from './level';
import type { Box, Enemy, GameState, Hole, Input, Player, Puzzle } from './types';

export const SWING = 10;
export const MAX_HEARTS = 3;
const HURT_FRAMES = 90;
export const CLIMB_FRAMES = 28;
const ease = (k: number) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};
export const HANG_DROP = 26;
const POP = 9;
const LAUNCH = 10;
export { PORTAL_X } from './level';
export const swordBox = (p: Player): Box => ({ x: p.facing > 0 ? p.x + p.w : p.x - 34, y: p.y + 6, w: 34, h: 14 });

export const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const overlapsAny = (b: Box, others: Box[]) => others.some(o => overlaps(b, o));
const pushedAside = (c: Box, b: Box) => (c.x + c.w / 2 < b.x + b.w / 2 ? b.x - c.w : b.x + b.w);

function toggleGrab(s: GameState, blocked: (c: Box) => boolean) {
  const p = s.player;
  const held = s.cubes.find(c => c.held);
  if (!held) {
    const near = { x: p.x - 10, y: p.y, w: p.w + 20, h: p.h };
    const pick = s.cubes.find(c => p.y + p.h > c.y + 2 && overlaps(near, c));
    if (pick) pick.held = true;
    return;
  }
  const drop = { ...held, x: p.facing > 0 ? p.x + p.w + 2 : p.x - held.w - 2, y: p.y + p.h - held.h };
  if (!blocked(drop)) Object.assign(held, drop, { held: false, vy: 0 });
}

function pushCube(s: GameState, c: Box, blocked: (c: Box) => boolean) {
  const p = s.player;
  if (!p.vx || !overlaps(p, c) || p.y + p.h <= c.y + 4) return;
  const x = c.x;
  c.x = Math.min(Math.max(c.x + p.vx, 0), LEVEL_W - c.w);
  if (blocked(c)) c.x = x;
}

function updateCubes(s: GameState, grab: boolean) {
  const p = s.player;
  const fixed = [...s.platforms, s.shelf, ...(s.open ? [] : [s.gate])];
  const blocked = (c: Box) => overlapsAny(c, fixed);
  if (grab && !s.grabbed) toggleGrab(s, blocked);
  s.grabbed = grab;
  for (const c of s.cubes) {
    if (c.held) {
      Object.assign(c, { x: p.x + p.w / 2 - c.w / 2, y: p.y - c.h - 2, vy: 0 });
      continue;
    }
    pushCube(s, c, blocked);
    settleCube(c, fixed);
    if (c.y > LEVEL_H) Object.assign(c, { x: s.shelf.x - 60, y: s.shelf.y - 100, vy: 0 });
  }
}

function settleCube(c: GameState['cubes'][number], fixed: Box[]) {
  c.vy += 0.5;
  c.y += c.vy;
  for (const b of fixed) {
    if (!overlaps(c, b)) continue;
    if (c.y + c.h - c.vy <= b.y + 1) {
      c.y = b.y - c.h;
      c.vy = 0;
    } else c.x = pushedAside(c, b);
  }
}

function climbStep(p: Player, c: NonNullable<Player['climb']>) {
  const u = ++c.t / CLIMB_FRAMES;
  p.y = c.y0 + (c.y - c.y0) * ease(u / 0.7);
  p.x = c.x0 + (c.x - c.x0) * ease((u - 0.55) / 0.45);
  if (u >= 1) Object.assign(p, { hang: 0, climb: undefined, ground: true });
  p.vx = p.vy = 0;
}

function holdsOn(p: Player, dir: number) {
  if (p.climb) {
    climbStep(p, p.climb);
    return true;
  }
  if (dir && dir !== p.facing) {
    p.hang = 0;
    return false;
  }
  p.hang++;
  Object.assign(p, { vx: 0, vy: 0, run: 0 });
  return true;
}

function updateRun(p: Player, input: Input) {
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (p.hang && holdsOn(p, dir)) return;
  if (dir) p.run += (1 - p.run) * 0.05;
  else if (p.ground) p.run = 0;
  p.vx = dir * 3.5 * (0.4 + 0.6 * p.run);
  if (p.vx) p.facing = Math.sign(p.vx);
  p.walk += ((p.ground && p.vx !== 0 ? 1 : 0) - p.walk) * 0.2;
  if (input.jump && p.ground) {
    p.vy = -11;
    p.ground = false;
  }
  p.vy += 0.5;
}

function movePlayer(s: GameState, input: Input) {
  const p = s.player;
  p.x = Math.min(Math.max(0, p.x + p.vx), LEVEL_W - p.w);
  updateCubes(s, input.grab);
  if (p.climb) return;
  const solids = [...s.platforms, s.shelf, ...s.cubes.filter(c => !c.held), ...(s.open ? [] : [s.gate])];
  for (const b of solids) if (overlaps(p, b)) p.x = p.vx > 0 ? b.x - p.w : b.x + b.w;
  moveVertically(p, solids);
  if (p.hang) mantle(s, input);
  else grabLedge(s, (input.right ? 1 : 0) - (input.left ? 1 : 0));
}

function moveVertically(p: Player, solids: Box[]) {
  p.y += p.vy;
  p.ground = false;
  for (const b of solids) {
    if (!overlaps(p, b)) continue;
    if (p.vy > 0) {
      p.y = b.y - p.h;
      p.ground = true;
    } else p.y = b.y + b.h;
    p.vy = 0;
  }
}

function mantle(s: GameState, input: Input) {
  const p = s.player;
  if (p.hang < 6 || !(input.jump || (p.facing > 0 ? input.right : input.left))) return;
  const ledge = [...s.platforms, s.shelf].find(
    b => p.y === b.y + HANG_DROP && Math.abs(p.facing > 0 ? b.x - p.x - p.w : p.x - b.x - b.w) <= 1
  );
  if (!ledge) return;
  const up = { x: p.facing > 0 ? ledge.x : ledge.x + ledge.w - p.w, y: ledge.y - p.h, w: p.w, h: p.h };
  if (overlapsAny(up, [...s.platforms, s.shelf])) return;
  p.climb = { x0: p.x, y0: p.y, x: up.x, y: up.y, t: 0 };
}

function grabLedge(s: GameState, dir: number) {
  const p = s.player;
  if (p.ground || p.vy <= 0) return;
  for (const b of [...s.platforms, s.shelf]) {
    const side = dir || p.facing;
    const gap = side > 0 ? b.x - (p.x + p.w) : p.x - (b.x + b.w);
    const reach = p.y - b.y - HANG_DROP;
    if (gap >= -6 && gap <= 14 && reach >= -14 && reach <= 10 + p.vy) {
      const x = side > 0 ? b.x - p.w : b.x + b.w;
      Object.assign(p, { hang: 1, facing: side, vx: 0, vy: 0, x, y: b.y + HANG_DROP });
      return;
    }
  }
}

function swingSword(s: GameState, attack: boolean) {
  s.cooldown--;
  if (attack && s.cooldown <= 0) s.cooldown = SWING * 2;
  if (s.cooldown <= SWING) return;
  const blade = swordBox(s.player);
  for (const e of s.enemies)
    if (!e.dead && overlaps(blade, e)) {
      e.dead = true;
      s.score += 50;
    }
}

function fall(e: Enemy, platforms: Box[]) {
  const bottom = e.y + e.h;
  e.vy += 0.5;
  e.y += e.vy;
  for (const b of platforms)
    if (e.vy > 0 && bottom <= b.y + 1 && overlaps(e, b)) {
      e.y = b.y - e.h;
      e.vy = 0;
    }
}

const standsOn = (e: Box, platforms: Box[]) =>
  platforms.some(b => b.y === e.y + e.h && e.x + e.w / 2 >= b.x && e.x + e.w / 2 <= b.x + b.w);

function moveEnemy(e: Enemy, s: GameState, walls: Box[]) {
  const x = e.x;
  const was = standsOn(e, s.platforms);
  updateEnemy(e, s.player, s.cooldown <= 0);
  if (was && !standsOn(e, s.platforms)) {
    e.x = x;
    e.dir = -e.dir;
  }
  fall(e, s.platforms);
  if (e.x < 0 || overlapsAny(e, walls)) e.dir = -e.dir;
}

function updateEnemies(s: GameState) {
  const p = s.player;
  if (p.hurt > 0) p.hurt--;
  const walls = s.platforms.slice(1);
  const falling = p.vy > 0;
  for (const e of s.enemies) {
    if (e.dead) continue;
    moveEnemy(e, s, walls);
    if (!overlaps(p, e)) continue;
    if (falling && p.y + p.h - e.y < 16) {
      e.dead = true;
      p.vy = -8;
      s.score += 100;
    } else if (p.hurt <= 0) {
      p.hearts--;
      p.hurt = HURT_FRAMES;
      p.vy = -6;
      p.hang = 0;
      p.climb = undefined;
      if (p.hearts <= 0) s.status = 'dead';
    }
  }
}

function collect(s: GameState) {
  const p = s.player;
  for (const c of s.coins)
    if (!c.got && overlaps(p, c)) {
      c.got = true;
      s.score += 10;
    }
  if (!s.key.got && overlaps(p, s.key)) {
    s.key.got = true;
    s.score += 100;
  }
}

function launch(s: GameState, b: Box, exit: Box) {
  for (const e of s.enemies) {
    if (e === b || e.dead || !overlaps(e, exit)) continue;
    const dir = e.x + e.w / 2 < b.x + b.w / 2 ? -1 : 1;
    const x = dir > 0 ? Math.max(e.x, exit.x + exit.w + 2) : Math.min(e.x, exit.x - e.w - 2);
    Object.assign(e, { x, vy: -LAUNCH, vx: dir * 3, dir, mode: 'recover', timer: RECOVER });
  }
}

function throughHoles(s: GameState) {
  const wandering = s.enemies.filter(e => !e.dead && e.mode === 'patrol');
  const bodies = [s.player, ...s.cubes.filter(c => !c.held), ...wandering];
  const mouths = (s.holes ?? []).flatMap(h => [h, { from: h.to, to: h.from }]);
  const walls = [...s.platforms, s.shelf];
  for (const b of bodies)
    for (const { from, to } of mouths) if (onMouth(b, from)) teleport(s, b, exitSpot(b, from, to, walls), to);
}

const onMouth = (b: Box & { vy: number }, from: Hole['from']) => {
  const mid = b.x + b.w / 2;
  return b.vy === 0 && b.y + b.h === from.y && mid >= from.x && mid <= from.x + HOLE_W;
};

function exitSpot(b: Box, from: Hole['from'], to: Hole['to'], walls: Box[]) {
  const side = b.x + b.w / 2 < from.x + HOLE_W / 2 ? 1 : -1;
  const out = (d: number) => ({ x: d > 0 ? to.x + HOLE_W + 2 : to.x - b.w - 2, y: to.y - b.h, w: b.w, h: b.h });
  return overlapsAny(out(side), walls) ? out(-side) : out(side);
}

function teleport(s: GameState, b: Box & { vy: number }, spot: Box, to: Hole['to']) {
  Object.assign(b, { x: spot.x, y: spot.y, vy: -POP });
  launch(s, b, { x: Math.min(to.x, spot.x), y: spot.y, w: HOLE_W + b.w + 2, h: b.h });
  if (b !== s.player) return;
  Object.assign(s.player, { ground: false, hang: 0, climb: undefined });
  const held = s.cubes.find(c => c.held);
  if (held) Object.assign(held, { x: b.x + b.w / 2 - held.w / 2, y: b.y - held.h - 2 });
}

export function step(s: GameState, input: Input): void {
  if (s.status !== 'play') return;
  const p = s.player;
  updateRun(p, input);
  movePlayer(s, input);
  if (s.plates.every(pl => s.cubes.some(c => !c.held && overlaps(c, pl)))) s.open = true;
  swingSword(s, input.attack);
  updateEnemies(s);
  throughHoles(s);
  collect(s);
  if (p.y > LEVEL_H + 60) s.status = 'dead';
  const portal = { x: s.portalX, y: s.portalY - PORTAL_H, w: PORTAL_W, h: PORTAL_H };
  if (s.key.got && p.ground && overlaps(p, portal)) s.status = 'win';
}

const plateY = (plate: Box, i: number, pz: Puzzle) => (i === 0 ? pz.plateY ?? plate.y : pz.shelf.y - plate.h);

export function initialState(seed = Math.floor(Math.random() * 2 ** 32), level = generateLevel(seed)): GameState {
  return {
    player: {
      x: 50,
      y: GROUND - 230,
      w: 24,
      h: 30,
      vx: 0,
      vy: 0,
      ground: false,
      facing: 1,
      walk: 0,
      run: 0,
      hearts: MAX_HEARTS,
      hurt: 0,
      hang: 0,
    },
    platforms: level.platforms,
    enemies: level.slimes.map(({ x, y }, i) => ({
      x,
      y,
      w: 24,
      h: SLIME_H,
      vy: 0,
      vx: -(0.5 + (i % 3) * 0.2),
      speed: 0.5 + (i % 3) * 0.2,
      dir: -1,
      mode: 'patrol' as const,
      timer: 60 + (i % 4) * 30,
      alert: 0,
      dead: false,
    })),
    coins: level.gems.map(({ x, y }) => ({ x, y, w: 16, h: 16, got: false })),
    key: { ...level.key, w: 20, h: 20, got: false },
    portalX: level.portalX,
    portalY: level.portalY,
    cubes: PUZZLE.cubes.map((c, i) => ({ ...c, ...level.puzzle.cubes[i] })),
    plates: PUZZLE.plates.map((c, i) => ({ ...c, x: level.puzzle.plateX[i], y: plateY(c, i, level.puzzle) })),
    shelf: { ...PUZZLE.shelf, ...level.puzzle.shelf },
    holes: structuredClone(level.holes ?? []),
    grabbed: false,
    gate: { ...PUZZLE.gate, x: level.puzzle.gateX },
    open: false,
    cooldown: 0,
    score: 0,
    status: 'play',
  };
}
