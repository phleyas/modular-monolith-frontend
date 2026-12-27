import fc from 'fast-check';
import { initialState, tick } from './features/game/sim/game';
import { customLevel, HOLE_W } from './shared/level/level';
import { GROUND } from './shared/level/constants';
import { HANG_DROP, overlaps } from './shared/level/rules';
import type { Box, Hole, Input, LevelDef, PlatformKind } from './shared/level/types';
import {
  resetIds,
  spawnCrate,
  spawnEnemy,
  spawnGate,
  spawnHole,
  spawnPickup,
  spawnPlatform,
  spawnPlate,
  spawnPlayer,
  spawnPortal,
  spawnSession,
  spawnScenery,
} from './features/game/data/spawn';
import {
  emptyState,
  type EnemyMode,
  type Entity,
  type GameState,
  type Hero,
  type Status,
} from './features/game/data/world';
import * as ecs from './features/game/data/world';

type PlayerPlace = Partial<{
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  ground: boolean;
  facing: number;
  walk: number;
  run: number;
  hearts: number;
  hurt: number;
  hang: number;
  cling: number;
  climb: { x0: number; y0: number; x: number; y: number; t: number };
}>;

type FlatPlayer = Box &
  Partial<{
    vx: number;
    vy: number;
    facing: number;
    ground: boolean;
    walk: number;
    run: number;
    hearts: number;
    hurt: number;
    hang: number;
    cling: number;
  }>;

type FlatEnemy = Box &
  Partial<{
    vx: number;
    vy: number;
    speed: number;
    dir: number;
    mode: EnemyMode;
    timer: number;
    alert: number;
    dead: boolean;
  }>;

type Seed = {
  player: FlatPlayer;
  platforms?: Array<Box & { kind?: PlatformKind }>;
  shelf?: Box & { kind?: PlatformKind };
  gate?: Box;
  cubes?: Array<Box & { held?: boolean; vy?: number }>;
  enemies?: FlatEnemy[];
  coins?: Box[];
  key?: Box;
  plates?: Box[];
  holes?: Hole[];
  portalX?: number;
  portalY?: number;
  open?: boolean;
  grabbed?: boolean;
  cooldown?: number;
  score?: number;
  status?: Status;
  w?: number;
  top?: number;
};

export function blankState(over: Partial<GameState> = {}): GameState {
  return { ...emptyState(), ...over };
}

const seedEnemies = (state: GameState, enemies: FlatEnemy[] = []) => {
  for (const enemy of enemies) {
    const entity = spawnEnemy(state, enemy);
    placeEnemy(state, entity, enemy);
    if (enemy.mode) ecs.brain(state, entity).mode = enemy.mode;
    if (enemy.dead) state.components.dead[String(entity)] = true;
  }
};

const seedSession = (state: GameState, partial: Seed) =>
  spawnSession(state, {
    open: partial.open ?? false,
    grabbed: partial.grabbed ?? false,
    cooldown: partial.cooldown ?? 0,
    score: partial.score ?? 0,
    status: partial.status ?? 'play',
    ...(partial.w === undefined ? {} : { w: partial.w }),
    ...(partial.top === undefined ? {} : { top: partial.top }),
  });

export function seedState(partial: Seed): GameState {
  resetIds();
  const state = blankState();
  spawnPlayer(state, partial.player);
  place(state, partial.player);
  for (const platform of partial.platforms ?? []) spawnPlatform(state, { ...platform, kind: platform.kind ?? 'stone' });
  spawnPlatform(
    state,
    { ...(partial.shelf ?? { x: 3000, y: 500, w: 100, h: 16 }), kind: partial.shelf?.kind ?? 'slab' },
    true
  );
  spawnGate(state, partial.gate ?? { x: 3500, y: 0, w: 16, h: 1050 });
  for (const cube of partial.cubes ?? []) spawnCrate(state, cube);
  seedEnemies(state, partial.enemies);
  for (const coin of partial.coins ?? []) spawnPickup(state, coin, 'gem');
  spawnPickup(state, partial.key ?? { x: -100, y: 0, w: 20, h: 20 }, 'key');
  for (const plate of partial.plates ?? []) spawnPlate(state, plate);
  for (const hole of partial.holes ?? []) spawnHole(state, hole);
  if (partial.portalX !== undefined && partial.portalY !== undefined)
    spawnPortal(state, partial.portalX, partial.portalY);
  seedSession(state, partial);
  spawnScenery(state);
  return state;
}

export const setPlatforms = (state: GameState, platforms: Array<Box & { kind?: PlatformKind }>) => {
  ecs.removeWhere(state, entity => ecs.has(state, entity, 'platform') && !ecs.has(state, entity, 'shelf'));
  for (const platform of platforms) spawnPlatform(state, { ...platform, kind: platform.kind ?? 'stone' });
  return state;
};

export const heroOf = (state: GameState): Hero => ecs.heroOf(state, ecs.playerOf(state));

function placeCling(state: GameState, player: Entity, frames: number) {
  if (frames) state.components.cling[String(player)] = { frames };
  else delete state.components.cling[String(player)];
}

const setIf = <T>(value: T | undefined, apply: (value: T) => void) => {
  if (value !== undefined) apply(value);
};

export function place(state: GameState, over: PlayerPlace) {
  const player = ecs.playerOf(state);
  const body = ecs.body(state, player);
  const velocity = ecs.velocity(state, player);
  setIf(over.x, value => (body.x = value));
  setIf(over.y, value => (body.y = value));
  setIf(over.w, value => (body.w = value));
  setIf(over.h, value => (body.h = value));
  setIf(over.vx, value => (velocity.vx = value));
  setIf(over.vy, value => (velocity.vy = value));
  setIf(over.ground, value => (ecs.grounded(state, player).on = value));
  setIf(over.facing, value => (ecs.facing(state, player).value = value));
  setIf(over.walk, value => (ecs.locomotion(state, player).walk = value));
  setIf(over.run, value => (ecs.locomotion(state, player).run = value));
  setIf(over.hearts, value => (ecs.health(state, player).hearts = value));
  setIf(over.hurt, value => (ecs.health(state, player).hurt = value));
  setIf(over.hang, value => (ecs.hang(state, player).frames = value));
  setIf(over.cling, value => placeCling(state, player, value));
  if ('climb' in over) {
    if (over.climb) state.components.climb[String(player)] = over.climb;
    else delete state.components.climb[String(player)];
  }
  return state;
}

export function placeCrate(
  state: GameState,
  cube: Entity,
  over: Partial<{ x: number; y: number; vy: number; held: boolean }>
) {
  const body = ecs.body(state, cube);
  if (over.x !== undefined) body.x = over.x;
  if (over.y !== undefined) body.y = over.y;
  if (over.vy !== undefined) ecs.velocity(state, cube).vy = over.vy;
  if (over.held !== undefined) {
    ecs.crate(state, cube).held = over.held;
    if (!over.held) delete ecs.crate(state, cube).holder;
  }
  return cube;
}

export function placeEnemy(
  state: GameState,
  enemy: Entity,
  over: Partial<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    dir: number;
    mode: ReturnType<typeof ecs.brain>['mode'];
    alert: number;
    timer: number;
    speed: number;
  }>
) {
  const body = ecs.body(state, enemy);
  const velocity = ecs.velocity(state, enemy);
  const brain = ecs.brain(state, enemy);
  if (over.x !== undefined) body.x = over.x;
  if (over.y !== undefined) body.y = over.y;
  if (over.vx !== undefined) velocity.vx = over.vx;
  if (over.vy !== undefined) velocity.vy = over.vy;
  if (over.dir !== undefined) brain.dir = over.dir;
  if (over.mode !== undefined) brain.mode = over.mode;
  if (over.alert !== undefined) brain.alert = over.alert;
  if (over.timer !== undefined) brain.timer = over.timer;
  if (over.speed !== undefined) brain.speed = over.speed;
  return enemy;
}

export const idle: Input = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };

export const seed = fc.integer({ min: 0, max: 2 ** 32 - 1 });

export const input = fc.record({
  left: fc.boolean(),
  right: fc.boolean(),
  jump: fc.boolean(),
  attack: fc.boolean(),
  grab: fc.boolean(),
  wave: fc.boolean(),
});
export const inputs = fc.array(input, { maxLength: 300 });

const jumpInput: Input = { left: false, right: false, jump: false, attack: false, grab: false, wave: false };

const jumpOutcome = (state: GameState, fromY: number, to: Box, aired: boolean) => {
  const player = ecs.playerOf(state);
  const body = ecs.body(state, player);
  if (ecs.hang(state, player).frames && body.y === to.y + HANG_DROP) return true;
  if (ecs.grounded(state, player).on && body.y + body.h === to.y) return body.x + body.w > to.x && body.x < to.x + to.w;
  if (aired && ecs.grounded(state, player).on && body.y + body.h !== to.y) return false;
  if (
    aired &&
    !ecs.hang(state, player).frames &&
    ecs.velocity(state, player).vy > 0 &&
    body.y + body.h > Math.max(fromY, to.y)
  )
    return false;
  return undefined;
};

export const jumpLands = (state: GameState, fromY: number, x: number, hold: number, dir: number, to: Box) => {
  const player = ecs.playerOf(state);
  Object.assign(ecs.body(state, player), { x, y: fromY - ecs.body(state, player).h });
  Object.assign(ecs.velocity(state, player), { vx: 0, vy: 0 });
  ecs.grounded(state, player).on = true;
  ecs.locomotion(state, player).run = 1;
  ecs.hang(state, player).frames = 0;
  delete state.components.climb[String(player)];
  ecs.session(state).status = 'play';
  let aired = false;
  for (let frame = 0; frame < 120; frame++) {
    jumpInput.right = dir > 0 && frame < hold;
    jumpInput.left = dir < 0 && frame < hold;
    jumpInput.jump = frame === 0;
    tick(state, jumpInput);
    if (!ecs.grounded(state, player).on) aired = true;
    const landed = jumpOutcome(state, fromY, to, aired);
    if (landed !== undefined) return landed;
  }
  return false;
};

const settle = (state: GameState, dir: number) => {
  if (!ecs.hang(state, ecs.playerOf(state)).frames) return;
  for (let frame = 0; frame < 40 && !ecs.grounded(state, ecs.playerOf(state)).on; frame++)
    tick(state, { ...idle, jump: frame % 2 === 0, right: dir > 0, left: dir < 0 });
};

export const reach = (state: GameState, from: Box, to: Box) => {
  for (const x of [from.x + from.w - 24, from.x + from.w / 2, from.x])
    for (let hold = 0; hold < 60; hold++)
      for (const dir of [1, -1]) {
        const copy = structuredClone(state);
        if (jumpLands(copy, from.y, x, hold, dir, to)) {
          settle(copy, dir);
          Object.assign(state, copy);
          return true;
        }
      }
  return false;
};

export const floor = (x: number) => ({ x, y: GROUND, w: 24, h: 0 });

export const isWall = (platform: Box) => platform.h > 200;

export const surfacesOf = (state: GameState): Box[] => {
  const platforms = ecs.platformsOf(state);
  const walls = platforms.filter(platform => isWall(ecs.body(state, platform)));
  const grounds = platforms.filter(
    platform => ecs.body(state, platform).y === GROUND && ecs.body(state, platform).h === 30
  );
  const split = grounds.flatMap(piece =>
    walls
      .filter(
        wall =>
          ecs.body(state, wall).x > ecs.body(state, piece).x &&
          ecs.body(state, wall).x < ecs.body(state, piece).x + ecs.body(state, piece).w
      )
      .sort((first, second) => ecs.body(state, first).x - ecs.body(state, second).x)
      .reduce<Box[]>(
        (parts, wall) => {
          const last = parts.at(-1);
          if (!last) return parts;
          return [
            ...parts.slice(0, -1),
            { ...last, w: ecs.body(state, wall).x - last.x },
            {
              ...last,
              x: ecs.body(state, wall).x + ecs.body(state, wall).w,
              w: last.x + last.w - ecs.body(state, wall).x - ecs.body(state, wall).w,
            },
          ];
        },
        [{ ...ecs.body(state, piece) }]
      )
  );
  return [
    ...split,
    ...platforms.filter(platform => !grounds.includes(platform)).map(platform => ecs.body(state, platform)),
    ecs.body(state, ecs.shelfOf(state)),
  ];
};

export const holds = (surface: Box, point: { x: number; y: number }) =>
  point.y === surface.y && point.x + HOLE_W / 2 >= surface.x && point.x + HOLE_W / 2 <= surface.x + surface.w;

export const standable = (state: GameState, point: { x: number; y: number }) =>
  ![...ecs.platformsOf(state), ecs.shelfOf(state)].some(platform =>
    overlaps(ecs.body(state, platform), {
      x: point.x,
      y: point.y - ecs.body(state, ecs.playerOf(state)).h,
      w: HOLE_W,
      h: ecs.body(state, ecs.playerOf(state)).h,
    })
  );

export const jumpable = (state: GameState, from: Box, to: Box) => {
  const gap = Math.max(to.x - (from.x + from.w), from.x - (to.x + to.w), 0);
  if (gap > 250 || from.y - to.y > 140) return false;
  const starts =
    from.w > 400
      ? [to.x - 80, to.x + to.w + 56]
          .map(x => Math.min(Math.max(x, from.x), from.x + from.w - 24))
          .map(x => ({ x, y: from.y, w: 24, h: 0 }))
      : [from];
  return starts.some(start => reach(structuredClone(state), start, to));
};

export const start = (def: LevelDef) => {
  const state = initialState(0, customLevel(def));
  ecs.removeWhere(state, entity => ecs.has(state, entity, 'enemy'));
  return state;
};

export const addCube = (state: GameState, cube: Box & { held?: boolean; vy?: number }) => spawnCrate(state, cube);

export const hold = (state: GameState, i: number) => {
  ecs.cratesOf(state).forEach((cube, j) => {
    ecs.crate(state, cube).held = i === j;
    if (i === j) ecs.crate(state, cube).holder = ecs.playerOf(state);
    else delete ecs.crate(state, cube).holder;
  });
  return state;
};

export const dropAt = (state: GameState, support: Box, x: number) => {
  const player = ecs.playerOf(state);
  Object.assign(ecs.body(state, player), { x, y: support.y - ecs.body(state, player).h });
  Object.assign(ecs.velocity(state, player), { vx: 0, vy: 0 });
  ecs.grounded(state, player).on = true;
  ecs.facing(state, player).value = 1;
  ecs.hang(state, player).frames = 0;
  delete state.components.climb[String(player)];
  for (let frame = 0; frame < 30; frame++) tick(state, { ...idle, grab: frame === 1 });
};

export const plateOf = (state: GameState, i: number) =>
  ecs
    .cratesOf(state)
    .some(
      cube => !ecs.crate(state, cube).held && overlaps(ecs.body(state, cube), ecs.body(state, ecs.platesOf(state)[i]))
    );

export const run = (levelSeed: number, inputList: Input[], check: (state: GameState, before: GameState) => void) => {
  const state = initialState(levelSeed);
  for (const i of inputList) {
    const before = structuredClone(state);
    tick(state, i);
    check(state, before);
  }
};
