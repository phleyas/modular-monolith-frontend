import type { Entity, GameState } from '../../../data/world';
import * as ecs from '../../../data/world';
import { lerp } from '../../../../../shared/level/rules';

const squishes = new Map<Entity, number>();
function slimeSquish(state: GameState, enemy: Entity, time: number) {
  const brain = ecs.brain(state, enemy);
  const body = ecs.body(state, enemy);
  const fixed = { windup: -7, lunge: 5, recover: -3 }[brain.mode as 'windup' | 'lunge' | 'recover'];
  const target = fixed ?? Math.sin(time / 8 + body.x) * 2;
  const squish = lerp(squishes.get(enemy) ?? target, target, 0.25);
  squishes.set(enemy, squish);
  return squish;
}

function drawSlimeMarks(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  enemy: Entity,
  centerX: number,
  top: number,
  time: number
) {
  const brain = ecs.brain(state, enemy);
  if (brain.mode === 'chase' && brain.alert > 80) {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('!', centerX - 3, top - 12);
  }
  if (brain.mode === 'recover') {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('*', centerX - 12 + Math.sin(time / 4) * 8, top - 6);
    ctx.fillText('*', centerX + 4 - Math.sin(time / 4) * 8, top - 8);
  }
}

export function drawSlimes(ctx: CanvasRenderingContext2D, state: GameState, enemies: Entity[], time: number) {
  for (const enemy of enemies) {
    if (ecs.has(state, enemy, 'dead')) continue;
    const squish = slimeSquish(state, enemy, time);
    const brain = ecs.brain(state, enemy);
    const body = ecs.body(state, enemy);
    const dir = brain.dir;
    const centerX = body.x + body.w / 2 + (brain.mode === 'windup' ? Math.sin(time * 2.3) * 1.2 : 0);
    const base = body.y + body.h;
    const top = base - 22 - squish;
    const halfWidth = 14 - squish * 0.6;

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(centerX, base, halfWidth, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    const fill = ctx.createLinearGradient(0, top, 0, base);
    fill.addColorStop(0, '#c084fc');
    fill.addColorStop(1, '#6d28d9');
    ctx.fillStyle = fill;
    ctx.shadowColor = '#9b5de5';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(centerX - halfWidth, base);
    ctx.bezierCurveTo(centerX - halfWidth - 2, top + 6, centerX - 8, top, centerX, top);
    ctx.bezierCurveTo(centerX + 8, top, centerX + halfWidth + 2, top + 6, centerX + halfWidth, base);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = brain.mode === 'windup' || brain.mode === 'lunge' ? '#ff3b5c' : '#f15bb5';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(centerX + i * 8 - 3, top + 3);
      ctx.lineTo(centerX + i * 8, top - 6 - squish);
      ctx.lineTo(centerX + i * 8 + 3, top + 3);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(centerX - 6, top + 7, 3, 2, -0.5, 0, Math.PI * 2);
    ctx.fill();

    const eyeX = centerX + dir * 2;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(eyeX - 5, top + 12, 4, 0, Math.PI * 2);
    ctx.arc(eyeX + 5, top + 12, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10142c';
    ctx.beginPath();
    ctx.arc(eyeX - 5 + dir * 1.5, top + 12, 2, 0, Math.PI * 2);
    ctx.arc(eyeX + 5 + dir * 1.5, top + 12, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#10142c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(eyeX - 9, top + 6);
    ctx.lineTo(eyeX - 2, top + 9);
    ctx.moveTo(eyeX + 9, top + 6);
    ctx.lineTo(eyeX + 2, top + 9);
    ctx.stroke();
    drawSlimeMarks(ctx, state, enemy, centerX, top, time);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(eyeX - 4, top + 17);
    ctx.lineTo(eyeX - 2, top + 21);
    ctx.lineTo(eyeX, top + 17);
    ctx.moveTo(eyeX, top + 17);
    ctx.lineTo(eyeX + 2, top + 21);
    ctx.lineTo(eyeX + 4, top + 17);
    ctx.fill();
  }
}
