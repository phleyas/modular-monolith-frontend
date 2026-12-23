import { holeColor } from '../../../../../../../shared/ui/colors';
import { HOLE_W } from '../../../../../../../shared/data/level';
import type { Hole } from '../../../../../../../shared/data/types';

export function drawHoles(
  ctx: CanvasRenderingContext2D,
  holes: Hole[],
  time: number,
  near: (point: { x: number; y: number; w: number }) => boolean = () => true
) {
  const mouth = (x: number, y: number, rim: string) => {
    if (!near({ x, y, w: HOLE_W })) return;
    const centerX = x + HOLE_W / 2;
    ctx.fillStyle = '#07051a';
    ctx.beginPath();
    ctx.ellipse(centerX, y + 1, HOLE_W / 2, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.shadowColor = rim;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(centerX, y + 1, HOLE_W / 2, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 2; i++) {
      const angle = time / 12 + i * Math.PI;
      ctx.beginPath();
      ctx.ellipse(centerX, y + 1, HOLE_W / 3, 4, 0, angle, angle + 2);
      ctx.stroke();
    }
  };
  holes.forEach((hole, i) => {
    mouth(hole.from.x, hole.from.y, holeColor(i));
    mouth(hole.to.x, hole.to.y, holeColor(i));
  });
}
