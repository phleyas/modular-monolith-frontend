import { Schema } from 'effect';
import { mutableNumber } from './schema';

export const Facing = Schema.Struct({ value: mutableNumber });
export type Facing = typeof Facing.Type;
