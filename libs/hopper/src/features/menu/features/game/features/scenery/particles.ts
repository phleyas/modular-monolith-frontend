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

export function burst(out: Particle[], x: number, y: number, color: string, count: number) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 3;
    const life = 25 + Math.random() * 15;
    out.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.5,
      life,
      max: life,
      size: 2 + Math.random() * 2.5,
      color,
      glow: true,
    });
  }
}

export function dust(out: Particle[], x: number, y: number, count: number) {
  for (let i = 0; i < count; i++) {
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

export function updateParticles(particles: Particle[]) {
  for (const particle of particles) {
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.vx *= 0.96;
    particle.vy = particle.vy * 0.96 + (particle.glow ? 0.15 : 0.02);
    particle.life--;
  }
  if (particles.length > 200) particles.splice(0, particles.length - 200);
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
}

export function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  for (const particle of particles) {
    const lifeLeft = Math.max(0, particle.life / particle.max);
    ctx.globalAlpha = particle.glow ? lifeLeft : lifeLeft * 0.6;
    ctx.globalCompositeOperation = particle.glow ? 'lighter' : 'source-over';
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(
      particle.x,
      particle.y,
      particle.glow ? particle.size * lifeLeft : particle.size * (1.6 - lifeLeft),
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
