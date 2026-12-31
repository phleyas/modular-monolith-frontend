import { Schema } from 'effect';
import { Input, Realm } from '../../../../shared/level/types';
import { mutableBoolean, mutableNumber, optional } from '../schema';

export const Status = Schema.Literals(['play', 'dead', 'win', 'travel']);
export type Status = typeof Status.Type;

export const Session = Schema.Struct({
  score: mutableNumber,
  status: Schema.mutableKey(Status),
  cooldown: mutableNumber,
  grabbed: mutableBoolean,
  open: mutableBoolean,
  frame: optional(Schema.Finite),
  input: optional(Input),
  w: optional(Schema.Finite),
  top: optional(Schema.Finite),
  // random levels: the kind of level this is, and once the hero leaves it, the kind and x they arrive at next
  realm: optional(Realm),
  travel: optional(Schema.Struct({ realm: Realm, x: Schema.Finite, pitX: optional(Schema.Finite) })),
});
export type Session = typeof Session.Type;
