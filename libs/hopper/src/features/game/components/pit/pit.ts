import { Schema } from 'effect';
import { PitKind } from '../../../../shared/level/types';

export const Pit = Schema.Struct({ kind: Schema.mutableKey(PitKind) });
export type Pit = typeof Pit.Type;
