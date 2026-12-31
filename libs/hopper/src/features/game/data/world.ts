import { GROUND } from '../../../shared/level/constants';
import { MOVERS } from '../../../shared/level/level';
import type { Box, Hole, Input } from '../../../shared/level/types';
import {
  emptyComponents,
  type Body,
  type Climb,
  type Cling,
  type Components,
  type Entity,
  type Facing,
  type GameState,
  type Grounded,
  type Hang,
  type Health,
  type Locomotion,
  type Session,
  type Velocity,
  type Wave,
} from '../components';
import { bumpIds, spawnHole, spawnSession } from './spawn';

export {
  Body,
  Brain,
  Climb,
  Cling,
  Components,
  Crate,
  emptyComponents,
  emptyState,
  EnemyMode,
  Entity,
  Facing,
  GameState,
  Grounded,
  Hang,
  Health,
  Hop,
  Locomotion,
  Pickup,
  Scenery,
  Session,
  Status,
  Surface,
  Velocity,
  Wave,
} from '../components';

export type Component = keyof Components;

export type Query = {
  readonly entities: Entity[];
} & Iterable<Entity>;

export type Queries = {
  readonly players: Query;
  readonly walkers: Query;
  readonly enemies: Query;
  readonly livingEnemies: Query;
  readonly gems: Query;
  readonly keys: Query;
  readonly crates: Query;
  readonly platforms: Query;
  readonly shelves: Query;
  readonly plates: Query;
  readonly gates: Query;
  readonly holes: Query;
  readonly pits: Query;
  readonly portals: Query;
  readonly solids: Query;
  readonly pickups: Query;
  readonly sessions: Query;
  readonly movers: Query;
  readonly healths: Query;
  readonly brains: Query;
  readonly inputs: Query;
  readonly renderables: Query;
  readonly scenery: Query;
  readonly particles: Query;
};

export type Mouth = { from: Hole['from']; to: Hole['to'] };

type Scratch = {
  readonly solids: Box[];
  readonly held: Entity[];
  readonly climbed: Entity[];
  readonly before: { x: number; y: number; w: number; h: number };
  readonly probe: { x: number; y: number; w: number; h: number };
};

type Views = {
  player?: Entity;
  platforms: Entity[];
  shelf?: Entity;
  enemies: Entity[];
  gems: Entity[];
  key?: Entity;
  cubes: Entity[];
  ledges: Body[];
  floors: Entity[];
  walls: Entity[];
  plates: Body[];
  holes: Hole[];
  mouths: Mouth[];
  portal?: { x: number; y: number };
  ready?: boolean;
};

type Solids = {
  ledges: Body[];
  floors: Body[];
  walls: Body[];
  platforms: Body[];
};

export type World = {
  readonly entities: Entity[];
  with: (...components: Component[]) => Query;
};

export type Sim = {
  world: World;
  readonly state: GameState;
  readonly queries: Queries;
  readonly scratch: Scratch;
  readonly views: Views;
  readonly solids: Solids;
  session: Session;
  holdCommit: boolean;
  live: boolean;
  synced: boolean;
  stamp: number;
  queryCache: Map<string, Entity[]>;
} & Session;

type Cached = {
  sim: Sim;
  entities: Entity[];
  members: Entity[];
  components: Components;
};

const sims = new WeakMap<GameState, Cached>();

const keyOf = (entity: Entity) => entity as unknown as string;

const cacheOf = (sim: Sim, state: GameState): Cached => ({
  sim,
  entities: state.entities,
  members: state.entities.slice(),
  components: state.components,
});

const sameMembers = (members: Entity[], entities: Entity[]) =>
  members.length === entities.length && members.every((entity, i) => entity === entities[i]);

const sameCollections = (cached: Cached, state: GameState) =>
  cached.entities === state.entities &&
  cached.components === state.components &&
  sameMembers(cached.members, state.entities);

const required = <T>(value: T | undefined, name: string): T => {
  if (value === undefined) throw new Error(`sim is missing ${name}`);
  return value;
};

export const has = (state: GameState, entity: Entity, component: Component) =>
  state.components[component][keyOf(entity)] !== undefined;

export const get = <C extends Component>(
  state: GameState,
  entity: Entity,
  component: C
): Components[C][string] | undefined => state.components[component][keyOf(entity)] as Components[C][string] | undefined;

export const need = <C extends Component>(state: GameState, entity: Entity, component: C): Components[C][string] =>
  required(get(state, entity, component), `${component} ${entity}`);

export const body = (state: GameState, entity: Entity) => need(state, entity, 'body');
export const velocity = (state: GameState, entity: Entity) => need(state, entity, 'velocity');
export const facing = (state: GameState, entity: Entity) => need(state, entity, 'facing');
export const grounded = (state: GameState, entity: Entity) => need(state, entity, 'grounded');
export const locomotion = (state: GameState, entity: Entity) => need(state, entity, 'locomotion');
export const health = (state: GameState, entity: Entity) => need(state, entity, 'health');
export const hang = (state: GameState, entity: Entity) => need(state, entity, 'hang');
export const cling = (state: GameState, entity: Entity) => get(state, entity, 'cling');
export const climb = (state: GameState, entity: Entity) => get(state, entity, 'climb');
export const wave = (state: GameState, entity: Entity) => get(state, entity, 'wave');
export const crate = (state: GameState, entity: Entity) => need(state, entity, 'crate');
export const brain = (state: GameState, entity: Entity) => need(state, entity, 'enemy');
export const pickup = (state: GameState, entity: Entity) => need(state, entity, 'pickup');
export const surface = (state: GameState, entity: Entity) => need(state, entity, 'platform');
export const hole = (state: GameState, entity: Entity) => need(state, entity, 'hole');
export const pit = (state: GameState, entity: Entity) => need(state, entity, 'pit');
export const intent = (state: GameState, entity: Entity) => need(state, entity, 'input');
export const scenery = (state: GameState, entity: Entity) => need(state, entity, 'scenery');

const matches = (state: GameState, entity: Entity, withComponents: Component[], without: Component[] = []) =>
  withComponents.every(component => has(state, entity, component)) &&
  without.every(component => !has(state, entity, component));

export const all = (state: GameState, withComponents: Component[], without: Component[] = []): Entity[] =>
  state.entities.filter(entity => matches(state, entity, withComponents, without));

export const maybe = (state: GameState, ...components: Component[]) =>
  state.entities.find(entity => matches(state, entity, components));
export const one = (state: GameState, ...components: Component[]) =>
  required(maybe(state, ...components), components.join(','));

export const playerOf = (state: GameState) => one(state, 'player');
export const enemiesOf = (state: GameState) => all(state, ['enemy']);
export const platformsOf = (state: GameState) => all(state, ['platform', 'body'], ['shelf']);
export const shelfOf = (state: GameState) => required(maybe(state, 'shelf'), 'shelf');
export const gemsOf = (state: GameState) => all(state, ['gem']);
export const keyEntity = (state: GameState) => one(state, 'key');
export const cratesOf = (state: GameState) => all(state, ['crate']);
export const platesOf = (state: GameState) => all(state, ['plate']);
export const holeEntities = (state: GameState) => all(state, ['hole']);
export const pitsOf = (state: GameState) => all(state, ['pit', 'body']);
export const portalOf = (state: GameState) => maybe(state, 'portal');
export const gateOf = (state: GameState) => one(state, 'gate');
const sessionEntities = new WeakMap<GameState, Entity>();
export const sessionEntity = (state: GameState) => {
  const known = sessionEntities.get(state);
  if (known !== undefined && has(state, known, 'session')) return known;
  const found = one(state, 'session');
  sessionEntities.set(state, found);
  return found;
};

export const session = (state: GameState) => need(state, sessionEntity(state), 'session');
export const portalX = (state: GameState) => {
  const portal = portalOf(state);
  return portal === undefined ? 0 : body(state, portal).x;
};
export const portalY = (state: GameState) => {
  const portal = portalOf(state);
  return portal === undefined ? 0 : body(state, portal).y;
};
export const holeList = (state: GameState) => holeEntities(state).map(entity => hole(state, entity));

export function removeEntity(state: GameState, entity: Entity) {
  const index = state.entities.indexOf(entity);
  if (index >= 0) state.entities.splice(index, 1);
  const key = keyOf(entity);
  for (const table of Object.values(state.components)) delete table[key];
}

export function removeWhere(state: GameState, pred: (entity: Entity) => boolean) {
  const drop: Entity[] = [];
  for (const entity of state.entities) if (pred(entity)) drop.push(entity);
  for (const entity of drop) removeEntity(state, entity);
}

export function retain(state: GameState, pred: (entity: Entity) => boolean) {
  removeWhere(state, entity => !pred(entity));
}

const membersOf = (sim: Sim): Entity[] => {
  const cached = sim.queryCache.get('members');
  if (cached) return cached;
  const members = sim.state.entities.slice();
  sim.queryCache.set('members', members);
  return members;
};

const queryKey = (withComponents: Component[], without: Component[]) =>
  `${withComponents.join(',')}|${without.join(',')}`;

const queryOf = (sim: Sim, withComponents: Component[], without: Component[] = [], cached = true): Query => {
  const key = queryKey(withComponents, without);
  const entities = () => {
    if (cached) {
      const hit = sim.queryCache.get(key);
      if (hit) return hit;
    }
    const found = sim.state.entities.filter(entity => matches(sim.state, entity, withComponents, without));
    if (cached) sim.queryCache.set(key, found);
    return found;
  };
  return {
    get entities() {
      return entities();
    },
    [Symbol.iterator]() {
      return entities()[Symbol.iterator]();
    },
  };
};

const queriesOf = (sim: Sim): Queries => ({
  players: queryOf(sim, ['player', 'body', 'velocity', 'facing', 'grounded', 'locomotion', 'health', 'hang']),
  walkers: queryOf(sim, ['body', 'velocity', 'facing', 'grounded', 'locomotion', 'hang']),
  enemies: queryOf(sim, ['enemy', 'body', 'velocity']),
  livingEnemies: queryOf(sim, ['enemy', 'body', 'velocity'], ['dead'], false),
  gems: queryOf(sim, ['gem', 'pickup', 'body']),
  keys: queryOf(sim, ['key', 'pickup', 'body']),
  crates: queryOf(sim, ['crate', 'body', 'velocity']),
  platforms: queryOf(sim, ['platform', 'body'], ['shelf']),
  shelves: queryOf(sim, ['shelf', 'body', 'platform']),
  plates: queryOf(sim, ['plate', 'body']),
  gates: queryOf(sim, ['gate', 'body']),
  holes: queryOf(sim, ['hole']),
  pits: queryOf(sim, ['pit', 'body']),
  portals: queryOf(sim, ['portal', 'body']),
  solids: queryOf(sim, ['solid', 'body']),
  pickups: queryOf(sim, ['pickup', 'body']),
  sessions: queryOf(sim, ['session']),
  movers: queryOf(sim, ['body', 'velocity']),
  healths: queryOf(sim, ['health']),
  brains: queryOf(sim, ['enemy', 'body', 'velocity']),
  inputs: queryOf(sim, ['input']),
  renderables: queryOf(sim, ['render']),
  scenery: queryOf(sim, ['scenery']),
  particles: queryOf(sim, ['scenery', 'body']),
});

function attachSession(sim: Sim) {
  const fields = ['score', 'status', 'cooldown', 'grabbed', 'open', 'frame'] as const;
  for (const field of fields) {
    Object.defineProperty(sim, field, {
      enumerable: true,
      get: () => sim.session[field],
      set: (value: Session[typeof field]) => {
        sim.session[field] = value as never;
      },
    });
  }
  Object.defineProperty(sim, 'input', {
    enumerable: true,
    get: () => sim.session.input,
    set: (value: Input | undefined) => {
      sim.session.input = value;
    },
  });
  Object.defineProperty(sim, 'w', { enumerable: true, get: () => sim.session.w });
  Object.defineProperty(sim, 'top', { enumerable: true, get: () => sim.session.top });
}

function ensureComponents(state: GameState) {
  state.components ??= emptyComponents();
  state.entities ??= [];
}

export function hydrateSim(_sim: Sim) {
  // Miniplex leftover: the sim is already live on the state.
}

export function commit(_sim: Sim) {
  // Miniplex leftover: component writes already land on the state.
}

export function begin(sim: Sim) {
  if (sim.live) return false;
  sim.live = true;
  return true;
}

export function end(sim: Sim, owned: boolean) {
  if (!owned) return;
  sim.live = false;
  sim.synced = true;
}

function refreshViews(sim: Sim) {
  const state = sim.state;
  const platformIds = sim.queries.platforms.entities;
  const shelfId = sim.queries.shelves.entities[0];
  const portalId = sim.queries.portals.entities[0];
  sim.views.ready = true;
  sim.views.player = sim.queries.players.entities[0];
  sim.views.platforms = platformIds;
  sim.views.shelf = shelfId;
  sim.views.enemies = sim.queries.enemies.entities;
  sim.views.gems = sim.queries.gems.entities;
  sim.views.key = sim.queries.keys.entities[0];
  sim.views.cubes = sim.queries.crates.entities;
  sim.solids.platforms = platformIds.map(entity => body(state, entity));
  sim.views.ledges = [...sim.solids.platforms, ...(shelfId !== undefined ? [body(state, shelfId)] : [])];
  sim.views.floors = platformIds.filter(
    entity => surface(state, entity).kind === 'ground' && body(state, entity).y === GROUND
  );
  sim.views.walls = platformIds.slice(1);
  sim.views.plates = sim.queries.plates.entities.map(entity => body(state, entity));
  sim.views.holes = sim.queries.holes.entities.map(entity => hole(state, entity));
  sim.views.mouths = sim.views.holes.flatMap(item => [item, { from: item.to, to: item.from }]);
  sim.solids.floors = platformIds
    .filter(entity => surface(state, entity).kind === 'ground' && body(state, entity).y === GROUND)
    .map(entity => body(state, entity));
  sim.solids.walls = sim.solids.platforms.slice(1);
  sim.solids.ledges = [...sim.solids.platforms, ...(shelfId !== undefined ? [body(state, shelfId)] : [])];
  sim.views.portal =
    portalId !== undefined
      ? {
          get x() {
            return body(state, portalId).x;
          },
          set x(value: number) {
            body(state, portalId).x = value;
          },
          get y() {
            return body(state, portalId).y;
          },
          set y(value: number) {
            body(state, portalId).y = value;
          },
        }
      : undefined;
}

const touch = (sim: Sim) => {
  sim.stamp++;
  sim.queryCache.clear();
  refreshViews(sim);
};

export function spawnWorld(state: GameState): Sim {
  ensureComponents(state);
  bumpIds(state);
  if (maybe(state, 'session') === undefined) spawnSession(state);
  const current = session(state);

  const sim = {
    world: undefined as unknown as World,
    state,
    queries: undefined as unknown as Queries,
    session: current,
    holdCommit: false,
    live: false,
    synced: false,
    stamp: 0,
    queryCache: new Map(),
    views: {
      platforms: [],
      enemies: [],
      gems: [],
      cubes: [],
      ledges: [],
      floors: [],
      walls: [],
      plates: [],
      holes: [],
      mouths: [],
    },
    solids: { ledges: [], floors: [], walls: [], platforms: [] },
    scratch: {
      solids: [],
      held: [],
      climbed: [],
      before: { x: 0, y: 0, w: 0, h: 0 },
      probe: { x: 0, y: 0, w: 0, h: 0 },
    },
  } as unknown as Sim;
  sim.world = {
    get entities() {
      return membersOf(sim);
    },
    with: (...components: Component[]) => queryOf(sim, components),
  };
  (sim as { queries: Queries }).queries = queriesOf(sim);
  attachSession(sim);
  refreshViews(sim);
  return sim;
}

export const REMOTE_HOLDER = 0;

function bindHolders(sim: Sim) {
  const hero = sim.queries.players.entities[0];
  if (hero === undefined) return;
  for (const entity of sim.queries.crates) {
    const item = crate(sim.state, entity);
    if (!item.held) delete item.holder;
    else if (item.holder !== REMOTE_HOLDER) item.holder = hero;
  }
}

export function simOf(state: GameState): Sim {
  const cached = sims.get(state);
  if (cached && sameCollections(cached, state)) {
    bindHolders(cached.sim);
    return cached.sim;
  }
  const sim = spawnWorld(state);
  bindHolders(sim);
  sims.set(state, cacheOf(sim, state));
  return sim;
}

export function resync(state: GameState) {
  const cached = sims.get(state);
  if (!cached) return;
  cached.sim.queryCache.clear();
  refreshViews(cached.sim);
  bindHolders(cached.sim);
  sims.set(state, cacheOf(cached.sim, state));
}

export const playerEntity = (sim: Sim) => required(sim.queries.players.entities[0], 'player');
export const player = (sim: Sim) => heroOf(sim.state, playerEntity(sim));
export const platforms = (sim: Sim) => sim.views.platforms;
export const ledges = (sim: Sim) => sim.views.ledges;
export const enemies = (sim: Sim) => sim.views.enemies;
export const gems = (sim: Sim) => sim.views.gems;
export const cubes = (sim: Sim) => sim.views.cubes;
export const plates = (sim: Sim) => sim.views.plates;
export const holes = (sim: Sim) => sim.views.holes;
export const shelf = (sim: Sim) => sim.views.shelf;
export const gate = (sim: Sim) => {
  const entity = sim.queries.gates.entities[0];
  return entity !== undefined ? body(sim.state, entity) : undefined;
};
export const key = (sim: Sim) => sim.views.key;
export const portal = (sim: Sim) => sim.views.portal;
export const livingEnemies = (sim: Sim) => enemies(sim).filter(entity => !has(sim.state, entity, 'dead'));
export const freeCubes = (sim: Sim) => cubes(sim).filter(entity => !crate(sim.state, entity).held);
export const heldCubes = (sim: Sim) => cubes(sim).filter(entity => crate(sim.state, entity).held);
export const movingPlatforms = (sim: Sim) => platforms(sim).filter(entity => MOVERS[surface(sim.state, entity).kind]);
export const floors = (sim: Sim) => sim.views.floors;
export const walls = (sim: Sim) => sim.views.walls;
export const mouths = (sim: Sim) => sim.views.mouths;
export const ledgeBodies = (sim: Sim) => sim.solids.ledges;
export const floorBodies = (sim: Sim) => sim.solids.floors;
export const wallBodies = (sim: Sim) => sim.solids.walls;
export const platformBodies = (sim: Sim) => sim.solids.platforms;
export const fixedOf = (sim: Sim) => {
  const solids = sim.live ? ledgeBodies(sim) : ledges(sim);
  const closed = gate(sim);
  return session(sim.state).open || !closed ? solids : [...solids, closed];
};

export const fillHeld = (sim: Sim) => {
  const out = sim.scratch.held;
  out.length = 0;
  for (const entity of sim.queries.crates) if (crate(sim.state, entity).held) out.push(entity);
  return out;
};

export function addComponent<C extends Component>(
  sim: Sim,
  entity: Entity,
  component: C,
  value: Components[C][string]
) {
  (sim.state.components[component] as Record<string, Components[C][string]>)[keyOf(entity)] = value;
  touch(sim);
}

export function removeComponent(sim: Sim, entity: Entity, component: Component) {
  delete sim.state.components[component][keyOf(entity)];
  touch(sim);
}

export function setHoles(state: GameState, holes: Hole[]) {
  for (const entity of holeEntities(state)) removeEntity(state, entity);
  for (const item of holes) spawnHole(state, item);
}

export const hydrate = hydrateSim;
export const hydrateDynamic = hydrateSim;

export type Hero = {
  readonly id: Entity;
  readonly body: Body;
  readonly velocity: Velocity;
  readonly facing: Facing;
  readonly grounded: Grounded;
  readonly locomotion: Locomotion;
  readonly health: Health;
  readonly hang: Hang;
  readonly cling?: Cling;
  readonly climb?: Climb;
  readonly wave?: Wave;
  readonly push?: true;
  readonly kick?: true;
  readonly dead?: true;
};

const heroViews = new WeakMap<GameState, Map<Entity, Hero>>();

export function heroOf(state: GameState, entity: Entity): Hero {
  let views = heroViews.get(state);
  if (!views) {
    views = new Map();
    heroViews.set(state, views);
  }
  const cached = views.get(entity);
  if (cached) return cached;
  const hero: Hero = {
    id: entity,
    get body() {
      return body(state, entity);
    },
    get velocity() {
      return velocity(state, entity);
    },
    get facing() {
      return facing(state, entity);
    },
    get grounded() {
      return grounded(state, entity);
    },
    get locomotion() {
      return locomotion(state, entity);
    },
    get health() {
      return health(state, entity);
    },
    get hang() {
      return hang(state, entity);
    },
    get cling() {
      return cling(state, entity);
    },
    get climb() {
      return climb(state, entity);
    },
    get wave() {
      return wave(state, entity);
    },
    get push() {
      return get(state, entity, 'push');
    },
    get kick() {
      return get(state, entity, 'kick');
    },
    get dead() {
      return get(state, entity, 'dead');
    },
  };
  views.set(entity, hero);
  return hero;
}
