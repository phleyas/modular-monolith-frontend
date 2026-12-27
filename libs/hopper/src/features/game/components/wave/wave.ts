import { Schema } from 'effect';
import { mutableNumber } from '../schema';

export const Wave = Schema.Struct({ frames: mutableNumber });
export type Wave = typeof Wave.Type;
