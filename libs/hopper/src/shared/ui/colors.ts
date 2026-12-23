// muted mid-tones: lighter than the dark player, darker than the sky, each kind told apart by hue and edge
export const STYLE = {
  ground: { top: '#7b8a86', bottom: '#4b5755', edge: '#b9cbb8' },
  stone: { top: '#7b8a86', bottom: '#4b5755', edge: '#b9cbb8' },
  slab: { top: '#85879c', bottom: '#525467', edge: '#c9c4dc' },
  ledge: { top: '#a3aeb8', bottom: '#66727e', edge: '#eef2f4' },
  pillar: { top: '#958a7c', bottom: '#5c544b', edge: '#d8cbb0' },
  moss: { top: '#6c8c6e', bottom: '#405a44', edge: '#a8c99a' },
  ice: { top: '#a9c8d8', bottom: '#6d94ab', edge: '#f4fafc' },
} as const;

const HOLE_COLORS = ['#9b5de5', '#2ec4b6', '#f15bb5', '#fee440'];
export const holeColor = (i: number) => HOLE_COLORS[i % HOLE_COLORS.length];
