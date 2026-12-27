import { Schema } from 'effect';
import { mutableNumber } from '../schema';

export const Cling = Schema.Struct({ frames: mutableNumber });
export type Cling = typeof Cling.Type;
