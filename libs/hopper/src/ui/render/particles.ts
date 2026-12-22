export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  glow: boolean;
}

export function burst(out: Particle[], x: number, y: number, color: string, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 1 + Math.random() * 3;
    const life = 25 + Math.random() * 15;
    out.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 1.5,
      life,
      max: life,
      size: 2 + Math.random() * 2.5,
      color,
      glow: true,
    });
  }
}

// Small grey puffs that drift sideways and settle, for footsteps, jumps and landings.
export function dust(out: Particle[], x: number, y: number, n: number) {
  for (let i = 0; i < n; i++) {
    const life = 14 + Math.random() * 8;
    out.push({
      x,
      y: y - 1,
      vx: (Math.random() - 0.5) * 3,
      vy: -Math.random() * 0.8,
      life,
      max: life,
      size: 2 + Math.random() * 2,
      color: '#cfc6e6',
      glow: false,
    });
  }
}

export function updateParticles(ps: Particle[]) {
  for (const q of ps) {
    q.x += q.vx;
    q.y += q.vy;
    q.vx *= 0.96;
    q.vy = q.vy * 0.96 + (q.glow ? 0.15 : 0.02);
    q.life--;
  }
  if (ps.length > 200) ps.splice(0, ps.length - 200);
  for (let i = ps.length - 1; i >= 0; i--) if (ps[i].life <= 0) ps.splice(i, 1);
}

// Sparks shrink as they fade, dust puffs swell and thin out.
export function drawParticles(g: CanvasRenderingContext2D, ps: Particle[]) {
  for (const q of ps) {
    const k = Math.max(0, q.life / q.max);
    g.globalAlpha = q.glow ? k : k * 0.6;
    g.globalCompositeOperation = q.glow ? 'lighter' : 'source-over';
    g.fillStyle = q.color;
    g.beginPath();
    g.arc(q.x, q.y, q.glow ? q.size * k : q.size * (1.6 - k), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}
