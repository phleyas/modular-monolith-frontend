import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { areaLayout, ChartConfig, PALETTE, radarPoints, smooth } from './chart-math';

type Config<K extends ChartConfig['kind']> = Extract<ChartConfig, { kind: K }>;

const ANIMATION_MS = 700;
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const linear = (t: number) => t;
const easeOutBack = (t: number) =>
  1 + (Math.min(Math.max(t, 0), 1) - 1) ** 3 * 2.70158 + (Math.min(Math.max(t, 0), 1) - 1) ** 2 * 1.70158;
const phase = (t: number, from: number, to: number) => Math.min(Math.max((t - from) / (to - from), 0), 1);
const LINE_PX = 3;
const Y_RANGE = 1.1; // BOUNDS_AREA height in plot units
const BOUNDS_UNIT: [number, number, number, number] = [0, 1, 1, 0];

// Redrawn from scratch when `build` changes. shortcut: new WebGL context per update, fine for rare data/theme changes.
function Canvas({
  build,
  className,
  bounds = BOUNDS_UNIT,
  duration = ANIMATION_MS,
  ease = easeOutCubic,
}: Readonly<{
  build: (scene: THREE.Scene) => void | ((progress: number, width: number, height: number) => void);
  className?: string;
  bounds?: [number, number, number, number];
  duration?: number;
  ease?: (t: number) => number;
}>) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current as HTMLDivElement;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(...bounds, -1, 1);
    const update = build(scene);
    let progress = 1;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';
    const draw = () => {
      renderer.setSize(el.clientWidth, el.clientHeight, false);
      renderer.setPixelRatio(window.devicePixelRatio);
      update?.(progress, el.clientWidth, el.clientHeight);
      renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(draw);
    observer.observe(el);
    let frame = 0;
    if (update && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min((now - start) / duration, 1);
        progress = ease(t);
        draw();
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      progress = 0;
      frame = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse(o => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [build, bounds, duration, ease]);

  return <div ref={host} className={className} />;
}

const BOUNDS_AREA: [number, number, number, number] = [0, 1, 1.05, -0.05];
const RADAR_RINGS = [0.25, 0.5, 0.75, 1];
const RADAR_BOUNDS = 1.6;
const RADAR_BOUNDS_ARR: [number, number, number, number] = [-RADAR_BOUNDS, RADAR_BOUNDS, RADAR_BOUNDS, -RADAR_BOUNDS];
const LABEL_RADIUS = 1.22;
const OUTLINE_W = 0.025;
const BALL_R = 0.04;
const RADAR_MS = 1500;

function RadarChart({ config }: Readonly<{ config: Config<'radar'> }>) {
  const { items, dark } = config;
  const points = useMemo(() => radarPoints(items.map(i => i.value)), [items]);

  const build = useCallback(
    (scene: THREE.Scene) => {
      const grid = new THREE.Color(dark ? '#4b5563' : '#d1d5db');
      const flat = (color: THREE.ColorRepresentation, opacity = 1) =>
        new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: THREE.DoubleSide });
      const polygon = (r: number) =>
        new THREE.ShapeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(p.axisX * r, p.axisY * r))));
      const gridLine = new THREE.LineBasicMaterial({ color: grid, transparent: true, opacity: 0.8 });

      const gridGroup = new THREE.Group();
      scene.add(gridGroup);
      // Banded background: each ring is a faint filled polygon stacked on the previous one.
      const fades: { material: THREE.Material; base: number }[] = [{ material: gridLine, base: 0.8 }];
      if (points.length >= 3) {
        RADAR_RINGS.slice()
          .reverse()
          .forEach(r => {
            const band = flat(grid, 0.12);
            fades.push({ material: band, base: 0.12 });
            gridGroup.add(new THREE.Mesh(polygon(r), band));
          });
      }
      RADAR_RINGS.forEach(r =>
        gridGroup.add(
          new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(p.axisX * r, p.axisY * r, 0))),
            gridLine
          )
        )
      );
      points.forEach(p =>
        gridGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(p.axisX, p.axisY, 0)]),
            gridLine
          )
        )
      );

      const color = PALETTE[0];
      const group = new THREE.Group(); // data shape, grows from the centre
      scene.add(group);
      if (points.length >= 3) {
        // Layered copies shrinking to the centre fake a radial gradient without per-vertex alpha.
        const geometry = new THREE.ShapeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(p.x, p.y))));
        [1, 0.75, 0.5, 0.25].forEach(k => {
          const layer = new THREE.Mesh(geometry, flat(color, 0.14));
          layer.scale.setScalar(k);
          group.add(layer);
        });
      }
      // Outline as quads of constant width (the canvas is square, so unit-space offsets are isotropic), plus discs to round the joins.
      const edgeMaterial = flat(color);
      points.forEach((p, i) => {
        const q = points[(i + 1) % points.length];
        const len = Math.hypot(q.x - p.x, q.y - p.y);
        if (points.length < 2 || len === 0) return;
        const edge = new THREE.Mesh(new THREE.PlaneGeometry(len, OUTLINE_W), edgeMaterial);
        edge.position.set((p.x + q.x) / 2, (p.y + q.y) / 2, 0);
        edge.rotation.z = Math.atan2(q.y - p.y, q.x - p.x);
        group.add(edge);
      });

      const joint = new THREE.CircleGeometry(OUTLINE_W / 2, 16);
      const halo = new THREE.CircleGeometry(BALL_R * 1.4, 32);
      const dot = new THREE.CircleGeometry(BALL_R, 32);
      const haloMaterial = flat(dark ? '#111827' : '#ffffff');
      const markers = points.map((p, i) => {
        const round = new THREE.Mesh(joint, edgeMaterial);
        round.position.set(p.x, p.y, 0);
        group.add(round);
        const marker = new THREE.Group();
        const ring = new THREE.Mesh(halo, haloMaterial);
        const disc = new THREE.Mesh(dot, flat(PALETTE[i % PALETTE.length]));
        ring.position.z = 0.01;
        disc.position.z = 0.02;
        marker.add(ring, disc);
        scene.add(marker);
        return marker;
      });

      // Staged: grid fades in, the shape grows with a slight overshoot, then markers pop in one by one.
      return (t: number) => {
        const g = easeOutCubic(phase(t, 0, 0.35));
        fades.forEach(({ material, base }) => (material.opacity = base * g));
        gridGroup.scale.setScalar(0.85 + 0.15 * g);
        const k = Math.max(easeOutBack(phase(t, 0.2, 0.75)), 1e-3);
        group.scale.setScalar(k);
        markers.forEach((marker, i) => {
          const start = 0.45 + (0.4 * i) / markers.length;
          marker.position.set(points[i].x * k, points[i].y * k, 0);
          marker.scale.setScalar(Math.max(easeOutBack(phase(t, start, start + 0.15)), 1e-3));
        });
      };
    },
    [points, dark]
  );

  const place = (x: number, y: number) => ({
    left: `${50 + (x / (2 * RADAR_BOUNDS)) * 100}%`,
    top: `${50 - (y / (2 * RADAR_BOUNDS)) * 100}%`,
  });

  return (
    <div
      className="flex flex-col items-center gap-4"
      role="img"
      aria-label={`Latest readings: ${items.map(i => `${i.label} ${i.value} ${i.unit}`).join(', ')}`}>
      <div className="relative aspect-square w-full max-w-80 min-w-40">
        <Canvas
          build={build}
          bounds={RADAR_BOUNDS_ARR}
          duration={RADAR_MS}
          ease={linear}
          className="absolute inset-0"
        />
        {items.map((item, i) => (
          <span
            key={item.label}
            className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-center text-xs leading-tight text-gray-500 dark:text-gray-400"
            style={place(points[i].axisX * LABEL_RADIUS, points[i].axisY * LABEL_RADIUS)}>
            <span className="block font-medium text-gray-900 dark:text-white">{item.label}</span>
            <span className="block">
              {item.value} {item.unit}
            </span>
          </span>
        ))}
      </div>
      <ul className="flex flex-wrap justify-center gap-x-6 gap-y-1 text-gray-900 dark:text-white">
        {items.map((item, i) => (
          <li key={item.label} className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
            {item.label}: <strong>{item.value}</strong> {item.unit}
          </li>
        ))}
      </ul>
    </div>
  );
}

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function AreaChart({ config }: Readonly<{ config: Config<'area'> }>) {
  const { points, dark, unit, name } = config;
  const [hover, setHover] = useState<number>();
  const layout = areaLayout(points);
  const color = PALETTE[0];

  const build = useCallback(
    (scene: THREE.Scene) => {
      const l = areaLayout(points);
      const c = smooth(l.xs, l.ys);
      const rgb = new THREE.Color(color);
      // Gradient fill: opaque-ish under the line, fading to nothing at the baseline.
      const fill = new THREE.BufferGeometry();
      fill.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          c.xs.flatMap((x, i) => [x, 0, 0, x, c.ys[i], 0]),
          3
        )
      );
      fill.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(
          c.xs.flatMap(() => [rgb.r, rgb.g, rgb.b, 0.05, rgb.r, rgb.g, rgb.b, 0.6]),
          4
        )
      );
      fill.setIndex(c.xs.slice(1).flatMap((_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]));
      // Ribbon instead of THREE.Line, which is always 1px wide.
      const ribbon = new THREE.BufferGeometry();
      ribbon.setIndex(fill.getIndex());
      const fillMesh = new THREE.Mesh(
        fill,
        new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide })
      );
      scene.add(fillMesh, new THREE.Mesh(ribbon, new THREE.MeshBasicMaterial({ color })));
      // Rebuilt per frame: the offset is taken along the normal in pixel space, so the width stays constant on steep and flat parts.
      return (p: number, w: number, h: number) => {
        const ux = 1 / w;
        const uy = Y_RANGE / h;
        const n = c.xs.length;
        const pos = new Float32Array(n * 6);
        for (let i = 0; i < n; i++) {
          const a = Math.max(i - 1, 0);
          const b = Math.min(i + 1, n - 1);
          const tx = (c.xs[b] - c.xs[a]) / ux;
          const ty = ((c.ys[b] - c.ys[a]) * p) / uy;
          const len = Math.hypot(tx, ty) || 1;
          const ox = (((-ty / len) * LINE_PX) / 2) * ux;
          const oy = (((tx / len) * LINE_PX) / 2) * uy;
          const y = c.ys[i] * p;
          pos.set([c.xs[i] + ox, y + oy, 0, c.xs[i] - ox, y - oy, 0], i * 6);
        }
        ribbon.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        fillMesh.scale.setY(Math.max(p, 1e-4));
      };
    },
    [points, color]
  );

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const f = (e.clientX - rect.left) / rect.width;
    setHover(layout.xs.reduce((best, x, i) => (Math.abs(x - f) < Math.abs(layout.xs[best] - f) ? i : best), 0));
  };

  const text = 'text-xs text-gray-500 dark:text-gray-400';
  return (
    <div
      className="flex h-[22rem] flex-col gap-4 pb-7 pr-6"
      role="img"
      aria-label={`${name} over time, ${points.length} readings`}>
      <p className={`${text} pl-2`}>{unit}</p>
      <div
        className="relative ml-14 mt-2 min-h-0 flex-1"
        style={{
          borderLeft: `1px solid ${dark ? '#374151' : '#e5e7eb'}`,
          borderBottom: `1px solid ${dark ? '#374151' : '#e5e7eb'}`,
        }}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(undefined)}>
        {layout.yTicks.map(t => (
          <div
            key={`g${t.frac}`}
            className="absolute inset-x-0 border-t border-gray-100 dark:border-gray-700/50"
            style={{ bottom: `${t.frac * 100}%` }}
          />
        ))}
        <Canvas build={build} bounds={BOUNDS_AREA} className="absolute inset-x-0 -top-[5%] h-[110%]" />
        {layout.yTicks.map(t => (
          <span
            key={t.frac}
            className={`${text} absolute -left-12 w-10 -translate-y-1/2 text-right`}
            style={{ bottom: `${t.frac * 100}%` }}>
            {t.value.toFixed(1)}
          </span>
        ))}
        {layout.xTicks.map(t => (
          <span
            key={t.frac}
            className={`${text} absolute -bottom-6 -translate-x-1/2`}
            style={{ left: `${t.frac * 100}%` }}>
            {time(t.time)}
          </span>
        ))}
        {hover !== undefined && (
          <>
            <div
              className="pointer-events-none absolute inset-y-0 w-px bg-gray-300 dark:bg-gray-600"
              style={{ left: `${layout.xs[hover] * 100}%` }}
            />
            <div
              className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-blue-600 dark:border-gray-800"
              style={{ left: `${layout.xs[hover] * 100}%`, bottom: `${layout.ys[hover] * 100}%` }}
            />
            <div
              className="pointer-events-none absolute z-10 mb-3 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-xs text-white shadow dark:bg-gray-700"
              style={{
                left: `${layout.xs[hover] * 100}%`,
                bottom: `${layout.ys[hover] * 100}%`,
                transform: `translateX(-${Math.round(layout.xs[hover] * 100)}%)`,
              }}>
              {time(points[hover].x)} · {name}: {points[hover].y} {unit}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function Chart({ config }: Readonly<{ config: ChartConfig }>) {
  return config.kind === 'radar' ? <RadarChart config={config} /> : <AreaChart config={config} />;
}
