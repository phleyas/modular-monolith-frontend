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

const Point = Schema.Struct({ x: mutableNumber, y: mutableNumber });

export const Hole = Schema.Struct({ from: Schema.mutableKey(Point), to: Schema.mutableKey(Point) });
export type Hole = typeof Hole.Type;

export const Pit = Schema.Struct({ x: mutableNumber, w: mutableNumber });
export type Pit = typeof Pit.Type;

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
  left: mutableBoolean,
  right: mutableBoolean,
  jump: mutableBoolean,
  attack: mutableBoolean,
  grab: mutableBoolean,
  wave: mutableBoolean,
});
export type Input = typeof Input.Type;
