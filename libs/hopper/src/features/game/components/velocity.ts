import { Schema } from 'effect';
import { mutableNumber } from './schema';

export const Velocity = Schema.Struct({ vx: mutableNumber, vy: mutableNumber });
export type Velocity = typeof Velocity.Type;
