import { Schema } from 'effect';
import { mutableBoolean } from '../schema';

export const Pickup = Schema.Struct({ got: mutableBoolean });
export type Pickup = typeof Pickup.Type;
