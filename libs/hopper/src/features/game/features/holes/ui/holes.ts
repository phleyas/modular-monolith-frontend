import * as THREE from 'three';
import type { Layer } from '../../../../../shared/ui/layer';
import { HOLE_W } from '../../../../../shared/level/level';
import { holeColor } from '../../../../../shared/ui/colors';
import type { Entity } from '../../../data/world';
import * as ecs from '../../../data/world';

// an elliptical stroke of width t, optionally only the first `sweep` radians
const band = (rx: number, ry: number, t: number, sweep = Math.PI * 2) => {
  const shape = new THREE.Shape().absellipse(0, 0, rx, ry, 0, sweep, false);
  if (sweep < Math.PI * 2) shape.absellipse(0, 0, rx - t, ry - t, sweep, 0, true);
  else shape.holes.push(new THREE.Path().absellipse(0, 0, rx - t, ry - t, 0, sweep, true));
  return new THREE.ShapeGeometry(shape, 48);
};

const HALF = HOLE_W / 2;
// faces the camera (the camera looks along the ledge, so a disc lying flat would be edge-on), just in front of the rock
const Z = 3;

type Mouth = { group: THREE.Group; arcs: THREE.Mesh[]; color: string };

export function createHolesLayer(scene: THREE.Scene): Layer {
  const root = new THREE.Group();
  scene.add(root);
  const owned: { dispose: () => void }[] = [];
  const own = <T extends { dispose: () => void }>(item: T) => {
    owned.push(item);
    return item;
  };

  const dark = own(new THREE.MeshBasicMaterial({ color: '#07051a' }));
  const pit = own(new THREE.CircleGeometry(1, 48));
  const rimGeometry = own(band(HALF, 7, 2));
  const glowGeometry = own(band(HALF + 1, 8, 4));
  const arcGeometry = own(band(HOLE_W / 3, 4, 1.5, 2));
  const glowOf = (color: string) =>
    own(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
  const rimOf = (color: string) => own(new THREE.MeshBasicMaterial({ color }));
  const arcOf = (color: string) =>
    own(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
  const looks = new Map<string, { rim: THREE.Material; glow: THREE.Material; arc: THREE.Material }>();
  const lookOf = (color: string) => {
    const look = looks.get(color) ?? { rim: rimOf(color), glow: glowOf(color), arc: arcOf(color) };
    looks.set(color, look);
    return look;
  };

  const mouth = (color: string): Mouth => {
    const look = lookOf(color);
    const group = new THREE.Group();
    const body = new THREE.Mesh(pit, dark);
    body.scale.set(HALF, 7, 1);
    const arcs = [0, 1].map(() => new THREE.Mesh(arcGeometry, look.arc));
    group.add(body, new THREE.Mesh(glowGeometry, look.glow), new THREE.Mesh(rimGeometry, look.rim), ...arcs);
    root.add(group);
    return { group, arcs, color };
  };

  // each hole entity keeps a pair of mouths; the colour follows its position in the hole list, as the 2D draw does
  const holes = new Map<Entity, [Mouth, Mouth]>();
  return {
    update: (state, time) => {
      const live = new Set<Entity>();
      ecs.holeEntities(state).forEach((entity, i) => {
        if (!ecs.has(state, entity, 'render')) return;
        live.add(entity);
        const color = holeColor(i);
        const cached = holes.get(entity);
        const pair = cached && cached[0].color === color ? cached : ([mouth(color), mouth(color)] as [Mouth, Mouth]);
        if (cached && pair !== cached) cached.forEach(m => root.remove(m.group));
        holes.set(entity, pair);
        const { from, to } = ecs.hole(state, entity);
        [from, to].forEach((point, k) => {
          const { group, arcs } = pair[k];
          group.visible = true;
          group.position.set(point.x + HALF, -(point.y + 1), Z);
          arcs.forEach((arc, j) => (arc.rotation.z = time / 12 + j * Math.PI));
        });
      });
      for (const [entity, pair] of holes) {
        if (live.has(entity)) continue;
        pair.forEach(m => root.remove(m.group));
        holes.delete(entity);
      }
    },
    dispose: () => {
      scene.remove(root);
      owned.forEach(item => item.dispose());
    },
  };
}
