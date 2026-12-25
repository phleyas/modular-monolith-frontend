import { launch, updateEnemies, type Target } from './features/enemies/movement';
import { collect } from './features/gems/collect';
import { throughHoles } from './features/holes/data/rules';
import { PORTAL_H, PORTAL_W, PUZZLE, SLIME_H } from '../../../../shared/data/level';
import { generateLevel } from '../../../../shared/data/generate';
import { movePlatforms } from './features/platforms/data/rules';
import { platesPressed, updateCubes } from './features/puzzle/data/rules';
import {
  collidePlayer,
  MAX_HEARTS,
  settleBody,
  stepX,
  swingSword,
  updateRun,
  updateWave,
} from './features/player/data/rules';
import { GROUND, LEVEL_H, topOf, widthOf } from '../../../../shared/data/constants';
import { overlaps } from '../../../../shared/data/rules';
import type { Box, GameState, Input, Puzzle } from '../../../../shared/data/types';

export type { Target } from './features/enemies/movement';

export function step(state: GameState, input: Input, others: Target[] = []): void {
  if (state.status === 'dead') settleBody(state);
  if (state.status !== 'play') return;
  const player = state.player;
  movePlatforms(state);
  updateRun(player, input);
  stepX(player, widthOf(state));
  updateCubes(
    state,
    input.grab,
    others.map(other => other.player)
  );
  collidePlayer(state, input);
  if (platesPressed(state)) state.open = true;
  swingSword(state, input.attack);
  updateWave(player, input);
  updateEnemies(state, others);
  throughHoles(state, launch);
  collect(state);
  if (player.y > LEVEL_H + 60) state.status = 'dead';
  const portal = { x: state.portalX, y: state.portalY - PORTAL_H, w: PORTAL_W, h: PORTAL_H };
  if (state.key.got && player.ground && overlaps(player, portal)) state.status = 'win';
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
