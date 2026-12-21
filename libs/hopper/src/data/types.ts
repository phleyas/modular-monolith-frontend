export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type PlatformKind = 'ground' | 'stone' | 'slab' | 'ledge' | 'pillar' | 'moss' | 'ice';
export interface Platform extends Box {
  kind: PlatformKind;
}
export type EnemyMode = 'patrol' | 'chase' | 'windup' | 'lunge' | 'recover';
export interface Enemy extends Box {
  vx: number;
  speed: number;
  dir: number;
  mode: EnemyMode;
  timer: number;
  alert: number;
  dead: boolean;
}
export interface Player extends Box {
  vx: number;
  vy: number;
  ground: boolean;
  facing: number;
  walk: number;
  run: number;
}
export interface Coin extends Box {
  got: boolean;
}
export interface Cube extends Box {
  vy: number;
  held: boolean;
}
export type Status = 'play' | 'dead' | 'win';
export interface GameState {
  player: Player;
  platforms: Platform[];
  enemies: Enemy[];
  coins: Coin[];
  key: Coin;
  cubes: Cube[];
  plates: Box[];
  shelf: Platform;
  gate: Box;
  open: boolean;
  grabbed: boolean;
  cooldown: number;
  score: number;
  status: Status;
}
export interface Input {
  left: boolean;
  right: boolean;
  jump: boolean;
  attack: boolean;
  grab: boolean;
}
