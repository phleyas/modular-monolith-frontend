import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lerp } from '../../../../../shared/level/rules';
import { BODY, SOLE } from '../data/body';
import { BLADE, bladeY, KOIGUCHI, SHOULDER, SLASH_LEAN, solveArm, swordPose } from '../data/sword';
import { swordHands, type HandPose } from '../data/hands';
import { kickPose } from '../data/kick';
import { solveLeg, strideLength } from '../data/gait';
import { fallPose } from '../data/fall';
import { cycleOf, handOf, hunchOf, impactOf, limbsOf, SCALE, type LegPose } from '../data/pose';
import { CLOAK, ROBE, stepCloth, type Shape, type Vec } from '../data/cloth';
import { WAVE, wavePose, type WavePose } from '../data/wave';
import type { Hero } from '../../../data/world';

// Everything below is built in the old 2D side-view frame (x forward, y down, units before SCALE) inside groups that
// flip y, so the pose data and cloth physics are reused unchanged. Depth (z) only gives the figure some thickness.

function attackOf(hero: Hero, cooldown: number) {
  if (cooldown <= 0) return { kick: undefined, swing: null };
  if (!hero.kick) return { kick: undefined, swing: swordPose(cooldown) };
  return { kick: hero.grounded.on ? kickPose(cooldown) : undefined, swing: null };
}

// three hard cel bands (shadow, mid, lit), one more than the level's so the rounder figure still reads as shaded
const bands = new THREE.DataTexture(new Uint8Array([80, 80, 80, 255, 170, 170, 170, 255, 255, 255, 255, 255]), 3, 1);
bands.minFilter = bands.magFilter = THREE.NearestFilter;
bands.needsUpdate = true;

const cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);
// limb segments narrow toward their far end (cylinder +y), so each meets the next joint ball at the ball's radius
// and the limb reads as one smooth shape instead of a chain of steps
const taper = (end: number) => new THREE.CylinderGeometry(end, 1, 1, 16, 1, true);
const SLEEVE_FLARE = 1.35;
const LIMB = { shoulder: 2.8, elbow: 2.3, wrist: 1.9, hip: 3.5, knee: 3, ankle: 2.5 };
const limbs = {
  upper: taper(LIMB.elbow / LIMB.shoulder),
  // a loose shirt sleeve: the forearm widens toward its cuff instead of hugging the wrist
  fore: taper(SLEEVE_FLARE),
  thigh: taper(LIMB.knee / LIMB.hip),
  shin: taper(LIMB.ankle / LIMB.knee),
};
const ball = new THREE.SphereGeometry(1, 16, 12);
const box = new RoundedBoxGeometry(1, 1, 1, 3, 0.3);

// a rounded edge eats `bevel` from each face, so depth stays the overall thickness
const polygon = (points: readonly (readonly [number, number])[], depth: number, bevel = 0) => {
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), {
    depth: depth - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.5,
    bevelSegments: 3,
    curveSegments: 4,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
};

// narrows an extrusion's depth toward its top (y -20 is the crown), so the hood reads as a rounded cowl from the front
// while its side outline stays the same
const domed = (geometry: THREE.BufferGeometry) => {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const rise = Math.min(1, Math.max(0, (-position.getY(i) - 6) / 15));
    position.setZ(i, position.getZ(i) * Math.sqrt(1 - 0.6 * rise * rise));
  }
  geometry.computeVertexNormals();
};

// narrows an extrusion's depth toward its top and bottom, so the face opening reads as an oval from the front
const oval = (geometry: THREE.BufferGeometry, [top, bottom]: [number, number]) => {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const [mid, half] = [(top + bottom) / 2, (bottom - top) / 2];
  for (let i = 0; i < position.count; i++) {
    const t = Math.min(1, Math.abs(position.getY(i) - mid) / half);
    position.setZ(i, position.getZ(i) * Math.sqrt(Math.max(0.2, 1 - t * t)));
  }
  geometry.computeVertexNormals();
  return geometry;
};

const UP = new THREE.Vector3(0, 1, 0);
const along = new THREE.Vector3();
// a cylinder from a to b in the y-down frame
const stretch = (mesh: THREE.Mesh, a: Vec, b: Vec, radius: number, z = 0, zb = z) => {
  along.set(b.x - a.x, b.y - a.y, zb - z);
  const length = along.length() || 1e-3;
  mesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (z + zb) / 2);
  mesh.quaternion.setFromUnitVectors(UP, along.divideScalar(length));
  mesh.scale.set(radius, length, radius);
};

const toward = (angle: number, length: number, from: Vec): Vec => ({
  x: from.x + Math.sin(angle) * length,
  y: from.y + Math.cos(angle) * length,
});

const catmull = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
const SMOOTH = 3;

// the coarse simulated grid is drawn SMOOTH times finer through a Catmull-Rom patch, so the cloth curves instead of
// folding at every particle; `inside` paints the lining, `trim` the hem band, and the girth ripples into soft folds
function ribbon(
  shape: Shape,
  [outside, inside]: [THREE.MeshToonMaterial, THREE.Material],
  owned: { dispose: () => void }[],
  girth: [number, number],
  trim: string,
  slit = 0
) {
  const { cols, rows } = shape;
  const [w, h] = [(cols - 1) * SMOOTH + 1, (rows - 1) * SMOOTH + 1];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(w * h * 3), 3));
  const index: number[] = [];
  for (let r = 0; r < h - 1; r++)
    for (let c = 0; c < w - 1; c++) {
      const i = r * w + c;
      index.push(i, i + 1, i + w, i + 1, i + w + 1, i + w);
    }
  geometry.setIndex(index);
  // vertex colours multiply the outside's colour, so the hem rows carry trim / base to come out as the trim colour
  const [base, band] = [outside.color, new THREE.Color(trim)];
  const hem = [band.r / base.r, band.g / base.g, band.b / base.b];
  const colors = new Float32Array(w * h * 3).fill(1);
  for (let i = (h - 2) * w; i < w * h; i++) colors.set(hem, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  outside.vertexColors = true;
  owned.push(geometry);
  const group = new THREE.Group();
  for (const side of [-1, 1])
    for (const [look, face] of [
      [outside, THREE.FrontSide],
      [inside, THREE.BackSide],
    ] as const) {
      const mesh = new THREE.Mesh(geometry, look);
      look.side = face;
      mesh.scale.z = side;
      mesh.frustumCulled = false;
      group.add(mesh);
    }
  const clampC = (c: number) => Math.min(cols - 1, Math.max(0, c));
  const clampR = (r: number) => Math.min(rows - 1, Math.max(0, r));
  const set = (points: Vec[]) => {
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const at = (c: number, r: number) => points[clampR(r) * cols + clampC(c)];
    for (let gr = 0; gr < h; gr++)
      for (let gc = 0; gc < w; gc++) {
        const [c, tc] = [
          Math.min(cols - 2, Math.floor(gc / SMOOTH)),
          gc / SMOOTH - Math.min(cols - 2, Math.floor(gc / SMOOTH)),
        ];
        const [r, tr] = [
          Math.min(rows - 2, Math.floor(gr / SMOOTH)),
          gr / SMOOTH - Math.min(rows - 2, Math.floor(gr / SMOOTH)),
        ];
        const row = (rr: number, key: 'x' | 'y') =>
          catmull(at(c - 1, rr)[key], at(c, rr)[key], at(c + 1, rr)[key], at(c + 2, rr)[key], tc);
        const pick = (key: 'x' | 'y') => catmull(row(r - 1, key), row(r, key), row(r + 1, key), row(r + 2, key), tr);
        const [u, v] = [gc / (w - 1), gr / (h - 1)];
        const folds = 1 + 0.12 * v * Math.cos(6 * Math.PI * u);
        // `slit` opens the front edge below the waist, so the legs show between the panels from the front
        const round = Math.sin(Math.PI * u) ** 0.6;
        const open = u > 0.5 ? lerp(round, 1, slit * Math.min(1, Math.max(0, (v - 0.35) / 0.25))) : round;
        const z = lerp(girth[0], girth[1], v) * open * folds;
        position.setXYZ(gr * w + gc, pick('x'), pick('y'), z + 0.3);
      }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
  return { group, set };
}

const waveArm = (wave: WavePose, shoulder: Vec, elbow: Vec, hand: Vec, z: number) => {
  const { raise, sway } = wave;
  const [eOut, eDown, eFwd] = WAVE.elbow;
  const [hOut, hDown, hFwd] = WAVE.hand;
  const [dz, dy] = [hOut - eOut, hDown - eDown];
  const at = { x: shoulder.x + eFwd, y: shoulder.y + eDown, z: z + eOut };
  const to = {
    x: at.x + hFwd - eFwd,
    y: at.y + dz * Math.sin(sway) + dy * Math.cos(sway),
    z: at.z + dz * Math.cos(sway) - dy * Math.sin(sway),
  };
  return {
    elbow: { x: lerp(elbow.x, at.x, raise), y: lerp(elbow.y, at.y, raise) },
    hand: { x: lerp(hand.x, to.x, raise), y: lerp(hand.y, to.y, raise) },
    zs: [z, lerp(z, at.z, raise), lerp(z, to.z, raise)] as [number, number, number],
    hands: { open: lerp(0.3, 1, raise), twist: (Math.PI / 2) * raise * raise, turn: sway * 0.8 } as HandPose,
  };
};

const waveOf = (hero: Hero, fall: number): WavePose | undefined => {
  const frames = fall < 0 ? hero.wave?.frames : undefined;
  return frames === undefined ? undefined : wavePose(frames);
};

export type Rig = {
  root: THREE.Object3D;
  materials: THREE.Material[];
  update: (hero: Hero, time: number, cooldown: number, fall: number) => void;
  setOpacity: (opacity: number) => void;
  dispose: () => void;
};

export function createRig(): Rig {
  const owned: { dispose: () => void }[] = [];
  const materials: THREE.Material[] = [];
  // the palette is the old flat 2D one, so dark cloth gets a lift to keep its shadow band from going black
  const toon = (color: string, lift = 0.45) => {
    const material = new THREE.MeshToonMaterial({
      color,
      gradientMap: bands,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(color).multiplyScalar(lift),
    });
    materials.push(material);
    return material;
  };
  const glow = (color: string, opacity = 1, additive = false) => {
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: opacity < 1 || additive,
      opacity,
      toneMapped: false,
      depthWrite: !additive,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    materials.push(material);
    return material;
  };
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D) => {
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  };
  const poly = (points: readonly (readonly [number, number])[], depth: number, bevel = 0, dome = false) => {
    const geometry = polygon(points, depth, bevel);
    if (dome) domed(geometry);
    owned.push(geometry);
    return geometry;
  };

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const hip = new THREE.Group();
  const torso = new THREE.Group();
  body.add(hip);
  hip.add(torso);

  const colors = { dark: '#1c2840', robe: '#253b33', sleeve: '#304d43', trim: '#9bb59c', steel: '#7d97a8' };
  const [darkLook, robeLook, sleeveLook] = [colors.dark, colors.robe, colors.sleeve].map(color => toon(color));
  const [trimLook, steelLook] = [toon(colors.trim, 0), toon(colors.steel, 0)];

  // trousers a shade off the robe, so the legs read through the robe's front opening
  const trousers = toon('#1d2b3a');
  // the far leg is shaded dark side-on and comes up to the trouser colour front-on, so both legs read apart
  const farLeg = toon(colors.dark);
  const [legSide, legFront] = [new THREE.Color(colors.dark), new THREE.Color('#2a3d52')];
  const legs = ([-1, 1] as const).map(side => {
    const look = side === -1 ? farLeg : trousers;
    const group = new THREE.Group();
    const parts = {
      thigh: part(limbs.thigh, look, group),
      shin: part(limbs.shin, look, group),
      knee: part(ball, look, group),
      boot: new THREE.Group(),
      foot: new THREE.Group(),
    };
    group.add(parts.boot);
    parts.boot.add(parts.foot);
    const shaft = part(box, toon('#0d1c33'), parts.boot);
    shaft.scale.set(4.2, 3.5, 4.4);
    shaft.position.y = -2.75;
    const sole = part(box, toon('#0d1c33'), parts.foot);
    sole.scale.set(SOLE.toe - SOLE.heel, 2.4, 4.4);
    sole.position.set((SOLE.toe + SOLE.heel) / 2, 0.1, 0);
    const plate = part(box, steelLook, parts.foot);
    plate.scale.set(SOLE.toe - SOLE.heel, 0.8, 4.6);
    plate.position.set((SOLE.toe + SOLE.heel) / 2, 0.8, 0);
    hip.add(group);
    return { side, group, ...parts };
  });

  const chest = part(cylinder, robeLook, torso);
  chest.scale.set(4.6, 19, 6.4);
  chest.position.set(0, -9.5, 0);
  const sashMesh = part(box, toon('#647f6c'), torso);
  sashMesh.scale.set(11.5, 2, 8.4);
  sashMesh.position.set(0, -1, 0);

  // steel shoulder plate and collar, as in the 2D art
  const pauldron = part(
    poly(
      [
        [2.2, -21.5],
        [5.8, -19],
        [4, -13.5],
        [1.4, -16],
      ],
      9.6
    ),
    steelLook,
    torso
  );
  pauldron.position.z = 0.6;
  part(
    poly(
      [
        [-5, -19],
        [-2.5, -21.5],
        [2.5, -21.5],
        [5, -19],
      ],
      7
    ),
    toon('#1d2a40'),
    torso
  );

  const robe = ribbon(ROBE, [toon(colors.robe), toon(colors.robe)], owned, [6.2, 8.2], colors.trim, 1);
  const cloak = ribbon(CLOAK, [toon(colors.dark), toon('#3a2f4a')], owned, [7.6, 10.4], colors.steel);
  torso.add(robe.group, cloak.group);

  const head = new THREE.Group();
  torso.add(head);
  const headScale = new THREE.Group();
  headScale.scale.setScalar(0.65);
  head.add(headScale);
  const neck = part(box, toon('#061226'), head);
  neck.scale.set(4, 3, 4);
  neck.position.y = 0.5;
  part(
    poly(
      [
        [-8, 0],
        [-6, -17],
        [0, -20],
        [6, -15],
        [5, -13],
        [-1, -16],
        [-1, -4],
        [3, -1],
        [5, 0],
      ],
      13,
      1.6,
      true
    ),
    robeLook,
    headScale
  );
  part(
    poly(
      [
        [-8, 0],
        [-6, -17],
        [0, -20],
        [-1, -4],
        [-3, 0],
      ],
      13.2,
      1.6,
      true
    ),
    darkLook,
    headScale
  );
  // the face opening sits in the hood's notch, narrower than the hood so the hood frames it from the front
  part(
    oval(
      poly(
        [
          [-1, -16],
          [5, -13],
          [6, -5],
          [3, -1],
          [-1, -4],
        ],
        7,
        1.6
      ),
      [-16, -1]
    ),
    toon('#030b1a'),
    headScale
  );
  const eyeLook = glow('#9fffc8');
  // one pair of eyes for every angle: the 2D profile's slanted shapes, set at each side of the opening so they read
  // side-on and show as two eyes from the front
  const eyeShapes = [
    [
      [1, -10.5],
      [3.2, -10],
      [3.2, -9],
      [1, -9.5],
    ],
    [
      [4, -10],
      [6.4, -11.2],
      [6.4, -10],
      [4, -9],
    ],
  ].map(points => poly(points as [number, number][], 2.2));
  for (const z of [-2.2, 2.2]) for (const shape of eyeShapes) part(shape, eyeLook, headScale).position.z = z;

  const makeArm = (look: THREE.Material) => {
    const group = new THREE.Group();
    const parts = {
      upper: part(limbs.upper, look, group),
      fore: part(limbs.fore, look, group),
      shoulder: part(ball, look, group),
      elbow: part(ball, look, group),
      cuff: part(cylinder, trimLook, group),
      wrist: part(cylinder, toon('#8e9182', 0), group),
      hand: new THREE.Group(),
    };
    group.add(parts.hand);
    const skin = toon('#8e9182', 0);
    const palm = part(box, skin, parts.hand);
    palm.scale.set(3.2, 2.8, 1.6);
    palm.position.y = 0.85;
    // four fingers of two segments each and a thumb, posed like the old 2D hand
    const fingers = [3.2, 4, 3.8, 3].map((length, i) => {
      const knuckle = new THREE.Group();
      knuckle.position.set((i - 1.5) * 0.85, 2, 0);
      const near = part(cylinder, skin, knuckle);
      const joint = new THREE.Group();
      knuckle.add(joint);
      const far = part(cylinder, skin, joint);
      parts.hand.add(knuckle);
      return { i, length, knuckle, near, joint, far };
    });
    const thumbBase = new THREE.Group();
    thumbBase.position.set(1.4, 0.3, 0.3);
    const thumb = part(cylinder, skin, thumbBase);
    parts.hand.add(thumbBase);
    torso.add(group);
    return { group, ...parts, fingers, thumbBase, thumb };
  };
  // the far arm is shaded dark side-on, and turns sleeve green as the figure faces the camera
  const farLook = toon(colors.dark);
  const arms = { back: makeArm(farLook), front: makeArm(sleeveLook) };
  const [farSide, farFront] = [new THREE.Color(colors.dark), new THREE.Color(colors.sleeve)];
  const armZ = { back: -9.6, front: 9.6 };
  // the shoulder ball sits into the chest so the arm grows out of the body, and the arm angles out past the robe
  const shoulderZ = 6.6;

  const scabbard = part(box, toon('#0f2238'), torso);
  scabbard.scale.set(BLADE + 2.5, 2.4, 3);
  const scabbardTip = part(box, trimLook, torso);
  scabbardTip.scale.set(2.4, 4.8, 3.4);
  const hilt = new THREE.Group();
  torso.add(hilt);
  const grip = part(box, toon('#3a4d66'), hilt);
  grip.scale.set(6, 2.2, 2.4);
  grip.position.x = -3;
  const guard = part(box, toon('#1a263a'), hilt);
  guard.scale.set(1.3, 4.8, 4.6);

  const blade = new THREE.Group();
  torso.add(blade);
  const bladeLook = glow('#f2fbff');
  const edge = part(box, bladeLook, blade);
  const trail = new THREE.Group();
  blade.add(trail);
  const TRAIL_STEPS = 17;
  const strip = (color: string) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_STEPS * 6), 3));
    const index: number[] = [];
    for (let i = 0; i < TRAIL_STEPS - 1; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    geometry.setIndex(index);
    owned.push(geometry);
    const material = glow(color, 0, true);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    trail.add(mesh);
    return { geometry, material, mesh };
  };
  const slashOuter = strip('#3caac8');
  const slashInner = strip('#a0f0e6');

  const tint = new THREE.Color();

  // the hand hangs along the forearm, so `dir` is the forearm's angle in the y-down frame
  const setHand = (arm: ReturnType<typeof makeArm>, at: Vec, pose: HandPose, z: number, dir: number) => {
    const { open, turn = 0, flat = 0, fist = 0, twist = 0 } = pose;
    arm.hand.position.set(at.x, at.y, z);
    arm.hand.rotation.set(0, twist, lerp(dir, Math.PI / 2, flat) + turn, 'ZYX');
    for (const { i, length, knuckle, near, joint, far } of arm.fingers) {
      const spread = ((i - 1.5) / 1.5) * (0.12 + open * 0.4);
      const curl = 0.55 * (1 - open) + 0.15 + 2.3 * fist;
      const reach = length * (0.6 - 0.25 * fist);
      knuckle.rotation.z = -spread;
      near.scale.set(0.42, reach, 0.42);
      near.position.y = reach / 2;
      joint.position.y = reach;
      joint.rotation.z = -curl;
      far.scale.set(0.38, length * 0.5, 0.38);
      far.position.y = length * 0.25;
    }
    const thumb = 0.9 + open * 0.5 - 1.3 * fist;
    arm.thumbBase.rotation.z = -thumb;
    arm.thumb.scale.set(0.48, 2.4, 0.48);
    arm.thumb.position.y = 1.2;
  };

  const place = (
    arm: ReturnType<typeof makeArm>,
    shoulder: Vec,
    elbow: Vec,
    hand: Vec,
    hands: HandPose,
    [z, zElbow, zHand]: [number, number, number]
  ) => {
    stretch(arm.upper, shoulder, elbow, LIMB.shoulder, z, zElbow);
    // the sleeve stops short of the hand at a trim cuff, with a bit of bare wrist showing beyond it
    const at = (t: number) => ({ x: lerp(elbow.x, hand.x, t), y: lerp(elbow.y, hand.y, t) });
    const zAt = (t: number) => lerp(zElbow, zHand, t);
    const [cuffFrom, cuffTo] = [0.74, 0.86];
    stretch(arm.fore, elbow, at(cuffTo), LIMB.elbow, zElbow, zAt(cuffTo));
    stretch(arm.cuff, at(cuffFrom), at(cuffTo), LIMB.elbow * SLEEVE_FLARE + 0.3, zAt(cuffFrom), zAt(cuffTo));
    stretch(arm.wrist, at(cuffTo), hand, LIMB.wrist * 0.7, zAt(cuffTo), zHand);
    arm.shoulder.position.set(shoulder.x, shoulder.y, z);
    arm.shoulder.scale.setScalar(LIMB.shoulder);
    arm.elbow.position.set(elbow.x, elbow.y, zElbow);
    arm.elbow.scale.setScalar(LIMB.elbow);
    setHand(arm, hand, hands, zHand, Math.atan2(-(hand.x - elbow.x), hand.y - elbow.y));
  };

  const shapeTrail = (cooldown: number) => {
    const poses = Array.from({ length: TRAIL_STEPS }, (_, i) => swordPose(cooldown + i * 0.5));
    const past = poses.filter(pose => pose.cutting);
    if (past.length > 2) {
      const fade = 1 - poses.findIndex(pose => pose.cutting) / (TRAIL_STEPS - 1);
      const bladePoint = (pose: (typeof past)[number], reach: number) => ({
        x: pose.hand.x + Math.cos(pose.theta) * reach,
        y: pose.hand.y + bladeY(pose.theta, reach),
      });
      const ageAt = (i: number) => 1 - i / (past.length - 1);
      const fill = (target: typeof slashOuter, depth: (i: number) => number, opacity: number) => {
        const position = target.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < TRAIL_STEPS; i++) {
          const k = Math.min(i, past.length - 1);
          const outerAt = bladePoint(past[k], BLADE + 8);
          const innerAt = bladePoint(past[k], BLADE + 8 - depth(k));
          position.setXYZ(2 * i, outerAt.x, outerAt.y, 4.6);
          position.setXYZ(2 * i + 1, innerAt.x, innerAt.y, 4.6);
        }
        position.needsUpdate = true;
        target.geometry.setDrawRange(0, (past.length - 1) * 6);
        target.material.opacity = opacity * fade * fade;
      };
      fill(slashOuter, k => 30 * ageAt(k) ** 0.6 * Math.min(1, 4 * ageAt(k) + 0.3), 0.35);
      fill(slashInner, k => 12 * ageAt(k) ** 0.6, 0.5);
    } else {
      slashOuter.material.opacity = slashInner.material.opacity = 0;
    }
  };

  const placeSword = (
    swing: ReturnType<typeof attackOf>['swing'],
    cooldown: number,
    hunch: number,
    tiltBy: number,
    dying: boolean
  ) => {
    const saya = swing?.saya ?? KOIGUCHI.x;
    scabbard.position.set(saya - (BLADE - 0.5) / 2 - 0.5, KOIGUCHI.y, -4);
    scabbardTip.position.set(saya + 0.7, KOIGUCHI.y, -4);
    const tilt = 0.12 + (dying ? tiltBy : 0);
    const pivot = new THREE.Vector3(saya, KOIGUCHI.y, -4);
    for (const mesh of [scabbard, scabbardTip]) {
      const offset = mesh.position.clone().sub(pivot);
      offset.applyAxisAngle(new THREE.Vector3(0, 0, 1), tilt);
      mesh.position.copy(pivot).add(offset);
      mesh.rotation.z = tilt;
    }

    if (swing) {
      const tipLength = BLADE * swing.d;
      const tip = { x: Math.cos(swing.theta) * tipLength, y: bladeY(swing.theta, tipLength) };
      blade.visible = true;
      blade.position.set(swing.hand.x, swing.hand.y, 4.6);
      blade.rotation.z = -hunch;
      const half = 0.6 + Math.abs(Math.sin(swing.theta)) * 1.2;
      const length = Math.hypot(tip.x, tip.y) || 1e-3;
      edge.position.set(tip.x / 2, tip.y / 2, 0);
      edge.rotation.z = Math.atan2(tip.y, tip.x);
      edge.scale.set(length, half * 2, 0.8);
      edge.visible = swing.d > 0.02;
      hilt.position.set(swing.hand.x, swing.hand.y, 4.6);
      hilt.rotation.z = -hunch + (swing.d > 0.05 ? Math.atan2(tip.y, tip.x) : Math.PI - 0.12);
      trail.position.set(-swing.hand.x, -swing.hand.y, 0);
      shapeTrail(cooldown);
      hilt.visible = true;
    } else {
      blade.visible = false;
      slashOuter.material.opacity = slashInner.material.opacity = 0;
      hilt.visible = true;
      hilt.position.set(KOIGUCHI.x, KOIGUCHI.y, -4);
      hilt.rotation.z = Math.PI - 0.12;
    }
  };

  const placeArms = (
    hero: Hero,
    armAngles: (side: -1 | 1) => { upper: number; lower: number },
    swing: ReturnType<typeof attackOf>['swing'],
    wave: WavePose | undefined,
    cooldown: number,
    shoulderShift: number
  ) => {
    const air = !hero.grounded.on;
    const handPose = handOf(hero, air);
    const back = armAngles(-1);
    const front = armAngles(1);
    const backShoulder = { x: -3 - shoulderShift, y: SHOULDER.y };
    const frontShoulder = { x: SHOULDER.x + shoulderShift, y: SHOULDER.y };
    const backTarget = swing
      ? solveArm(backShoulder.x, backShoulder.y, swing.saya, KOIGUCHI.y, BODY.upperArm, BODY.foreArm)
      : back;
    const backElbow = toward(backTarget.upper, BODY.upperArm, backShoulder);
    place(
      arms.back,
      backShoulder,
      backElbow,
      toward(backTarget.lower, BODY.foreArm, backElbow),
      swing ? swordHands(cooldown).back : handPose,
      [-shoulderZ, armZ.back, armZ.back]
    );

    const frontArm = swing
      ? solveArm(frontShoulder.x, frontShoulder.y, swing.hand.x, swing.hand.y, BODY.upperArm, BODY.foreArm)
      : front;
    const frontElbow = toward(frontArm.upper, BODY.upperArm, frontShoulder);
    const raised =
      wave && wave.raise > 0
        ? waveArm(wave, frontShoulder, frontElbow, toward(frontArm.lower, BODY.foreArm, frontElbow), armZ.front)
        : undefined;
    const frontHand = raised?.hand ?? toward(frontArm.lower, BODY.foreArm, frontElbow);
    const frontHands: HandPose = raised?.hands ?? (swing ? swordHands(cooldown).front : handPose);
    const frontZ: [number, number, number] = raised
      ? [shoulderZ, raised.zs[1], raised.zs[2]]
      : [shoulderZ, armZ.front, armZ.front];
    const elbowAt = raised?.elbow ?? frontElbow;
    place(arms.front, frontShoulder, elbowAt, frontHand, frontHands, frontZ);
  };

  // the Turn180_R pivot: each foot lifts and swings round on its own yaw
  const turnLeg = (leg: (typeof legs)[number], pose: LegPose, wave: WavePose | undefined): LegPose => {
    leg.group.rotation.y = 0;
    if (!wave) return pose;
    const i = leg.side === 1 ? 0 : 1;
    leg.group.rotation.y = wave.feet[i] - wave.yaw;
    return wave.steps[i] ? { ...pose, ...solveLeg(pose.foot.x, pose.foot.y - wave.steps[i]) } : pose;
  };

  // ink outline like the level's blocks: back faces pushed out in view space, so scaled parts get an even line
  const ink = new THREE.MeshBasicMaterial({ color: '#0b0d14', side: THREE.BackSide });
  ink.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec3 inkNormal = normalize(normalMatrix * normal);
      mvPosition.xyz += inkNormal * 0.45;
      gl_Position = projectionMatrix * mvPosition;`
    );
  };
  ink.customProgramCacheKey = () => 'player-ink';
  materials.push(ink);
  const solid = (mesh: THREE.Object3D): mesh is THREE.Mesh =>
    mesh instanceof THREE.Mesh &&
    mesh.material instanceof THREE.MeshToonMaterial &&
    mesh.material.side !== THREE.BackSide;
  const inked: THREE.Mesh[] = [];
  root.traverse(mesh => {
    if (solid(mesh)) inked.push(mesh);
  });
  // hard-edged extrusions split their normals at every corner, which tears the pushed-out shell; smooth them for the ink
  const smoothed = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  const inkShape = (geometry: THREE.BufferGeometry) => {
    if (!(geometry instanceof THREE.ExtrudeGeometry)) return geometry;
    const known = smoothed.get(geometry);
    if (known) return known;
    const shell = mergeVertices(geometry.clone().deleteAttribute('normal').deleteAttribute('uv'), 1e-3);
    shell.computeVertexNormals();
    owned.push(shell);
    smoothed.set(geometry, shell);
    return shell;
  };
  for (const mesh of inked) {
    const line = new THREE.Mesh(inkShape(mesh.geometry), ink);
    line.frustumCulled = mesh.frustumCulled;
    mesh.add(line);
  }

  const update = (hero: Hero, time: number, cooldown: number, fall: number) => {
    const wave = waveOf(hero, fall);
    const air = !hero.grounded.on;
    const { kick, swing } = attackOf(hero, cooldown);
    const hipShift = air ? 0 : (swing?.hip ?? 0) * (1 - hero.locomotion.walk);
    const walk = hero.grounded.on ? hero.locomotion.walk : 0;
    const speed = air ? Math.min(1, Math.abs(hero.velocity.vx) / 3.5) : walk;
    const breathe = Math.sin(time / 25);
    const run = hero.locomotion.run;
    const dist = cycleOf(hero) * strideLength(SCALE);
    const still = 1 - walk;
    const torsoDip = breathe * 0.35 * still;
    const shoulderShift = Math.sin(time / 60) * 0.3 * still;
    const hunchWave = Math.sin(time / 70) * 0.015 * still;
    const headWave = Math.sin(time / 37) * 0.03 * still;
    const headDip = breathe * 0.2 * still;
    const hunch =
      lerp(hunchOf(hero, air, breathe, dist, walk) + hunchWave, SLASH_LEAN, swing?.lean ?? 0) + (kick?.lean ?? 0);
    const headTilt = 0.05 + speed * 0.1 + Number(air && hero.velocity.vy > 0) * 0.05 + headWave;
    const base = hero.body.y + hero.body.h;
    const impact = impactOf(hero);
    const standing = limbsOf(hero, time, dist, run, walk, swing ? hipShift : null, { squash: impact, kick });
    const dying = fall >= 0 ? fallPose(standing, fall) : undefined;
    const { legs: legPoses, armAngles, hipY } = dying ?? standing;
    const lean = dying ? lerp(hunch, dying.hunch, dying.blend) : hunch;
    const lift = air ? Math.min(0.08, Math.max(0, -hero.velocity.vy) * 0.008) : 0;
    const shoulderY = 1 - impact * 0.06 + lift;
    const squashX = 1 + impact * 0.04 - lift * 0.6;
    const facing = hero.facing.value;
    const originX = hero.body.x + hero.body.w / 2;

    root.position.set(originX, -base, 0);
    root.rotation.y = wave ? facing * (wave.yaw - Math.PI / 2) : 0;
    body.scale.set(facing * SCALE * squashX, -SCALE * shoulderY, SCALE);
    hip.position.set(hipShift, hipY + (wave?.dip ?? 0), wave?.shift ?? 0);
    torso.position.set(0, torsoDip, 0);
    torso.rotation.z = lean;

    for (const leg of legs) {
      const found = legPoses.find(candidate => candidate.side === leg.side);
      if (!found) continue;
      const z = leg.side * (2.6 + 1.2 * (wave?.turn ?? 0));
      const origin = { x: 0, y: 0 };
      const pose = turnLeg(leg, found, wave);
      stretch(leg.thigh, origin, pose.knee, LIMB.hip, z);
      stretch(leg.shin, pose.knee, pose.foot, LIMB.knee, z);
      leg.knee.position.set(pose.knee.x, pose.knee.y, z);
      leg.knee.scale.setScalar(LIMB.knee);
      const shin = Math.atan2(pose.knee.x - pose.foot.x, pose.foot.y - pose.knee.y);
      const ankle = Math.min(0.4, Math.max(-0.75, -pose.roll - shin));
      leg.boot.position.set(pose.foot.x, pose.foot.y, z);
      leg.boot.scale.set(1 / squashX, 1 / shoulderY, 1);
      leg.boot.rotation.z = shin;
      leg.foot.rotation.z = ankle;
    }

    // cloth runs in the old world frame (so it keeps its inertia) and is mapped back into the torso
    const sx = facing * SCALE * squashX;
    const sy = SCALE * shoulderY;
    const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
    const toWorld = ({ x, y }: Vec): Vec => ({
      x: originX + sx * (hipShift + x * cos - y * sin),
      y: base + sy * (hipY + torsoDip + x * sin + y * cos),
    });
    const toLocal = ({ x, y }: Vec): Vec => {
      const [lx, ly] = [(x - originX) / sx - hipShift, (y - base) / sy - hipY - torsoDip];
      return { x: lx * cos + ly * sin, y: -lx * sin + ly * cos };
    };
    const floor = hero.grounded.on || dying ? base : undefined;
    robe.set(stepCloth(hero, ROBE, toWorld, time, facing, floor).map(toLocal));
    cloak.set(stepCloth(hero, CLOAK, toWorld, time, facing, floor).map(toLocal));

    head.position.set(1.5 + shoulderShift * 0.4, -20 + headDip, 0);
    head.rotation.z = headTilt;
    farLook.color.lerpColors(farSide, farFront, wave?.turn ?? 0);
    farLook.emissive.copy(farLook.color).multiplyScalar(0.45);
    farLeg.color.lerpColors(legSide, legFront, wave?.turn ?? 0);
    farLeg.emissive.copy(farLeg.color).multiplyScalar(0.45);
    eyeLook.opacity = 1;
    tint.set('#9fffc8').multiplyScalar(0.7 + Math.sin(time / 14) * 0.3);
    eyeLook.color.copy(tint);

    placeArms(hero, armAngles, swing, wave, cooldown, shoulderShift);

    placeSword(swing, cooldown, hunch, hunch - lean, !!dying);
  };

  return {
    root,
    materials,
    update,
    setOpacity: opacity => {
      for (const material of materials) {
        if (material === bladeLook || (material as THREE.MeshBasicMaterial).blending === THREE.AdditiveBlending)
          continue;
        material.transparent = opacity < 1;
        material.opacity = opacity;
      }
    },
    dispose: () => {
      owned.forEach(item => item.dispose());
      materials.forEach(material => material.dispose());
    },
  };
}
