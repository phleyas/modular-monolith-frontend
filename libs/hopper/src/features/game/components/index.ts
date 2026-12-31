import { Schema } from 'effect';
import { Body } from './body/body';
import { Climb } from './climb/climb';
import { Cling } from './cling/cling';
import { Crate } from './crate/crate';
import { Brain } from './enemy/enemy';
import { Facing } from './facing';
import { Grounded } from './grounded';
import { Hang } from './hang/hang';
import { Health } from './health/health';
import { Hole } from './hole/hole';
import { Input } from './input/input';
import { Locomotion } from './locomotion/locomotion';
import { Pickup } from './pickup/pickup';
import { Pit } from './pit/pit';
import { Surface } from './platform/platform';
import { Render } from './render/render';
import { Scenery } from './scenery/scenery';
import { Entity, ids, table, tag } from './schema';
import { Session } from './session/session';
import { Velocity } from './velocity';
import { Wave } from './wave/wave';

export { Body } from './body/body';
export { Climb } from './climb/climb';
export { Cling } from './cling/cling';
export { Crate, Hop } from './crate/crate';
export { Brain, EnemyMode } from './enemy/enemy';
export { Facing } from './facing';
export { Grounded } from './grounded';
export { Hang } from './hang/hang';
export { Health } from './health/health';
export { Input } from './input/input';
export { Locomotion } from './locomotion/locomotion';
export { Pickup } from './pickup/pickup';
export { Pit } from './pit/pit';
export { Surface } from './platform/platform';
export { Render } from './render/render';
export { Scenery } from './scenery/scenery';
export { Entity } from './schema';
export { Session, Status } from './session/session';
export { Velocity } from './velocity';
export { Wave } from './wave/wave';

export const Components = Schema.Struct({
  body: table(Body),
  velocity: table(Velocity),
  facing: table(Facing),
  grounded: table(Grounded),
  locomotion: table(Locomotion),
  health: table(Health),
  hang: table(Hang),
  cling: table(Cling),
  climb: table(Climb),
  wave: table(Wave),
  push: table(tag),
  kick: table(tag),
  player: table(tag),
  enemy: table(Brain),
  dead: table(tag),
  pickup: table(Pickup),
  gem: table(tag),
  key: table(tag),
  crate: table(Crate),
  platform: table(Surface),
  shelf: table(tag),
  plate: table(tag),
  gate: table(tag),
  hole: table(Hole),
  pit: table(Pit),
  portal: table(tag),
  solid: table(tag),
  session: table(Session),
  input: table(Input),
  render: table(Render),
  scenery: table(Scenery),
});

type Table<T> = Record<string, T>;

export type Components = {
  body: Table<Body>;
  velocity: Table<Velocity>;
  facing: Table<Facing>;
  grounded: Table<Grounded>;
  locomotion: Table<Locomotion>;
  health: Table<Health>;
  hang: Table<Hang>;
  cling: Table<Cling>;
  climb: Table<Climb>;
  wave: Table<Wave>;
  push: Table<true>;
  kick: Table<true>;
  player: Table<true>;
  enemy: Table<Brain>;
  dead: Table<true>;
  pickup: Table<Pickup>;
  gem: Table<true>;
  key: Table<true>;
  crate: Table<Crate>;
  platform: Table<Surface>;
  shelf: Table<true>;
  plate: Table<true>;
  gate: Table<true>;
  hole: Table<Hole>;
  pit: Table<Pit>;
  portal: Table<true>;
  solid: Table<true>;
  session: Table<Session>;
  input: Table<Input>;
  render: Table<true>;
  scenery: Table<Scenery>;
};

export const GameState = Schema.Struct({
  entities: ids,
  components: Schema.mutableKey(Components),
});
export type GameState = {
  entities: Entity[];
  components: Components;
};

export const emptyComponents = (): Components => ({
  body: {},
  velocity: {},
  facing: {},
  grounded: {},
  locomotion: {},
  health: {},
  hang: {},
  cling: {},
  climb: {},
  wave: {},
  push: {},
  kick: {},
  player: {},
  enemy: {},
  dead: {},
  pickup: {},
  gem: {},
  key: {},
  crate: {},
  platform: {},
  shelf: {},
  plate: {},
  gate: {},
  hole: {},
  pit: {},
  portal: {},
  solid: {},
  session: {},
  input: {},
  render: {},
  scenery: {},
});

export const emptyState = (): GameState => ({
  entities: [],
  components: emptyComponents(),
});
