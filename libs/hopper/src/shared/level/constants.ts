export const GROUND = 1050;
export const LEVEL_W = 4800;
export const LEVEL_H = 1080;
export const W = 640;
export const H = 360;
export const widthOf = (level: { w?: number }) => level.w ?? LEVEL_W;
// taller levels grow upwards into negative y, so the ground and everything placed on it keep their coordinates
export const topOf = (level: { top?: number }) => level.top ?? 0;
