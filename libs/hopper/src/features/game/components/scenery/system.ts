import * as ecs from '../../data/world';
import { spawnParticle } from '../../data/spawn';
import { PARTICLE_CAP } from './scenery';

export function burst(state: ecs.GameState, x: number, y: number, color: string, count: number) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 3;
    const life = 25 + Math.random() * 15;
    spawnParticle(state, {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.5,
      life,
      size: 2 + Math.random() * 2.5,
      color,
      glow: true,
    });
  }
}

export function dust(state: ecs.GameState, x: number, y: number, count: number) {
  for (let i = 0; i < count; i++) {
    const life = 14 + Math.random() * 8;
    spawnParticle(state, {
      x,
      y: y - 1,
      vx: (Math.random() - 0.5) * 3,
      vy: -Math.random() * 0.8,
      life,
      size: 2 + Math.random() * 2,
      color: '#cfc6e6',
      glow: false,
    });
  }
}

export function scenerySystem(sim: ecs.Sim) {
  const owned = ecs.begin(sim);
  const particles = sim.queries.particles.entities.filter(entity => ecs.scenery(sim.state, entity).kind === 'particle');
  for (const entity of particles) {
    const item = ecs.scenery(sim.state, entity);
    const body = ecs.body(sim.state, entity);
    const vx = item.vx ?? 0;
    const vy = item.vy ?? 0;
    body.x += vx;
    body.y += vy;
    item.vx = vx * 0.96;
    item.vy = vy * 0.96 + (item.glow ? 0.15 : 0.02);
    item.life = (item.life ?? 0) - 1;
  }
  const live = particles.filter(entity => (ecs.scenery(sim.state, entity).life ?? 0) > 0);
  const extra = live.length - PARTICLE_CAP;
  const drop = [...(extra > 0 ? live.slice(0, extra) : []), ...particles.filter(entity => !live.includes(entity))];
  for (const entity of drop) ecs.removeEntity(sim.state, entity);
  ecs.end(sim, owned);
}
