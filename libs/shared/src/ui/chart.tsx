import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { areaLayout, ChartSpec, PALETTE, sweep } from './chart-math';

type Spec<K extends ChartSpec['kind']> = Extract<ChartSpec, { kind: K }>;

const BOUNDS_UNIT: [number, number, number, number] = [0, 1, 1, 0];

// Redrawn from scratch when `build` changes. shortcut: new WebGL context per update, fine for rare data/theme changes.
function Canvas({
  build,
  className,
  bounds = BOUNDS_UNIT,
}: Readonly<{ build: (scene: THREE.Scene) => void; className?: string; bounds?: [number, number, number, number] }>) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current as HTMLDivElement;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(...bounds, -1, 1);
    build(scene);
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';
    const draw = () => {
      renderer.setSize(el.clientWidth, el.clientHeight, false);
      renderer.setPixelRatio(window.devicePixelRatio);
      renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(draw);
    observer.observe(el);
    return () => {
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

const BOUNDS_RADIAL: [number, number, number, number] = [-1, 1, 1, -1];

function RadialChart({ spec }: Readonly<{ spec: Spec<'radial'> }>) {
  const { items, dark } = spec;
  const build = useCallback(
    (scene: THREE.Scene) => {
      const step = 0.9 / Math.max(items.length, 1);
      items.forEach((item, i) => {
        const outer = 0.95 - i * step;
        const inner = outer - step * 0.7;
        const arc = (len: number, color: string) => {
          if (len <= 0) return;
          const geometry = new THREE.RingGeometry(inner, outer, 64, 1, Math.PI / 2 - len, len);
          scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color })));
        };
        arc(1.5 * Math.PI, dark ? '#374151' : '#f2f2f2');
        arc(sweep(item.value), PALETTE[i % PALETTE.length]);
      });
    },
    [items, dark]
  );

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4" style={{ minHeight: 320 }}>
      <Canvas build={build} bounds={BOUNDS_RADIAL} className="h-72 w-72 shrink-0" />
      <ul className="text-gray-900 dark:text-white">
        {items.map((item, i) => (
          <li key={item.label} className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
            {item.label}: {item.value} {item.unit}
          </li>
        ))}
      </ul>
    </div>
  );
}

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function AreaChart({ spec }: Readonly<{ spec: Spec<'area'> }>) {
  const { points, dark, unit, name } = spec;
  const [hover, setHover] = useState<number>();
  const layout = areaLayout(points);
  const color = PALETTE[0];

  const build = useCallback(
    (scene: THREE.Scene) => {
      const l = areaLayout(points);
      const fill = new THREE.BufferGeometry();
      fill.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          l.xs.flatMap((x, i) => [x, 0, 0, x, l.ys[i], 0]),
          3
        )
      );
      fill.setIndex(l.xs.slice(1).flatMap((_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]));
      scene.add(new THREE.Mesh(fill, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25 })));
      const line = new THREE.BufferGeometry().setFromPoints(l.xs.map((x, i) => new THREE.Vector3(x, l.ys[i], 0)));
      scene.add(new THREE.Line(line, new THREE.LineBasicMaterial({ color })));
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
    <div className="relative h-80 pl-14 pr-3 pt-3 pb-7">
      <p className={`${text} absolute left-1 top-0`}>{unit}</p>
      <div
        className="relative h-full w-full"
        style={{
          borderLeft: `1px solid ${dark ? '#374151' : '#e5e7eb'}`,
          borderBottom: `1px solid ${dark ? '#374151' : '#e5e7eb'}`,
        }}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(undefined)}>
        <Canvas build={build} className="absolute inset-0" />
        {layout.yTicks.map(t => (
          <span
            key={t.frac}
            className={`${text} absolute -left-12 w-10 text-right`}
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
          <div
            className="pointer-events-none absolute -translate-x-1/2 rounded bg-gray-900 px-2 py-1 text-xs text-white"
            style={{ left: `${layout.xs[hover] * 100}%`, bottom: `${layout.ys[hover] * 100}%` }}>
            {time(points[hover].x)} · {name}: {points[hover].y} {unit}
          </div>
        )}
      </div>
    </div>
  );
}

export function Chart({ spec }: Readonly<{ spec: ChartSpec }>) {
  return spec.kind === 'radial' ? <RadialChart spec={spec} /> : <AreaChart spec={spec} />;
}
