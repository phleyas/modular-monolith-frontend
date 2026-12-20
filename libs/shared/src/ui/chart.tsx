import { useId, useMemo, useState } from 'react';
import { areaLayout, ChartConfig, PALETTE, radarPoints, smooth } from './chart-math';

export type { ChartConfig };

type Config<K extends ChartConfig['kind']> = Extract<ChartConfig, { kind: K }>;

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const OUT = 'cubic-bezier(0.33, 1, 0.68, 1)';
const BACK = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

const ANIMATIONS: Record<string, { keyframes: Keyframe[]; duration: number; easing?: string }> = {
  fade: { keyframes: [{ opacity: 0 }, { opacity: 1 }], duration: 500, easing: 'ease-out' },
  grow: {
    keyframes: [
      { transform: 'scale(0.001)', offset: 0.15, easing: OUT },
      { transform: 'scale(1.06)', offset: 0.6, easing: OUT },
      { transform: 'scale(1)' },
    ],
    duration: 1500,
  },
  pop: { keyframes: [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], duration: 300, easing: BACK },
  wipe: { keyframes: [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], duration: 900, easing: OUT },
};

// Stable ref callback (no per-render identity change, so state updates never replay it). Web Animations, not SMIL: SMIL's clock doesn't reliably start on SVG inserted after a data load.
const play = (el: Element | null) => {
  const spec = el && ANIMATIONS[(el as HTMLElement | SVGElement).dataset.anim ?? ''];
  if (el && spec && !still()) {
    el.animate(spec.keyframes, {
      duration: spec.duration,
      easing: spec.easing,
      delay: Number((el as HTMLElement | SVGElement).dataset.delay ?? 0),
      fill: 'backwards',
    });
  }
};

const RADAR_RINGS = [0.25, 0.5, 0.75, 1];
const RADAR_BOUNDS = 1.6;
const LABEL_RADIUS = 1.22;

function RadarChart({ config }: Readonly<{ config: Config<'radar'> }>) {
  const { items, dark } = config;
  const points = useMemo(() => radarPoints(items.map(i => i.value)), [items]);
  const gradient = useId();
  const grid = dark ? '#4b5563' : '#d1d5db';
  const ring = (r: number) => points.map(p => `${p.axisX * r},${-p.axisY * r}`).join(' ');
  const shape = points.map(p => `${p.x},${-p.y}`).join(' ');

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
        <svg
          key={shape}
          viewBox={`${-RADAR_BOUNDS} ${-RADAR_BOUNDS} ${2 * RADAR_BOUNDS} ${2 * RADAR_BOUNDS}`}
          className="absolute inset-0"
          aria-hidden="true">
          <defs>
            <radialGradient id={gradient}>
              <stop offset="0" stopColor={PALETTE[0]} stopOpacity="0.05" />
              <stop offset="1" stopColor={PALETTE[0]} stopOpacity="0.45" />
            </radialGradient>
          </defs>
          <g ref={play} data-anim="fade">
            {points.length >= 3 &&
              RADAR_RINGS.map(r => (
                <polygon
                  key={r}
                  points={ring(r)}
                  fill={grid}
                  fillOpacity="0.12"
                  stroke={grid}
                  strokeOpacity="0.8"
                  strokeWidth="0.01"
                />
              ))}
            {points.map(p => (
              <line
                key={`${p.axisX},${p.axisY}`}
                x2={p.axisX}
                y2={-p.axisY}
                stroke={grid}
                strokeOpacity="0.8"
                strokeWidth="0.01"
              />
            ))}
          </g>
          {points.length >= 3 && (
            <g ref={play} data-anim="grow">
              <polygon
                points={shape}
                fill={`url(#${gradient})`}
                stroke={PALETTE[0]}
                strokeWidth="0.025"
                strokeLinejoin="round"
              />
            </g>
          )}
          {points.map((p, i) => (
            <g key={items[i].label} transform={`translate(${p.x} ${-p.y})`}>
              <circle
                ref={play}
                data-anim="pop"
                data-delay={900 + (375 * i) / points.length}
                className="[transform-box:fill-box] [transform-origin:center]"
                r="0.04"
                fill={PALETTE[i % PALETTE.length]}
                stroke={dark ? '#111827' : '#ffffff'}
                strokeWidth="0.02"
              />
            </g>
          ))}
        </svg>
        {items.map((item, i) => (
          <span
            key={item.label}
            ref={play}
            data-anim="fade"
            data-delay={600 + i * 80}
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
  const layout = useMemo(() => areaLayout(points), [points]);
  const gradient = useId();
  const color = PALETTE[0];
  const curve = useMemo(() => smooth(layout.xs, layout.ys), [layout]);
  const line = curve.xs.map((x, i) => `${i ? 'L' : 'M'}${x * 100} ${100 - curve.ys[i] * 100}`).join('');
  const fill = `${line}L100 100L0 100Z`;

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const f = (e.clientX - rect.left) / rect.width;
    setHover(layout.xs.reduce((best, x, i) => (Math.abs(x - f) < Math.abs(layout.xs[best] - f) ? i : best), 0));
  };

  const text = 'text-xs text-gray-500 dark:text-gray-400';
  return (
    <div
      className="relative flex h-[22rem] flex-col gap-4 pb-7 pr-6"
      role="img"
      aria-label={`${name} over time, ${points.length} readings`}>
      <p
        className={`${text} absolute bottom-7 left-0 top-6 flex rotate-180 items-center justify-center font-bold [writing-mode:vertical-rl]`}>
        {unit}
      </p>
      <div
        className="relative ml-20 mt-6 min-h-0 flex-1"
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
        <svg
          key={line}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true">
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity="0.6" />
              <stop offset="1" stopColor={color} stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <clipPath id={`${gradient}-clip`}>
            <rect
              ref={play}
              data-anim="wipe"
              className="[transform-box:fill-box] [transform-origin:left]"
              x="-5"
              y="-10"
              width="110"
              height="120"
            />
          </clipPath>
          <g clipPath={`url(#${gradient}-clip)`}>
            <path d={fill} fill={`url(#${gradient})`} />
            <path
              d={line}
              fill="none"
              stroke={color}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        </svg>
        {layout.yTicks.map(t => (
          <span
            key={t.frac}
            ref={play}
            data-anim="fade"
            className={`${text} absolute -left-12 w-10 -translate-y-1/2 text-right`}
            style={{ bottom: `${t.frac * 100}%` }}>
            {t.value.toFixed(1)}
          </span>
        ))}
        {layout.xTicks.map(t => (
          <span
            key={t.frac}
            ref={play}
            data-anim="fade"
            data-delay={300}
            className={`${text} absolute -bottom-6 -translate-x-1/2`}
            style={{ left: `${t.frac * 100}%` }}>
            {time(t.time)}
          </span>
        ))}
        {hover !== undefined && (
          <>
            <div
              className="pointer-events-none absolute inset-y-0 w-px bg-gray-300 transition-[left] duration-100 ease-out motion-reduce:transition-none dark:bg-gray-600"
              style={{ left: `${layout.xs[hover] * 100}%` }}
            />
            <div
              className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-blue-600 transition-[left,bottom] duration-100 ease-out motion-reduce:transition-none dark:border-gray-800"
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
