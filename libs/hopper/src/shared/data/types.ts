import { Schema } from 'effect';

const mutableNumber = Schema.mutableKey(Schema.Finite);
const mutableBoolean = Schema.mutableKey(Schema.Boolean);
const list = <S extends Schema.Constraint>(item: S) => Schema.mutableKey(Schema.mutable(Schema.Array(item)));

export const Box = Schema.Struct({ x: mutableNumber, y: mutableNumber, w: mutableNumber, h: mutableNumber });
export type Box = typeof Box.Type;

export const PlatformKind = Schema.Literals(['ground', 'stone', 'slab', 'ledge', 'pillar', 'moss', 'ice', 'rock']);
export type PlatformKind = typeof PlatformKind.Type;

export const Platform = Schema.Struct({ ...Box.fields, kind: Schema.mutableKey(PlatformKind) });
export type Platform = typeof Platform.Type;

export const EnemyMode = Schema.Literals(['patrol', 'chase', 'windup', 'lunge', 'recover']);
export type EnemyMode = typeof EnemyMode.Type;

export const Enemy = Schema.Struct({
  ...Box.fields,
  vx: mutableNumber,
  vy: mutableNumber,
  speed: mutableNumber,
  dir: mutableNumber,
  mode: Schema.mutableKey(EnemyMode),
  timer: mutableNumber,
  alert: mutableNumber,
  dead: mutableBoolean,
});
export type Enemy = typeof Enemy.Type;

export const Climb = Schema.Struct({
  x0: mutableNumber,
  y0: mutableNumber,
  x: mutableNumber,
  y: mutableNumber,
  t: mutableNumber,
});
export type Climb = typeof Climb.Type;

export const Player = Schema.Struct({
  ...Box.fields,
  vx: mutableNumber,
  vy: mutableNumber,
  ground: mutableBoolean,
  facing: mutableNumber,
  walk: mutableNumber,
  run: mutableNumber,
  climb: Schema.mutableKey(Schema.optional(Climb)),
  hearts: mutableNumber,
  hurt: mutableNumber,
  hang: mutableNumber,
  cling: Schema.mutableKey(Schema.optional(Schema.Finite)),
  push: Schema.mutableKey(Schema.optional(Schema.Boolean)),
  kick: Schema.mutableKey(Schema.optional(Schema.Boolean)),
  wave: Schema.mutableKey(Schema.optional(Schema.Finite)),
});
export type Player = typeof Player.Type;

export const Coin = Schema.Struct({ ...Box.fields, got: mutableBoolean });
export type Coin = typeof Coin.Type;

export const Hop = Schema.Struct({
  to: mutableNumber,
  drift: Schema.mutableKey(Schema.optional(Schema.Finite)),
  falling: Schema.mutableKey(Schema.optional(Schema.Boolean)),
});
export type Hop = typeof Hop.Type;

export const Cube = Schema.Struct({
  ...Box.fields,
  vy: mutableNumber,
  held: mutableBoolean,
  slide: Schema.mutableKey(Schema.optional(Schema.Finite)),
  hop: Schema.mutableKey(Schema.optional(Hop)),
});
export type Cube = typeof Cube.Type;

const Point = Schema.Struct({ x: mutableNumber, y: mutableNumber });

export const Hole = Schema.Struct({ from: Point, to: Point });
export type Hole = typeof Hole.Type;

export const Pit = Schema.Struct({ x: mutableNumber, w: mutableNumber });
export type Pit = typeof Pit.Type;

export const Status = Schema.Literals(['play', 'dead', 'win']);
export type Status = typeof Status.Type;

export const GameState = Schema.Struct({
  player: Schema.mutableKey(Player),
  portalX: mutableNumber,
  portalY: mutableNumber,
  platforms: list(Platform),
  enemies: list(Enemy),
  coins: list(Coin),
  key: Schema.mutableKey(Coin),
  cubes: list(Cube),
  plates: list(Box),
  shelf: Schema.mutableKey(Platform),
  holes: Schema.mutableKey(Schema.optional(Schema.mutable(Schema.Array(Hole)))),
  gate: Schema.mutableKey(Box),
  open: mutableBoolean,
  grabbed: mutableBoolean,
  cooldown: mutableNumber,
  score: mutableNumber,
  frame: Schema.mutableKey(Schema.optional(Schema.Finite)),
  w: Schema.optional(Schema.Finite),
  top: Schema.optional(Schema.Finite),
  status: Schema.mutableKey(Status),
});
export type GameState = typeof GameState.Type;

export const Puzzle = Schema.Struct({
  cubes: list(Point),
  shelf: Point,
  plateX: list(Schema.Finite),
  plateY: Schema.optional(Schema.Finite),
  gateX: mutableNumber,
});
export type Puzzle = typeof Puzzle.Type;

export const LevelDef = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  platforms: list(Platform),
  gems: list(Schema.Struct({ x: mutableNumber, y: mutableNumber })),
  slimeXs: list(Schema.Union([Schema.Finite, Point])),
  key: Schema.optional(Schema.Struct({ x: mutableNumber, y: mutableNumber })),
  portalX: Schema.optional(Schema.Finite),
  portalY: Schema.optional(Schema.Finite),
  puzzle: Schema.optional(Puzzle),
  holes: Schema.optional(Schema.mutable(Schema.Array(Hole))),
  pits: Schema.optional(Schema.mutable(Schema.Array(Pit))),
  w: Schema.optional(Schema.Finite),
  top: Schema.optional(Schema.Finite),
});
export type LevelDef = typeof LevelDef.Type;

export const Input = Schema.Struct({
  left: Schema.Boolean,
  right: Schema.Boolean,
  jump: Schema.Boolean,
  attack: Schema.Boolean,
  grab: Schema.Boolean,
  wave: Schema.Boolean,
});
export type Input = typeof Input.Type;
