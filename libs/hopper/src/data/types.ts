import { Schema } from 'effect';

const num = Schema.mutableKey(Schema.Number);
const bool = Schema.mutableKey(Schema.Boolean);
const list = <S extends Schema.Constraint>(s: S) => Schema.mutableKey(Schema.mutable(Schema.Array(s)));

export const Box = Schema.Struct({ x: num, y: num, w: num, h: num });
export type Box = typeof Box.Type;

export const PlatformKind = Schema.Literals(['ground', 'stone', 'slab', 'ledge', 'pillar', 'moss', 'ice']);
export type PlatformKind = typeof PlatformKind.Type;

export const Platform = Schema.Struct({ ...Box.fields, kind: Schema.mutableKey(PlatformKind) });
export type Platform = typeof Platform.Type;

export const EnemyMode = Schema.Literals(['patrol', 'chase', 'windup', 'lunge', 'recover']);
export type EnemyMode = typeof EnemyMode.Type;

export const Enemy = Schema.Struct({
  ...Box.fields,
  vx: num,
  vy: num,
  speed: num,
  dir: num,
  mode: Schema.mutableKey(EnemyMode),
  timer: num,
  alert: num,
  dead: bool,
});
export type Enemy = typeof Enemy.Type;

export const Climb = Schema.Struct({ x0: num, y0: num, x: num, y: num, t: num });
export type Climb = typeof Climb.Type;

export const Player = Schema.Struct({
  ...Box.fields,
  vx: num,
  vy: num,
  ground: bool,
  facing: num,
  walk: num,
  run: num,
  climb: Schema.mutableKey(Schema.optional(Climb)),
  hearts: num,
  hurt: num,
  hang: num,
});
export type Player = typeof Player.Type;

export const Coin = Schema.Struct({ ...Box.fields, got: bool });
export type Coin = typeof Coin.Type;

export const Cube = Schema.Struct({ ...Box.fields, vy: num, held: bool });
export type Cube = typeof Cube.Type;

const Point = Schema.Struct({ x: num, y: num });

export const Hole = Schema.Struct({ from: Point, to: Point });
export type Hole = typeof Hole.Type;

export const Pit = Schema.Struct({ x: num, w: num });
export type Pit = typeof Pit.Type;

export const Status = Schema.Literals(['play', 'dead', 'win']);
export type Status = typeof Status.Type;

export const GameState = Schema.Struct({
  player: Schema.mutableKey(Player),
  portalX: num,
  portalY: num,
  platforms: list(Platform),
  enemies: list(Enemy),
  coins: list(Coin),
  key: Schema.mutableKey(Coin),
  cubes: list(Cube),
  plates: list(Box),
  shelf: Schema.mutableKey(Platform),
  holes: Schema.mutableKey(Schema.optional(Schema.mutable(Schema.Array(Hole)))),
  gate: Schema.mutableKey(Box),
  open: bool,
  grabbed: bool,
  cooldown: num,
  score: num,
  status: Schema.mutableKey(Status),
});
export type GameState = typeof GameState.Type;

export const Puzzle = Schema.Struct({
  cubes: list(Point),
  shelf: Point,
  plateX: list(Schema.Number),
  plateY: Schema.optional(Schema.Number),
  gateX: num,
});
export type Puzzle = typeof Puzzle.Type;

export const LevelDef = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  platforms: list(Platform),
  gems: list(Schema.Struct({ x: num, y: num })),
  slimeXs: list(Schema.Union([Schema.Number, Point])),
  key: Schema.optional(Schema.Struct({ x: num, y: num })),
  portalX: Schema.optional(Schema.Number),
  portalY: Schema.optional(Schema.Number),
  puzzle: Schema.optional(Puzzle),
  holes: Schema.optional(Schema.mutable(Schema.Array(Hole))),
  pits: Schema.optional(Schema.mutable(Schema.Array(Pit))),
});
export type LevelDef = typeof LevelDef.Type;

export const Input = Schema.Struct({
  left: Schema.Boolean,
  right: Schema.Boolean,
  jump: Schema.Boolean,
  attack: Schema.Boolean,
  grab: Schema.Boolean,
});
export type Input = typeof Input.Type;
