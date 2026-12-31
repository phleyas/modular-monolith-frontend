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

// void pits drop out of the level (in random levels: into a cave below), water pits drown; older levels have no kind and are void
export const PitKind = Schema.Literals(['void', 'water']);
export type PitKind = typeof PitKind.Type;

export const Pit = Schema.Struct({ x: mutableNumber, w: mutableNumber, kind: Schema.optional(PitKind) });
export type Pit = typeof Pit.Type;

export const Puzzle = Schema.Struct({
  cubes: list(Point),
  shelf: Point,
  plateX: list(Schema.Finite),
  plateY: Schema.optional(Schema.Finite),
  gateX: mutableNumber,
});
export type Puzzle = typeof Puzzle.Type;

export const Realm = Schema.Literals(['cave', 'open']);
export type Realm = typeof Realm.Type;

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
  // where the player starts, on the floor; levels without one start at the left end
  spawnX: Schema.optional(Schema.Finite),
  // random levels only: which kind they are, so void pits lead down into a cave and a cave's exit shaft up into the open
  realm: Schema.optional(Realm),
  // caves: the left edge of the shaft (one cave cell wide) that is open all the way up through the ceiling
  exitX: Schema.optional(Schema.Finite),
  // the player starts rising out of a pit in the floor at spawnX (arriving from a cave) instead of standing
  emerge: Schema.optional(Schema.Boolean),
  // random levels: the seed they were generated from, so a pit and a cave's exit lead back and forth between the same levels
  seed: Schema.optional(Schema.Finite),
  // caves: the open level (its seed) and the pit (its x) this cave lies under
  from: Schema.optional(Schema.Struct({ seed: Schema.Finite, pitX: Schema.Finite })),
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
