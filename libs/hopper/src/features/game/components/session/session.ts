import { Schema } from 'effect';
import { Input } from '../../../../shared/level/types';
import { mutableBoolean, mutableNumber, optional } from '../schema';

export const Status = Schema.Literals(['play', 'dead', 'win']);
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
});
export type Session = typeof Session.Type;
