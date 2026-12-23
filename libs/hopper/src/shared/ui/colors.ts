export const STYLE = {
  ground: { top: '#5a5a82', bottom: '#2c2c48', edge: '#7de2d1' },
  stone: { top: '#5a5a82', bottom: '#2c2c48', edge: '#7de2d1' },
  slab: { top: '#6b5b7b', bottom: '#352a45', edge: '#e8a0bf' },
  ledge: { top: '#8a93a8', bottom: '#4a5068', edge: '#e6f6ff' },
  pillar: { top: '#7a5a4a', bottom: '#3a2a24', edge: '#ffd166' },
  moss: { top: '#3f6b4a', bottom: '#22392a', edge: '#6ee06e' },
  ice: { top: '#9fd8f0', bottom: '#4a86b0', edge: '#ffffff' },
} as const;

const HOLE_COLORS = ['#9b5de5', '#2ec4b6', '#f15bb5', '#fee440'];
export const holeColor = (i: number) => HOLE_COLORS[i % HOLE_COLORS.length];
