import { lerp } from '../../../../../../../shared/data/rules';

export type Vec = { x: number; y: number };

// mass-spring cloak after arXiv 2403.12820: 13-point stencil springs (eq. 1), spring damping (eq. 2),
// gravity and air drag (eq. 4), semi-implicit Euler with constraints (eq. 5)
const SUBSTEPS = 8;
const H = 1 / SUBSTEPS;
const STIFF = 6;
const DAMP = 0.6;
const DRAG = 0.02;
// damping against the body's own motion, so the cloth settles on it instead of swinging like a pendulum
const SETTLE = 0.3;
const SHEAR = 0.3;
const BEND = 0.05;
const GRAVITY = 0.35;
const MAX_STRETCH = 1.08;
const TELEPORT = 40;
const PASSES = 4;

export type Shape = {
  key: string;
  cols: number;
  rows: number;
  rest: (c: number, r: number) => Vec;
  pinned: (c: number, r: number) => boolean;
  // optional shape matching: a weak pull of each free point toward its rest spot on the body, and how far it may drift
  // from it, so small pieces like sleeves can't fold flat or collapse when the limb points up
  keep?: { pull: number; reach: number };
};

// a hanging panel in body space: top to hem, its back and front edges as functions of depth (0 top, 1 hem)
function panel(
  key: string,
  [cols, rows]: [number, number],
  [top, hem]: [number, number],
  back: (v: number) => number,
  front: (v: number) => number,
  pinFront: (y: number) => boolean
): Shape {
  const rest = (c: number, r: number) => {
    const v = r / (rows - 1);
    return { x: lerp(back(v), front(v), c / (cols - 1)), y: lerp(top, hem, v) };
  };
  return { key, cols, rows, rest, pinned: (c, r) => r === 0 || (c === cols - 1 && pinFront(rest(c, r).y)) };
}

// robe: closed over the torso (front edge pinned to the hips), open below it so the legs stride out
const ROBE_HIP = 19 / 45;
export const ROBE = panel(
  'robe',
  [6, 8],
  [-19, 26],
  v => -6 - v * 3,
  v => (v <= ROBE_HIP ? 6.5 : lerp(6.5, 2, (v - ROBE_HIP) / (1 - ROBE_HIP))),
  y => y <= 0
);
// cloak: a separate outer layer hung from the shoulders over the back, its front edge free to swing
export const CLOAK = panel(
  'cloak',
  [5, 8],
  [-20, 29],
  v => -7.5 - v * 5,
  v => lerp(4, -0.5, v),
  () => false
);

type Spring = { i: number; j: number; rest: number; structural: boolean; k: number };
type Cloth = {
  p: Vec[];
  v: Vec[];
  pins: Vec[];
  free: boolean[];
  springs: Spring[];
  time: number;
  facing: number;
};

// [dc, dr, structural, stiffness share]: weak shear and bend springs let the cloth fold instead of moving as one sheet
const NEIGHBOURS = [
  [1, 0, true, 1],
  [0, 1, true, 1],
  [1, 1, true, SHEAR],
  [-1, 1, true, SHEAR],
  [2, 0, false, BEND],
  [0, 2, false, BEND],
] as const;

const cells = ({ cols, rows }: Shape) =>
  Array.from({ length: cols * rows }, (_, k) => [k % cols, Math.floor(k / cols)]);

function create(shape: Shape, pin: (local: Vec) => Vec, time: number, facing: number): Cloth {
  const { cols, rows } = shape;
  const p = cells(shape).map(([c, r]) => pin(shape.rest(c, r)));
  const free = cells(shape).map(([c, r]) => !shape.pinned(c, r));
  const springs: Spring[] = [];
  for (const [c, r] of cells(shape))
    for (const [dc, dr, structural, k] of NEIGHBOURS) {
      const [c2, r2] = [c + dc, r + dr];
      if (c2 < 0 || c2 >= cols || r2 >= rows) continue;
      const [i, j] = [r * cols + c, r2 * cols + c2];
      springs.push({ i, j, rest: Math.hypot(p[j].x - p[i].x, p[j].y - p[i].y), structural, k });
    }
  const v = p.map(() => ({ x: 0, y: 0 }));
  return { p, v, pins: p.map(point => ({ ...point })), free, springs, time, facing };
}

function integrate(cloth: Cloth, free: boolean[], body: Vec) {
  const { p, v } = cloth;
  const f = v.map(vel => ({
    x: -DRAG * vel.x - SETTLE * (vel.x - body.x),
    y: GRAVITY - DRAG * vel.y - SETTLE * (vel.y - body.y),
  }));
  for (const { i, j, rest, k } of cloth.springs) {
    const dx = p[j].x - p[i].x;
    const dy = p[j].y - p[i].y;
    const len = Math.hypot(dx, dy) || 1e-6;
    const [nx, ny] = [dx / len, dy / len];
    const along = k * (STIFF * (len - rest) + DAMP * ((v[j].x - v[i].x) * nx + (v[j].y - v[i].y) * ny));
    f[i].x += along * nx;
    f[i].y += along * ny;
    f[j].x -= along * nx;
    f[j].y -= along * ny;
  }
  for (let k = 0; k < p.length; k++) {
    if (!free[k]) continue;
    v[k].x += f[k].x * H;
    v[k].y += f[k].y * H;
    p[k].x += v[k].x * H;
    p[k].y += v[k].y * H;
  }
}

// pull a spring back to its stretch limit, moving only the free ends
function limit(p: Vec[], free: boolean[], { i, j, rest }: Spring) {
  const dx = p[j].x - p[i].x;
  const dy = p[j].y - p[i].y;
  const len = Math.hypot(dx, dy);
  if (len <= rest * MAX_STRETCH) return;
  const excess = (len - rest * MAX_STRETCH) / len;
  const share = free[i] && free[j] ? 0.5 : 1;
  if (free[i]) Object.assign(p[i], { x: p[i].x + dx * excess * share, y: p[i].y + dy * excess * share });
  if (free[j]) Object.assign(p[j], { x: p[j].x - dx * excess * share, y: p[j].y - dy * excess * share });
}

function constrain({ p, springs }: Cloth, free: boolean[]) {
  const structural = springs.filter(spring => spring.structural);
  for (let pass = 0; pass < PASSES; pass++) for (const spring of structural) limit(p, free, spring);
}

function hold({ p, v }: Cloth, free: boolean[], { pull }: { pull: number }, home: Vec[]) {
  for (let k = 0; k < p.length; k++) {
    if (!free[k]) continue;
    v[k].x += (home[k].x - p[k].x) * pull * H;
    v[k].y += (home[k].y - p[k].y) * pull * H;
  }
}

// keep each free point within reach of its rest spot on the body
function tether({ p }: Cloth, free: boolean[], { reach }: { reach: number }, home: Vec[]) {
  for (let k = 0; k < p.length; k++) {
    const [dx, dy] = [p[k].x - home[k].x, p[k].y - home[k].y];
    const len = Math.hypot(dx, dy);
    if (free[k] && len > reach)
      Object.assign(p[k], { x: home[k].x + (dx / len) * reach, y: home[k].y + (dy / len) * reach });
  }
}

function collide({ p, v }: Cloth, free: boolean[], floor: number | undefined) {
  if (floor === undefined) return;
  for (let k = 0; k < p.length; k++)
    if (free[k] && p[k].y > floor) {
      p[k].y = floor;
      v[k].y = Math.min(0, v[k].y);
      v[k].x *= 0.6;
    }
}

const cloths = new WeakMap<object, Map<string, Cloth>>();

// on a turn, mirror the cloth around the body so it keeps hanging the right way round and swings through
function turn(cloth: Cloth, axis: number, facing: number) {
  for (const point of [...cloth.p, ...cloth.pins]) point.x = 2 * axis - point.x;
  for (const vel of cloth.v) vel.x = -vel.x;
  cloth.facing = facing;
}

// drive the pinned points along their path for this substep, giving them the matching velocity
function movePins(cloth: Cloth, from: Vec[], to: Vec[], at: number) {
  for (let k = 0; k < to.length; k++) {
    if (cloth.free[k]) continue;
    const next = { x: lerp(from[k].x, to[k].x, at), y: lerp(from[k].y, to[k].y, at) };
    cloth.v[k] = { x: (next.x - cloth.p[k].x) / H, y: (next.y - cloth.p[k].y) / H };
    cloth.p[k] = next;
  }
}

// one step per game tick, so it runs the same at any refresh rate; returns world points, row by row
export function stepCloth(
  owner: object,
  shape: Shape,
  pin: (local: Vec) => Vec,
  time: number,
  facing: number,
  floor?: number
): Vec[] {
  const byKey = cloths.get(owner) ?? new Map<string, Cloth>();
  cloths.set(owner, byKey);
  let cloth = byKey.get(shape.key);
  const shoulder = pin(shape.rest(0, 0));
  if (cloth && cloth.facing !== facing) turn(cloth, (cloth.pins[0].x + shoulder.x) / 2, facing);
  const jumped = cloth && Math.hypot(cloth.pins[0].x - shoulder.x, cloth.pins[0].y - shoulder.y) > TELEPORT;
  if (!cloth || time < cloth.time || jumped) {
    cloth = create(shape, pin, time, facing);
    byKey.set(shape.key, cloth);
  }
  const ticks = Math.min(3, time - cloth.time);
  for (let tick = 0; tick < ticks; tick++) {
    const from = cloth.pins;
    const { free } = cloth;
    const to = cells(shape).map(([c, r], k) => (free[k] ? from[k] : pin(shape.rest(c, r))));
    const body = { x: to[0].x - from[0].x, y: to[0].y - from[0].y };
    const home = shape.keep ? cells(shape).map(([c, r]) => pin(shape.rest(c, r))) : [];
    for (let s = 1; s <= SUBSTEPS; s++) {
      movePins(cloth, from, to, s / SUBSTEPS);
      if (shape.keep) hold(cloth, free, shape.keep, home);
      integrate(cloth, free, body);
      constrain(cloth, free);
      if (shape.keep) tether(cloth, free, shape.keep, home);
      collide(cloth, free, floor);
    }
    cloth.pins = to;
  }
  cloth.time = time;
  return cloth.p.map(point => ({ ...point }));
}
