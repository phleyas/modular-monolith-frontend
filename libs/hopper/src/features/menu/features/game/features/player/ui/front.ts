import { BODY } from '../data/body';
import { frontShare, WAVE, type WavePose } from '../data/wave';
import { lerp } from '../../../../../../../shared/data/rules';
import { poly, smoothPoly } from '../../../../../../../shared/ui/canvas';
import { drawHand, drawSleeve, type SleeveCloth } from './limbs';

// a small 3D model of the player for the turn to the camera: x across (the waving side negative), y down,
// z toward the camera when facing it; yaw 0 faces the camera, PI/2 is the profile
type Point = readonly [number, number];
type Vec3 = readonly [number, number, number];
// a horizontal cross-section of a body part: an ellipse at height y, half-width a, half-depth b, centred at depth z
type Ring = readonly [y: number, a: number, b: number, z: number];
// stoop leans everything above the hips forward (radians), as the side view's hunch does; nod tips the head on the neck
type View = { cos: number; sin: number; yaw: number; stoop: number; nod: number };
const viewOf = (yaw: number, stoop = 0, nod = 0): View => ({ cos: Math.cos(yaw), sin: Math.sin(yaw), yaw, stoop, nod });

const NECK = -20;
const leaned = (view: View, y: number, z: number) => z - Math.min(0, y) * view.stoop - Math.min(0, y - NECK) * view.nod;
const project = (view: View, [x, y, z]: Vec3): Point => [x * view.cos + leaned(view, y, z) * view.sin, y];
const depthOf = (view: View, [x, y, z]: Vec3) => leaned(view, y, z) * view.cos - x * view.sin;

function ringAt(rings: readonly Ring[], y: number): Ring {
  const below = rings.findIndex(ring => ring[0] >= y);
  if (below <= 0) return rings[below === 0 ? 0 : rings.length - 1];
  const [from, to] = [rings[below - 1], rings[below]];
  const t = (y - from[0]) / (to[0] - from[0]);
  return [y, lerp(from[1], to[1], t), lerp(from[2], to[2], t), lerp(from[3], to[3], t)];
}
// theta 0 is the front of a ring, -PI/2 the waving side
const onRing = ([y, a, b, z]: Ring, theta: number): Vec3 => [a * Math.sin(theta), y, z + b * Math.cos(theta)];

// an angle range on a surface, fixed or varying down it (by ring)
type Edge = number | ((ring: Ring) => number);
const at = (edge: Edge, ring: Ring) => (typeof edge === 'number' ? edge : edge(ring));

// the part of a surface between two angles that faces the camera, as an outline; hem rags the bottom edge
function band(view: View, rings: readonly Ring[], from: Edge, to: Edge, hem = 0) {
  const clip = (ring: Ring): Point => [
    Math.max(at(from, ring), -Math.PI / 2 - view.yaw),
    Math.min(at(to, ring), Math.PI / 2 - view.yaw),
  ];
  const shown = rings.filter(ring => clip(ring)[1] > clip(ring)[0]);
  if (shown.length < 2) return [];
  const steps = 10;
  const across = (ring: Ring, rag: number) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const [lo, hi] = clip(ring);
      const [x, y] = project(view, onRing(ring, lerp(lo, hi, i / steps)));
      return [x, y + (i % 2 ? -rag : rag * 0.4)];
    });
  const side = (end: 0 | 1) => shown.slice(1, -1).map(ring => project(view, onRing(ring, clip(ring)[end])));
  return [...across(shown[0], 0), ...side(1), ...across(shown.at(-1) ?? shown[0], hem).reverse(), ...side(0).reverse()];
}

function fillBand(
  ctx: CanvasRenderingContext2D,
  view: View,
  rings: readonly Ring[],
  range: [Edge, Edge],
  fill: string,
  hem = 0
) {
  const outline = band(view, rings, range[0], range[1], hem);
  if (!outline.length) return;
  ctx.fillStyle = fill;
  smoothPoly(ctx, outline);
  ctx.fill();
}

// a line drawn on a surface, through [theta, y] points; the parts turned away from the camera are left out
function strokeOn(ctx: CanvasRenderingContext2D, view: View, rings: readonly Ring[], points: Point[], width: number) {
  const shown = points
    .filter(([theta]) => Math.cos(theta + view.yaw) > 0)
    .map(([theta, y]) => project(view, onRing(ringAt(rings, y), theta)));
  if (shown.length < 2) return;
  ctx.lineWidth = width;
  ctx.beginPath();
  shown.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

// a side-view outline [z, y] given thickness from x0 to x1: both faces and the walls between them, in one colour
function extrude(ctx: CanvasRenderingContext2D, view: View, profile: Point[], x0: number, x1: number, fill: string) {
  ctx.fillStyle = fill;
  const face = (x: number) => profile.map(([z, y]) => project(view, [x, y, z]));
  const [near, far] = [face(x0), face(x1)];
  poly(ctx, far);
  ctx.fill();
  near.forEach((point, i) => {
    const next = (i + 1) % near.length;
    poly(ctx, [point, near[next], far[next], far[i]]);
    ctx.fill();
  });
  poly(ctx, near);
  ctx.fill();
}

const HIP = BODY.standHip;
// rings fitted to the side view: its robe panel runs from 6.5 in front of the hip line to 6-7.3 behind it down to the
// sash (y 0), the hem 26 below at 9 behind; a body is a little wider than deep, the HumanML3D shoulders 15.4 apart
const ROBE_TOP: Ring[] = [
  [-19.5, 5.6, 6.2, 0.3],
  [-12, 6.4, 6.6, 0],
  [0, 6.6, 6.9, -0.4],
];
// below the sash the robe hangs closed to just above the boots, a wrap whose light front edge runs down one side
const ROBE_SKIRT: Ring[] = [
  [0, 6.6, 6.9, -0.4],
  [13, 7.4, 7, -1.2],
  [26, 8.2, 7, -2],
];
// the cloak: a cape over the shoulders and down the back, its front 4 forward at the top and -0.5 at the hem 29 down,
// open in front, so face-on only its edges show either side of the robe
const CLOAK: Ring[] = [
  [-21.5, 5.5, 5, -0.8],
  [-19, 9, 5.75, -1.75],
  [-8, 9.6, 5.8, -3],
  [10, 10.4, 5.9, -4.8],
  [29, 11, 6, -6.5],
];
const cloakGap = ([y]: Ring) => lerp(0.75, 1.45, Math.min(1, Math.max(0, (y + 19) / 48)));
// hood on the neck, its depth at each height read off the side view's outline: back -3.7 to front 4.8 at the neck,
// -3.3 to 6 at the chin, -2.8 to 5.6 at the brow, -2.4 to 3.9 near the top, the peak 1.5 forward
const HOOD: Ring[] = [
  [-33, 0.4, 0.4, 1.5],
  [-31, 3, 3.15, 0.75],
  [-27.5, 4.4, 4.2, 1.4],
  [-23.25, 4.6, 4.7, 1.35],
  [-20, 3.8, 4.2, 0.5],
];
// the face opening just inside the hood's rim; side-on it reaches back to 0.85 like the side view's
const FACE: Ring[] = [
  [-30.4, 2.4, 2.6, 0.9],
  [-27.5, 3.8, 3.9, 1.4],
  [-23.25, 3.9, 4.3, 1.3],
  [-20.7, 3.1, 3.6, 0.6],
];
const EYE = (y: number): Ring[] => [ringAt(FACE, y - 0.45), ringAt(FACE, y + 0.45)];
// side-view boot outline [forward, down from the ankle], as in drawLeg
const BOOT: Point[] = [
  [-2.6, -4.5],
  [2.4, -4.5],
  [3, -2.5],
  [8.5, -0.8],
  [8.5, 1.2],
  [-3, 1.2],
];

// HumanML3D: shoulder joints 15.4 apart for a 32 leg and a 20.7 torso; scaled to this 17.5 torso, about 6.5 out
// the side view hangs its arms from 3.5 in front of the hip line
const SHOULDER: Vec3 = [6.5, -17.5, 2.5];
// a hanging arm, relative to the shoulder: elbow and hand just below it, a little forward
const HANG = { elbow: [0.6, BODY.upperArm, 0.5] as Vec3, hand: [0.2, BODY.upperArm + BODY.foreArm - 1, 2] as Vec3 };

const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const roll = ([x, y, z]: Vec3, angle: number): Vec3 => [
  x * Math.cos(angle) - y * Math.sin(angle),
  x * Math.sin(angle) + y * Math.cos(angle),
  z,
];
// side -1 is the waving side; raise 0 hangs, 1 waves; sway swings the forearm side to side, elbowSway the upper arm
function armPoints(side: -1 | 1, raise: number, sway: number, elbowSway = 0) {
  const out = ([x, y, z]: Vec3): Vec3 => [x * side, y, z];
  const elbowRel = roll(mix3(HANG.elbow, WAVE.elbow, raise), elbowSway);
  const handRel = mix3(HANG.hand, WAVE.hand, raise);
  const [dx, dy, dz] = [handRel[0] - elbowRel[0], handRel[1] - elbowRel[1], handRel[2] - elbowRel[2]];
  const forearm: Vec3 = [dx * Math.cos(sway) - dy * Math.sin(sway), dx * Math.sin(sway) + dy * Math.cos(sway), dz];
  const shoulder = out(SHOULDER);
  const elbow = add3(shoulder, out(elbowRel));
  return { shoulder, elbow, hand: add3(elbow, out(forearm)) };
}

function line(ctx: CanvasRenderingContext2D, from: Point, to: Point, width: number) {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...from);
  ctx.lineTo(...to);
  ctx.stroke();
}
const plus = (a: Point, b: Point, k = 1): Point => [a[0] + b[0] * k, a[1] + b[1] * k];

type Sleeve = SleeveCloth & { side: 'front' | 'back' };
// arm and wide bell sleeve as the side view draws them: upper arm 6 thick, forearm 3.4, the simulated sleeve cloth
function drawArm(
  ctx: CanvasRenderingContext2D,
  view: View,
  arm: ReturnType<typeof armPoints>,
  raise: number,
  sleeve: Sleeve
) {
  // face-on both arms are in the light, so both wear the robe green the side view gives its near arm
  const color = '#304d43';
  const [shoulder, elbow, hand] = [arm.shoulder, arm.elbow, arm.hand].map(point => project(view, point));
  ctx.lineCap = 'round';
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(...shoulder, 3.4, 0, Math.PI * 2);
  ctx.fill();
  line(ctx, shoulder, elbow, 6);
  line(ctx, elbow, hand, 3.4);
  const along: Point = [hand[0] - elbow[0], hand[1] - elbow[1]];
  ctx.lineCap = 'butt';
  const lower = Math.atan2(along[0], along[1]);
  drawHand(ctx, hand[0], hand[1], lower, { open: lerp(0.3, 1, raise) });
  drawSleeve(ctx, elbow[0], elbow[1], lower, color, sleeve);
}

// legs as the side view draws them (thigh 6.4, shin 5.2 then 4): the hips turn with the body, each boot with its own
// step, lifted while it moves; the knee bends forward between the two
function drawLegs(ctx: CanvasRenderingContext2D, body: View, wave: WavePose) {
  ctx.lineCap = 'round';
  const legs = ([-1, 1] as const).map(side => ({
    side,
    foot: viewOf(wave.feet[side < 0 ? 0 : 1]),
    lift: wave.steps[side < 0 ? 0 : 1],
  }));
  // the far boot first
  if (body.yaw <= 0) legs.reverse();
  else legs.sort((a, b) => b.side - a.side);
  for (const { side, foot, lift } of legs) {
    const x = side * 3;
    const hip = plus(project(body, [x, 0, 0]), [wave.shift, -wave.dip]);
    const ankle = plus(project(foot, [x, HIP - 4, 0]), [0, -lift]);
    const bend = project(foot, [0, 0, 1.5 + lift * 0.8]);
    const knee = plus([lerp(hip[0], ankle[0], 0.5), lerp(hip[1], ankle[1], 0.5)], bend);
    ctx.strokeStyle = side < 0 ? '#253b33' : '#1d2f2a';
    line(ctx, hip, knee, 6.4);
    line(ctx, knee, plus(knee, [ankle[0] - knee[0], ankle[1] - knee[1]], 0.45), 5.2);
    line(ctx, knee, ankle, 4);
    ctx.save();
    ctx.translate(0, -lift);
    const boot = BOOT.map(([z, y]): Point => [z * 0.8, HIP + y]);
    extrude(ctx, foot, boot, x - 2.4, x + 2.4, '#0d1c33');
    extrude(
      ctx,
      foot,
      [
        [-2.4, HIP + 0.2],
        [6.8, HIP + 0.2],
        [6.8, HIP + 1.2],
        [-2.4, HIP + 1.2],
      ],
      x - 2.5,
      x + 2.5,
      '#7d97a8'
    );
    ctx.restore();
  }
  ctx.lineCap = 'butt';
}

// the sheathed sword at the hip on the near side, its hilt pointing forward past the robe, the scabbard back behind
const KOIGUCHI: Vec3 = [-7, -3, 5];
const SAYA_END: Vec3 = [-7, -6.7, -26];
const HILT_END: Vec3 = [-7, -2.3, 11];
function drawScabbard(ctx: CanvasRenderingContext2D, view: View) {
  ctx.strokeStyle = '#0f2238';
  line(ctx, project(view, KOIGUCHI), project(view, SAYA_END), 3.6);
}
function drawHilt(ctx: CanvasRenderingContext2D, view: View) {
  const [mouth, end] = [project(view, KOIGUCHI), project(view, HILT_END)];
  ctx.strokeStyle = '#3a4d66';
  line(ctx, mouth, end, 2.2);
  // the guard is a plate across the blade: edge-on in profile, a small square face-on
  ctx.fillStyle = '#1a263a';
  const half = lerp(0.65, 2.4, view.cos);
  ctx.fillRect(mouth[0] - half, mouth[1] - 2.4, 2 * half, 4.8);
  ctx.fillStyle = '#9bb59c';
  for (const t of [0.3, 0.55, 0.8]) {
    const [x, y] = [lerp(mouth[0], end[0], t), lerp(mouth[1], end[1], t)];
    ctx.fillRect(x - 0.6, y - 1.1, 1.2, 2.2);
  }
}

function drawRobe(ctx: CanvasRenderingContext2D, view: View, sway: number) {
  fillBand(ctx, view, ROBE_SKIRT, [-Math.PI, Math.PI], '#253b33', 1.4);
  fillBand(ctx, view, ROBE_SKIRT, [1.2, Math.PI], 'rgba(0,0,0,0.25)', 1.4);
  fillBand(ctx, view, ROBE_TOP, [-Math.PI, Math.PI], '#253b33');
  fillBand(ctx, view, ROBE_TOP, [1.2, Math.PI], 'rgba(0,0,0,0.25)');
  // the wrap's light front edge and soft folds, the sash with its knot, and the collar: side-on the side view's line
  // across the chest, face-on a narrow V from either side of the neck
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  for (const fold of [-1.2, -0.3, 1.4])
    strokeOn(
      ctx,
      view,
      ROBE_SKIRT,
      [
        [fold * 0.8, 3],
        [fold + sway * 0.1, 25],
      ],
      0.8
    );
  ctx.strokeStyle = '#9bb59c';
  strokeOn(
    ctx,
    view,
    ROBE_SKIRT,
    [
      [0.35, 0],
      [0.42 + sway * 0.05, 13],
      [0.5 + sway * 0.1, 26],
    ],
    0.6
  );
  ctx.strokeStyle = '#647f6c';
  strokeOn(
    ctx,
    view,
    ROBE_TOP,
    Array.from({ length: 25 }, (_, i) => [-Math.PI + (i * Math.PI) / 12, -0.6] as Point),
    2
  );
  strokeOn(
    ctx,
    view,
    ROBE_SKIRT,
    [
      [-0.5, 0],
      [-0.62 + sway * 0.1, 7],
    ],
    0.9
  );
  strokeOn(
    ctx,
    view,
    ROBE_SKIRT,
    [
      [-0.5, 0],
      [-0.4 + sway * 0.1, 7.5],
    ],
    0.9
  );
  ctx.strokeStyle = '#6f8aa0';
  for (const side of [-1, 1])
    strokeOn(
      ctx,
      view,
      ROBE_TOP,
      [
        [side * 0.45, -19.5],
        [side * 0.06, -13],
      ],
      0.6
    );
  if (Math.cos(-0.5 + view.yaw) > 0) {
    const [x, y] = project(view, onRing(ringAt(ROBE_TOP, -0.6), -0.5));
    ctx.fillStyle = '#9bb59c';
    ctx.beginPath();
    ctx.arc(x, y, 1, 0, Math.PI * 2);
    ctx.fill();
  }
}

// its lining, seen through the open front behind the body
const drawLining = (ctx: CanvasRenderingContext2D, view: View) =>
  fillBand(ctx, view, CLOAK, [-Math.PI, Math.PI], '#0e1524', 2);

// its outer sides, over the robe: in profile it covers the back and shoulders, as in the side view
function drawCloak(ctx: CanvasRenderingContext2D, view: View) {
  const sides: [Edge, Edge][] = [
    [ring => cloakGap(ring), Math.PI],
    [-Math.PI, ring => -cloakGap(ring)],
  ];
  for (const range of sides) fillBand(ctx, view, CLOAK, range, '#141d30', 2);
  ctx.strokeStyle = '#3a4d66';
  for (const side of [-1, 1])
    strokeOn(
      ctx,
      view,
      CLOAK,
      CLOAK.slice(1).map(ring => [side * cloakGap(ring), ring[0]] as Point),
      0.5
    );
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  for (const fold of [2, -2.2, 2.7])
    strokeOn(
      ctx,
      view,
      CLOAK,
      [
        [fold, -12],
        [fold, 28],
      ],
      0.8
    );
  // stitched patch over a tear, on the back where the side view shows it
  const patch = band(view, [ringAt(CLOAK, 4), ringAt(CLOAK, 9)], 2.05, 2.4);
  if (patch.length) {
    ctx.fillStyle = '#243249';
    poly(ctx, patch);
    ctx.fill();
    ctx.strokeStyle = '#6f8aa0';
    ctx.lineWidth = 0.4;
    ctx.setLineDash([0.6, 0.6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// the grey clasp holding the cloak at the front of the near shoulder, its green stud
function drawClasp(ctx: CanvasRenderingContext2D, view: View) {
  if (Math.cos(-0.55 + view.yaw) <= 0) return;
  const corners: Vec3[] = [
    [-2.8, -20.6, 5.6],
    [-5.6, -19, 4.6],
    [-4.4, -14.2, 5.6],
    [-2.4, -16, 6.2],
  ];
  ctx.fillStyle = '#7d97a8';
  poly(
    ctx,
    corners.map(point => project(view, point))
  );
  ctx.fill();
  const [x, y] = project(view, [-3.8, -17.4, 6]);
  ctx.fillStyle = '#9bb59c';
  ctx.beginPath();
  ctx.arc(x, y, 0.9, 0, Math.PI * 2);
  ctx.fill();
}

// the side view draws its hood as a flat outline with the face opening and both eyes showing; toward the profile the
// opening and eyes swing round to the near side to match it
function drawHood(ctx: CanvasRenderingContext2D, view: View, time: number) {
  const side = view.sin * view.sin;
  fillBand(ctx, view, HOOD, [-Math.PI, Math.PI], '#253b33');
  // the shaded back half, as in the side view
  fillBand(ctx, view, HOOD, [-Math.PI, -lerp(1.1, 1.6, side)], '#141d30');
  // the face lost in the dark opening, but for the eyes
  const face = lerp(0.9, 1.7, side);
  fillBand(ctx, view, FACE, [-face, lerp(face, 0, side)], '#030b1a');
  ctx.fillStyle = `rgba(160,255,200,${0.5 + Math.sin(time / 14) * 0.2})`;
  ctx.shadowColor = '#9fffc8';
  ctx.shadowBlur = 6;
  for (const theta of [lerp(-0.38, -1.19, side), lerp(0.38, -0.67, side)]) {
    const eye = band(view, EYE(-26.5), theta - 0.2, theta + 0.2);
    if (!eye.length) continue;
    poly(ctx, eye);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
}

// the player turned toward the camera: the head leads, the boots step round one after the other, the body follows;
// then the weight settles on the far hip, the hood tips toward the near hand, and that hand waves
export function drawFront(
  ctx: CanvasRenderingContext2D,
  time: number,
  wave: WavePose,
  facing: number,
  cloth: SleeveCloth
) {
  // the side view's standing hunch (0.05) and its hood 1.5 forward and tipped another 0.05
  const view = viewOf(wave.yaw, 0.05);
  const breathe = Math.sin(time / 25) * 0.35;
  const near = armPoints(-1, wave.raise, wave.sway, wave.elbowSway);
  const far = armPoints(1, 0, 0);
  // turned more than a little, the far arm hangs behind the body
  const farBehind = depthOf(view, far.hand) < 0;
  // the hips carry the weight shift; the shoulders lean back over them, so the body bends a little at the waist
  const lean = -0.035 * wave.shift;
  ctx.save();
  ctx.scale(facing, 1);
  ctx.translate(0, -HIP);
  const upper = () => {
    ctx.translate(wave.shift, breathe + wave.dip);
    ctx.rotate(lean);
  };
  ctx.save();
  upper();
  drawLining(ctx, view);
  drawScabbard(ctx, view);
  if (farBehind) drawArm(ctx, view, far, 0, { ...cloth, side: 'back' });
  ctx.restore();
  drawLegs(ctx, view, wave);
  upper();
  drawRobe(ctx, view, wave.sway);
  drawCloak(ctx, view);
  if (!farBehind) drawArm(ctx, view, far, 0, { ...cloth, side: 'back' });
  drawHilt(ctx, view);
  drawArm(ctx, view, near, wave.raise, { ...cloth, side: 'front' });
  drawClasp(ctx, view);
  ctx.save();
  // the hood pivots on the neck: it turns ahead of the body and tips toward the waving hand
  ctx.translate(0, -20);
  ctx.rotate(-0.12 * wave.raise - 0.04 * wave.sway - lean);
  ctx.translate(0, 20);
  // while the side view still fades out, the head stays with the body, so the two hoods don't part
  const head = lerp(wave.yaw, wave.head, frontShare(wave.turn));
  drawHood(ctx, viewOf(head, 0.05, 0.05), time);
  ctx.restore();
  ctx.restore();
}
