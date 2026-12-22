import { Schema } from 'effect';

// The game mutates its state in place every frame, so every field is a mutableKey and arrays are mutable.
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
  speed: num,
  dir: num,
  mode: Schema.mutableKey(EnemyMode),
  timer: num,
  alert: num,
  dead: bool,
});
export type Enemy = typeof Enemy.Type;

// mantle from (x0,y0) to (x,y), t in frames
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
  hurt: num, // frames of invulnerability left after a hit
  hang: num, // frames spent hanging on a ledge, 0 when not
});
export type Player = typeof Player.Type;

export const Coin = Schema.Struct({ ...Box.fields, got: bool });
export type Coin = typeof Coin.Type;

export const Cube = Schema.Struct({ ...Box.fields, vy: num, held: bool });
export type Cube = typeof Cube.Type;

export const Status = Schema.Literals(['play', 'dead', 'win']);
export type Status = typeof Status.Type;

export const GameState = Schema.Struct({
  player: Schema.mutableKey(Player),
  platforms: list(Platform),
  enemies: list(Enemy),
  coins: list(Coin),
  key: Schema.mutableKey(Coin),
  cubes: list(Cube),
  plates: list(Box),
  shelf: Schema.mutableKey(Platform),
  gate: Schema.mutableKey(Box),
  open: bool,
  grabbed: bool,
  cooldown: num,
  score: num,
  status: Schema.mutableKey(Status),
});
export type GameState = typeof GameState.Type;

export const Input = Schema.Struct({
  left: Schema.Boolean,
  right: Schema.Boolean,
  jump: Schema.Boolean,
  attack: Schema.Boolean,
  grab: Schema.Boolean,
});
export type Input = typeof Input.Type;
