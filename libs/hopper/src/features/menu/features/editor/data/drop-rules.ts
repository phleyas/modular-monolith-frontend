import {
  BLOCK,
  DEFAULT_PUZZLE,
  HOLE_W,
  KINDS,
  PORTAL_H,
  PORTAL_W,
  PUZZLE,
  SLIME_H,
} from '../../../../../shared/data/level';
import { clampPortal, clampPos, clampX, cubeSpot, landingSpot, PLATE_ON_SHELF } from './placement';
import { Option, Schema } from 'effect';
import { type LevelDef, PlatformKind } from '../../../../../shared/data/types';

export const SLIME = { w: 24, h: SLIME_H };
export const GEM_SIZE = 16;

export type Draft = { -readonly [K in keyof LevelDef]: LevelDef[K] };
const Single = Schema.Literals(['portal', 'key', 'shelf', 'plate', 'gate']);
const Indexed = Schema.Literals(['cube', 'p', 'g', 's', 'h']);
type Place = (level: Draft, point: { x: number; y: number }, i: number) => void;
const puzzleOf = (level: LevelDef) => level.puzzle ?? DEFAULT_PUZZLE;
const surfaces = (level: LevelDef) => [...level.platforms, { ...PUZZLE.shelf, ...puzzleOf(level).shelf }];

const addPlatform = (kind: PlatformKind): Place | undefined => {
  const kindInfo = KINDS.find(kindInfo => kindInfo.kind === kind);
  if (!kindInfo) return undefined;
  const w = kindInfo.blocks[0] * BLOCK;
  return (level, point) =>
    level.platforms.push({
      ...clampPos(point.x - w / 2, point.y - kindInfo.h / 2, w, level),
      w,
      h: kindInfo.h,
      kind: kindInfo.kind,
    });
};

const ADD = {
  gem: (level, point) => level.gems.push(clampPos(point.x - GEM_SIZE / 2, point.y - GEM_SIZE / 2, GEM_SIZE, level)),
  slime: (level, point) =>
    level.slimeXs.push(landingSpot(point.x - SLIME.w / 2, point.y, SLIME.w, SLIME.h, level.platforms, level)),
} satisfies Record<'gem' | 'slime', Place>;

const MOVE = {
  portal: (level, point) => {
    const spot = landingSpot(point.x - PORTAL_W / 2, point.y, PORTAL_W, PORTAL_H, surfaces(level), level);
    level.portalX = clampPortal(spot.x, level);
    level.portalY = spot.y + PORTAL_H;
  },
  key: (level, point) => (level.key = clampPos(point.x - 10, point.y - 10, 20, level)),
  cube: (level, point, i) => {
    const puzzle = puzzleOf(level);
    const cubes = [...puzzle.cubes];
    cubes[i] = cubeSpot(point.x - 14, point.y, surfaces(level), puzzle.gateX, level);
    level.puzzle = { ...puzzle, cubes };
  },
  shelf: (level, point) => {
    const puzzle = puzzleOf(level);
    const shelf = clampPos(point.x - PUZZLE.shelf.w / 2, point.y - PUZZLE.shelf.h / 2, PUZZLE.shelf.w, level);
    level.puzzle = { ...puzzle, shelf, plateX: [puzzle.plateX[0], shelf.x + PLATE_ON_SHELF] };
  },
  plate: (level, point) => {
    const puzzle = puzzleOf(level);
    const plate = landingSpot(point.x - 18, point.y, 36, 6, surfaces(level), level);
    level.puzzle = { ...puzzle, plateX: [plate.x, puzzle.plateX[1]], plateY: plate.y };
  },
  gate: (level, point) => (level.puzzle = { ...puzzleOf(level), gateX: clampX(point.x - 8, 16, level) }),
  p: (level, point, i) => {
    const platform = level.platforms[i];
    level.platforms[i] = {
      ...platform,
      ...clampPos(point.x - platform.w / 2, point.y - platform.h / 2, platform.w, level),
    };
  },
  g: (level, point, i) => (level.gems[i] = clampPos(point.x - GEM_SIZE / 2, point.y - GEM_SIZE / 2, GEM_SIZE, level)),
  s: (level, point, i) =>
    (level.slimeXs[i] = landingSpot(point.x - SLIME.w / 2, point.y, SLIME.w, SLIME.h, level.platforms, level)),
  h: (level, point, i) => {
    const spot = landingSpot(point.x - HOLE_W / 2, point.y, HOLE_W, 0, surfaces(level), level);
    const holes = [...(level.holes ?? [])];
    holes[i >> 1] = { ...holes[i >> 1], [i % 2 ? 'to' : 'from']: spot };
    level.holes = holes;
  },
} satisfies Record<typeof Single.Type | typeof Indexed.Type, Place>;

const Index = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
export const DragData = Schema.Union([
  Schema.TemplateLiteralParser(['new:', Schema.Literals(['gem', 'slime'])]),
  Schema.TemplateLiteralParser(['new:', PlatformKind]),
  Schema.TemplateLiteralParser(['move:', Single]),
  Schema.TemplateLiteralParser(['move:', Indexed, ':', Index]),
]);
const decodeDrag = Schema.decodeUnknownOption(DragData);

export const placeFor = (data: string): { place: Place; i: number } | undefined => {
  const parsed = Option.getOrUndefined(decodeDrag(data));
  if (!parsed) return undefined;
  if (parsed.length === 4) return { place: MOVE[parsed[1]], i: parsed[3] };
  if (parsed[0] === 'move:') return { place: MOVE[parsed[1]], i: 0 };
  const place = parsed[1] === 'gem' || parsed[1] === 'slime' ? ADD[parsed[1]] : addPlatform(parsed[1]);
  return place && { place, i: 0 };
};
