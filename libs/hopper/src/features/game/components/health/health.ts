import { Schema } from 'effect';
import { mutableNumber } from '../schema';

export const Health = Schema.Struct({ hearts: mutableNumber, hurt: mutableNumber });
export type Health = typeof Health.Type;
