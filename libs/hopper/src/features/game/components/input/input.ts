import { Input } from '../../../../shared/level/types';

export { Input };
export type { Input as Intent };

export const idleInput = (): Input => ({
  left: false,
  right: false,
  jump: false,
  attack: false,
  grab: false,
  wave: false,
});
