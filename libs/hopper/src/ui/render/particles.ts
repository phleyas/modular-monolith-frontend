export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export function burst(out: Particle[], x: number, y: number, color: string, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 1 + Math.random() * 3;
    out.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, life: 25 + Math.random() * 15, color });
  }
}

// Small grey puffs that drift sideways and settle, for footsteps, jumps and landings.
export function dust(out: Particle[], x: number, y: number, n: number) {
  for (let i = 0; i < n; i++)
    out.push({
      x,
      y: y - 1,
      vx: (Math.random() - 0.5) * 3,
      vy: -Math.random() * 0.8,
      life: 14 + Math.random() * 8,
      color: '#cfc6e6',
    });
}

export function updateParticles(ps: Particle[]) {
  for (const q of ps) {
    q.x += q.vx;
    q.y += q.vy;
    q.vy += 0.15;
    q.life--;
  }
  if (ps.length > 200) ps.splice(0, ps.length - 200);
  for (let i = ps.length - 1; i >= 0; i--) if (ps[i].life <= 0) ps.splice(i, 1);
}

export function drawParticles(g: CanvasRenderingContext2D, ps: Particle[]) {
  for (const q of ps) {
    g.globalAlpha = Math.max(0, q.life / 30);
    g.fillStyle = q.color;
    g.fillRect(q.x, q.y, 3, 3);
  }
  g.globalAlpha = 1;
}
