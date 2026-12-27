import { Schema } from 'effect';
import { mutableNumber } from '../schema';

export const Hang = Schema.Struct({ frames: mutableNumber });
export type Hang = typeof Hang.Type;
