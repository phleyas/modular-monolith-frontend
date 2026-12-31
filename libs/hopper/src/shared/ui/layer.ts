import type { GameState } from '../../features/game/data/world';

// a group of 3D objects kept in step with the ECS state; `enter` is the 0..1 win-walk progress
export type Layer = { update: (state: GameState, time: number, enter: number) => void; dispose: () => void };
