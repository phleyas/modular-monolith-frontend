import type { Box, Hole, Pit as LevelPit, Platform } from '../../../shared/level/types';
import { GROUND, W } from '../../../shared/level/constants';
import { type Entity, type GameState, type Session } from '../components';
import { idleInput } from '../components/input/input';
import { CLOUD_COUNT, HILL_SLOTS, STAR_COUNT, type Scenery } from '../components/scenery/scenery';

let nextId = 1;
const id = () => nextId++;
export const resetIds = () => {
  nextId = 1;
};
export const bumpIds = (state: GameState) => {
  for (const key of Object.keys(state.components.body)) nextId = Math.max(nextId, Number(key) + 1);
};

export const bodyOf = (box: Box) => ({ x: box.x, y: box.y, w: box.w, h: box.h });

const born = (state: GameState) => {
  const entity = id();
  state.entities.push(entity);
  return entity;
};

const drawable = (state: GameState, entity: Entity) => {
  state.components.render[String(entity)] = true;
};

export function spawnPlayer(state: GameState, box: Box & Partial<{ vx: number; vy: number; facing: number }>): Entity {
  const entity = born(state);
  const key = String(entity);
  state.components.player[key] = true;
  state.components.body[key] = bodyOf(box);
  state.components.velocity[key] = { vx: box.vx ?? 0, vy: box.vy ?? 0 };
  state.components.facing[key] = { value: box.facing ?? 1 };
  state.components.grounded[key] = { on: false };
  state.components.locomotion[key] = { walk: 0, run: 0 };
  state.components.health[key] = { hearts: 3, hurt: 0 };
  state.components.hang[key] = { frames: 0 };
  state.components.input[key] = idleInput();
  drawable(state, entity);
  return entity;
}

export function spawnEnemy(
  state: GameState,
  box: Box & Partial<{ vx: number; vy: number; speed: number; dir: number; timer: number; alert: number }>
): Entity {
  const entity = born(state);
  const key = String(entity);
  state.components.enemy[key] = {
    speed: box.speed ?? 0.5,
    dir: box.dir ?? -1,
    mode: 'patrol',
    timer: box.timer ?? 60,
    alert: box.alert ?? 0,
  };
  state.components.body[key] = bodyOf(box);
  state.components.velocity[key] = { vx: box.vx ?? 0, vy: box.vy ?? 0 };
  drawable(state, entity);
  return entity;
}

export function spawnPickup(state: GameState, box: Box, kind: 'gem' | 'key'): Entity {
  const entity = born(state);
  const key = String(entity);
  state.components[kind][key] = true;
  state.components.pickup[key] = { got: false };
  state.components.body[key] = bodyOf(box);
  drawable(state, entity);
  return entity;
}

export function spawnCrate(state: GameState, box: Box & Partial<{ vy: number; held: boolean }>): Entity {
  const entity = born(state);
  const key = String(entity);
  state.components.crate[key] = { held: !!box.held };
  state.components.body[key] = bodyOf(box);
  state.components.velocity[key] = { vx: 0, vy: box.vy ?? 0 };
  drawable(state, entity);
  return entity;
}

export function spawnPlatform(state: GameState, platform: Platform, shelf = false): Entity {
  const entity = born(state);
  const key = String(entity);
  state.components.platform[key] = { kind: platform.kind };
  state.components.body[key] = bodyOf(platform);
  state.components.solid[key] = true;
  if (shelf) state.components.shelf[key] = true;
  drawable(state, entity);
  return entity;
}

export function spawnPlate(state: GameState, plate: Box): Entity {
  const entity = born(state);
  const key = String(entity);
  state.components.plate[key] = true;
  state.components.body[key] = bodyOf(plate);
  drawable(state, entity);
  return entity;
}

export function spawnGate(state: GameState, gate: Box): Entity {
  const entity = born(state);
  const key = String(entity);
  state.components.gate[key] = true;
  state.components.solid[key] = true;
  state.components.body[key] = bodyOf(gate);
  drawable(state, entity);
  return entity;
}

export function spawnHole(state: GameState, hole: Hole): Entity {
  const entity = born(state);
  state.components.hole[String(entity)] = { from: { ...hole.from }, to: { ...hole.to } };
  drawable(state, entity);
  return entity;
}

export function spawnPit(state: GameState, pit: LevelPit): Entity {
  const entity = born(state);
  const key = String(entity);
  state.components.pit[key] = { kind: pit.kind ?? 'void' };
  state.components.body[key] = { x: pit.x, y: GROUND, w: pit.w, h: 30 };
  drawable(state, entity);
  return entity;
}

export function spawnPortal(state: GameState, x: number, y: number): Entity {
  const entity = born(state);
  const key = String(entity);
  state.components.portal[key] = true;
  state.components.body[key] = { x, y, w: 0, h: 0 };
  drawable(state, entity);
  return entity;
}

const dress = (state: GameState, entity: Entity, item: Scenery, box?: Box) => {
  const key = String(entity);
  state.components.scenery[key] = item;
  if (box) state.components.body[key] = bodyOf(box);
  drawable(state, entity);
  return entity;
};

export function spawnScenery(state: GameState) {
  const place = (item: Scenery, box?: Box) => dress(state, born(state), item, box);
  place({ kind: 'sky' });
  for (let i = 0; i < STAR_COUNT; i++)
    place({ kind: 'star', r: 0.5 + (i % 3) * 0.5 }, { x: (i * 97) % W, y: (i * 53) % 200, w: 2, h: 2 });
  place({ kind: 'moon' }, { x: 540, y: 70, w: 56, h: 56 });
  for (const band of [0, 1])
    for (const slot of HILL_SLOTS) place({ kind: 'hill', band, slot }, { x: slot * 300, y: 0, w: 340, h: 200 });
  for (let i = 0; i < CLOUD_COUNT; i++)
    place(
      { kind: 'cloud', size: 0.65 + (i % 3) * 0.2, far: i % 2 === 0 },
      { x: i * 270 + ((i * 137) % 120), y: 45 + ((i * 61) % 80), w: 130, h: 68 }
    );
  place({ kind: 'vignette' });
}

export function spawnParticle(
  state: GameState,
  particle: { x: number; y: number; vx: number; vy: number; life: number; size: number; color: string; glow: boolean }
): Entity {
  return dress(
    state,
    born(state),
    {
      kind: 'particle',
      vx: particle.vx,
      vy: particle.vy,
      life: particle.life,
      max: particle.life,
      color: particle.color,
      glow: particle.glow,
      size: particle.size,
    },
    { x: particle.x, y: particle.y, w: particle.size, h: particle.size }
  );
}

export function spawnSession(state: GameState, init: Partial<Session> = {}): Entity {
  const entity = born(state);
  state.components.session[String(entity)] = {
    score: init.score ?? 0,
    status: init.status ?? 'play',
    cooldown: init.cooldown ?? 0,
    grabbed: init.grabbed ?? false,
    open: init.open ?? false,
    frame: init.frame,
    input: init.input,
    w: init.w,
    top: init.top,
    realm: init.realm,
  };
  return entity;
}

export { emptyComponents, emptyState } from '../components';
