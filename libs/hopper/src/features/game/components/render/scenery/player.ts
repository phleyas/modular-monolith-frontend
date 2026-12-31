import * as THREE from 'three';
import type { Layer } from '../../../../../shared/ui/layer';
import { floorBelow } from '../../../../../shared/level/rules';
import { FALL_FRAMES } from '../../../features/player/data/fall';
import { createRig } from '../../../features/player/ui/rig';
import type { GameState, Hero } from '../../../data/world';
import * as ecs from '../../../data/world';
import { ghostOf, portalCenterOf, viewOf } from '../view';

const OTHER_ALPHA = 0.55;
const HURT_PULSE = (2 * Math.PI) / 30;
const SHADOW_FLOOR = 1;
const hurtAlpha = (hero: Hero) => (hero.health.hurt > 0 ? 0.65 + 0.35 * Math.cos(hero.health.hurt * HURT_PULSE) : 1);
const box = new THREE.BoxGeometry(1, 1, 1);

export type PlayerLayer = Layer & { setOther: (other?: { player: Hero; cooldown: number }) => void };

export function createPlayerLayer(scene: THREE.Scene): PlayerLayer {
  const root = new THREE.Group();
  scene.add(root);
  const mine = createRig();
  const ghost = createRig();
  const other = createRig();
  for (const rig of [mine, ghost, other]) root.add(rig.root);
  const shadowGeometry = new THREE.CircleGeometry(1, 24);
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, depthWrite: false });
  const shadows = [0, 1, 2].map(() => {
    const mesh = new THREE.Mesh(shadowGeometry, shadowMaterial.clone());
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  });
  const flashMaterial = new THREE.MeshBasicMaterial({
    color: '#d8fff8',
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const flash = new THREE.Mesh(box, flashMaterial);
  flash.visible = false;
  root.add(flash);
  const plane = new THREE.Plane();
  for (const material of ghost.materials) material.clippingPlanes = [plane];
  (shadows[1].material as THREE.Material).clippingPlanes = [plane];
  let guest: { player: Hero; cooldown: number } | undefined;

  const shadow = (index: number, state: GameState, hero: Hero) => {
    const sim = ecs.simOf(state);
    const surfaces = [...ecs.ledges(sim), ...ecs.freeCubes(sim).map(cube => ecs.body(state, cube))];
    const floor = floorBelow(hero.body, surfaces);
    const mesh = shadows[index];
    mesh.visible = floor !== undefined;
    if (floor === undefined) return;
    const size = Math.max(0.4, 1 - (floor - hero.body.y - hero.body.h) / 200);
    mesh.position.set(hero.body.x + hero.body.w / 2, -floor, SHADOW_FLOOR);
    mesh.scale.set(9 * size, 2 * size, 1);
    (mesh.material as THREE.MeshBasicMaterial).opacity = 0.3 * size;
  };

  return {
    setOther: next => {
      guest = next;
    },
    update: (state, time, enter) => {
      const hero = ecs.heroOf(state, ecs.playerOf(state));
      const view = viewOf(state);
      const shown = ecs.has(state, ecs.playerOf(state), 'render');
      const entering = shown && enter > 0;
      const dead = ecs.session(state).status === 'dead' && hero.health.hearts <= 0;
      mine.root.visible = shown && !entering;
      shadows[0].visible = false;
      if (mine.root.visible) {
        mine.update(hero, time, ecs.session(state).cooldown, dead ? Math.min(view.fall, FALL_FRAMES) : -1);
        mine.setOpacity(hurtAlpha(hero));
        shadow(0, state, hero);
      }

      ghost.root.visible = entering;
      shadows[1].visible = false;
      flash.visible = false;
      if (entering) {
        const walker = ghostOf(state);
        const dir = walker.facing.value;
        const centre = portalCenterOf(state);
        ghost.update(walker, time, 0, -1);
        plane.set(new THREE.Vector3(-dir, 0, 0), dir * centre);
        shadow(1, state, walker);
        const inside = Math.min(
          1,
          Math.max(0, ((walker.body.x + walker.body.w / 2 - centre) * dir + walker.body.w / 2) / walker.body.w)
        );
        if (inside > 0 && inside < 1) {
          flash.visible = true;
          flash.position.set(centre, -(walker.body.y + walker.body.h / 2) + 2, 3);
          flash.scale.set(3, walker.body.h + 4, 3);
          flashMaterial.opacity = 0.8 * Math.sin(inside * Math.PI) + 0.2;
        }
      }

      other.root.visible = !!guest;
      shadows[2].visible = false;
      if (guest) {
        other.update(guest.player, time, guest.cooldown, -1);
        other.setOpacity(OTHER_ALPHA * hurtAlpha(guest.player));
        shadow(2, state, guest.player);
      }
    },
    dispose: () => {
      scene.remove(root);
      for (const rig of [mine, ghost, other]) rig.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
      shadows.forEach(mesh => (mesh.material as THREE.Material).dispose());
      flashMaterial.dispose();
    },
  };
}
