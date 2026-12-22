import { Button, Card, Input } from '@frontend/shared';
import { useState, type CSSProperties, type DragEvent } from 'react';
import { clampPortal, clampPos, clampX, cubeSpot, landingSpot, PLATE_ON_SHELF } from '../data/editor';
import {
  BLOCK,
  DEFAULT_PUZZLE,
  generateLevel,
  GROUND,
  groundPieces,
  HOLE_W,
  KINDS,
  LEVEL_W,
  PORTAL_H,
  PORTAL_W,
  PORTAL_X,
  PUZZLE,
  SLIME_H,
  slimePoint,
  toDef,
} from '../data/level';
import type { LevelDef } from '../data/types';
import { holeColor, STYLE } from './render/world';
import { saveLevel } from './levels';

const SCALE = 0.5;
const colors = (kind: keyof typeof STYLE) =>
  ({ '--top': STYLE[kind].top, '--bottom': STYLE[kind].bottom, '--edge': STYLE[kind].edge } as CSSProperties);
const PLATFORM = 'border-t-2 border-(--edge) bg-linear-to-b from-(--top) to-(--bottom)';
type Item = { t: 'p' | 'g' | 's' | 'h' | 'k'; i: number };
const SLIME = { w: 24, h: SLIME_H };
const GEM = 16;

type Draft = { -readonly [K in keyof LevelDef]: LevelDef[K] };
type Place = (n: Draft, at: { x: number; y: number }, i: number) => void;
const puzzleOf = (n: LevelDef) => n.puzzle ?? DEFAULT_PUZZLE;
const surfaces = (n: LevelDef) => [...n.platforms, { ...PUZZLE.shelf, ...puzzleOf(n).shelf }];

const addPlatform = (kind: string): Place | undefined => {
  const k = KINDS.find(k => k.kind === kind);
  if (!k) return undefined;
  const w = k.blocks[0] * BLOCK;
  return (n, at) => n.platforms.push({ ...clampPos(at.x - w / 2, at.y - k.h / 2, w), w, h: k.h, kind: k.kind });
};

const ADD: Record<string, Place> = {
  gem: (n, at) => n.gems.push(clampPos(at.x - GEM / 2, at.y - GEM / 2, GEM)),
  slime: (n, at) => n.slimeXs.push(landingSpot(at.x - SLIME.w / 2, at.y, SLIME.w, SLIME.h, n.platforms)),
};

const MOVE: Record<string, Place> = {
  portal: (n, at) => {
    const spot = landingSpot(at.x - PORTAL_W / 2, at.y, PORTAL_W, PORTAL_H, surfaces(n));
    n.portalX = clampPortal(spot.x);
    n.portalY = spot.y + PORTAL_H;
  },
  key: (n, at) => (n.key = clampPos(at.x - 10, at.y - 10, 20)),
  cube: (n, at, i) => {
    const puzzle = puzzleOf(n);
    const cubes = [...puzzle.cubes];
    cubes[i] = cubeSpot(at.x - 14, at.y, surfaces(n), puzzle.gateX);
    n.puzzle = { ...puzzle, cubes };
  },
  shelf: (n, at) => {
    const puzzle = puzzleOf(n);
    const shelf = clampPos(at.x - PUZZLE.shelf.w / 2, at.y - PUZZLE.shelf.h / 2, PUZZLE.shelf.w);
    n.puzzle = { ...puzzle, shelf, plateX: [puzzle.plateX[0], shelf.x + PLATE_ON_SHELF] };
  },
  plate: (n, at) => {
    const puzzle = puzzleOf(n);
    const plate = landingSpot(at.x - 18, at.y, 36, 6, surfaces(n));
    n.puzzle = { ...puzzle, plateX: [plate.x, puzzle.plateX[1]], plateY: plate.y };
  },
  gate: (n, at) => (n.puzzle = { ...puzzleOf(n), gateX: clampX(at.x - 8, 16) }),
  p: (n, at, i) => {
    const p = n.platforms[i];
    n.platforms[i] = { ...p, ...clampPos(at.x - p.w / 2, at.y - p.h / 2, p.w) };
  },
  g: (n, at, i) => (n.gems[i] = clampPos(at.x - GEM / 2, at.y - GEM / 2, GEM)),
  s: (n, at, i) => (n.slimeXs[i] = landingSpot(at.x - SLIME.w / 2, at.y, SLIME.w, SLIME.h, n.platforms)),
  h: (n, at, i) => {
    const spot = landingSpot(at.x - HOLE_W / 2, at.y, HOLE_W, 0, surfaces(n));
    const holes = [...(n.holes ?? [])];
    holes[i >> 1] = { ...holes[i >> 1], [i % 2 ? 'to' : 'from']: spot };
    n.holes = holes;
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

  const drop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const at = { x: (e.clientX - r.left) / SCALE, y: (e.clientY - r.top) / SCALE };
    const [op, kind, idx] = e.dataTransfer.getData('text/plain').split(':');
    const place = op === 'new' ? ADD[kind] ?? addPlatform(kind) : MOVE[kind];
    setDef(d => {
      const n: Draft = { ...d, platforms: [...d.platforms], gems: [...d.gems], slimeXs: [...d.slimeXs] };
      place?.(n, at, Number(idx));
      return n;
    });
  };

  const remove = ({ t, i }: Item) =>
    setDef(d => ({
      ...d,
      platforms: t === 'p' ? d.platforms.filter((_, j) => j !== i) : d.platforms,
      gems: t === 'g' ? d.gems.filter((_, j) => j !== i) : d.gems,
      slimeXs: t === 's' ? d.slimeXs.filter((_, j) => j !== i) : d.slimeXs,
      pits: t === 'k' ? (d.pits ?? []).filter((_, j) => j !== i) : d.pits,
      holes: t === 'h' ? (d.holes ?? []).filter((_, j) => j !== i) : d.holes,
    }));

  const drag = (data: string) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => e.dataTransfer.setData('text/plain', data),
  });
  const box = (x: number, y: number, w: number, h: number) => ({
    left: x * SCALE,
    top: y * SCALE,
    width: w * SCALE,
    height: h * SCALE,
  });

  const randomize = () => {
    const l = toDef(generateLevel(Math.floor(Math.random() * 2 ** 32)));
    setDef(d => ({ ...d, ...l }));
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
    <section className="flex w-full max-w-5xl flex-col gap-4 p-4">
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
            onClick={() => setDef(d => ({ ...d, platforms: [], gems: [], slimeXs: [], holes: [], pits: [] }))}
          />
          <Button label="Play" onClick={() => onPlay(def)} />
          <Button label="Cancel" onClick={onClose} />
          <Button label="Save" onClick={save} />
        </div>
        {error && <p className="text-sm text-red-600 dark:text-red-500">{error}</p>}
        <div className="flex flex-wrap items-stretch gap-2">
          {KINDS.map(k => (
            <div key={k.kind} {...drag(`new:${k.kind}`)} className={chip}>
              <span
                className={`block h-3 rounded-sm ${PLATFORM}`}
                style={{ ...colors(k.kind), width: k.blocks[0] * BLOCK * 0.5 }}
              />
              {k.kind}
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
              setDef(d => ({
                ...d,
                holes: [...(d.holes ?? []), { from: { x: 400, y: GROUND }, to: { x: 600, y: GROUND } }],
              }))
            }
          />
        </div>
      </Card>
      <Card className="p-2">
        <div className="overflow-auto">
          <div
            onDragOver={e => e.preventDefault()}
            onDrop={drop}
            className="relative select-none bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,#1b1646,#5b2f6e_70%,#e8728a)] bg-[length:32px_32px,32px_32px,100%_100%]"
            style={{ width: LEVEL_W * SCALE, height: (GROUND + 30) * SCALE }}>
            {groundPieces(def.pits).map(p => (
              <div
                key={`f${p.x}`}
                className={`absolute ${PLATFORM}`}
                style={{ ...colors('ground'), ...box(p.x, p.y, p.w, p.h) }}
              />
            ))}
            {(def.pits ?? []).map((p, i) => (
              <div
                key={`k${p.x}`}
                title="Pit: falling in is deadly. Double-click to fill it"
                onDoubleClick={() => remove({ t: 'k', i })}
                className="absolute cursor-pointer"
                style={box(p.x, GROUND, p.w, 30)}
              />
            ))}
            {puzzle.cubes.map((c, i) => (
              <div
                key={`c${c.x},${c.y}`}
                {...drag(`move:cube:${i}`)}
                title="Cube: drag to move"
                className="absolute cursor-grab bg-amber-600"
                style={box(c.x, c.y, 28, 28)}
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
              style={box(key.x, key.y, GEM, GEM)}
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
            {def.platforms.map((p, i) => (
              <div
                key={`p${p.x},${p.y},${p.w},${p.kind}`}
                {...drag(`move:p:${i}`)}
                title="Drag to move, double-click to remove"
                onDoubleClick={() => remove({ t: 'p', i })}
                className={`absolute cursor-grab rounded-xs ${PLATFORM}`}
                style={{ ...colors(p.kind), ...box(p.x, p.y, p.w, p.h) }}
              />
            ))}
            {def.gems.map((g, i) => (
              <div
                key={`g${g.x},${g.y}`}
                {...drag(`move:g:${i}`)}
                title="Drag to move, double-click to remove"
                onDoubleClick={() => remove({ t: 'g', i })}
                className="absolute rotate-45 scale-80 cursor-grab bg-yellow-400 shadow-[0_0_6px_#facc15]"
                style={box(g.x, g.y, GEM, GEM)}
              />
            ))}
            {(def.holes ?? []).flatMap((h, i) =>
              [h.from, h.to].map((m, end) => (
                <div
                  key={`h${m.x},${m.y}`}
                  {...drag(`move:h:${i * 2 + end}`)}
                  title={`Hole: drag to move, double-click to remove the pair`}
                  onDoubleClick={() => remove({ t: 'h', i })}
                  className="absolute flex cursor-grab items-center justify-center rounded-[50%] border-2 bg-black text-[9px] font-bold text-white"
                  style={{ ...box(m.x, m.y - 8, HOLE_W, 16), borderColor: holeColor(i) }}></div>
              ))
            )}
            {def.slimeXs.map(slimePoint).map((sl, i) => (
              <div
                key={`s${sl.x},${sl.y}`}
                {...drag(`move:s:${i}`)}
                title="Drag to move, double-click to remove"
                onDoubleClick={() => remove({ t: 's', i })}
                className="absolute cursor-grab rounded-t-full rounded-b-sm bg-green-400"
                style={box(sl.x, sl.y, SLIME.w, SLIME.h)}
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
