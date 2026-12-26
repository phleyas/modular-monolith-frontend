import { World, type Query, type With } from 'miniplex';
import { isFloor, MOVERS } from '../data/level';
import type { Box, Coin, Cube, Enemy, GameState, Hole, Platform, Player, Status } from '../data/types';

export type Portal = {
  x: number;
  y: number;
};

export type Entity = {
  order?: number;
  player?: Player;
  enemy?: Enemy;
  gem?: Coin;
  key?: Coin;
  cube?: Cube;
  platform?: Platform;
  shelf?: Platform;
  plate?: Box;
  gate?: Box;
  hole?: Hole;
  portal?: Portal;
};

export type Resources = {
  score: number;
  status: Status;
  cooldown: number;
  grabbed: boolean;
  open: boolean;
  frame?: number;
};

export type Queries = {
  readonly players: Query<With<Entity, 'player'>>;
  readonly platforms: Query<With<Entity, 'platform'>>;
  readonly enemies: Query<With<Entity, 'enemy'>>;
  readonly gems: Query<With<Entity, 'gem'>>;
  readonly cubes: Query<With<Entity, 'cube'>>;
  readonly plates: Query<With<Entity, 'plate'>>;
  readonly holes: Query<With<Entity, 'hole'>>;
  readonly shelves: Query<With<Entity, 'shelf'>>;
  readonly gates: Query<With<Entity, 'gate'>>;
  readonly keys: Query<With<Entity, 'key'>>;
  readonly portals: Query<With<Entity, 'portal'>>;
};

export type Mouth = {
  from: Hole['from'];
  to: Hole['to'];
};

type Lists = {
  readonly platforms: Platform[];
  readonly ledges: Box[];
  readonly closed: Box[];
  readonly floors: Platform[];
  readonly walls: Platform[];
  readonly enemies: Enemy[];
  readonly gems: Coin[];
  readonly cubes: Cube[];
  readonly plates: Box[];
  readonly holes: Hole[];
  readonly mouths: Mouth[];
};

type Scratch = {
  readonly solids: Box[];
  readonly held: Cube[];
  readonly before: { x: number; y: number; w: number; h: number };
  readonly probe: { x: number; y: number; w: number; h: number };
};

type Actors = {
  readonly player?: Player;
  readonly shelf?: Platform;
  readonly gate?: Box;
  readonly key?: Coin;
  readonly portal?: Portal;
};

export type Sim = {
  readonly world: World<Entity>;
  readonly state: GameState;
  readonly queries: Queries;
  readonly lists: Lists;
  readonly actors: Actors;
  readonly scratch: Scratch;
} & Resources;

type Cached = {
  sim: Sim;
  player: GameState['player'];
  platforms: GameState['platforms'];
  shelf: GameState['shelf'];
  enemies: GameState['enemies'];
  coins: GameState['coins'];
  key: GameState['key'];
  cubes: GameState['cubes'];
  plates: GameState['plates'];
  gate: GameState['gate'];
  holes: GameState['holes'];
  platformCount: number;
  enemyCount: number;
  gemCount: number;
  cubeCount: number;
  plateCount: number;
  holeCount: number;
};

const sims = new WeakMap<GameState, Cached>();

const livePortal = (state: GameState): Portal => ({
  get x() {
    return state.portalX;
  },
  set x(value: number) {
    state.portalX = value;
  },
  get y() {
    return state.portalY;
  },
  set y(value: number) {
    state.portalY = value;
  },
});

const countOf = (items: unknown[] | undefined) => items?.length ?? 0;

const cacheOf = (sim: Sim, state: GameState): Cached => ({
  sim,
  player: state.player,
  platforms: state.platforms,
  shelf: state.shelf,
  enemies: state.enemies,
  coins: state.coins,
  key: state.key,
  cubes: state.cubes,
  plates: state.plates,
  gate: state.gate,
  holes: state.holes,
  platformCount: countOf(state.platforms),
  enemyCount: countOf(state.enemies),
  gemCount: countOf(state.coins),
  cubeCount: countOf(state.cubes),
  plateCount: countOf(state.plates),
  holeCount: countOf(state.holes),
});

const sameCollections = (cached: Cached, state: GameState) =>
  cached.platforms === state.platforms &&
  cached.enemies === state.enemies &&
  cached.cubes === state.cubes &&
  cached.coins === state.coins &&
  cached.holes === state.holes &&
  cached.plates === state.plates &&
  cached.player === state.player &&
  cached.shelf === state.shelf &&
  cached.key === state.key &&
  cached.gate === state.gate &&
  cached.platformCount === (state.platforms?.length ?? 0) &&
  cached.enemyCount === (state.enemies?.length ?? 0) &&
  cached.cubeCount === (state.cubes?.length ?? 0) &&
  cached.gemCount === (state.coins?.length ?? 0) &&
  cached.holeCount === (state.holes?.length ?? 0) &&
  cached.plateCount === (state.plates?.length ?? 0);

function attachResources(sim: Sim, state: GameState) {
  Object.defineProperties(sim, {
    score: {
      enumerable: true,
      get: () => state.score,
      set: (value: number) => {
        state.score = value;
      },
    },
    status: {
      enumerable: true,
      get: () => state.status,
      set: (value: Status) => {
        state.status = value;
      },
    },
    cooldown: {
      enumerable: true,
      get: () => state.cooldown,
      set: (value: number) => {
        state.cooldown = value;
      },
    },
    grabbed: {
      enumerable: true,
      get: () => state.grabbed,
      set: (value: boolean) => {
        state.grabbed = value;
      },
    },
    open: {
      enumerable: true,
      get: () => state.open,
      set: (value: boolean) => {
        state.open = value;
      },
    },
    frame: {
      enumerable: true,
      get: () => state.frame,
      set: (value: number | undefined) => {
        state.frame = value;
      },
    },
  });
}

const queriesOf = (world: World<Entity>): Queries => {
  const queries = {
    players: world.with('player'),
    platforms: world.with('platform'),
    enemies: world.with('enemy'),
    gems: world.with('gem'),
    cubes: world.with('cube'),
    plates: world.with('plate'),
    holes: world.with('hole'),
    shelves: world.with('shelf'),
    gates: world.with('gate'),
    keys: world.with('key'),
    portals: world.with('portal'),
  };
  for (const query of Object.values(queries)) query.connect();
  return queries;
};

const required = <T>(value: T | undefined, name: string): T => {
  if (value === undefined) throw new Error(`sim is missing ${name}`);
  return value;
};

function addAll(world: World<Entity>, state: GameState) {
  if (state.player) world.add({ player: state.player });
  (state.platforms ?? []).forEach((platform, order) => world.add({ platform, order }));
  if (state.shelf) world.add({ shelf: state.shelf });
  (state.enemies ?? []).forEach((enemy, order) => world.add({ enemy, order }));
  (state.coins ?? []).forEach((gem, order) => world.add({ gem, order }));
  if (state.key) world.add({ key: state.key });
  (state.cubes ?? []).forEach((cube, order) => world.add({ cube, order }));
  (state.plates ?? []).forEach((plate, order) => world.add({ plate, order }));
  if (state.gate) world.add({ gate: state.gate });
  (state.holes ?? []).forEach((hole, order) => world.add({ hole, order }));
  if (state.portalX !== undefined && state.portalY !== undefined) world.add({ portal: livePortal(state) });
}

export function spawnWorld(state: GameState): Sim {
  const world = new World<Entity>();
  const queries = queriesOf(world);
  addAll(world, state);
  const platforms = state.platforms ?? [];
  const shelf = state.shelf;
  const gate = state.gate;
  const ledges = shelf ? [...platforms, shelf] : platforms;
  const holes = state.holes ?? [];
  const sim = {
    world,
    state,
    queries,
    lists: {
      platforms,
      ledges,
      closed: gate ? [...ledges, gate] : ledges,
      floors: platforms.filter(isFloor),
      walls: platforms.slice(1),
      enemies: state.enemies ?? [],
      gems: state.coins ?? [],
      cubes: state.cubes ?? [],
      plates: state.plates ?? [],
      holes,
      mouths: holes.flatMap(hole => [hole, { from: hole.to, to: hole.from }]),
    },
    actors: {
      player: state.player,
      shelf,
      gate,
      key: state.key,
      portal: state.portalX !== undefined && state.portalY !== undefined ? livePortal(state) : undefined,
    },
    scratch: {
      solids: [],
      held: [],
      before: { x: 0, y: 0, w: 0, h: 0 },
      probe: { x: 0, y: 0, w: 0, h: 0 },
    },
  } as Sim;
  attachResources(sim, state);
  return sim;
}

export function simOf(state: GameState): Sim {
  const cached = sims.get(state);
  if (cached && sameCollections(cached, state)) return cached.sim;
  const sim = spawnWorld(state);
  sims.set(state, cacheOf(sim, state));
  return sim;
}

export const player = (sim: Sim) => required(sim.actors.player, 'player');
export const platforms = (sim: Sim) => sim.lists.platforms;
export const ledges = (sim: Sim) => sim.lists.ledges;
export const enemies = (sim: Sim) => sim.lists.enemies;
export const gems = (sim: Sim) => sim.lists.gems;
export const cubes = (sim: Sim) => sim.lists.cubes;
export const plates = (sim: Sim) => sim.lists.plates;
export const holes = (sim: Sim) => sim.lists.holes;
export const shelf = (sim: Sim) => sim.actors.shelf;
export const gate = (sim: Sim) => sim.actors.gate;
export const key = (sim: Sim) => sim.actors.key;
export const portal = (sim: Sim) => sim.actors.portal;
export const livingEnemies = (sim: Sim) => enemies(sim).filter(enemy => !enemy.dead);
export const freeCubes = (sim: Sim) => cubes(sim).filter(cube => !cube.held);
export const heldCubes = (sim: Sim) => cubes(sim).filter(cube => cube.held);
export const movingPlatforms = (sim: Sim) => platforms(sim).filter(platform => MOVERS[platform.kind]);
export const fixedOf = (sim: Sim) => (sim.state.open || !sim.actors.gate ? sim.lists.ledges : sim.lists.closed);

export const fillHeld = (sim: Sim) => {
  const out = sim.scratch.held;
  out.length = 0;
  for (const cube of sim.lists.cubes) if (cube.held) out.push(cube);
  return out;
};
