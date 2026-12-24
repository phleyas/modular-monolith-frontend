import { useAtomValue } from '@effect/atom-react';
import { Card, LoadingSpinner } from '@frontend/shared';
import * as AsyncResult from 'effect/reactivity/AsyncResult';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { feature, mesh } from 'topojson-client';
import type { Geometry } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countries from 'world-atlas/countries-110m.json';
import land from 'world-atlas/land-110m.json';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mapAtom } from '../state/air-quality-atoms';
import { subIndex } from './aqi-card';

const RADIUS = 1;
const SEA = '#0b2a4f';
const LAND = '#2f5d4a';

// Unwrap so a ring crossing the antimeridian stays continuous instead of streaking across the map.
const unwrapRing = (ring: number[][]) => {
  const unwrapped: number[][] = [];
  let shift = 0;
  ring.forEach(([lon, lat], i) => {
    if (i && Math.abs(lon - ring[i - 1][0]) > 180) shift += lon < ring[i - 1][0] ? 360 : -360;
    unwrapped.push([lon + shift, lat]);
  });
  const first = unwrapped[0];
  const last = unwrapped.at(-1) ?? first;
  // A ring that winds once around the globe (Antarctica) is closed along the pole.
  if (Math.abs(last[0] - first[0]) > 180) unwrapped.push([last[0], -90], [first[0], -90]);
  return unwrapped;
};

const polygonsOf = (g: Geometry | null) => {
  if (g?.type === 'Polygon') return [g.coordinates];
  return g?.type === 'MultiPolygon' ? g.coordinates : [];
};

// Equirectangular land/sea map, which SphereGeometry's UVs wrap onto the globe.
const landTexture = () => {
  const [w, h] = [2048, 1024];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  ctx.fillStyle = SEA;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = LAND;
  const topology = land as unknown as Topology;
  const shapes = feature(topology, topology.objects['land'] as GeometryCollection);
  ctx.beginPath();
  const x = (lon: number) => ((lon + 180) / 360) * w;
  const y = (lat: number) => ((90 - lat) / 180) * h;
  for (const f of shapes.features)
    for (const rings of polygonsOf(f.geometry))
      for (const ring of rings) {
        const unwrapped = unwrapRing(ring);
        // Draw shifted copies so the part that left the texture re-enters from the other side.
        for (const offset of [-360, 0, 360]) {
          unwrapped.forEach(([lon, lat], i) =>
            i ? ctx.lineTo(x(lon + offset), y(lat)) : ctx.moveTo(x(lon + offset), y(lat))
          );
          ctx.closePath();
        }
      }
  ctx.fill('evenodd');
  return new THREE.CanvasTexture(canvas);
};
// Same upper bounds and colours as the AQI card categories.
const COLORS = [
  [50, 0x22c55e],
  [100, 0xfacc15],
  [150, 0xf97316],
  [200, 0xdc2626],
  [300, 0x9333ea],
  [Infinity, 0x7f1d1d],
] as const;

const toVector = (lat: number, lon: number, r = RADIUS) => {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon + 180);
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  );
};

export function AirQualityMap() {
  const result = useAtomValue(mapAtom);
  const host = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ title: string; text: string }>();
  const points = AsyncResult.getOrElse(result, () => []);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(0, 0, 3);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(el.clientWidth, el.clientHeight);
    el.appendChild(renderer.domElement);

    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(RADIUS, 48, 32),
      new THREE.MeshLambertMaterial({ map: landTexture() })
    );
    scene.add(globe);
    // Light travels with the camera so the side you look at is always lit.
    scene.add(camera, new THREE.AmbientLight(0xffffff, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-2, 2, 3);
    camera.add(sun);

    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(RADIUS * 1.15, 48, 32),
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        vertexShader:
          'varying vec3 n; void main(){ n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader:
          'varying vec3 n; void main(){ float i = pow(0.62 - dot(n, vec3(0.0,0.0,1.0)), 3.0); gl_FragColor = vec4(0.3, 0.6, 1.0, 1.0) * i; }',
      })
    );
    scene.add(atmosphere);

    const starPositions = new Float32Array(1500 * 3);
    for (let i = 0; i < 1500; i++)
      new THREE.Vector3()
        .randomDirection()
        .multiplyScalar(30 + Math.random() * 20)
        .toArray(starPositions, i * 3);
    scene.add(
      new THREE.Points(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(starPositions, 3)),
        new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, sizeAttenuation: true })
      )
    );
    // Every country outline (borders and coastlines) as one line-segment set.
    const outline = mesh(
      countries as unknown as Topology,
      (countries as unknown as Topology).objects['countries'] as GeometryCollection
    );
    const vertices: number[] = [];
    for (const line of outline.coordinates) {
      for (let i = 1; i < line.length; i++) {
        vertices.push(
          ...toVector(line[i - 1][1], line[i - 1][0], RADIUS * 1.001).toArray(),
          ...toVector(line[i][1], line[i][0], RADIUS * 1.001).toArray()
        );
      }
    }
    const borders = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    scene.add(
      new THREE.LineSegments(
        borders,
        new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.45 })
      )
    );

    let interacted = false;
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 1.5;
    controls.maxDistance = 6;
    controls.enableDamping = true;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.5;
    // Stop spinning once the user takes over.
    controls.addEventListener('start', () => (interacted = true));

    const geometry = new THREE.SphereGeometry(0.014, 10, 10);
    const materials = new Map<number, THREE.MeshBasicMaterial>();
    const markers: THREE.Mesh[] = [];
    for (const p of points) {
      if (p.latitude === undefined || p.longitude === undefined || p.value === undefined) continue;
      const index = subIndex('pm25', p.value) ?? 0;
      const [max, color] = COLORS.find(([m]) => index <= m) ?? COLORS[COLORS.length - 1];
      if (!materials.has(max))
        materials.set(
          max,
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
        );
      const mesh = new THREE.Mesh(geometry, materials.get(max));
      mesh.position.copy(toVector(p.latitude, p.longitude, RADIUS * 1.005));
      mesh.userData = { title: `${p.name}, ${p.country}`, label: `PM2.5 ${p.value} µg/m³ (AQI ${index})` };
      scene.add(mesh);
      markers.push(mesh);
    }

    const raycaster = new THREE.Raycaster();
    raycaster.params.Mesh = { threshold: 0 };
    const pointer = new THREE.Vector2();
    let hovered: THREE.Object3D | undefined;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.02, 0.026, 32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide })
    );
    ring.visible = false;
    scene.add(ring);
    const onMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      // Markers behind the globe are hidden by the sphere, which is first in the scene.
      const [hit] = raycaster.intersectObjects(markers.concat(globe), false);
      hovered = hit && hit.object !== globe ? hit.object : undefined;
      renderer.domElement.style.cursor = hovered ? 'pointer' : 'grab';
      setHover(hovered && { title: hovered.userData['title'], text: hovered.userData['label'] });
    };
    const onLeave = () => {
      hovered = undefined;
      setHover(undefined);
    };
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerleave', onLeave);

    const resize = new ResizeObserver(() => {
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    });
    resize.observe(el);
    renderer.setAnimationLoop(() => {
      controls.autoRotate = !hovered && !interacted;
      controls.update();
      // Ease markers toward their target size so hover grows and shrinks smoothly.
      for (const m of markers) m.scale.setScalar(m.scale.x + ((m === hovered ? 3 : 1) - m.scale.x) * 0.25);
      ring.visible = !!hovered;
      if (hovered) {
        ring.position.copy(hovered.position);
        ring.lookAt(hovered.position.clone().multiplyScalar(2));
        const t = (performance.now() % 1000) / 1000;
        ring.scale.setScalar(1 + t);
        ring.material.opacity = 1 - t;
      }
      renderer.render(scene, camera);
    });

    return () => {
      resize.disconnect();
      renderer.setAnimationLoop(null);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerleave', onLeave);
      controls.dispose();
      geometry.dispose();
      materials.forEach(m => m.dispose());
      scene.traverse(o => {
        if (
          o instanceof THREE.LineSegments ||
          o instanceof THREE.Points ||
          (o instanceof THREE.Mesh && !markers.includes(o))
        ) {
          o.geometry.dispose();
          if ('map' in o.material) (o.material.map as THREE.Texture | null)?.dispose();
          o.material.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [points]);

  return (
    <Card>
      <div className="relative">
        <div ref={host} className="w-full h-[70vh] rounded-lg bg-gradient-to-b from-slate-950 to-slate-900" />
        {hover && (
          <div className="absolute top-2 left-2 px-3 py-2 text-sm rounded-lg bg-gray-900/85 text-white backdrop-blur">
            <div className="font-semibold">{hover.title}</div>
            <div className="text-gray-300">{hover.text}</div>
          </div>
        )}
      </div>
      {result.waiting && <LoadingSpinner />}
    </Card>
  );
}
