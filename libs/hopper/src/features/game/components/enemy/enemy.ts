import { Schema } from 'effect';
import { mutableNumber } from '../schema';

export const EnemyMode = Schema.Literals(['patrol', 'chase', 'windup', 'lunge', 'recover']);
export type EnemyMode = typeof EnemyMode.Type;

export const Brain = Schema.Struct({
  speed: mutableNumber,
  dir: mutableNumber,
  mode: Schema.mutableKey(EnemyMode),
  timer: mutableNumber,
  alert: mutableNumber,
});
export type Brain = typeof Brain.Type;
