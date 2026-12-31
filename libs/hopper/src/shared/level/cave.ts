import { GROUND } from './constants';
import type { Platform } from './types';

export const CELL = { w: 128, h: 112 };
export const ROWS = 17;
// the open strip along the ground, under the cave, where the spawn, pits, slimes and the cube puzzle stay
export const BAND = 2 * CELL.h + 16;
export const CAVE_TOP = GROUND - BAND - ROWS * CELL.h;
// hangs beside each opening in the strip's ceiling, low enough to grip from a jump, so the cave can be entered
export const SPUR = { w: 32, bottom: GROUND - CELL.h };
const WORM_STEPS = 140;
const MAX_WORMS = 40;
const MIN_REACH = 30;
const MAX_REACH = 65;

// open[c][r] is air; r === ROWS is the strip, always open
export type Cave = boolean[][];
export type Cell = readonly [number, number];

export const rowTop = (r: number) => CAVE_TOP + r * CELL.h;
export const floorOf = (r: number) => (r === ROWS ? GROUND : rowTop(r + 1));

export function carve(
  random: () => number,
  cols: number,
  halves: (readonly [number, number])[],
  noOpening: (c: number) => boolean,
  exit: number
): Cave {
  const open = Array.from({ length: cols }, () => Array.from({ length: ROWS + 1 }, (_, r) => r === ROWS));
  // the exit shaft is open from the strip to the top, with a rock face beside it that no worm may open
  open[exit].fill(true);
  const canOpen = (c: number, r: number) => c !== exit + 1 && (r < ROWS - 1 || !noOpening(c));
  // a worm is kept only when it lets the player reach more of the cave, so new hollows always join the way;
  // each cave stops at its own size, so some are small and some sprawl
  const wanted = MIN_REACH + random() * (MAX_REACH - MIN_REACH);
  const doors = halves
    .flatMap(([lo, hi]) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i))
    .filter(c => canOpen(c, ROWS - 1))
    .map(c => [c, ROWS - 1] as const);
  let reached: Cell[] = [];
  for (let round = 0; round < MAX_WORMS && reached.length < wanted; round++) {
    const starts: Cell[] = [...doors, ...reached];
    const [c, r] = starts[Math.floor(random() * starts.length)];
    const half = halves.find(([lo, hi]) => lo <= c && c <= hi);
    if (!half) continue;
    const before = open.map(column => [...column]);
    dig(random, open, half, [c, r], canOpen);
    const now = reachable(open, [0, ROWS]).filter(([, row]) => row < ROWS);
    if (now.length > reached.length) reached = now;
    else open.splice(0, open.length, ...before);
  }
  prune(open, [[0, ROWS]], exit);
  return open;
}

// one worm wandering from a cell (at first an opening in the strip's ceiling), staying inside its half
function dig(
  random: () => number,
  open: Cave,
  [lo, hi]: readonly [number, number],
  [c, r]: Cell,
  canOpen: (c: number, r: number) => boolean
) {
  let heading = random() < 0.5 ? 1 : -1;
  for (let step = 0; step < WORM_STEPS; step++) {
    if (canOpen(c, r)) open[c][r] = true;
    const roll = random();
    if (roll < 0.12) heading = -heading;
    else if (roll < 0.62) c += heading;
    else r += roll < 0.86 ? -1 : 1;
    if (c < lo || c > hi) heading = -heading;
    c = Math.min(hi, Math.max(lo, c));
    r = Math.min(ROWS - 1, Math.max(1, r));
  }
}

export function cavePlatforms(open: Cave): Platform[] {
  const rock: Platform[] = [];
  open.forEach((column, c) => {
    for (let r = 0; r < ROWS; r++) {
      if (column[r]) continue;
      const from = r;
      while (r < ROWS && !column[r]) r++;
      rock.push({ x: c * CELL.w, y: rowTop(from), w: CELL.w, h: (r - from) * CELL.h, kind: 'rock' });
    }
  });
  const spurs = open.flatMap((column, c) =>
    column[ROWS - 1]
      ? [c - 1, c + 1]
          .filter(n => open[n] && faceTop(open, c, n, ROWS - 1) > NONE)
          .map(n => ({
            x: n < c ? c * CELL.w - SPUR.w : (c + 1) * CELL.w,
            y: rowTop(ROWS),
            w: SPUR.w,
            h: SPUR.bottom - rowTop(ROWS),
            kind: 'rock' as const,
          }))
      : []
  );
  return [...rock, ...spurs];
}

export const NONE = -2;
export const OUT = -1;

// climbing up from column c's row `from` on the face of column n: the row where the face ends in air to pull
// up into, OUT when the face runs to the top of the cave (climb out over it), or NONE when there is no face
// or a ceiling stops the climb first
export function faceTop(open: Cave, c: number, n: number, from: number) {
  let t = from;
  if (!open[c][t] || open[n][t]) return NONE;
  while (t >= 0 && !open[n][t] && open[c][t]) t--;
  if (t < 0) return OUT;
  return open[n][t] && open[c][t] ? t : NONE;
}

// fills in every floor no start can reach, until none is left: no pockets that can be seen but not entered
function prune(open: Cave, starts: Cell[], exit: number) {
  for (;;) {
    const seen = new Set(starts.flatMap(start => reachable(open, start)).map(cell => id(...cell)));
    const rock = (c: number, r: number) => !open[c]?.[r];
    // a floor no one reaches, or the closed top of a shaft too narrow to climb
    const shut = open.flatMap((column, c) =>
      column.flatMap((_, r) =>
        c !== exit &&
        r < ROWS &&
        column[r] &&
        ((standing(open, c, r) && !seen.has(id(c, r))) ||
          (rock(c, r - 1) && rock(c - 1, r) && rock(c + 1, r) && !seen.has(id(c, r))))
          ? [[c, r] as const]
          : []
      )
    );
    if (!shut.length) return;
    for (const [c, r] of shut) open[c][r] = false;
  }
}

const standing = (open: Cave, c: number, r: number) => open[c][r] && (r === ROWS || !open[c][r + 1]);
const fall = (open: Cave, c: number, r: number): Cell => {
  while (!standing(open, c, r)) r++;
  return [c, r];
};

// every cell the player can stand in by walking, falling, and climbing a rock face to where it ends;
// `blocked` columns can't be walked through along the strip (the closed gate)
export const reachable = (open: Cave, from: Cell, blocked: (c: number) => boolean = () => false): Cell[] =>
  [...explore(open, from, blocked).values()].map(({ cell }) => cell);

// the cells walked through from `from` to `to` (both included), or [] if `to` can't be reached
export function pathTo(open: Cave, from: Cell, to: Cell): Cell[] {
  const seen = explore(open, from, () => false);
  const path: Cell[] = [];
  for (let step = seen.get(id(...to)); step; step = step.from && seen.get(id(...step.from))) path.unshift(step.cell);
  return path;
}

const id = (c: number, r: number) => c * (ROWS + 1) + r;

// breadth first, so each cell remembers the cell it was first reached from along a shortest way
function explore(open: Cave, from: Cell, blocked: (c: number) => boolean) {
  const seen = new Map<number, { cell: Cell; from?: Cell }>();
  const todo: { cell: Cell; from?: Cell }[] = [{ cell: fall(open, ...from) }];
  // the queue grows while it is walked, which for...of follows
  for (const step of todo) {
    const { cell } = step;
    if (seen.has(id(...cell))) continue;
    seen.set(id(...cell), step);
    const [c, r] = cell;
    for (const n of [c - 1, c + 1].filter(n => n >= 0 && n < open.length))
      todo.push(...moves(open, c, r, n, blocked).map(next => ({ cell: next, from: cell })));
  }
  return seen;
}

function moves(open: Cave, c: number, r: number, n: number, blocked: (c: number) => boolean): Cell[] {
  const walk = open[n][r] && !(r === ROWS && (blocked(n) || blocked(c))) ? [fall(open, n, r)] : [];
  // from the strip a face is only reached through an opening, by its spur
  const t = faceTop(open, c, n, r === ROWS ? ROWS - 1 : r);
  // climbing out of the top is not a cell: the exit is checked with faceTop
  return t >= 0 ? [...walk, [n, t]] : walk;
}
