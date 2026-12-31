import * as THREE from 'three';
import { createPlayerLayer } from './player';
import { seedState } from '../../../../../test-helpers';
import * as ecs from '../../../data/world';

it('poses a player running off a ledge into a pit, finite in every limb as it falls ever faster', () => {
  const scene = new THREE.Scene();
  const layer = createPlayerLayer(scene);
  const state = seedState({
    player: { x: 1390, y: 1020, w: 24, h: 30, vx: 3.5, facing: 1, ground: true, walk: 0.6, run: 1, hearts: 2 },
    platforms: [],
  });
  const player = ecs.playerOf(state);
  for (let time = 0; time < 90; time++) {
    if (time > 40) {
      ecs.grounded(state, player).on = false;
      ecs.velocity(state, player).vy += 0.5;
      ecs.body(state, player).y += ecs.velocity(state, player).vy + 0.5;
    }
    ecs.body(state, player).x += ecs.velocity(state, player).vx;
    expect(() => layer.update(state, time, 0)).not.toThrow();
  }
  scene.updateMatrixWorld(true);
  scene.traverse(part => {
    if (part instanceof THREE.Mesh) expect(part.matrixWorld.elements.every(Number.isFinite)).toBe(true);
  });
  layer.dispose();
});
