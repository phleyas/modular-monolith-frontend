import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GROUND, topOf } from '../../../../../shared/level/constants';
import type { Box, PlatformKind } from '../../../../../shared/level/types';
import { H, W } from '../../../../../shared/ui/constants';
import { STYLE } from '../../../../../shared/ui/colors';
import { drawBackground, ofKind } from './background';
import { paintCube, paintTile, TILE } from './tiles';
import { createSlimesLayer } from '../../../features/enemies/ui/slimes';
import { createPortalLayer } from '../../../features/goal/ui/portal';
import { createHolesLayer } from '../../../features/holes/ui/holes';
import { createPitsLayer } from '../../../features/pits/ui/pits';
import { createPlayerLayer } from './player';
import { createPuzzleLayer } from '../../../features/puzzle/ui/puzzle';
import { createParticlesLayer } from './particles';
import type { Entity, GameState, Hero } from '../../../data/world';
import * as ecs from '../../../data/world';

// the play plane is z = 0 and the camera sits where that plane fills exactly W×H, so the 2D layer drawn on top
// (player, slimes, portal, wires) lines up with the world; a narrow lens keeps the sides of blocks slim.
// three's y points up, the game's down
const FOV = 16;
const DISTANCE = H / 2 / Math.tan((FOV * Math.PI) / 360);
const DEPTH: Partial<Record<PlatformKind, number>> = { rock: 120, ground: 120, slab: 64, pillar: 40 };
const WALL_Z = -(DEPTH.rock ?? 0);
const CAP = 4;
const BEVEL = 6;
const BACKDROP_SCALE = 1;
// the flat toon look holds up when upscaled, and fill rate is what slows weaker GPUs on big screens
const MAX_RENDER_W = 1600;
const SHADOW_SPAN = { w: 1100, h: 800 };
const SUN = new THREE.Vector3(-260, 520, 900);
// teal haze in the hollows
const CAVE_HAZE = new THREE.Color('#2f5058');
const SKY_HAZE = new THREE.Color('#9fc4d6');

export type World = {
  render: (
    state: GameState,
    cam: number,
    camY: number,
    time: number,
    enter: number,
    other?: { player: Hero; cooldown: number }
  ) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
};

const texture = (canvas: HTMLCanvasElement) => {
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
};

// a box with its texture laid in world space, so neighbouring blocks continue each other's grain
function worldBox({ x, y, w, h }: Box, depth: number) {
  const geometry = new RoundedBoxGeometry(w, h, depth, 3, Math.min(BEVEL, w / 2, h / 2, depth / 2));
  const position = geometry.attributes['position'];
  const normal = geometry.attributes['normal'];
  const uv = geometry.attributes['uv'];
  const centre = { x: x + w / 2, y: y + h / 2 };
  for (let i = 0; i < uv.count; i++) {
    const wx = (centre.x + position.getX(i)) / TILE;
    const wy = (centre.y - position.getY(i)) / TILE;
    const wz = position.getZ(i) / TILE;
    if (Math.abs(normal.getZ(i)) > 0.5) uv.setXY(i, wx, -wy);
    else if (Math.abs(normal.getX(i)) > 0.5) uv.setXY(i, wz, -wy);
    else uv.setXY(i, wx, wz);
  }
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

export function createWorld(canvas: HTMLCanvasElement): World | undefined {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch {
    return undefined;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  // the walk-in ghost is cut off at the portal by a clipping plane
  renderer.localClippingEnabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, W / H, 100, DISTANCE + 2000);
  const fog = new THREE.Fog(SKY_HAZE, DISTANCE - 40, DISTANCE + 700);
  scene.fog = fog;
  const composer = new EffectComposer(renderer);
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.6, 0.3, 0.85);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // cel shading in two hard bands, the flat painted light of the Zelda games
  const bands = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 255, 255, 255, 255]), 2, 1);
  bands.minFilter = bands.magFilter = THREE.NearestFilter;
  bands.needsUpdate = true;

  const backdropCanvas = document.createElement('canvas');
  backdropCanvas.width = W * BACKDROP_SCALE;
  backdropCanvas.height = H * BACKDROP_SCALE;
  const backdropCtx = backdropCanvas.getContext('2d');
  backdropCtx?.scale(BACKDROP_SCALE, BACKDROP_SCALE);
  const backdrop = new THREE.CanvasTexture(backdropCanvas);
  backdrop.colorSpace = THREE.SRGBColorSpace;
  scene.background = backdrop;

  const overlayGeometry = new THREE.PlaneGeometry(2, 2);
  const overlayScene = new THREE.Scene();
  // the screen vignette and the hurt flash, drawn over the finished frame
  const vignetteMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    uniforms: {
      size: { value: new THREE.Vector2(W, H) },
      inner: { value: H / 3 },
      outer: { value: W / 1.5 },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform vec2 size;
      uniform float inner;
      uniform float outer;
      varying vec2 vUv;
      void main() {
        float d = distance(vUv * size, size * 0.5);
        float t = clamp((d - inner) / (outer - inner), 0.0, 1.0);
        gl_FragColor = vec4(0.0, 0.0, 0.0, 0.35 * t);
      }`,
  });
  const flashMaterial = new THREE.MeshBasicMaterial({
    color: '#ff2846',
    transparent: true,
    depthTest: false,
    toneMapped: false,
  });
  const vignette = new THREE.Mesh(overlayGeometry, vignetteMaterial);
  const flash = new THREE.Mesh(overlayGeometry, flashMaterial);
  vignette.renderOrder = 1;
  flash.renderOrder = 2;
  overlayScene.add(vignette, flash);
  const overlayCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);

  const layers = [
    createHolesLayer(scene),
    createPitsLayer(scene),
    createPuzzleLayer(scene),
    createSlimesLayer(scene),
    createParticlesLayer(scene, renderer),
  ];
  const player = createPlayerLayer(scene);
  const portal = createPortalLayer(scene);

  const sky = new THREE.HemisphereLight('#fff0d0', '#4a5560', 1.3);
  scene.add(sky);
  const moon = new THREE.DirectionalLight('#ffe2b0', 2);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.bias = -0.0006;
  Object.assign(moon.shadow.camera, {
    left: -SHADOW_SPAN.w / 2,
    right: SHADOW_SPAN.w / 2,
    top: SHADOW_SPAN.h / 2,
    bottom: -SHADOW_SPAN.h / 2,
    near: 10,
    far: 3000,
  });
  scene.add(moon, moon.target);
  const lantern = new THREE.PointLight('#ffd6a0', 0, 420, 1.4);
  scene.add(lantern);

  const tiles = new Map<PlatformKind, THREE.Texture>();
  const tileOf = (kind: PlatformKind) => {
    const map = tiles.get(kind) ?? texture(paintTile(kind));
    tiles.set(kind, map);
    return map;
  };
  const toon = (parameters: THREE.MeshToonMaterialParameters) =>
    new THREE.MeshToonMaterial({ gradientMap: bands, ...parameters });
  // ink outline: the back faces pushed out along their normals, drawn flat dark behind the mesh
  const ink = (thickness: number) => {
    const material = new THREE.MeshBasicMaterial({ color: '#1a1410', side: THREE.BackSide });
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\ntransformed += normalize(normal) * ${thickness.toFixed(3)};`
      );
    };
    // three caches programs by onBeforeCompile's source, which is the same for every thickness
    material.customProgramCacheKey = () => `ink${thickness}`;
    return material;
  };
  const inks = { block: ink(1.6), cube: ink(0.06) };
  const outlined = <M extends THREE.Mesh>(mesh: M, look: THREE.Material) => {
    mesh.add(new THREE.Mesh(mesh.geometry, look));
    return mesh;
  };
  const looks = new Map<PlatformKind, { body: THREE.Material; cap: THREE.Material }>();
  const lookOf = (kind: PlatformKind) => {
    const map = tileOf(kind);
    const ice = kind === 'ice';
    const look = looks.get(kind) ?? {
      body: toon({
        map,
        bumpMap: map,
        bumpScale: 1.5,
        transparent: ice,
        opacity: ice ? 0.85 : 1,
      }),
      cap: toon({ color: kind === 'moss' ? '#8fd36a' : STYLE[kind].edge }),
    };
    looks.set(kind, look);
    return look;
  };
  const wallLook = toon({
    map: tileOf('rock'),
    bumpMap: tileOf('rock'),
    bumpScale: 3,
    color: '#97a09d',
    emissive: '#1d3d40',
  });
  // a brilliant cut: pointed pavilion, girdle, crown and flat table; few segments so each facet catches light
  const gemShape = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, -1),
      new THREE.Vector2(1, 0.05),
      new THREE.Vector2(1, 0.15),
      new THREE.Vector2(0.55, 0.5),
      new THREE.Vector2(0, 0.5),
    ],
    8
  );
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sparkle = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const gemLook = (color: string, glow: string) =>
    new THREE.MeshPhysicalMaterial({
      color,
      emissive: glow,
      emissiveIntensity: 0.12,
      metalness: 0.3,
      roughness: 0.3,
      clearcoat: 0.3,
      envMap: sparkle,
      envMapIntensity: 0.5,
      flatShading: true,
    });
  const teal = gemLook('#22c4a4', '#0f6b5c');
  const gold = gemLook('#f0b428', '#8a5a0c');
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = haloCanvas.height = 64;
  const haloCtx = haloCanvas.getContext('2d');
  if (haloCtx) {
    const fade = haloCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, 'rgba(255,255,255,0.9)');
    fade.addColorStop(0.25, 'rgba(255,255,255,0.3)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    haloCtx.fillStyle = fade;
    haloCtx.fillRect(0, 0, 64, 64);
  }
  const haloMap = new THREE.CanvasTexture(haloCanvas);
  const haloLook = (color: string) =>
    new THREE.SpriteMaterial({
      map: haloMap,
      color,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.3,
    });
  const halos = { teal: haloLook('#5fffd8'), gold: haloLook('#ffc640') };
  const makeGem = (key: boolean) => {
    const gem = new THREE.Mesh(gemShape, key ? gold : teal);
    const halo = new THREE.Sprite(key ? halos.gold : halos.teal);
    halo.scale.setScalar(2.6);
    gem.add(halo);
    return gem;
  };
  const cubeShape = new RoundedBoxGeometry(1, 1, 1, 3, 0.12);
  const cubeLooks = ['#ff9d3d', '#7dffc8'].map(color => {
    const face = texture(paintCube(color));
    return toon({ map: face, emissive: '#ffffff', emissiveMap: face, emissiveIntensity: 0.25 });
  });

  let wall: THREE.Mesh | undefined;
  let wallFor: string | undefined;
  let rocks: Entity[] = [];
  const platforms = new Map<Entity, THREE.Group>();
  const gems = new Map<Entity, THREE.Mesh>();
  const cubes = new Map<Entity, THREE.Mesh>();

  // random levels are a cave: dark rock closes it in behind, so the hollows don't open onto the sky
  const buildWall = (state: GameState) => {
    if (wall) {
      scene.remove(wall);
      wall.geometry.dispose();
    }
    const platforms = ecs.platformsOf(state).filter(platform => ecs.has(state, platform, 'render'));
    wallFor = platforms.join(',');
    const rock = platforms.filter(platform => ecs.surface(state, platform).kind === 'rock');
    rocks = rock;
    wall = undefined;
    if (!rock.length) return;
    const left = Math.min(...rock.map(platform => ecs.body(state, platform).x));
    const top = Math.min(...rock.map(platform => ecs.body(state, platform).y));
    const right = Math.max(...rock.map(platform => ecs.body(state, platform).x + ecs.body(state, platform).w));
    const box = { x: left - W, y: top - H, w: right - left + 2 * W, h: GROUND - top + 2 * H };
    wall = new THREE.Mesh(worldBox(box, 4), wallLook);
    wall.position.set(box.x + box.w / 2, -(box.y + box.h / 2), WALL_Z);
    wall.receiveShadow = true;
    scene.add(wall);
  };

  // rock cells reach under their rock neighbours, so only the cave's open edges show a rounded bevel
  const joined = (state: GameState, cell: Entity) => {
    const cellBody = ecs.body(state, cell);
    const touches = (dx: number, dy: number) =>
      rocks.some(other => {
        const otherBody = ecs.body(state, other);
        return (
          other !== cell &&
          otherBody.x < cellBody.x + cellBody.w + dx &&
          otherBody.x + otherBody.w > cellBody.x + dx &&
          otherBody.y < cellBody.y + cellBody.h + dy &&
          otherBody.y + otherBody.h > cellBody.y + dy
        );
      });
    const [left, right, up, down] = [touches(-1, 0), touches(1, 0), touches(0, -1), touches(0, 1)].map(Number);
    return {
      x: cellBody.x - left * BEVEL,
      y: cellBody.y - up * BEVEL,
      w: cellBody.w + (left + right) * BEVEL,
      h: cellBody.h + (up + down) * BEVEL,
    };
  };
  const makePlatform = (state: GameState, platform: Entity) => {
    const group = new THREE.Group();
    const kind = ecs.surface(state, platform).kind;
    const bodyBox = ecs.body(state, platform);
    const depth = DEPTH[kind] ?? 56;
    const look = lookOf(kind);
    const body = new THREE.Mesh(worldBox(kind === 'rock' ? joined(state, platform) : bodyBox, depth), look.body);
    body.castShadow = body.receiveShadow = true;
    group.add(outlined(body, inks.block));
    if (kind !== 'rock') {
      const capH = Math.min(CAP, bodyBox.h);
      const cap = new THREE.Mesh(worldBox({ ...bodyBox, w: bodyBox.w + 2, h: capH }, depth + 2), look.cap);
      cap.position.set(0, (bodyBox.h - capH) / 2 + 0.5, 1);
      cap.receiveShadow = true;
      group.add(cap);
    }
    return group;
  };
  const updatePlatform = (state: GameState, group: THREE.Group, platform: Entity) => {
    const bodyBox = ecs.body(state, platform);
    group.position.set(bodyBox.x + bodyBox.w / 2, -(bodyBox.y + bodyBox.h / 2), 0);
  };

  const centre = new THREE.Vector3();
  const render = (
    state: GameState,
    cam: number,
    camY: number,
    time: number,
    enter: number,
    other?: { player: Hero; cooldown: number }
  ) => {
    if (
      wallFor !==
      ecs
        .platformsOf(state)
        .filter(platform => ecs.has(state, platform, 'render'))
        .join(',')
    )
      buildWall(state);
    if (!wall && backdropCtx) {
      drawBackground(backdropCtx, state, cam, camY, time, topOf(ecs.session(state)));
      backdrop.needsUpdate = true;
    }
    scene.background = wall ? CAVE_HAZE : backdrop;
    fog.color.copy(wall ? CAVE_HAZE : SKY_HAZE);
    // underground the daylight fades and the player's light carries the scene
    sky.intensity = wall ? 1.8 : 1.4;
    moon.intensity = wall ? 1.8 : 2;
    lantern.intensity = wall ? 1200 : 150;
    centre.set(cam + W / 2, -(camY + H / 2), 0);
    camera.position.set(centre.x, centre.y, DISTANCE);
    moon.target.position.copy(centre);
    moon.position.copy(centre).add(SUN);
    const playerBody = ecs.body(state, ecs.playerOf(state));
    lantern.position.set(playerBody.x + playerBody.w / 2, -(playerBody.y + playerBody.h / 2), 160);

    sync(
      platforms,
      [...ecs.platformsOf(state), ecs.shelfOf(state)].filter(platform => ecs.has(state, platform, 'render')),
      platform => makePlatform(state, platform),
      (group, platform) => updatePlatform(state, group, platform)
    );
    sync(
      gems,
      [...ecs.gemsOf(state), ecs.keyEntity(state)].filter(coin => ecs.has(state, coin, 'render')),
      coin => makeGem(coin === ecs.keyEntity(state)),
      (mesh, coin) => {
        const body = ecs.body(state, coin);
        mesh.visible = !ecs.pickup(state, coin).got;
        const key = coin === ecs.keyEntity(state);
        const size = key ? 12 + Math.sin(time / 8) : 8;
        const bob = key ? Math.sin(time / 15) * 3 : Math.sin(time / 14 + body.x) * 2;
        mesh.position.set(body.x + body.w / 2, -(body.y + body.h / 2 + bob), 0);
        mesh.scale.set(size * 0.85, size, size * 0.85);
        (mesh.children[0] as THREE.Sprite).material.opacity = 0.12 + 0.05 * Math.sin(time / 10 + body.x);
        mesh.rotation.y = time / (key ? 24 : 18) + body.x * 0.05;
      }
    );
    sync(
      cubes,
      ecs.cratesOf(state).filter(cube => ecs.has(state, cube, 'render')),
      () => {
        const mesh = outlined(new THREE.Mesh(cubeShape, cubeLooks[0]), inks.cube);
        mesh.castShadow = mesh.receiveShadow = true;
        return mesh;
      },
      (mesh, cube) => {
        const body = ecs.body(state, cube);
        mesh.material = cubeLooks[Number(ecs.session(state).open)];
        const lift = Number(ecs.crate(state, cube).held) * Math.sin(time / 8) * 1.5;
        // fully behind the player's depth (~±10), so a cube beside or under the player never swallows half of them
        mesh.position.set(body.x + body.w / 2, -(body.y + body.h / 2 + lift), -body.w / 2 - 12);
        mesh.scale.set(body.w, body.h, body.w);
      }
    );
    for (const layer of layers) layer.update(state, time, enter);
    player.setOther(other);
    player.update(state, time, enter);
    portal.update(state, time, enter);
    composer.render();
    const hurt = ecs.heroOf(state, ecs.playerOf(state)).health.hurt;
    vignette.visible = ofKind(state, 'vignette').length > 0;
    flash.visible = hurt > 75;
    flashMaterial.opacity = ((hurt - 75) / 15) * 0.3;
    renderer.autoClear = false;
    renderer.render(overlayScene, overlayCamera);
    renderer.autoClear = true;
  };

  // keeps one mesh per item of the current state, dropping those of items that are gone (a restarted level)
  function sync<T extends Entity, M extends THREE.Object3D>(
    meshes: Map<T, M>,
    items: T[],
    make: (item: T) => M,
    update: (mesh: M, item: T) => void
  ) {
    const live = new Set(items);
    for (const [item, mesh] of meshes)
      if (!live.has(item)) {
        scene.remove(mesh);
        mesh.traverse(part => (part as THREE.Mesh).geometry?.dispose());
        meshes.delete(item);
      }
    for (const item of items) {
      let mesh = meshes.get(item);
      if (!mesh) {
        mesh = make(item);
        meshes.set(item, mesh);
        scene.add(mesh);
      }
      update(mesh, item);
    }
  }

  return {
    render,
    resize: (width, height) => {
      const scale = Math.min(1, MAX_RENDER_W / width);
      const [pixelsW, pixelsH] = [Math.round(width * scale), Math.round(height * scale)];
      renderer.setSize(pixelsW, pixelsH, false);
      composer.setSize(pixelsW, pixelsH);
    },
    dispose: () => {
      for (const layer of [...layers, player, portal]) layer.dispose();
      scene.traverse(part => (part as THREE.Mesh).geometry?.dispose());
      for (const { body, cap } of looks.values()) [body, cap].forEach(material => material.dispose());
      [wallLook, teal, gold, ...cubeLooks].forEach(material => material.dispose());
      [halos.teal, halos.gold, ...Object.values(inks)].forEach(material => material.dispose());
      [...tiles.values(), backdrop, bands, sparkle, haloMap, ...cubeLooks.map(look => look.map)].forEach(map =>
        map?.dispose()
      );
      overlayGeometry.dispose();
      vignetteMaterial.dispose();
      flashMaterial.dispose();
      pmrem.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}
