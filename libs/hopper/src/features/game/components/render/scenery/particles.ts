import type { GameState } from '../../../data/world';
import * as ecs from '../../../data/world';

export function drawParticles(ctx: CanvasRenderingContext2D, state: GameState) {
  for (const entity of ecs.all(state, ['scenery', 'body', 'render'])) {
    const particle = ecs.scenery(state, entity);
    if (particle.kind !== 'particle') continue;
    const body = ecs.body(state, entity);
    const life = particle.life ?? 0;
    const max = particle.max ?? 1;
    const lifeLeft = Math.max(0, life / max);
    ctx.globalAlpha = particle.glow ? lifeLeft : lifeLeft * 0.6;
    ctx.globalCompositeOperation = particle.glow ? 'lighter' : 'source-over';
    ctx.fillStyle = particle.color ?? '#fff';
    ctx.beginPath();
    ctx.arc(
      body.x,
      body.y,
      particle.glow ? (particle.size ?? 2) * lifeLeft : (particle.size ?? 2) * (1.6 - lifeLeft),
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
