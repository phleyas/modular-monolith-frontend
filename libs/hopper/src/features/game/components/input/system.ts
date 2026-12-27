import type { Input } from '../../../../shared/level/types';
import * as ecs from '../../data/world';
import { ATTACK, GRAB, JUMP, LEFT, RIGHT, WAVE } from '../../../../shared/level/keys';

const down = new Set<string>();

export const pressKey = (code: string) => {
  down.add(code);
};

export const releaseKey = (code: string) => {
  down.delete(code);
};

export const clearKeys = () => down.clear();

const heldKey = (codes: string[]) => codes.some(code => down.has(code));

export const pollInput = (touch: Partial<Input> = {}, held: Partial<Input> = {}): Input => ({
  left: !!touch.left || heldKey(LEFT),
  right: !!touch.right || heldKey(RIGHT),
  jump: !!touch.jump || heldKey(JUMP),
  attack: !!touch.attack || heldKey(ATTACK),
  grab: !!touch.grab || heldKey(GRAB),
  wave: !!touch.wave || heldKey(WAVE),
  ...held,
});

export function inputSystem(sim: ecs.Sim, input: Input) {
  const owned = ecs.begin(sim);
  for (const entity of sim.queries.inputs) Object.assign(ecs.intent(sim.state, entity), input);
  sim.input = input;
  ecs.end(sim, owned);
}
