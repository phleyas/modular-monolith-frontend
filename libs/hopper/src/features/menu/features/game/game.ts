import { launch, enemySystem, type Target } from './features/enemies/system';
import { pickupSystem } from './features/gems/system';
import { holeSystem } from './features/holes/data/systems';
import { PORTAL_H, PORTAL_W, PUZZLE, SLIME_H } from '../../../../shared/data/level';
import { generateLevel } from '../../../../shared/data/generate';
import { platformSystem } from './features/platforms/data/systems';
import { platesPressed, cubeSystem } from './features/puzzle/data/systems';
import {
  collisionSystem,
  MAX_HEARTS,
  deathSystem,
  stepX,
  combatSystem,
  updateRun,
  updateWave,
} from './features/player/data/systems';
import { GROUND, LEVEL_H, topOf, widthOf } from '../../../../shared/data/constants';
import { overlaps } from '../../../../shared/data/rules';
import type { Box, GameState, Input, Puzzle } from '../../../../shared/data/types';
import * as ecs from '../../../../shared/ecs/world';

export type { Target } from './features/enemies/system';

const portalBox = { x: 0, y: 0, w: PORTAL_W, h: PORTAL_H };

function goalSystem(sim: ecs.Sim) {
  const player = ecs.player(sim);
  const key = ecs.key(sim);
  const portalAt = ecs.portal(sim);
  if (!key || !portalAt) return;
  portalBox.x = sim.state.portalX;
  portalBox.y = sim.state.portalY - PORTAL_H;
  if (key.got && player.ground && overlaps(player, portalBox)) sim.state.status = 'win';
}

export function tick(state: GameState, input: Input, others: Target[] = []): void {
  const sim = ecs.simOf(state);
  if (state.status === 'dead') deathSystem(sim);
  if (state.status !== 'play') return;
  const player = ecs.player(sim);
  platformSystem(sim);
  updateRun(player, input);
  stepX(player, widthOf(state));
  cubeSystem(sim, input.grab, others.length ? others.map(other => other.player) : undefined);
  collisionSystem(sim, input);
  if (platesPressed(sim)) state.open = true;
  combatSystem(sim, input.attack);
  updateWave(player, input);
  enemySystem(sim, others);
  holeSystem(sim, launch);
  pickupSystem(sim);
  if (player.y > LEVEL_H + 60) state.status = 'dead';
  goalSystem(sim);
}

const plateY = (plate: Box, i: number, puzzle: Puzzle) =>
  i === 0 ? (puzzle.plateY ?? plate.y) : puzzle.shelf.y - plate.h;

export function initialState(seed = Math.floor(Math.random() * 2 ** 32), level = generateLevel(seed)): GameState {
  return {
    player: {
      x: 50,
      y: GROUND - 230,
      w: 24,
      h: 30,
      vx: 0,
      vy: 0,
      ground: false,
      facing: 1,
      walk: 0,
      run: 0,
      hearts: MAX_HEARTS,
      hurt: 0,
      hang: 0,
    },
    platforms: level.platforms,
    enemies: level.slimes.map(({ x, y }, i) => ({
      x,
      y,
      w: 24,
      h: SLIME_H,
      vy: 0,
      vx: -(0.5 + (i % 3) * 0.2),
      speed: 0.5 + (i % 3) * 0.2,
      dir: -1,
      mode: 'patrol' as const,
      timer: 60 + (i % 4) * 30,
      alert: 0,
      dead: false,
    })),
    coins: level.gems.map(({ x, y }) => ({ x, y, w: 16, h: 16, got: false })),
    key: { ...level.key, w: 20, h: 20, got: false },
    portalX: level.portalX,
    portalY: level.portalY,
    cubes: PUZZLE.cubes.map((cube, i) => ({ ...cube, ...level.puzzle.cubes[i] })),
    plates: PUZZLE.plates.map((plate, i) => ({
      ...plate,
      x: level.puzzle.plateX[i],
      y: plateY(plate, i, level.puzzle),
    })),
    shelf: { ...PUZZLE.shelf, ...level.puzzle.shelf },
    holes: structuredClone(level.holes ?? []),
    grabbed: false,
    gate: { ...PUZZLE.gate, x: level.puzzle.gateX, y: topOf(level), h: GROUND - topOf(level) },
    open: false,
    cooldown: 0,
    score: 0,
    status: 'play',
    ...(level.w === undefined ? {} : { w: level.w }),
    ...(level.top === undefined ? {} : { top: level.top }),
  };
}
