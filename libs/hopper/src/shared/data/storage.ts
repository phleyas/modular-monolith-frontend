import { layerIndexedDb } from './indexed-db';

export const storage = layerIndexedDb('hopper');
export const slotKey = (levelId: string) => `hopper:save:${levelId}`;
