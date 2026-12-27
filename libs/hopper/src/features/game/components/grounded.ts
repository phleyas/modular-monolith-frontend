import { Schema } from 'effect';
import { mutableBoolean } from './schema';

export const Grounded = Schema.Struct({ on: mutableBoolean });
export type Grounded = typeof Grounded.Type;
