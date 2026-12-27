import { drawPlatform } from '../../../../../shared/ui/platform';
import { GROUND } from '../../../../../shared/level/constants';
import { overlaps } from '../../../../../shared/level/rules';
import type { Box } from '../../../../../shared/level/types';
import type { GameState } from '../../../data/world';
import * as ecs from '../../../data/world';

function drawCube(ctx: CanvasRenderingContext2D, box: Box, color: string, time: number) {
  const y = box.y + Number((box as Box & { held?: boolean }).held) * Math.sin(time / 8) * 1.5;
  ctx.fillStyle = '#4a4f57';
  ctx.fillRect(box.x, y, box.w, box.h);
  ctx.fillStyle = '#2c3036';
  ctx.fillRect(box.x + 3, y + 3, box.w - 6, box.h - 6);
  ctx.strokeStyle = '#8b929c';
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x + 1, y + 1, box.w - 2, box.h - 2);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(box.x + box.w / 2, y + box.h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

export function drawPuzzle(ctx: CanvasRenderingContext2D, state: GameState, time: number, solids = true) {
  const shown = (entity: ecs.Entity) => ecs.has(state, entity, 'render');
  const plates = ecs.platesOf(state);
  const gate = ecs.one(state, 'gate');
  const cubes = ecs.cratesOf(state);
  const open = ecs.session(state).open;
  const color = open ? '#7de2d1' : '#ff9d3d';
  const shelf = ecs.shelfOf(state);
  const shelfBody = ecs.body(state, shelf);
  if (solids && shown(shelf)) drawPlatform(ctx, { ...shelfBody, kind: ecs.surface(state, shelf).kind }, time);
  const pressed = plates.map(plate =>
    cubes.some(cube => !ecs.crate(state, cube).held && overlaps(ecs.body(state, cube), ecs.body(state, plate)))
  );
  plates.forEach((plate, i) => {
    if (!shown(plate)) return;
    const body = ecs.body(state, plate);
    ctx.fillStyle = '#23262b';
    ctx.fillRect(body.x - 4, body.y + 2, body.w + 8, 4);
    ctx.fillStyle = pressed[i] ? '#7de2d1' : '#c9731f';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = pressed[i] ? 12 : 0;
    ctx.fillRect(body.x, body.y + (pressed[i] ? 3 : 0), body.w, pressed[i] ? 3 : 4);
    ctx.shadowBlur = 0;
  });
  const shelfEdgeX = shelfBody.x + shelfBody.w - 4;
  const plate0 = ecs.body(state, plates[0]);
  const plate1 = ecs.body(state, plates[1]);
  const gateBody = ecs.body(state, gate);
  const wires = [
    [
      [plate0.x + plate0.w, plate0.y + plate0.h - 1],
      [plate0.x + plate0.w, GROUND - 1],
      [gateBody.x + gateBody.w / 2, GROUND - 1],
    ],
    [
      [plate1.x + plate1.w, plate1.y + 6],
      [shelfEdgeX, plate1.y + 6],
      [shelfEdgeX, GROUND - 1],
      [gateBody.x + gateBody.w / 2, GROUND - 1],
    ],
    [
      [gateBody.x + gateBody.w / 2, GROUND - 1],
      [ecs.portalX(state) + 30, GROUND - 1],
      [ecs.portalX(state) + 30, ecs.portalY(state) - 1],
    ],
  ];
  const lit = [pressed[0], pressed[1], ecs.pickup(state, ecs.keyEntity(state)).got];
  const off = ['#ff9d3d', '#ff9d3d', '#e0566b'];
  ctx.lineWidth = 2;
  wires.forEach((pts, i) => {
    ctx.strokeStyle = lit[i] ? '#7de2d1' : off[i];
    ctx.globalAlpha = lit[i] ? 0.9 : 0.35;
    ctx.beginPath();
    pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
  if (shown(gate)) {
    ctx.fillStyle = '#33383e';
    ctx.fillRect(gateBody.x - 4, gateBody.y, gateBody.w + 8, 8);
    ctx.fillRect(gateBody.x - 4, GROUND - 6, gateBody.w + 8, 6);
    if (!open) {
      ctx.fillStyle = `rgba(255,157,61,${0.35 + Math.sin(time / 5) * 0.1})`;
      ctx.shadowColor = '#ff9d3d';
      ctx.shadowBlur = 14;
      ctx.fillRect(gateBody.x + 3, gateBody.y + 8, gateBody.w - 6, gateBody.h - 14);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,230,180,0.8)';
      for (let y = gateBody.y + ((time * 2) % 24); y < GROUND - 8; y += 24)
        ctx.fillRect(gateBody.x + 3, y, gateBody.w - 6, 2);
    }
  }
  if (solids)
    for (const puzzleCube of cubes.filter(shown))
      drawCube(
        ctx,
        Object.assign({ ...ecs.body(state, puzzleCube) }, { held: ecs.crate(state, puzzleCube).held }),
        color,
        time
      );
}
