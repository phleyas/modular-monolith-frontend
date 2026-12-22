import { Button, Card, Input } from '@frontend/shared';
import { useState, type CSSProperties, type DragEvent } from 'react';
import { clampPortal, clampPos, clampX, cubeSpot, landingSpot, PLATE_ON_SHELF } from './placement';
import {
  BLOCK,
  DEFAULT_PUZZLE,
  groundPieces,
  HOLE_W,
  KINDS,
  PORTAL_H,
  PORTAL_W,
  PORTAL_X,
  PUZZLE,
  SLIME_H,
  slimePoint,
  toDef,
} from '../level/data/level';
import { generateLevel } from '../level/data/generate';
import { GROUND, LEVEL_W } from '../shared/data/constants';
import type { LevelDef } from '../shared/data/types';
import { holeColor, STYLE } from '../level/data/colors';
import { saveLevel } from '../level/data/levels';
import { WIDE } from '../shared/ui/constants';

const SCALE = 0.5;
const colors = (kind: keyof typeof STYLE) =>
  ({ '--top': STYLE[kind].top, '--bottom': STYLE[kind].bottom, '--edge': STYLE[kind].edge } as CSSProperties);
const PLATFORM = 'border-t-2 border-(--edge) bg-linear-to-b from-(--top) to-(--bottom)';
type Item = { t: 'p' | 'g' | 's' | 'h' | 'k'; i: number };
const SLIME = { w: 24, h: SLIME_H };
const GEM_SIZE = 16;

type Draft = { -readonly [K in keyof LevelDef]: LevelDef[K] };
type Place = (level: Draft, point: { x: number; y: number }, i: number) => void;
const puzzleOf = (level: LevelDef) => level.puzzle ?? DEFAULT_PUZZLE;
const surfaces = (level: LevelDef) => [...level.platforms, { ...PUZZLE.shelf, ...puzzleOf(level).shelf }];

const addPlatform = (kind: string): Place | undefined => {
  const kindInfo = KINDS.find(kindInfo => kindInfo.kind === kind);
  if (!kindInfo) return undefined;
  const w = kindInfo.blocks[0] * BLOCK;
  return (level, point) =>
    level.platforms.push({
      ...clampPos(point.x - w / 2, point.y - kindInfo.h / 2, w),
      w,
      h: kindInfo.h,
      kind: kindInfo.kind,
    });
};

const ADD: Record<string, Place> = {
  gem: (level, point) => level.gems.push(clampPos(point.x - GEM_SIZE / 2, point.y - GEM_SIZE / 2, GEM_SIZE)),
  slime: (level, point) =>
    level.slimeXs.push(landingSpot(point.x - SLIME.w / 2, point.y, SLIME.w, SLIME.h, level.platforms)),
};

const MOVE: Record<string, Place> = {
  portal: (level, point) => {
    const spot = landingSpot(point.x - PORTAL_W / 2, point.y, PORTAL_W, PORTAL_H, surfaces(level));
    level.portalX = clampPortal(spot.x);
    level.portalY = spot.y + PORTAL_H;
  },
  key: (level, point) => (level.key = clampPos(point.x - 10, point.y - 10, 20)),
  cube: (level, point, i) => {
    const puzzle = puzzleOf(level);
    const cubes = [...puzzle.cubes];
    cubes[i] = cubeSpot(point.x - 14, point.y, surfaces(level), puzzle.gateX);
    level.puzzle = { ...puzzle, cubes };
  },
  shelf: (level, point) => {
    const puzzle = puzzleOf(level);
    const shelf = clampPos(point.x - PUZZLE.shelf.w / 2, point.y - PUZZLE.shelf.h / 2, PUZZLE.shelf.w);
    level.puzzle = { ...puzzle, shelf, plateX: [puzzle.plateX[0], shelf.x + PLATE_ON_SHELF] };
  },
  plate: (level, point) => {
    const puzzle = puzzleOf(level);
    const plate = landingSpot(point.x - 18, point.y, 36, 6, surfaces(level));
    level.puzzle = { ...puzzle, plateX: [plate.x, puzzle.plateX[1]], plateY: plate.y };
  },
  gate: (level, point) => (level.puzzle = { ...puzzleOf(level), gateX: clampX(point.x - 8, 16) }),
  p: (level, point, i) => {
    const platform = level.platforms[i];
    level.platforms[i] = { ...platform, ...clampPos(point.x - platform.w / 2, point.y - platform.h / 2, platform.w) };
  },
  g: (level, point, i) => (level.gems[i] = clampPos(point.x - GEM_SIZE / 2, point.y - GEM_SIZE / 2, GEM_SIZE)),
  s: (level, point, i) =>
    (level.slimeXs[i] = landingSpot(point.x - SLIME.w / 2, point.y, SLIME.w, SLIME.h, level.platforms)),
  h: (level, point, i) => {
    const spot = landingSpot(point.x - HOLE_W / 2, point.y, HOLE_W, 0, surfaces(level));
    const holes = [...(level.holes ?? [])];
    holes[i >> 1] = { ...holes[i >> 1], [i % 2 ? 'to' : 'from']: spot };
    level.holes = holes;
  },
};

export function LevelEditor({
  initial,
  onClose,
  onPlay,
}: Readonly<{ initial: LevelDef; onClose: () => void; onPlay: (def: LevelDef) => void }>) {
  const [def, setDef] = useState(initial);
  const [error, setError] = useState('');
  const puzzle = def.puzzle ?? DEFAULT_PUZZLE;
  const portalX = def.portalX ?? PORTAL_X;
  const portalY = def.portalY ?? GROUND;
  const key = def.key ?? PUZZLE.key;

  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    const point = { x: (event.clientX - bounds.left) / SCALE, y: (event.clientY - bounds.top) / SCALE };
    const [op, kind, idx] = event.dataTransfer.getData('text/plain').split(':');
    const place = op === 'new' ? ADD[kind] ?? addPlatform(kind) : MOVE[kind];
    setDef(level => {
      const next: Draft = {
        ...level,
        platforms: [...level.platforms],
        gems: [...level.gems],
        slimeXs: [...level.slimeXs],
      };
      place?.(next, point, Number(idx));
      return next;
    });
  };

  const remove = ({ t, i }: Item) =>
    setDef(level => ({
      ...level,
      platforms: t === 'p' ? level.platforms.filter((platform, j) => j !== i) : level.platforms,
      gems: t === 'g' ? level.gems.filter((_, j) => j !== i) : level.gems,
      slimeXs: t === 's' ? level.slimeXs.filter((_, j) => j !== i) : level.slimeXs,
      pits: t === 'k' ? (level.pits ?? []).filter((_, j) => j !== i) : level.pits,
      holes: t === 'h' ? (level.holes ?? []).filter((hole, j) => j !== i) : level.holes,
    }));

  const drag = (data: string) => ({
    draggable: true,
    onDragStart: (event: DragEvent) => event.dataTransfer.setData('text/plain', data),
  });
  const box = (x: number, y: number, w: number, h: number) => ({
    left: x * SCALE,
    top: y * SCALE,
    width: w * SCALE,
    height: h * SCALE,
  });

  const randomize = () => {
    const level = toDef(generateLevel(Math.floor(Math.random() * 2 ** 32)));
    setDef(current => ({ ...current, ...level }));
  };

  const save = async () => {
    if (!def.name.trim()) return setError('Give the level a name.');
    await saveLevel({ ...def, name: def.name.trim() });
    onClose();
  };

  const chip =
    'flex cursor-grab select-none flex-col items-center gap-1 rounded-lg border border-gray-300 bg-white p-2 text-xs text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white';
  const empty = !def.platforms.length && !def.gems.length && !def.slimeXs.length;
  return (
    <section className={`flex ${WIDE} flex-col gap-4 p-4`}>
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-48 flex-1">
            <Input
              value={def.name}
              placeholder="Level name"
              onChange={name => {
                setError('');
                setDef({ ...def, name });
              }}
              onEnter={save}
            />
          </div>
          <Button label="Random" onClick={randomize} />
          <Button
            label="Clear"
            onClick={() => setDef(level => ({ ...level, platforms: [], gems: [], slimeXs: [], holes: [], pits: [] }))}
          />
          <Button label="Play" onClick={() => onPlay(def)} />
          <Button label="Cancel" onClick={onClose} />
          <Button label="Save" onClick={save} />
        </div>
        {error && <p className="text-sm text-red-600 dark:text-red-500">{error}</p>}
        <div className="flex flex-wrap items-stretch gap-2">
          {KINDS.map(kindInfo => (
            <div key={kindInfo.kind} {...drag(`new:${kindInfo.kind}`)} className={chip}>
              <span
                className={`block h-3 rounded-sm ${PLATFORM}`}
                style={{ ...colors(kindInfo.kind), width: kindInfo.blocks[0] * BLOCK * 0.5 }}
              />
              {kindInfo.kind}
            </div>
          ))}
          <div {...drag('new:gem')} className={chip}>
            gem
          </div>
          <div {...drag('new:slime')} className={chip}>
            slime
          </div>
          <Button
            label="Add hole"
            onClick={() =>
              setDef(level => ({
                ...level,
                holes: [...(level.holes ?? []), { from: { x: 400, y: GROUND }, to: { x: 600, y: GROUND } }],
              }))
            }
          />
        </div>
      </Card>
      <Card className="p-2">
        <div className="overflow-auto">
          <div
            onDragOver={event => event.preventDefault()}
            onDrop={drop}
            className="relative select-none bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,#1b1646,#5b2f6e_70%,#e8728a)] bg-[length:32px_32px,32px_32px,100%_100%]"
            style={{ width: LEVEL_W * SCALE, height: (GROUND + 30) * SCALE }}>
            {groundPieces(def.pits).map(platform => (
              <div
                key={`f${platform.x}`}
                className={`absolute ${PLATFORM}`}
                style={{ ...colors('ground'), ...box(platform.x, platform.y, platform.w, platform.h) }}
              />
            ))}
            {(def.pits ?? []).map((pit, i) => (
              <div
                key={`k${pit.x}`}
                title="Pit: falling in is deadly. Double-click to fill it"
                onDoubleClick={() => remove({ t: 'k', i })}
                className="absolute cursor-pointer"
                style={box(pit.x, GROUND, pit.w, 30)}
              />
            ))}
            {puzzle.cubes.map((cube, i) => (
              <div
                key={`c${cube.x},${cube.y}`}
                {...drag(`move:cube:${i}`)}
                title="Cube: drag to move"
                className="absolute cursor-grab bg-amber-600"
                style={box(cube.x, cube.y, 28, 28)}
              />
            ))}
            <div
              {...drag('move:shelf')}
              title="Shelf (with its plate): drag to move"
              className={`absolute cursor-grab ${PLATFORM}`}
              style={{ ...colors('slab'), ...box(puzzle.shelf.x, puzzle.shelf.y, PUZZLE.shelf.w, PUZZLE.shelf.h) }}
            />
            <div
              className="pointer-events-none absolute bg-cyan-400"
              style={box(puzzle.plateX[1], puzzle.shelf.y - 6, 36, 6)}
            />
            <div
              {...drag('move:plate')}
              title="Floor plate: drag onto the ground or a platform"
              className="absolute cursor-grab bg-cyan-400"
              style={box(puzzle.plateX[0], puzzle.plateY ?? GROUND - 6, 36, 6)}
            />
            <div
              {...drag('move:gate')}
              title="Gate: drag sideways"
              className="absolute cursor-grab bg-slate-400"
              style={box(puzzle.gateX, 0, 16, GROUND)}
            />
            <div
              {...drag('move:key')}
              title="Golden gem: drag to move"
              className="absolute rotate-45 cursor-grab bg-yellow-300 shadow-[0_0_8px_#fde047]"
              style={box(key.x, key.y, GEM_SIZE, GEM_SIZE)}
            />
            <div
              {...drag('move:portal')}
              title="Portal: drag onto the ground or a platform"
              className="absolute cursor-grab rounded-t-full border-2 border-fuchsia-400 bg-fuchsia-500/40 shadow-[0_0_12px_#e879f9]"
              style={box(portalX, portalY - PORTAL_H, PORTAL_W, PORTAL_H)}
            />
            {empty && (
              <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-white/60">
                Drag platforms, gems and slimes here, or press Random for a start.
              </p>
            )}
            {def.platforms.map((platform, i) => (
              <div
                key={`p${platform.x},${platform.y},${platform.w},${platform.kind}`}
                {...drag(`move:p:${i}`)}
                title="Drag to move, double-click to remove"
                onDoubleClick={() => remove({ t: 'p', i })}
                className={`absolute cursor-grab rounded-xs ${PLATFORM}`}
                style={{ ...colors(platform.kind), ...box(platform.x, platform.y, platform.w, platform.h) }}
              />
            ))}
            {def.gems.map((gem, i) => (
              <div
                key={`g${gem.x},${gem.y}`}
                {...drag(`move:g:${i}`)}
                title="Drag to move, double-click to remove"
                onDoubleClick={() => remove({ t: 'g', i })}
                className="absolute rotate-45 scale-80 cursor-grab bg-yellow-400 shadow-[0_0_6px_#facc15]"
                style={box(gem.x, gem.y, GEM_SIZE, GEM_SIZE)}
              />
            ))}
            {(def.holes ?? []).flatMap((hole, i) =>
              [hole.from, hole.to].map((mouth, end) => (
                <div
                  key={`h${mouth.x},${mouth.y}`}
                  {...drag(`move:h:${i * 2 + end}`)}
                  title={`Hole: drag to move, double-click to remove the pair`}
                  onDoubleClick={() => remove({ t: 'h', i })}
                  className="absolute flex cursor-grab items-center justify-center rounded-[50%] border-2 bg-black text-[9px] font-bold text-white"
                  style={{ ...box(mouth.x, mouth.y - 8, HOLE_W, 16), borderColor: holeColor(i) }}></div>
              ))
            )}
            {def.slimeXs.map(slimePoint).map((slime, i) => (
              <div
                key={`s${slime.x},${slime.y}`}
                {...drag(`move:s:${i}`)}
                title="Drag to move, double-click to remove"
                onDoubleClick={() => remove({ t: 's', i })}
                className="absolute cursor-grab rounded-t-full rounded-b-sm bg-green-400"
                style={box(slime.x, slime.y, SLIME.w, SLIME.h)}
              />
            ))}
          </div>
        </div>
        <p className="px-1 pt-2 text-xs text-gray-500 dark:text-gray-400">
          {def.platforms.length} platforms · {def.gems.length} gems · {def.slimeXs.length} slimes ·{' '}
          {def.holes?.length ?? 0} holes · Double-click an item to remove it. Drag the puzzle cubes, shelf, plate and
          gate, the golden gem and the portal to place them. Holes come in pairs with the same color: whatever falls
          into one comes out of the other, both ways.
        </p>
      </Card>
    </section>
  );
}
