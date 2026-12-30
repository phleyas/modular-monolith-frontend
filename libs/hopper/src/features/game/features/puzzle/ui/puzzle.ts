import * as THREE from 'three';
import type { Layer } from '../../../../../shared/ui/layer';
import { GROUND } from '../../../../../shared/level/constants';
import { overlaps } from '../../../../../shared/level/rules';
import type { Entity, GameState } from '../../../data/world';
import * as ecs from '../../../data/world';

// a few units in front of the play plane (z = 0) so the wires show against platforms
const Z = 4;
const DEPTH = 4;
const WIRE_RADIUS = 1.5;
const SCAN_STEP = 24;
const LIT = '#7de2d1';
const GATE_GLOW = '#ff9d3d';

type Box = { x: number; y: number; w: number; h: number };
type Point = [number, number];

// game y points down, three's points up
const at = ([x, y]: Point) => new THREE.Vector3(x, -y, Z);

const tube = (points: Point[]) => {
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(at(points[i - 1]), at(points[i])));
  return new THREE.TubeGeometry(path, points.length * 8, WIRE_RADIUS, 6, false);
};

export function createPuzzleLayer(scene: THREE.Scene): Layer {
  const root = new THREE.Group();
  scene.add(root);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const materials: THREE.Material[] = [];
  const track = <M extends THREE.Material>(made: M) => {
    materials.push(made);
    return made;
  };
  const frameMat = track(new THREE.MeshToonMaterial({ color: '#33383e' }));
  const baseMat = track(new THREE.MeshToonMaterial({ color: '#23262b' }));
  const plateOff = track(new THREE.MeshToonMaterial({ color: '#c9731f' }));
  const plateOn = track(new THREE.MeshToonMaterial({ color: LIT, emissive: LIT, emissiveIntensity: 0.4 }));
  const glow = track(
    new THREE.MeshBasicMaterial({
      color: GATE_GLOW,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const scanMat = track(
    new THREE.MeshBasicMaterial({ color: '#ffe6b4', transparent: true, opacity: 0.8, depthWrite: false })
  );
  const wireMats = [0, 1, 2].map(() => track(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })));

  // every rectangle of the 2D layer is a unit box scaled and moved to its game box
  const place = (mesh: THREE.Mesh, { x, y, w, h }: Box) => {
    mesh.position.set(x + w / 2, -(y + h / 2), Z);
    mesh.scale.set(w, h, DEPTH);
    mesh.visible = true;
    return mesh;
  };
  const rect = (material: THREE.Material) => {
    const mesh = new THREE.Mesh(unit, material);
    root.add(mesh);
    return mesh;
  };

  const plates = new Map<Entity, { group: THREE.Group; base: THREE.Mesh; button: THREE.Mesh }>();
  const gateTop = rect(frameMat);
  const gateBottom = rect(frameMat);
  const field = rect(glow);
  const scanlines: THREE.Mesh[] = [];
  const wires: { mesh: THREE.Mesh; key: string }[] = [];

  const drawWire = (slot: number, points: Point[] | undefined, lit: boolean, off: string) => {
    let wire = wires[slot] as (typeof wires)[number] | undefined;
    if (!points) {
      if (wire) wire.mesh.visible = false;
      return;
    }
    const key = JSON.stringify(points);
    if (!wire) {
      wire = { mesh: new THREE.Mesh(tube(points), wireMats[slot]), key };
      wires[slot] = wire;
      root.add(wire.mesh);
    } else if (wire.key !== key) {
      wire.mesh.geometry.dispose();
      wire.mesh.geometry = tube(points);
      wire.key = key;
    }
    wire.mesh.visible = true;
    wireMats[slot].color.set(lit ? LIT : off);
    wireMats[slot].opacity = lit ? 0.9 : 0.35;
  };

  const shown = (state: GameState, entity: Entity | undefined) =>
    entity !== undefined && ecs.has(state, entity, 'render');

  const updatePlates = (state: GameState, plateList: Entity[], pressed: boolean[]) => {
    for (const [plate, entry] of plates)
      if (!plateList.includes(plate)) {
        root.remove(entry.group);
        plates.delete(plate);
      }
    plateList.forEach((plate, i) => {
      let entry = plates.get(plate);
      if (!entry) {
        const group = new THREE.Group();
        entry = { group, base: new THREE.Mesh(unit, baseMat), button: new THREE.Mesh(unit, plateOff) };
        group.add(entry.base, entry.button);
        root.add(group);
        plates.set(plate, entry);
      }
      entry.group.visible = shown(state, plate);
      if (!entry.group.visible) return;
      const body = ecs.body(state, plate);
      place(entry.base, { x: body.x - 4, y: body.y + 2, w: body.w + 8, h: 4 });
      const down = pressed[i];
      entry.button.material = down ? plateOn : plateOff;
      place(entry.button, { x: body.x, y: body.y + (down ? 3 : 0), w: body.w, h: down ? 3 : 4 });
    });
  };

  const updateGate = (state: GameState, time: number) => {
    const gate = ecs.maybe(state, 'gate');
    const gateBody = gate === undefined ? undefined : ecs.body(state, gate);
    const gateOn = shown(state, gate) && gateBody !== undefined;
    const open = ecs.session(state).open;
    gateTop.visible = gateBottom.visible = gateOn;
    field.visible = gateOn && !open;
    const scanBars: Box[] = [];
    if (gateBody && gateOn) {
      place(gateTop, { x: gateBody.x - 4, y: gateBody.y, w: gateBody.w + 8, h: 8 });
      place(gateBottom, { x: gateBody.x - 4, y: GROUND - 6, w: gateBody.w + 8, h: 6 });
    }
    if (gateBody && field.visible) {
      place(field, { x: gateBody.x + 3, y: gateBody.y + 8, w: gateBody.w - 6, h: gateBody.h - 14 });
      glow.opacity = 0.35 + Math.sin(time / 5) * 0.1;
      for (let y = gateBody.y + ((time * 2) % SCAN_STEP); y < GROUND - 8; y += SCAN_STEP)
        scanBars.push({ x: gateBody.x + 3, y, w: gateBody.w - 6, h: 2 });
    }
    scanBars.forEach((bar, i) => {
      let mesh = scanlines[i];
      if (!mesh) {
        mesh = rect(scanMat);
        scanlines.push(mesh);
      }
      place(mesh, bar);
    });
    for (let i = scanBars.length; i < scanlines.length; i++) scanlines[i].visible = false;
    return gateBody;
  };

  const updateWires = (state: GameState, plateList: Entity[], pressed: boolean[], gateBody: Box | undefined) => {
    const plate0 = plateList[0] === undefined ? undefined : ecs.body(state, plateList[0]);
    const plate1 = plateList[1] === undefined ? undefined : ecs.body(state, plateList[1]);
    const shelf = ecs.maybe(state, 'shelf');
    const shelfBody = shelf === undefined ? undefined : ecs.body(state, shelf);
    const gateX = gateBody && gateBody.x + gateBody.w / 2;
    const portal = { x: ecs.portalX(state) + 30, y: ecs.portalY(state) - 1 };
    const wirePoints: (Point[] | undefined)[] = [
      plate0 && gateX !== undefined
        ? [
            [plate0.x + plate0.w, plate0.y + plate0.h - 1],
            [plate0.x + plate0.w, GROUND - 1],
            [gateX, GROUND - 1],
          ]
        : undefined,
      plate1 && shelfBody && gateX !== undefined
        ? [
            [plate1.x + plate1.w, plate1.y + 6],
            [shelfBody.x + shelfBody.w - 4, plate1.y + 6],
            [shelfBody.x + shelfBody.w - 4, GROUND - 1],
            [gateX, GROUND - 1],
          ]
        : undefined,
      gateX === undefined
        ? undefined
        : [
            [gateX, GROUND - 1],
            [portal.x, GROUND - 1],
            [portal.x, portal.y],
          ],
    ];
    const lit = [pressed[0], pressed[1], ecs.pickup(state, ecs.keyEntity(state)).got];
    const off = ['#ff9d3d', '#ff9d3d', '#e0566b'];
    wirePoints.forEach((points, i) => drawWire(i, points, lit[i], off[i]));
  };

  const update = (state: GameState, time: number) => {
    const plateList = ecs.platesOf(state);
    const cubes = ecs.cratesOf(state);
    const pressed = plateList.map(plate =>
      cubes.some(cube => !ecs.crate(state, cube).held && overlaps(ecs.body(state, cube), ecs.body(state, plate)))
    );
    updatePlates(state, plateList, pressed);
    updateWires(state, plateList, pressed, updateGate(state, time));
  };

  return {
    update,
    dispose: () => {
      scene.remove(root);
      wires.forEach(wire => wire.mesh.geometry.dispose());
      unit.dispose();
      materials.forEach(material => material.dispose());
      plates.clear();
      wires.length = 0;
      scanlines.length = 0;
    },
  };
}
