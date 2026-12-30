import * as THREE from 'three';
import type { Layer } from '../../../../../shared/ui/layer';
import type { Entity, GameState } from '../../../data/world';
import * as ecs from '../../../data/world';
import { lerp } from '../../../../../shared/level/rules';

type Slime = {
  group: THREE.Group;
  shadow: THREE.Mesh;
  dome: THREE.Mesh;
  spikes: THREE.Mesh[];
  eyes: THREE.Mesh[];
  pupils: THREE.Mesh[];
  brows: THREE.Mesh[];
  mouth: THREE.Mesh;
  alert: THREE.Sprite;
  stars: THREE.Sprite[];
};

// y points down in the 2D game, up in three
const place = (object: THREE.Object3D, x: number, y: number, z: number) => object.position.set(x, -y, z);

// a brow stroke from one 2D point to another, as a thin box lying in the play plane
const segment = (mesh: THREE.Mesh, x1: number, y1: number, x2: number, y2: number, z: number) => {
  mesh.position.set((x1 + x2) / 2, -(y1 + y2) / 2, z);
  mesh.rotation.z = Math.atan2(y1 - y2, x2 - x1);
  mesh.scale.set(Math.hypot(x2 - x1, y2 - y1), 2, 1);
};

const textTexture = (text: string, font: string) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffd166';
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 16, 16);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
};

export function createSlimesLayer(scene: THREE.Scene): Layer {
  const squishes = new Map<Entity, number>();
  const slimes = new Map<Entity, Slime>();

  // cel shading in two hard bands, as in world.ts
  const bands = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 255, 255, 255, 255]), 2, 1);
  bands.minFilter = bands.magFilter = THREE.NearestFilter;
  bands.needsUpdate = true;

  const disc = new THREE.CircleGeometry(1, 24);
  const dome = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const spike = new THREE.ConeGeometry(3, 1, 4).translate(0, 0.5, 0);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const teethShape = new THREE.Shape();
  teethShape.moveTo(-4, 0);
  teethShape.lineTo(-2, -4);
  teethShape.lineTo(0, 0);
  teethShape.lineTo(2, -4);
  teethShape.lineTo(4, 0);
  teethShape.closePath();
  const teeth = new THREE.ShapeGeometry(teethShape);

  const toon = (color: string) => new THREE.MeshToonMaterial({ color, gradientMap: bands });
  const purple = toon('#9b5de5');
  const pink = toon('#f15bb5');
  const red = toon('#ff3b5c');
  // just under the bloom pass's 0.85 threshold, so eyes and teeth stay white without glowing
  const white = new THREE.MeshBasicMaterial({ color: '#d6d6d6' });
  const ink = new THREE.MeshBasicMaterial({ color: '#10142c' });
  const shadowLook = new THREE.MeshBasicMaterial({
    color: '#000',
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const outlineLook = new THREE.MeshBasicMaterial({ color: '#1a1410', side: THREE.BackSide });
  const exclaimTexture = textTexture('!', 'bold 16px monospace');
  const starTexture = textTexture('*', 'bold 12px monospace');
  const exclaimLook = new THREE.SpriteMaterial({ map: exclaimTexture, transparent: true, depthWrite: false });
  const starLook = new THREE.SpriteMaterial({ map: starTexture, transparent: true, depthWrite: false });

  // same squish curve as the 2D drawSlimes
  const squishOf = (state: GameState, enemy: Entity, time: number) => {
    const brain = ecs.brain(state, enemy);
    const body = ecs.body(state, enemy);
    const fixed = { windup: -7, lunge: 5, recover: -3 }[brain.mode as 'windup' | 'lunge' | 'recover'];
    const target = fixed ?? Math.sin(time / 8 + body.x) * 2;
    const squish = lerp(squishes.get(enemy) ?? target, target, 0.25);
    squishes.set(enemy, squish);
    return squish;
  };

  const make = (): Slime => {
    const group = new THREE.Group();
    const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
      const object = new THREE.Mesh(geometry, material);
      group.add(object);
      return object;
    };
    const sprite = (material: THREE.SpriteMaterial) => {
      const object = new THREE.Sprite(material);
      object.scale.setScalar(32);
      group.add(object);
      return object;
    };
    const shadow = mesh(disc, shadowLook);
    const body = mesh(dome, purple);
    const outline = new THREE.Mesh(dome, outlineLook);
    outline.scale.setScalar(1.08);
    body.add(outline);
    return {
      group,
      shadow,
      dome: body,
      spikes: [mesh(spike, pink), mesh(spike, pink), mesh(spike, pink)],
      eyes: [mesh(disc, white), mesh(disc, white)],
      pupils: [mesh(disc, ink), mesh(disc, ink)],
      brows: [mesh(box, ink), mesh(box, ink)],
      mouth: mesh(teeth, white),
      alert: sprite(exclaimLook),
      stars: [sprite(starLook), sprite(starLook)],
    };
  };

  const sync = (slime: Slime, state: GameState, enemy: Entity, time: number) => {
    const squish = squishOf(state, enemy, time);
    const brain = ecs.brain(state, enemy);
    const body = ecs.body(state, enemy);
    const dir = brain.dir;
    const centerX = body.x + body.w / 2 + (brain.mode === 'windup' ? Math.sin(time * 2.3) * 1.2 : 0);
    const base = body.y + body.h;
    const top = base - 22 - squish;
    const halfWidth = 14 - squish * 0.6;
    // stands on the platform top like the cubes do, behind the front face at z = 0
    const z = -body.w / 2;
    const front = z + halfWidth + 1;
    const eyeX = centerX + dir * 2;
    const angry = brain.mode === 'windup' || brain.mode === 'lunge';

    place(slime.shadow, centerX, base - 0.5, z);
    slime.shadow.scale.set(halfWidth, 3, 1);
    place(slime.dome, centerX, base, z);
    slime.dome.scale.set(halfWidth, 22 + squish, halfWidth);
    slime.spikes.forEach((spike, i) => {
      place(spike, centerX + (i - 1) * 8, top + 3, z);
      spike.scale.set(1, 9 + squish, 1);
      spike.material = angry ? red : pink;
    });
    [-1, 1].forEach((side, i) => {
      place(slime.eyes[i], eyeX + side * 5, top + 12, front);
      slime.eyes[i].scale.setScalar(4);
      place(slime.pupils[i], eyeX + side * 5 + dir * 1.5, top + 12, front + 0.5);
      slime.pupils[i].scale.setScalar(2);
      segment(slime.brows[i], eyeX + side * 9, top + 6, eyeX + side * 2, top + 9, front + 0.5);
    });
    place(slime.mouth, eyeX, top + 17, front);

    slime.alert.visible = brain.mode === 'chase' && brain.alert > 80;
    place(slime.alert, centerX + 2, top - 18, front);
    const recover = brain.mode === 'recover';
    slime.stars.forEach(star => (star.visible = recover));
    const wobble = Math.sin(time / 4) * 8;
    place(slime.stars[0], centerX - 8 + wobble, top - 10, front);
    place(slime.stars[1], centerX + 8 - wobble, top - 12, front);
  };

  return {
    update: (state, time) => {
      const enemies = ecs
        .enemiesOf(state)
        .filter(enemy => ecs.has(state, enemy, 'render') && !ecs.has(state, enemy, 'dead'));
      const live = new Set(enemies);
      for (const [enemy, slime] of slimes)
        if (!live.has(enemy)) {
          scene.remove(slime.group);
          slimes.delete(enemy);
          squishes.delete(enemy);
        }
      for (const enemy of enemies) {
        let slime = slimes.get(enemy);
        if (!slime) {
          slime = make();
          slimes.set(enemy, slime);
          scene.add(slime.group);
        }
        sync(slime, state, enemy, time);
      }
    },
    dispose: () => {
      for (const slime of slimes.values()) scene.remove(slime.group);
      slimes.clear();
      squishes.clear();
      [disc, dome, spike, box, teeth].forEach(geometry => geometry.dispose());
      [purple, pink, red, white, ink, outlineLook, shadowLook, exclaimLook, starLook].forEach(material =>
        material.dispose()
      );
      [bands, exclaimTexture, starTexture].forEach(map => map.dispose());
    },
  };
}
