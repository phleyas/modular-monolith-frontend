import { Schema } from 'effect';
import { PlatformKind } from '../../../../shared/level/types';

export const Surface = Schema.Struct({ kind: Schema.mutableKey(PlatformKind) });
export type Surface = typeof Surface.Type;
