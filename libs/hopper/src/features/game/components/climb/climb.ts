import { Schema } from 'effect';
import { mutableNumber } from '../schema';

export const Climb = Schema.Struct({
  x0: mutableNumber,
  y0: mutableNumber,
  x: mutableNumber,
  y: mutableNumber,
  t: mutableNumber,
});
export type Climb = typeof Climb.Type;
