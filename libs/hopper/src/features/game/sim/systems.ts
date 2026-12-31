import type { Input } from '../../../shared/level/types';
import type { Sim } from '../data/world';
import { bodySystem } from '../components/body/system';
import { crateSystem } from '../components/crate/system';
import { enemySystem, launch, type Target } from '../components/enemy/system';
import { healthSystem } from '../components/health/system';
import { holeSystem } from '../components/hole/system';
import { inputSystem } from '../components/input/system';
import { kickSystem } from '../components/kick/system';
import { locomotionSystem } from '../components/locomotion/system';
import { pickupSystem } from '../components/pickup/system';
import { plateSystem } from '../components/plate/system';
import { platformSystem } from '../components/platform/system';
import { portalSystem } from '../components/portal/system';
import { solidSystem } from '../components/solid/system';
import { waveSystem } from '../components/wave/system';

export type Tick = {
  input: Input;
  others: Target[];
};

export const systems = {
  input: (sim: Sim, tick: Tick) => inputSystem(sim, tick.input),
  platform: (sim: Sim) => platformSystem(sim),
  locomotion: (sim: Sim) => locomotionSystem(sim),
  body: (sim: Sim) => bodySystem(sim),
  crate: (sim: Sim, tick: Tick) =>
    crateSystem(sim, tick.input.grab, tick.others.length ? tick.others.map(other => other.player.body) : undefined),
  solid: (sim: Sim) => solidSystem(sim),
  plate: (sim: Sim) => plateSystem(sim),
  kick: (sim: Sim, tick: Tick) => kickSystem(sim, tick.input.attack),
  wave: (sim: Sim) => waveSystem(sim),
  health: (sim: Sim) => healthSystem(sim),
  enemy: (sim: Sim, tick: Tick) => enemySystem(sim, tick.others),
  hole: (sim: Sim) => holeSystem(sim, launch),
  pickup: (sim: Sim) => pickupSystem(sim),
  portal: (sim: Sim) => portalSystem(sim),
};

export { fallSystem, travelSystem } from '../components/body/system';
export { scenerySystem } from '../components/scenery/system';
export { deadSystem } from '../components/dead/system';
export { MAX_HEARTS } from '../components/health/system';
export type { Target } from '../components/enemy/system';
