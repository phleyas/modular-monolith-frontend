import { GROUND, LEVEL_H } from '../../../../../shared/level/constants';
import { H, W } from '../../../../../shared/ui/constants';
import type { GameState } from '../../../data/world';
import * as ecs from '../../../data/world';

const CLOUD_SPAN = 5400;
const CLOUD_MARGIN = 120;
const PUFFS = [
  [-38, 2, 10],
  [-24, -4, 15],
  [-6, -12, 19],
  [16, -18, 23],
  [36, -6, 17],
  [52, 0, 11],
  [8, 0, 18],
];

const ofKind = (state: GameState, kind: ecs.Scenery['kind']) =>
  ecs
    .all(state, ['scenery'])
    .filter(entity => ecs.scenery(state, entity).kind === kind && ecs.has(state, entity, 'render'));

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cam: number,
  camY: number,
  time: number,
  top = 0
) {
  if (!ofKind(state, 'sky').length) return;
  const sky = ctx.createLinearGradient(0, top - camY, 0, LEVEL_H - camY);
  sky.addColorStop(0, '#1c2640');
  sky.addColorStop(0.7, '#6f86a6');
  sky.addColorStop(1, '#dcc2b4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const height = Math.min(1, (camY - top) / (LEVEL_H - top - H));
  // parallax spans the default height, so taller levels don't scroll the moon and hills off screen
  const climbed = (LEVEL_H - H) * (1 - height);
  for (const entity of ofKind(state, 'star')) {
    const body = ecs.body(state, entity);
    const star = ecs.scenery(state, entity);
    ctx.fillStyle = `rgba(255,255,255,${(0.2 + 0.7 * (1 - height)) * (0.5 + 0.5 * Math.sin(time / 30 + body.x))})`;
    ctx.fillRect(body.x, body.y + climbed * 0.05, (star.r ?? 1) * 2, (star.r ?? 1) * 2);
  }
  const moon = ofKind(state, 'moon')[0];
  if (moon !== undefined) {
    const body = ecs.body(state, moon);
    ctx.fillStyle = '#fff4d6';
    ctx.shadowColor = '#fff4d6';
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.arc(body.x, body.y + climbed * 0.15, body.w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  const hillY = GROUND - (LEVEL_H - H) + climbed * 0.7;
  ctx.fillStyle = '#a5b5bf';
  for (const entity of ofKind(state, 'hill').filter(hill => ecs.scenery(state, hill).band === 0)) {
    const slot = ecs.scenery(state, entity).slot ?? 0;
    const hillX = slot * 300 - ((cam * 0.15) % 300);
    ctx.beginPath();
    ctx.ellipse(hillX, hillY, 170, 100, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.fillStyle = '#86a08b';
  for (const entity of ofKind(state, 'hill').filter(hill => ecs.scenery(state, hill).band === 1)) {
    const slot = ecs.scenery(state, entity).slot ?? 0;
    const hillX = slot * 300 - ((cam * 0.3) % 300);
    ctx.beginPath();
    ctx.ellipse(hillX + 150, hillY, 130, 70, 0, Math.PI, 0);
    ctx.fill();
  }
  for (const entity of ofKind(state, 'cloud')) drawCloud(ctx, state, entity, cam, climbed, time);
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  entity: ecs.Entity,
  cam: number,
  climbed: number,
  time: number
) {
  const cloud = ecs.scenery(state, entity);
  const body = ecs.body(state, entity);
  const depth = cloud.far ? 0.25 : 0.5;
  const x = mod(body.x - cam * depth + time * depth * 0.1, CLOUD_SPAN) - CLOUD_MARGIN;
  if (x > W + CLOUD_MARGIN) return;
  const y = body.y + climbed * (depth - 0.1);
  const size = cloud.size ?? 1;
  const puffs = new Path2D();
  for (const [dx, dy, r] of PUFFS) {
    puffs.moveTo(x + (dx + r) * size, y + dy * size);
    puffs.arc(x + dx * size, y + dy * size, r * size, 0, Math.PI * 2);
  }
  const shade = ctx.createLinearGradient(0, y - 38 * size, 0, y + 8 * size);
  const alpha = cloud.far ? 0.6 : 1.3;
  shade.addColorStop(0, `rgba(250,248,242,${0.55 * alpha})`);
  shade.addColorStop(0.6, `rgba(222,230,238,${0.4 * alpha})`);
  shade.addColorStop(1, `rgba(150,170,196,${0.3 * alpha})`);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 60 * size, y - 60 * size, 130 * size, 68 * size);
  ctx.clip();
  ctx.fillStyle = shade;
  ctx.shadowColor = `rgba(235,240,245,${0.35 * alpha})`;
  ctx.shadowBlur = 12 * size;
  ctx.fill(puffs);
  ctx.restore();
}

const mod = (value: number, by: number) => ((value % by) + by) % by;

export function drawVignette(ctx: CanvasRenderingContext2D, state: GameState) {
  if (!ofKind(state, 'vignette').length) return;
  const vignette = ctx.createRadialGradient(W / 2, H / 2, H / 3, W / 2, H / 2, W / 1.5);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}
