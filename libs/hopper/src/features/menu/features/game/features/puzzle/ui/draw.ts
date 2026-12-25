import { drawPlatform } from '../../../../../../../shared/ui/platform';
import { GROUND } from '../../../../../../../shared/data/constants';
import { overlaps } from '../../../../../../../shared/data/rules';
import type { Box, Cube, GameState } from '../../../../../../../shared/data/types';

function drawCube(ctx: CanvasRenderingContext2D, box: Box, color: string, time: number) {
  const y = box.y + Number((box as Cube).held) * Math.sin(time / 8) * 1.5;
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

// `solids`: the shelf and cubes too, unless the 3D world draws them
export function drawPuzzle(ctx: CanvasRenderingContext2D, state: GameState, time: number, solids = true) {
  const { plates, gate, cubes, open } = state;
  const color = open ? '#7de2d1' : '#ff9d3d';
  if (solids) drawPlatform(ctx, state.shelf, time);
  const pressed = plates.map(plate => cubes.some(cube => !cube.held && overlaps(cube, plate)));
  plates.forEach((plate, i) => {
    ctx.fillStyle = '#23262b';
    ctx.fillRect(plate.x - 4, plate.y + 2, plate.w + 8, 4);
    ctx.fillStyle = pressed[i] ? '#7de2d1' : '#c9731f';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = pressed[i] ? 12 : 0;
    ctx.fillRect(plate.x, plate.y + (pressed[i] ? 3 : 0), plate.w, pressed[i] ? 3 : 4);
    ctx.shadowBlur = 0;
  });
  const shelfEdgeX = state.shelf.x + state.shelf.w - 4;
  const wires = [
    [
      [plates[0].x + plates[0].w, plates[0].y + plates[0].h - 1],
      [plates[0].x + plates[0].w, GROUND - 1],
      [gate.x + gate.w / 2, GROUND - 1],
    ],
    [
      [plates[1].x + plates[1].w, plates[1].y + 6],
      [shelfEdgeX, plates[1].y + 6],
      [shelfEdgeX, GROUND - 1],
      [gate.x + gate.w / 2, GROUND - 1],
    ],
    [
      [gate.x + gate.w / 2, GROUND - 1],
      [state.portalX + 30, GROUND - 1],
      [state.portalX + 30, state.portalY - 1],
    ],
  ];
  const lit = [pressed[0], pressed[1], state.key.got];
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
  ctx.fillStyle = '#33383e';
  ctx.fillRect(gate.x - 4, gate.y, gate.w + 8, 8);
  ctx.fillRect(gate.x - 4, GROUND - 6, gate.w + 8, 6);
  if (!open) {
    ctx.fillStyle = `rgba(255,157,61,${0.35 + Math.sin(time / 5) * 0.1})`;
    ctx.shadowColor = '#ff9d3d';
    ctx.shadowBlur = 14;
    ctx.fillRect(gate.x + 3, gate.y + 8, gate.w - 6, gate.h - 14);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,230,180,0.8)';
    for (let y = gate.y + ((time * 2) % 24); y < GROUND - 8; y += 24) ctx.fillRect(gate.x + 3, y, gate.w - 6, 2);
  }
  if (solids) for (const puzzleCube of cubes) drawCube(ctx, puzzleCube, color, time);
}
