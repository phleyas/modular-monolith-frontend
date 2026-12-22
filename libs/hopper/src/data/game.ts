import { RECOVER, updateEnemy } from './enemy';
import {
  DRIFT,
  generateLevel,
  MOVERS,
  GROUND,
  HOLE_W,
  LEVEL_H,
  LEVEL_W,
  PORTAL_H,
  PORTAL_W,
  PUZZLE,
  SLIME_H,
} from './level';
import type { Box, Enemy, GameState, Hole, Input, Player, Puzzle } from './types';

export const SWING = 10;
export const MAX_HEARTS = 3;
const HURT_FRAMES = 90;
export const CLIMB_FRAMES = 28;
const ease = (progress: number) => {
  const clamped = Math.min(1, Math.max(0, progress));
  return clamped * clamped * (3 - 2 * clamped);
};
export const HANG_DROP = 26;
const HOLE_POP_SPEED = 9;
const LAUNCH = 10;
export { PORTAL_X } from './level';
export const swordBox = (player: Player): Box => ({
  x: player.facing > 0 ? player.x + player.w : player.x - 34,
  y: player.y + 6,
  w: 34,
  h: 14,
});

export const overlaps = (first: Box, second: Box) =>
  first.x < second.x + second.w &&
  first.x + first.w > second.x &&
  first.y < second.y + second.h &&
  first.y + first.h > second.y;

const overlapsAny = (box: Box, others: Box[]) => others.some(other => overlaps(box, other));
const pushedAside = (mover: Box, blocker: Box) =>
  mover.x + mover.w / 2 < blocker.x + blocker.w / 2 ? blocker.x - mover.w : blocker.x + blocker.w;

function toggleGrab(state: GameState, blocked: (box: Box) => boolean) {
  const player = state.player;
  const held = state.cubes.find(cube => cube.held);
  if (!held) {
    const near = { x: player.x - 10, y: player.y, w: player.w + 20, h: player.h };
    const pick = state.cubes.find(cube => player.y + player.h > cube.y + 2 && overlaps(near, cube));
    if (pick) pick.held = true;
    return;
  }
  const drop = {
    ...held,
    x: player.facing > 0 ? player.x + player.w + 2 : player.x - held.w - 2,
    y: player.y + player.h - held.h,
  };
  if (!blocked(drop)) Object.assign(held, drop, { held: false, vy: 0 });
}

function pushCube(state: GameState, cube: Box, blocked: (cube: Box) => boolean) {
  const player = state.player;
  if (!player.vx || !overlaps(player, cube) || player.y + player.h <= cube.y + 4) return;
  const x = cube.x;
  cube.x = Math.min(Math.max(cube.x + player.vx, 0), LEVEL_W - cube.w);
  if (blocked(cube)) cube.x = x;
}

function updateCubes(state: GameState, grab: boolean) {
  const player = state.player;
  const fixed = [...state.platforms, state.shelf, ...(state.open ? [] : [state.gate])];
  const blocked = (box: Box) => overlapsAny(box, fixed);
  if (grab && !state.grabbed) toggleGrab(state, blocked);
  state.grabbed = grab;
  for (const cube of state.cubes) {
    if (cube.held) {
      Object.assign(cube, { x: player.x + player.w / 2 - cube.w / 2, y: player.y - cube.h - 2, vy: 0 });
      continue;
    }
    pushCube(state, cube, blocked);
    settleCube(cube, fixed);
    if (cube.y > LEVEL_H) Object.assign(cube, { x: state.shelf.x - 60, y: state.shelf.y - 100, vy: 0 });
  }
}

function settleCube(cube: GameState['cubes'][number], fixed: Box[]) {
  cube.vy += 0.5;
  cube.y += cube.vy;
  for (const solid of fixed) {
    if (!overlaps(cube, solid)) continue;
    if (cube.y + cube.h - cube.vy <= solid.y + 1) {
      cube.y = solid.y - cube.h;
      cube.vy = 0;
    } else cube.x = pushedAside(cube, solid);
  }
}

function climbStep(player: Player, climb: NonNullable<Player['climb']>) {
  const progress = ++climb.t / CLIMB_FRAMES;
  player.y = climb.y0 + (climb.y - climb.y0) * ease(progress / 0.7);
  player.x = climb.x0 + (climb.x - climb.x0) * ease((progress - 0.55) / 0.45);
  if (progress >= 1) Object.assign(player, { hang: 0, climb: undefined, ground: true });
  player.vx = player.vy = 0;
}

function holdsOn(player: Player, dir: number) {
  if (player.climb) {
    climbStep(player, player.climb);
    return true;
  }
  if (dir && dir !== player.facing) {
    player.hang = 0;
    return false;
  }
  player.hang++;
  Object.assign(player, { vx: 0, vy: 0, run: 0 });
  return true;
}

function updateRun(player: Player, input: Input) {
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (player.hang && holdsOn(player, dir)) return;
  if (dir) player.run += (1 - player.run) * 0.05;
  else if (player.ground) player.run = 0;
  player.vx = dir * 3.5 * (0.4 + 0.6 * player.run);
  if (player.vx) player.facing = Math.sign(player.vx);
  player.walk += ((player.ground && player.vx !== 0 ? 1 : 0) - player.walk) * 0.2;
  if (input.jump && player.ground) {
    player.vy = -11;
    player.ground = false;
  }
  player.vy += 0.5;
}

function movePlayer(state: GameState, input: Input) {
  const player = state.player;
  player.x = Math.min(Math.max(0, player.x + player.vx), LEVEL_W - player.w);
  updateCubes(state, input.grab);
  if (player.climb) return;
  const solids = [
    ...state.platforms,
    state.shelf,
    ...state.cubes.filter(cube => !cube.held),
    ...(state.open ? [] : [state.gate]),
  ];
  for (const solid of solids)
    if (overlaps(player, solid)) player.x = player.vx > 0 ? solid.x - player.w : solid.x + solid.w;
  moveVertically(player, solids);
  if (player.hang) mantle(state, input);
  else grabLedge(state, (input.right ? 1 : 0) - (input.left ? 1 : 0));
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

function mantle(state: GameState, input: Input) {
  const player = state.player;
  if (player.hang < 6 || !(input.jump || (player.facing > 0 ? input.right : input.left))) return;
  const ledge = [...state.platforms, state.shelf].find(
    platform =>
      player.y === platform.y + HANG_DROP &&
      Math.abs(player.facing > 0 ? platform.x - player.x - player.w : player.x - platform.x - platform.w) <= 1
  );
  if (!ledge) return;
  const up = {
    x: player.facing > 0 ? ledge.x : ledge.x + ledge.w - player.w,
    y: ledge.y - player.h,
    w: player.w,
    h: player.h,
  };
  if (overlapsAny(up, [...state.platforms, state.shelf])) return;
  player.climb = { x0: player.x, y0: player.y, x: up.x, y: up.y, t: 0 };
}

function grabLedge(state: GameState, dir: number) {
  const player = state.player;
  if (player.ground || player.vy <= 0) return;
  for (const platform of [...state.platforms, state.shelf]) {
    const side = dir || player.facing;
    const gap = side > 0 ? platform.x - (player.x + player.w) : player.x - (platform.x + platform.w);
    const reach = player.y - platform.y - HANG_DROP;
    if (gap >= -6 && gap <= 14 && reach >= -14 && reach <= 10 + player.vy) {
      const x = side > 0 ? platform.x - player.w : platform.x + platform.w;
      Object.assign(player, { hang: 1, facing: side, vx: 0, vy: 0, x, y: platform.y + HANG_DROP });
      return;
    }
  }
}

function swingSword(state: GameState, attack: boolean) {
  state.cooldown--;
  if (attack && state.cooldown <= 0) state.cooldown = SWING * 2;
  if (state.cooldown <= SWING) return;
  const blade = swordBox(state.player);
  for (const enemy of state.enemies)
    if (!enemy.dead && overlaps(blade, enemy)) {
      enemy.dead = true;
      state.score += 50;
    }
}

function fall(enemy: Enemy, platforms: Box[]) {
  const bottom = enemy.y + enemy.h;
  enemy.vy += 0.5;
  enemy.y += enemy.vy;
  for (const platform of platforms)
    if (enemy.vy > 0 && bottom <= platform.y + 1 && overlaps(enemy, platform)) {
      enemy.y = platform.y - enemy.h;
      enemy.vy = 0;
    }
}

const standsOn = (body: Box, platforms: Box[]) =>
  platforms.some(
    platform =>
      platform.y === body.y + body.h &&
      body.x + body.w / 2 >= platform.x &&
      body.x + body.w / 2 <= platform.x + platform.w
  );

function moveEnemy(enemy: Enemy, state: GameState, walls: Box[]) {
  const x = enemy.x;
  const wasSupported = standsOn(enemy, state.platforms);
  updateEnemy(enemy, state.player, state.cooldown <= 0);
  if (wasSupported && !standsOn(enemy, state.platforms)) {
    enemy.x = x;
    enemy.dir = -enemy.dir;
  }
  fall(enemy, state.platforms);
  if (enemy.x < 0 || overlapsAny(enemy, walls)) enemy.dir = -enemy.dir;
}

function updateEnemies(state: GameState) {
  const player = state.player;
  if (player.hurt > 0) player.hurt--;
  const walls = state.platforms.slice(1);
  const falling = player.vy > 0;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    moveEnemy(enemy, state, walls);
    if (!overlaps(player, enemy)) continue;
    if (falling && player.y + player.h - enemy.y < 16) {
      enemy.dead = true;
      player.vy = -8;
      state.score += 100;
    } else if (player.hurt <= 0) {
      player.hearts--;
      player.hurt = HURT_FRAMES;
      player.vy = -6;
      player.hang = 0;
      player.climb = undefined;
      if (player.hearts <= 0) state.status = 'dead';
    }
  }
}

function collect(state: GameState) {
  const player = state.player;
  for (const gem of state.coins)
    if (!gem.got && overlaps(player, gem)) {
      gem.got = true;
      state.score += 10;
    }
  if (!state.key.got && overlaps(player, state.key)) {
    state.key.got = true;
    state.score += 100;
  }
}

function launch(state: GameState, body: Box, exit: Box) {
  for (const enemy of state.enemies) {
    if (enemy === body || enemy.dead || !overlaps(enemy, exit)) continue;
    const dir = enemy.x + enemy.w / 2 < body.x + body.w / 2 ? -1 : 1;
    const x = dir > 0 ? Math.max(enemy.x, exit.x + exit.w + 2) : Math.min(enemy.x, exit.x - enemy.w - 2);
    Object.assign(enemy, { x, vy: -LAUNCH, vx: dir * 3, dir, mode: 'recover', timer: RECOVER });
  }
}

function throughHoles(state: GameState) {
  const wandering = state.enemies.filter(enemy => !enemy.dead && enemy.mode === 'patrol');
  const bodies = [state.player, ...state.cubes.filter(cube => !cube.held), ...wandering];
  const mouths = (state.holes ?? []).flatMap(hole => [hole, { from: hole.to, to: hole.from }]);
  const walls = [...state.platforms, state.shelf];
  for (const body of bodies)
    for (const { from, to } of mouths)
      if (onMouth(body, from)) teleport(state, body, exitSpot(body, from, to, walls), to);
}

const onMouth = (body: Box & { vy: number }, from: Hole['from']) => {
  const mid = body.x + body.w / 2;
  return body.vy === 0 && body.y + body.h === from.y && mid >= from.x && mid <= from.x + HOLE_W;
};

function exitSpot(body: Box, from: Hole['from'], to: Hole['to'], walls: Box[]) {
  const side = body.x + body.w / 2 < from.x + HOLE_W / 2 ? 1 : -1;
  const out = (direction: number) => ({
    x: direction > 0 ? to.x + HOLE_W + 2 : to.x - body.w - 2,
    y: to.y - body.h,
    w: body.w,
    h: body.h,
  });
  return overlapsAny(out(side), walls) ? out(-side) : out(side);
}

function teleport(state: GameState, body: Box & { vy: number }, spot: Box, to: Hole['to']) {
  Object.assign(body, { x: spot.x, y: spot.y, vy: -HOLE_POP_SPEED });
  launch(state, body, { x: Math.min(to.x, spot.x), y: spot.y, w: HOLE_W + body.w + 2, h: body.h });
  if (body !== state.player) return;
  Object.assign(state.player, { ground: false, hang: 0, climb: undefined });
  const held = state.cubes.find(cube => cube.held);
  if (held) Object.assign(held, { x: body.x + body.w / 2 - held.w / 2, y: body.y - held.h - 2 });
}

const DRIFT_SPEED = (2 * Math.PI) / 240;
const drift = (frame: number) => Math.round(DRIFT * Math.sin(frame * DRIFT_SPEED));

function shoveOut(body: Box, platform: Box, axis: 'x' | 'y') {
  if (axis === 'x') body.x = pushedAside(body, platform);
  else body.y = body.y + body.h / 2 < platform.y + platform.h / 2 ? platform.y - body.h : platform.y + platform.h;
}

function movePlatforms(state: GameState) {
  const frame = state.frame ?? 0;
  state.frame = frame + 1;
  const delta = drift(frame + 1) - drift(frame);
  if (!delta) return;
  const player = state.player;
  const riders = [player, ...state.cubes.filter(cube => !cube.held), ...state.enemies.filter(enemy => !enemy.dead)];
  for (const platform of state.platforms) {
    const axis = MOVERS[platform.kind];
    if (axis) movePlatform(player, riders, platform, axis, delta);
  }
}

const hangsFrom = (player: Player, platform: Box) =>
  player.hang > 0 &&
  player.y === platform.y + HANG_DROP &&
  Math.abs(player.facing > 0 ? platform.x - player.x - player.w : player.x - platform.x - platform.w) <= 1;

function movePlatform(player: Player, riders: Box[], platform: Box, axis: 'x' | 'y', delta: number) {
  const onTop = riders.filter(body => body.y + body.h === platform.y && acrossX(body, platform));
  const climbing = player.climb?.y === platform.y - player.h && acrossX({ x: player.climb.x, w: player.w }, platform);
  const held = hangsFrom(player, platform) || climbing;
  platform[axis] += delta;
  for (const body of onTop) body[axis] += delta;
  if (held && !onTop.includes(player)) player[axis] += delta;
  if (climbing && player.climb) {
    player.climb[`${axis}0`] += delta;
    player.climb[axis] += delta;
  }
  for (const body of riders)
    if (!onTop.includes(body) && !(body === player && held) && overlaps(body, platform)) shoveOut(body, platform, axis);
}

const acrossX = (body: { x: number; w: number }, platform: Box) =>
  body.x < platform.x + platform.w && platform.x < body.x + body.w;

export function step(state: GameState, input: Input): void {
  if (state.status !== 'play') return;
  const player = state.player;
  movePlatforms(state);
  updateRun(player, input);
  movePlayer(state, input);
  if (state.plates.every(plate => state.cubes.some(cube => !cube.held && overlaps(cube, plate)))) state.open = true;
  swingSword(state, input.attack);
  updateEnemies(state);
  throughHoles(state);
  collect(state);
  if (player.y > LEVEL_H + 60) state.status = 'dead';
  const portal = { x: state.portalX, y: state.portalY - PORTAL_H, w: PORTAL_W, h: PORTAL_H };
  if (state.key.got && player.ground && overlaps(player, portal)) state.status = 'win';
}

const plateY = (plate: Box, i: number, puzzle: Puzzle) =>
  i === 0 ? puzzle.plateY ?? plate.y : puzzle.shelf.y - plate.h;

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
    cubes: PUZZLE.cubes.map((cube, i) => ({ ...cube, ...level.puzzle.cubes[i] })),
    plates: PUZZLE.plates.map((plate, i) => ({
      ...plate,
      x: level.puzzle.plateX[i],
      y: plateY(plate, i, level.puzzle),
    })),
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
