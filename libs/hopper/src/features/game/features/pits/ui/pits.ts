import * as THREE from 'three';
import type { Layer } from '../../../../../shared/ui/layer';
import { LEVEL_H } from '../../../../../shared/level/constants';
import type { Entity } from '../../../data/world';
import * as ecs from '../../../data/world';

// the water shows just under the floor line; a hero drowns once they sink further (DROWN_DEPTH)
const SURFACE = 8;
const FOAM = 5;

// as deep as the ground blocks (DEPTH.ground in world.ts), so the water fills the gap between them
const DEPTH = 120;

export function createPitsLayer(scene: THREE.Scene): Layer {
  const root = new THREE.Group();
  scene.add(root);
  const box = new THREE.BoxGeometry(1, 1, 1);
  // unlit, so it stays a bright blue against the dark cave and the shaded ground
  const water = new THREE.MeshBasicMaterial({ color: '#2c7fc0', transparent: true, opacity: 0.8, depthWrite: false });
  const foam = new THREE.MeshBasicMaterial({ color: '#8fc8e8' });
  const meshes = new Map<Entity, THREE.Mesh[]>();
  return {
    update: (state, time) => {
      const live = new Set<Entity>();
      for (const entity of ecs.pitsOf(state)) {
        if (ecs.pit(state, entity).kind !== 'water' || !ecs.has(state, entity, 'render')) continue;
        live.add(entity);
        let parts = meshes.get(entity);
        if (!parts) {
          parts = [new THREE.Mesh(box, water), new THREE.Mesh(box, foam)];
          meshes.set(entity, parts);
          root.add(...parts);
        }
        const [pool, crest] = parts;
        const { x, y, w } = ecs.body(state, entity);
        const surface = y + SURFACE + Math.sin(time / 40 + x) * 1.5;
        const h = LEVEL_H - surface;
        pool.position.set(x + w / 2, -(surface + h / 2), -DEPTH / 2);
        pool.scale.set(w, h, DEPTH);
        // a bright line along the top that bobs, so the pit reads as water at a glance
        crest.position.set(x + w / 2, -(surface + FOAM / 2 - 1), 1);
        crest.scale.set(w, FOAM, DEPTH / 2);
      }
      for (const [entity, parts] of meshes) {
        if (live.has(entity)) continue;
        root.remove(...parts);
        meshes.delete(entity);
      }
    },
    dispose: () => {
      scene.remove(root);
      box.dispose();
      water.dispose();
      foam.dispose();
    },
  };
}
