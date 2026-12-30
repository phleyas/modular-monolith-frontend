import * as THREE from 'three';
import type { Layer } from '../../../../../shared/ui/layer';
import * as ecs from '../../../data/world';

// an elliptical stroke of width t centred on rx, ry; a partial sweep gives an arc
const band = (rx: number, ry: number, t: number, sweep = Math.PI * 2) => {
  const outer = rx + t / 2;
  const inner = rx - t / 2;
  const shape = new THREE.Shape().absellipse(0, 0, outer, ry + t / 2, 0, sweep, false);
  if (sweep < Math.PI * 2) shape.absellipse(0, 0, inner, ry - t / 2, sweep, 0, true);
  else shape.holes.push(new THREE.Path().absellipse(0, 0, inner, ry - t / 2, 0, sweep, true));
  return new THREE.ShapeGeometry(shape, 48);
};

const RX = 22;
const RY = 40;
const TEAL = '#7de2d1';
const RED = '#e0566b';
const SPARKS = 6;
const RINGS = 3;

export function createPortalLayer(scene: THREE.Scene): Layer {
  const root = new THREE.Group();
  scene.add(root);
  const owned: { dispose: () => void }[] = [];
  const own = <T extends { dispose: () => void }>(item: T) => {
    owned.push(item);
    return item;
  };
  const material = (options: THREE.MeshBasicMaterialParameters = {}) =>
    own(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...options }));
  const mesh = (geometry: THREE.BufferGeometry, look: THREE.Material) => {
    const item = new THREE.Mesh(geometry, look);
    root.add(item);
    return item;
  };

  const disc = own(new THREE.CircleGeometry(1, 48));
  const ringGeometry = own(band(RX, RY, 5));
  const fillLook = material();
  const rimLook = material();
  const fill = mesh(disc, fillLook);
  fill.scale.set(RX, RY, 1);
  mesh(ringGeometry, rimLook);

  const innerLook = material();
  const outerLook = material({ opacity: 0.5 });
  const innerArc = mesh(own(band(12, 26, 2, Math.PI * 1.4)), innerLook);
  const outerArc = mesh(own(band(17, 34, 2, Math.PI)), outerLook);

  const sparkGeometry = own(new THREE.PlaneGeometry(2, 2));
  const sparkLooks = Array.from({ length: SPARKS }, () => material({ color: '#d8fff8' }));
  const sparks = sparkLooks.map(look => mesh(sparkGeometry, look));

  const lockLook = material();
  // the canvas lock sits 4px below the centre, its shackle 2px above
  const lockBody = mesh(own(new THREE.PlaneGeometry(16, 12)), lockLook);
  lockBody.position.y = -4;
  const lockArc = mesh(own(band(5, 5, 3, Math.PI)), lockLook);
  lockArc.position.y = 2;

  const ringLooks = Array.from({ length: RINGS }, () => material({ color: TEAL }));
  const ringGeometries = ringLooks.map(() => own(band(RX, RY, 2)));
  const rings = ringLooks.map((look, i) => mesh(ringGeometries[i], look));

  root.visible = false;

  return {
    update: (state, time, enter) => {
      const portal = ecs.portalOf(state);
      if (portal === undefined || !ecs.has(state, portal, 'render')) {
        root.visible = false;
        return;
      }
      root.visible = true;
      const key = ecs.maybe(state, 'key');
      const open = key !== undefined && ecs.pickup(state, key).got;
      const color = open ? TEAL : RED;
      // the canvas y points down, the scene's up
      root.position.set(ecs.portalX(state) + 30, -(ecs.portalY(state) - 40), 2);

      fillLook.color.set(color);
      fillLook.opacity = open ? 0.25 + Math.sin(time / 15) * 0.1 : 0.18;
      rimLook.color.set(color);

      innerArc.visible = outerArc.visible = open;
      sparks.forEach(spark => (spark.visible = open));
      lockBody.visible = lockArc.visible = !open;
      lockLook.color.set(RED);
      if (open) {
        innerLook.color.set(TEAL);
        outerLook.color.set(TEAL);
        // canvas angles run clockwise on a y-down screen, so the scene's arcs turn the other way
        innerArc.rotation.z = -time / 20;
        outerArc.rotation.z = time / 14;
        sparks.forEach((spark, i) => {
          const lifeLeft = 1 - ((time / 60 + i / SPARKS) % 1);
          const angle = i * 2.4 + time / 50;
          spark.position.set(Math.cos(angle) * 30 * lifeLeft, -Math.sin(angle) * 50 * lifeLeft, 0);
          sparkLooks[i].opacity = 1 - lifeLeft;
        });
      }

      const progress = (enter - 0.4) / 0.6;
      rings.forEach((ring, i) => {
        const wave = (progress * 1.6 - i * 0.3) % 1;
        const shown = enter > 0.4 && wave > 0 && progress * 1.6 >= i * 0.3;
        ring.visible = shown;
        if (!shown) return;
        ring.scale.set((RX + wave * 26) / RX, (RY + wave * 34) / RY, 1);
        ringLooks[i].opacity = (1 - wave) * 0.8;
      });
    },
    dispose: () => {
      scene.remove(root);
      owned.forEach(item => item.dispose());
    },
  };
}
