import { Schema } from 'effect';
import { mutableBoolean, mutableNumber, optional } from '../schema';

export const SceneryKind = Schema.Literals(['sky', 'star', 'moon', 'hill', 'cloud', 'particle', 'vignette']);
export type SceneryKind = typeof SceneryKind.Type;

export const Scenery = Schema.Struct({
  kind: Schema.mutableKey(SceneryKind),
  r: optional(Schema.Finite),
  size: optional(Schema.Finite),
  far: optional(Schema.Boolean),
  band: optional(Schema.Finite),
  slot: optional(Schema.Finite),
  vx: optional(mutableNumber),
  vy: optional(mutableNumber),
  life: optional(mutableNumber),
  max: optional(Schema.Finite),
  color: optional(Schema.String),
  glow: optional(mutableBoolean),
});
export type Scenery = typeof Scenery.Type;

export const STAR_COUNT = 60;
export const CLOUD_COUNT = 20;
export const HILL_SLOTS = [-1, 0, 1, 2, 3, 4, 5, 6, 7] as const;
export const PARTICLE_CAP = 200;
