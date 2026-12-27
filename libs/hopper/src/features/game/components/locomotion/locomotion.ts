import { Schema } from 'effect';
import { mutableNumber } from '../schema';

export const Locomotion = Schema.Struct({ walk: mutableNumber, run: mutableNumber });
export type Locomotion = typeof Locomotion.Type;
