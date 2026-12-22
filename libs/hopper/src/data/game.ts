import { updateEnemy } from './enemy';
import { generateLevel, GROUND, LEVEL_H, LEVEL_W, PUZZLE } from './level';
import type { Box, GameState, Input, Player } from './types';

export const SWING = 10;
export const MAX_HEARTS = 3;
const HURT_FRAMES = 90;
export const CLIMB_FRAMES = 28;
const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
export const HANG_DROP = 26; // hitbox top below the ledge when hanging; the drawn arms reach about this far above it
export const PORTAL_X = LEVEL_W - 120;
export const swordBox = (p: Player): Box => ({ x: p.facing > 0 ? p.x + p.w : p.x - 34, y: p.y + 6, w: 34, h: 14 });

export const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const overlapsAny = (b: Box, others: Box[]) => others.some(o => overlaps(b, o));

// E picks up the cube at your feet, or drops the one you carry in front of you if there is room.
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

// Walking into a free cube pushes it, unless something solid is in the way.
function pushCube(p: Player, c: Box, blocked: (c: Box) => boolean) {
  if (!p.vx || !overlaps(p, c) || p.y + p.h <= c.y + 4) return;
  const x = c.x;
  c.x = Math.min(Math.max(c.x + p.vx, PUZZLE.cubeMin), PORTAL_X - c.w);
  if (blocked(c)) c.x = x;
}

// Cubes: carried ones follow the player, the rest can be pushed and fall under gravity.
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
    pushCube(p, c, blocked);
    c.vy += 0.5;
    c.y += c.vy;
    for (const b of fixed)
      if (overlaps(c, b)) {
        c.y = c.vy > 0 ? b.y - c.h : b.y + b.h;
        c.vy = 0;
      }
  }
}

// Left/right input builds from a walk into a run; stopping on the ground resets it.
function updateRun(p: Player, input: Input) {
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (p.hang) {
    if (p.climb) {
      // heave up the wall first, then swing the body over the edge
      const c = p.climb;
      const u = ++c.t / CLIMB_FRAMES;
      p.y = c.y0 + (c.y - c.y0) * ease(u / 0.7);
      p.x = c.x0 + (c.x - c.x0) * ease((u - 0.55) / 0.45);
      if (u >= 1) Object.assign(p, { hang: 0, climb: undefined, ground: true });
      p.vx = p.vy = 0;
      return;
    }
    if (dir && dir !== p.facing) p.hang = 0; // pushing away lets go
    else {
      p.hang++;
      Object.assign(p, { vx: 0, vy: 0, run: 0 });
      return;
    }
  }
  if (dir) p.run += (1 - p.run) * 0.05;
  else if (p.ground) p.run = 0;
  p.vx = dir * 3.5 * (0.4 + 0.6 * p.run);
  if (p.vx) p.facing = Math.sign(p.vx);
  // eases 0 -> 1 while walking on the ground, so the animation blends instead of snapping
  p.walk += ((p.ground && p.vx !== 0 ? 1 : 0) - p.walk) * 0.2;
  if (input.jump && p.ground) {
    p.vy = -11;
    p.ground = false;
  }
  p.vy += 0.5;
}

// Moves the player one frame against the solid boxes, horizontally then vertically.
function movePlayer(s: GameState, input: Input) {
  const p = s.player;
  p.x = Math.max(0, p.x + p.vx);
  updateCubes(s, input.grab);
  if (p.climb) return; // the mantle moves through the ledge on purpose; collisions would shove the player out
  const solids = [...s.platforms, s.shelf, ...s.cubes.filter(c => !c.held), ...(s.open ? [] : [s.gate])];
  for (const b of solids) if (overlaps(p, b)) p.x = p.vx > 0 ? b.x - p.w : b.x + b.w;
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
  if (p.hang) mantle(s, input);
  else grabLedge(s, (input.right ? 1 : 0) - (input.left ? 1 : 0));
}

// After a short hang, jump or pushing into the ledge mantles onto it; if something is overhead you stay hanging.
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

// Falling beside a platform's edge with the hands level with its top, while pushing into it, grabs the ledge.
function grabLedge(s: GameState, dir: number) {
  const p = s.player;
  if (p.ground || p.vy <= 0) return;
  for (const b of [...s.platforms, s.shelf]) {
    // reaches toward whichever side is pushed, or the facing side if none; a wider window than a pixel-perfect edge
    const side = dir || p.facing;
    const gap = side > 0 ? b.x - (p.x + p.w) : p.x - (b.x + b.w);
    const reach = p.y - b.y - HANG_DROP; // how far the hands have dropped past the ledge top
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

// Slimes act, and touching one costs a heart (then brief invulnerability) unless you land on it from above.
function updateEnemies(s: GameState) {
  const p = s.player;
  if (p.hurt > 0) p.hurt--;
  const walls = s.platforms.slice(1);
  for (const e of s.enemies) {
    if (e.dead) continue;
    updateEnemy(e, p, s.cooldown <= 0);
    if (e.x < 0 || overlapsAny(e, walls)) e.dir = -e.dir;
    if (!overlaps(p, e)) continue;
    if (p.vy > 0 && p.y + p.h - e.y < 16) {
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

// Mutates `s` in place; called once per frame.
export function step(s: GameState, input: Input): void {
  if (s.status !== 'play') return;
  const p = s.player;
  updateRun(p, input);
  movePlayer(s, input);
  if (s.plates.every(pl => s.cubes.some(c => !c.held && overlaps(c, pl)))) s.open = true;
  swingSword(s, input.attack);
  updateEnemies(s);
  collect(s);
  if (p.y > LEVEL_H + 60) s.status = 'dead';
  // the portal is sealed until the key gem is collected
  if (!s.key.got) p.x = Math.min(p.x, PORTAL_X);
  else if (p.x > PORTAL_X) s.status = 'win';
}

export function initialState(seed = Math.floor(Math.random() * 2 ** 32)): GameState {
  const level = generateLevel(seed);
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
    enemies: level.slimeXs.map((x, i) => ({
      x,
      y: GROUND - 24,
      w: 24,
      h: 24,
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
    cubes: PUZZLE.cubes.map(c => ({ ...c })),
    plates: PUZZLE.plates.map(c => ({ ...c })),
    shelf: { ...PUZZLE.shelf },
    grabbed: false,
    gate: { ...PUZZLE.gate },
    open: false,
    cooldown: 0,
    score: 0,
    status: 'play',
  };
}
