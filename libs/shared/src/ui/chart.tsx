import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { areaLayout, ChartConfig, PALETTE, smooth, sweep } from './chart-math';

type Config<K extends ChartConfig['kind']> = Extract<ChartConfig, { kind: K }>;

const ANIMATION_MS = 700;
const SEGMENTS = 64;
const LINE_PX = 3;
const Y_RANGE = 1.1; // BOUNDS_AREA height in plot units
const BOUNDS_UNIT: [number, number, number, number] = [0, 1, 1, 0];

// Redrawn from scratch when `build` changes. shortcut: new WebGL context per update, fine for rare data/theme changes.
function Canvas({
  build,
  className,
  bounds = BOUNDS_UNIT,
}: Readonly<{
  build: (scene: THREE.Scene) => void | ((progress: number, width: number, height: number) => void);
  className?: string;
  bounds?: [number, number, number, number];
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
        const t = Math.min((now - start) / ANIMATION_MS, 1);
        progress = 1 - (1 - t) ** 3;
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
  }, [build, bounds]);

  return <div ref={host} className={className} />;
}

const BOUNDS_AREA: [number, number, number, number] = [0, 1, 1.05, -0.05];
const BOUNDS_RADIAL: [number, number, number, number] = [-1, 1, 1, -1];

function RadialChart({ config }: Readonly<{ config: Config<'radial'> }>) {
  const { items, dark } = config;
  const build = useCallback(
    (scene: THREE.Scene) => {
      const fills: THREE.Mesh[] = [];
      const step = 0.9 / Math.max(items.length, 1);
      items.forEach((item, i) => {
        const outer = 0.95 - i * step;
        const inner = outer - step * 0.7;
        // Mirrored so index order runs clockwise from the top, which lets drawRange animate the sweep.
        const arc = (len: number, color: string) => {
          if (len <= 0) return;
          const mesh = new THREE.Mesh(
            new THREE.RingGeometry(inner, outer, SEGMENTS, 1, Math.PI / 2, len),
            new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
          );
          mesh.scale.x = -1;
          scene.add(mesh);
          return mesh;
        };
        arc(1.5 * Math.PI, dark ? '#374151' : '#f2f2f2');
        const mesh = arc(sweep(item.value), PALETTE[i % PALETTE.length]);
        if (mesh) fills.push(mesh);
      });
      return (p: number) => fills.forEach(m => m.geometry.setDrawRange(0, Math.round(SEGMENTS * p) * 6));
    },
    [items, dark]
  );

  return (
    <div
      className="flex flex-wrap items-center justify-center gap-6"
      role="img"
      aria-label={`Latest readings: ${items.map(i => `${i.label} ${i.value} ${i.unit}`).join(', ')}`}>
      <Canvas build={build} bounds={BOUNDS_RADIAL} className="aspect-square w-full max-w-72 min-w-40 flex-1" />
      <ul className="min-w-40 space-y-1 text-gray-900 dark:text-white">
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
  return config.kind === 'radial' ? <RadialChart config={config} /> : <AreaChart config={config} />;
}
