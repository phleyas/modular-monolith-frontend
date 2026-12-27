export function drawPortal(
  ctx: CanvasRenderingContext2D,
  time: number,
  open: boolean,
  portalX: number,
  floor: number,
  enter = 0
) {
  const portalCenterX = portalX + 30;
  const centerY = floor - 40;
  if (enter > 0.4) {
    const progress = (enter - 0.4) / 0.6;
    ctx.strokeStyle = '#7de2d1';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const ring = (progress * 1.6 - i * 0.3) % 1;
      if (ring <= 0 || progress * 1.6 < i * 0.3) continue;
      ctx.globalAlpha = (1 - ring) * 0.8;
      ctx.beginPath();
      ctx.ellipse(portalCenterX, centerY, 22 + ring * 26, 40 + ring * 34, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const color = open ? '#7de2d1' : '#e0566b';
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.fillStyle = open ? `rgba(125,226,209,${0.25 + Math.sin(time / 15) * 0.1})` : 'rgba(224,86,107,0.18)';
  ctx.beginPath();
  ctx.ellipse(portalCenterX, centerY, 22, 40, 0, 0, Math.PI * 2);
  ctx.shadowColor = color;
  ctx.shadowBlur = open ? 20 : 8;
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  if (open) {
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(portalCenterX, centerY, 12, 26, 0, time / 20, time / 20 + Math.PI * 1.4);
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(portalCenterX, centerY, 17, 34, 0, -time / 14, -time / 14 + Math.PI);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#d8fff8';
    for (let i = 0; i < 6; i++) {
      const lifeLeft = 1 - ((time / 60 + i / 6) % 1);
      const angle = i * 2.4 + time / 50;
      ctx.globalAlpha = 1 - lifeLeft;
      ctx.fillRect(
        portalCenterX + Math.cos(angle) * 30 * lifeLeft - 1,
        centerY + Math.sin(angle) * 50 * lifeLeft - 1,
        2,
        2
      );
    }
    ctx.globalAlpha = 1;
    return;
  }
  ctx.fillStyle = color;
  ctx.fillRect(portalCenterX - 8, centerY - 2, 16, 12);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(portalCenterX, centerY - 2, 5, Math.PI, 0);
  ctx.stroke();
}
