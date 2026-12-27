import { Schema } from 'effect';
import { LevelDef } from '../../../shared/level/types';
import { Body, Crate, GameState, Hero, Velocity } from '../data/world';
import * as ecs from '../data/world';

const Indices = Schema.Array(Schema.Int);
const CubeMove = Schema.Struct({
  body: Body,
  velocity: Velocity,
  crate: Crate,
});
export const PeerMessage = Schema.Union([
  Schema.TaggedStruct('player', {
    level: Schema.String,
    played: Schema.Finite,
    player: Schema.Struct({
      id: Schema.Finite,
      body: Body,
      velocity: Velocity,
      facing: Schema.Struct({ value: Schema.Finite }),
      grounded: Schema.Struct({ on: Schema.Boolean }),
      locomotion: Schema.Struct({ walk: Schema.Finite, run: Schema.Finite }),
      health: Schema.Struct({ hearts: Schema.Finite, hurt: Schema.Finite }),
      hang: Schema.Struct({ frames: Schema.Finite }),
      cling: Schema.optional(Schema.Struct({ frames: Schema.Finite })),
      climb: Schema.optional(
        Schema.Struct({
          x0: Schema.Finite,
          y0: Schema.Finite,
          x: Schema.Finite,
          y: Schema.Finite,
          t: Schema.Finite,
        })
      ),
      wave: Schema.optional(Schema.Struct({ frames: Schema.Finite })),
      push: Schema.optional(Schema.Literal(true)),
      kick: Schema.optional(Schema.Literal(true)),
      dead: Schema.optional(Schema.Literal(true)),
    }),
    cooldown: Schema.Finite,
    got: Indices,
    killed: Indices,
    key: Schema.Boolean,
    cubes: Schema.Array(Schema.Struct({ i: Schema.Int, cube: CubeMove })),
  }),
  Schema.TaggedStruct('world', { level: Schema.String, state: GameState }),
  Schema.TaggedStruct('level', { def: LevelDef, opened: Schema.Finite }),
]);
export type PeerMessage = typeof PeerMessage.Type;
type Moves = Extract<PeerMessage, { _tag: 'player' }>;
const RelayMessage = Schema.Union([
  Schema.TaggedStruct('role', { host: Schema.Boolean }),
  Schema.TaggedStruct('peer', { here: Schema.Boolean }),
]);
export type RelayMessage = typeof RelayMessage.Type;
export const decodePeerMessage = Schema.decodeUnknownOption(Schema.fromJsonString(PeerMessage));
export const decodeRelayMessage = Schema.decodeUnknownOption(Schema.fromJsonString(RelayMessage));

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;

export function merge<T extends object>(target: T, source: T): T {
  const into = target as Json;
  const from = source as Json;
  for (const key of Object.keys(into)) if (!(key in from)) delete into[key];
  for (const [key, value] of Object.entries(from)) {
    const current = into[key];
    if (Array.isArray(value) && Array.isArray(current) && current.length === value.length)
      value.forEach((item, i) => {
        if (isObject(item) && isObject(current[i])) merge(current[i], item);
        else current[i] = item;
      });
    else if (isObject(value) && isObject(current) && !Array.isArray(value) && !Array.isArray(current))
      merge(current, value);
    else into[key] = value;
  }
  return target;
}

const HEARD_PX = 2;
const HEARD_WITHIN = 20;
export const claim = (mine: Map<number, number>, i: number) => mine.set(i, HEARD_WITHIN);

const copyValue = (current: unknown, value: unknown) => {
  if (isObject(value) && isObject(current) && !Array.isArray(value) && !Array.isArray(current)) {
    merge(current, structuredClone(value));
    return current;
  }
  return structuredClone(value);
};

const copyEntity = (from: GameState, fromId: number, to: GameState, toId: number) => {
  const fromKey = String(fromId);
  const toKey = String(toId);
  for (const component of Object.keys(from.components) as (keyof GameState['components'])[]) {
    const table = to.components[component] as Record<string, unknown>;
    const value = from.components[component][fromKey];
    if (value === undefined) delete table[toKey];
    else table[toKey] = copyValue(table[toKey], value);
  }
};

const copyAt = (from: GameState, fromIds: number[], to: GameState, toIds: number[]) => {
  fromIds.forEach((id, i) => {
    if (toIds[i] !== undefined) copyEntity(from, id, to, toIds[i]);
  });
};

const keepPlayer = (state: GameState, player: number) =>
  structuredClone({
    body: ecs.body(state, player),
    velocity: ecs.velocity(state, player),
    facing: ecs.facing(state, player),
    grounded: ecs.grounded(state, player),
    locomotion: ecs.locomotion(state, player),
    health: ecs.health(state, player),
    hang: ecs.hang(state, player),
    cling: ecs.cling(state, player),
    climb: ecs.climb(state, player),
    wave: ecs.wave(state, player),
    push: ecs.get(state, player, 'push'),
    kick: ecs.get(state, player, 'kick'),
    dead: ecs.get(state, player, 'dead'),
    input: ecs.get(state, player, 'input'),
    render: ecs.get(state, player, 'render'),
  });

const restoreFlag = (state: GameState, player: number, name: 'push' | 'kick' | 'dead', on: unknown) => {
  if (on) state.components[name][String(player)] = true;
  else delete state.components[name][String(player)];
};

const restorePose = <K extends 'cling' | 'climb' | 'wave'>(
  state: GameState,
  player: number,
  name: K,
  value: GameState['components'][K][string] | undefined
) => {
  if (value) state.components[name][String(player)] = value;
  else delete state.components[name][String(player)];
};

const restorePlayer = (state: GameState, player: number, kept: ReturnType<typeof keepPlayer>) => {
  Object.assign(ecs.body(state, player), kept.body);
  Object.assign(ecs.velocity(state, player), kept.velocity);
  Object.assign(ecs.facing(state, player), kept.facing);
  Object.assign(ecs.grounded(state, player), kept.grounded);
  Object.assign(ecs.locomotion(state, player), kept.locomotion);
  Object.assign(ecs.health(state, player), kept.health);
  Object.assign(ecs.hang(state, player), kept.hang);
  restorePose(state, player, 'cling', kept.cling);
  restorePose(state, player, 'climb', kept.climb);
  restorePose(state, player, 'wave', kept.wave);
  restoreFlag(state, player, 'push', kept.push);
  restoreFlag(state, player, 'kick', kept.kick);
  restoreFlag(state, player, 'dead', kept.dead);
  if (kept.input) state.components.input[String(player)] = kept.input;
  else delete state.components.input[String(player)];
  if (kept.render) state.components.render[String(player)] = true;
  else delete state.components.render[String(player)];
};

const keepScenery = (state: GameState) =>
  ecs.all(state, ['scenery']).map(entity => ({
    entity,
    scenery: structuredClone(ecs.scenery(state, entity)),
    body: ecs.has(state, entity, 'body') ? structuredClone(ecs.body(state, entity)) : undefined,
    render: ecs.has(state, entity, 'render'),
  }));

const restoreScenery = (state: GameState, kept: ReturnType<typeof keepScenery>) => {
  for (const entity of ecs.all(state, ['scenery']))
    if (!kept.some(item => item.entity === entity)) ecs.removeEntity(state, entity);
  for (const item of kept) {
    if (!state.entities.includes(item.entity)) state.entities.push(item.entity);
    state.components.scenery[String(item.entity)] = item.scenery;
    if (item.body) state.components.body[String(item.entity)] = item.body;
    if (item.render) state.components.render[String(item.entity)] = true;
  }
  for (const key of Object.keys(state.components.scenery))
    if (!state.entities.includes(Number(key))) delete state.components.scenery[key];
};

export function applyWorld(state: GameState, world: GameState, mine = new Map<number, number>()) {
  const player = ecs.playerOf(state);
  const { cooldown, grabbed, score, status } = ecs.session(state);
  const keptPlayer = keepPlayer(state, player);
  const keptScenery = keepScenery(state);
  const cubes = ecs.cratesOf(state);
  const worldCubes = ecs.cratesOf(world);
  const keptCubes = cubes.map((cube, i) => {
    const item = ecs.crate(state, cube);
    if (item.held && item.holder !== ecs.REMOTE_HOLDER)
      return structuredClone({
        body: ecs.body(state, cube),
        velocity: ecs.velocity(state, cube),
        crate: item,
      });
    if (!mine.has(i) || worldCubes[i] === undefined) return undefined;
    const left = (mine.get(i) ?? 0) - 1;
    const heard =
      Math.abs(ecs.body(world, worldCubes[i]).x - ecs.body(state, cube).x) <= HEARD_PX &&
      Math.abs(ecs.body(world, worldCubes[i]).y - ecs.body(state, cube).y) <= HEARD_PX;
    if (!heard && left > 0) {
      mine.set(i, left);
      return structuredClone({
        body: ecs.body(state, cube),
        velocity: ecs.velocity(state, cube),
        crate: ecs.crate(state, cube),
      });
    }
    mine.delete(i);
    return undefined;
  });
  const gems = ecs.gemsOf(state);
  const worldGems = ecs.gemsOf(world);
  const got = gems.map(
    (gem, i) => ecs.pickup(state, gem).got || !!(worldGems[i] !== undefined && ecs.pickup(world, worldGems[i]).got)
  );
  const keyGot = ecs.pickup(state, ecs.keyEntity(state)).got || ecs.pickup(world, ecs.keyEntity(world)).got;
  const enemies = ecs.enemiesOf(state);
  const worldEnemies = ecs.enemiesOf(world);
  const dead = enemies.map(enemy => ecs.has(state, enemy, 'dead'));
  merge(state.components, world.components);
  copyEntity(world, ecs.sessionEntity(world), state, ecs.sessionEntity(state));
  Object.assign(ecs.session(state), { cooldown, grabbed, score, status });
  copyAt(world, ecs.platformsOf(world), state, ecs.platformsOf(state));
  copyAt(world, worldEnemies, state, enemies);
  copyAt(world, worldGems, state, gems);
  copyAt(world, worldCubes, state, cubes);
  copyAt(world, ecs.platesOf(world), state, ecs.platesOf(state));
  copyEntity(world, ecs.shelfOf(world), state, ecs.shelfOf(state));
  const worldGate = ecs.gateOf(world);
  const stateGate = ecs.gateOf(state);
  if (worldGate !== undefined && stateGate !== undefined) copyEntity(world, worldGate, state, stateGate);
  copyEntity(world, ecs.keyEntity(world), state, ecs.keyEntity(state));
  copyAt(world, ecs.holeEntities(world), state, ecs.holeEntities(state));
  const worldPortal = ecs.portalOf(world);
  const statePortal = ecs.portalOf(state);
  if (worldPortal !== undefined && statePortal !== undefined) copyEntity(world, worldPortal, state, statePortal);
  restorePlayer(state, player, keptPlayer);
  restoreScenery(state, keptScenery);
  gems.forEach((gem, i) => {
    ecs.pickup(state, gem).got = got[i] ?? ecs.pickup(state, gem).got;
  });
  ecs.pickup(state, ecs.keyEntity(state)).got = keyGot;
  enemies.forEach((enemy, i) => {
    if (dead[i] || (worldEnemies[i] !== undefined && ecs.has(world, worldEnemies[i], 'dead')))
      state.components.dead[String(enemy)] = true;
  });
  cubes.forEach((cube, i) => {
    const kept = keptCubes[i];
    if (kept) {
      Object.assign(ecs.body(state, cube), kept.body);
      Object.assign(ecs.velocity(state, cube), kept.velocity);
      Object.assign(ecs.crate(state, cube), kept.crate);
    } else {
      const item = ecs.crate(state, cube);
      const remote = worldCubes[i] !== undefined && ecs.crate(world, worldCubes[i]).held;
      item.held = remote;
      if (remote) item.holder = ecs.REMOTE_HOLDER;
      else delete item.holder;
    }
  });
  ecs.resync(state);
}

const applyGuestCube = (state: GameState, cubes: number[], i: number, cube: Moves['cubes'][number]['cube']) => {
  if (cubes[i] === undefined) return;
  const item = ecs.crate(state, cubes[i]);
  if (item.held && item.holder !== ecs.REMOTE_HOLDER) return;
  Object.assign(ecs.body(state, cubes[i]), cube.body);
  Object.assign(ecs.velocity(state, cubes[i]), cube.velocity);
  item.held = cube.crate.held;
  if (item.held) item.holder = ecs.REMOTE_HOLDER;
  else delete item.holder;
};

export function applyGuest(state: GameState, moves: Moves) {
  const gems = ecs.gemsOf(state);
  const enemies = ecs.enemiesOf(state);
  const cubes = ecs.cratesOf(state);
  for (const i of moves.got) if (gems[i] !== undefined) ecs.pickup(state, gems[i]).got = true;
  if (moves.key) ecs.pickup(state, ecs.keyEntity(state)).got = true;
  for (const i of moves.killed) if (enemies[i] !== undefined) state.components.dead[String(enemies[i])] = true;
  for (const { i, cube } of moves.cubes) applyGuestCube(state, cubes, i, cube);
  const heldByGuest = new Set(moves.cubes.filter(({ cube }) => cube.crate.held).map(({ i }) => i));
  cubes.forEach((cube, i) => {
    const item = ecs.crate(state, cube);
    if (item.holder !== ecs.REMOTE_HOLDER || heldByGuest.has(i)) return;
    item.held = false;
    delete item.holder;
  });
  ecs.resync(state);
}

export const leads = (mySince: number, theirSince: number | undefined, relayHost: boolean) =>
  theirSince === undefined || mySince < theirSince || (mySince === theirSince && relayHost);

export const snapshotHero = (state: GameState): Hero => ecs.heroOf(state, ecs.playerOf(state));
