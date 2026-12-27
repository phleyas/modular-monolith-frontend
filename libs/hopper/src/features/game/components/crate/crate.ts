import { Schema } from 'effect';
import { mutableBoolean, mutableNumber, optional } from '../schema';

export const Hop = Schema.Struct({
  to: mutableNumber,
  drift: optional(Schema.Finite),
  falling: optional(Schema.Boolean),
});
export type Hop = typeof Hop.Type;

export const Crate = Schema.Struct({
  held: mutableBoolean,
  holder: optional(Schema.Finite),
  slide: optional(Schema.Finite),
  hop: optional(Hop),
});
export type Crate = typeof Crate.Type;
