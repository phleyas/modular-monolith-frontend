import { PUZZLE, SLIME_H } from '../../../shared/level/level';
import { generateLevel } from '../../../shared/level/generate';
import { GROUND, topOf } from '../../../shared/level/constants';
import type { Box, Input, Puzzle } from '../../../shared/level/types';
import { deadSystem, fallSystem, MAX_HEARTS, systems, travelSystem, type Target } from './systems';
import {
  resetIds,
  spawnCrate,
  spawnEnemy,
  spawnGate,
  spawnPickup,
  spawnPlatform,
  spawnPlate,
  spawnPlayer,
  spawnHole,
  spawnPit,
  spawnPortal,
  spawnSession,
  spawnScenery,
} from '../data/spawn';
import * as ecs from '../data/world';

export type { Target } from './systems';

export function tick(state: ecs.GameState, input: Input, others: Target[] = []): void {
  const sim = ecs.simOf(state);
  const owned = ecs.begin(sim);
  if (ecs.session(state).status !== 'play') {
    systems.crate(sim, { input: { ...input, grab: false }, others });
    if (ecs.session(state).status === 'dead') deadSystem(sim);
    ecs.end(sim, owned);
    return;
  }
  const tick = { input, others };
  const { portal, ...play } = systems;
  for (const system of Object.values(play)) system(sim, tick);
  fallSystem(sim);
  travelSystem(sim);
  portal(sim);
  if (ecs.session(state).status !== 'play') systems.crate(sim, { input: { ...input, grab: false }, others });
  ecs.end(sim, owned);
}

const plateY = (plate: Box, i: number, puzzle: Puzzle) =>
  i === 0 ? (puzzle.plateY ?? plate.y) : puzzle.shelf.y - plate.h;

// out of a pit: high enough to clear the edge and land on the floor beside it
const EMERGE_SPEED = 11;

export function initialState(seed = Math.floor(Math.random() * 2 ** 32), level = generateLevel(seed)): ecs.GameState {
  resetIds();
  const state = ecs.emptyState();
  // like the default start the hero drops in from above the floor, unless they climb out of a pit
  const player = spawnPlayer(
    state,
    level.emerge
      ? { x: level.spawnX ?? 50, y: GROUND - 30, w: 24, h: 30, vy: -EMERGE_SPEED }
      : { x: level.spawnX ?? 50, y: GROUND - 230, w: 24, h: 30 }
  );
  ecs.health(state, player).hearts = MAX_HEARTS;
  for (const platform of level.platforms) spawnPlatform(state, platform);
  level.slimes.forEach(({ x, y }, i) =>
    spawnEnemy(state, {
      x,
      y,
      w: 24,
      h: SLIME_H,
      vx: -(0.5 + (i % 3) * 0.2),
      speed: 0.5 + (i % 3) * 0.2,
      timer: 60 + (i % 4) * 30,
    })
  );
  for (const { x, y } of level.gems) spawnPickup(state, { x, y, w: 16, h: 16 }, 'gem');
  spawnPickup(state, { ...level.key, w: 20, h: 20 }, 'key');
  PUZZLE.cubes.forEach((cube, i) => spawnCrate(state, { ...cube, ...level.puzzle.cubes[i], vy: 0, held: false }));
  PUZZLE.plates.forEach((plate, i) =>
    spawnPlate(state, {
      ...plate,
      x: level.puzzle.plateX[i],
      y: plateY(plate, i, level.puzzle),
    })
  );
  spawnPlatform(state, { ...PUZZLE.shelf, ...level.puzzle.shelf }, true);
  spawnGate(state, { ...PUZZLE.gate, x: level.puzzle.gateX, y: topOf(level), h: GROUND - topOf(level) });
  for (const hole of level.holes ?? []) spawnHole(state, hole);
  for (const pit of level.pits ?? []) spawnPit(state, pit);
  if (level.portalX !== undefined && level.portalY !== undefined) spawnPortal(state, level.portalX, level.portalY);
  spawnSession(state, {
    ...(level.w === undefined ? {} : { w: level.w }),
    ...(level.top === undefined ? {} : { top: level.top }),
    ...(level.realm === undefined ? {} : { realm: level.realm }),
  });
  spawnScenery(state);
  return state;
}
