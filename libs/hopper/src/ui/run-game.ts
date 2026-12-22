import { Effect } from 'effect';
import { step } from '../data/game';
import type { GameState, Input, Platform } from '../data/types';
import { ATTACK, GRAB, JUMP, LEFT, RIGHT } from './input';
import { draw } from './render/draw';
import { loadGame, saveGame, storage, type Slot } from './save';
import { burst, dust, Particle, updateParticles } from './render/particles';

const nextFrame = Effect.callback<void>(resume => {
  const id = requestAnimationFrame(() => resume(Effect.void));
  return Effect.sync(() => cancelAnimationFrame(id));
});

const listenToKeys = (onKey: (code: string, pressed: boolean) => void) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const handler = (pressed: boolean) => (e: KeyboardEvent) => {
        if ([...LEFT, ...RIGHT, ...JUMP, ...ATTACK, ...GRAB].includes(e.code)) e.preventDefault();
        onKey(e.code, pressed);
      };
      const onDown = handler(true);
      const onUp = handler(false);
      window.addEventListener('keydown', onDown);
      window.addEventListener('keyup', onUp);
      return { onDown, onUp };
    }),
    ({ onDown, onUp }) =>
      Effect.sync(() => {
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
      })
  );

const exposeForDev = (hook: () => object) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      if (import.meta.env.DEV) Object.assign(window, { hopper: hook() });
    }),
    () => Effect.sync(() => delete (window as { hopper?: unknown }).hopper)
  );

export interface Control {
  paused: boolean;
  onStatus?: (status: GameState['status']) => void;
  onNext?: () => void;
}
const snapshot = (s: GameState) => ({
  dead: s.enemies.map(e => e.dead),
  got: s.coins.map(c => c.got),
  status: s.status,
  hearts: s.player.hearts,
  score: s.score,
  key: s.key.got,
  ground: s.player.ground,
  vy: s.player.vy,
  hurt: s.player.hurt,
  x: s.player.x,
  y: s.player.y,
});

function effects(s: GameState, before: ReturnType<typeof snapshot>, particles: Particle[], t: number) {
  let shake = 0;
  s.enemies.forEach((e, i) => {
    if (!e.dead || before.dead[i]) return;
    burst(particles, e.x + 12, e.y + 12, '#f15bb5', 18);
    shake = 4;
  });
  s.coins.forEach((c, i) => {
    if (c.got && !before.got[i]) burst(particles, c.x + 8, c.y + 8, '#7de2d1', 10);
  });
  if (s.status === 'win' && before.status !== 'win') {
    burst(particles, s.portalX + 30, s.portalY - 40, '#7de2d1', 36);
    shake = Math.max(shake, 4);
  }
  if (s.key.got && !before.key) {
    burst(particles, s.key.x + 10, s.key.y + 10, '#ffd166', 28);
    shake = Math.max(shake, 5);
  }
  const p = s.player;
  if (p.hurt > before.hurt) shake = 7;
  if (Math.abs(p.x - before.x) > 60 || Math.abs(p.y - before.y) > 60) {
    burst(particles, before.x + p.w / 2, before.y + p.h, '#c9b6ff', 14);
    burst(particles, p.x + p.w / 2, p.y + p.h, '#c9b6ff', 14);
  }
  const feet = p.x + p.w / 2;
  if (p.ground && !before.ground && before.vy > 2) dust(particles, feet, p.y + p.h, 8);
  if (!p.ground && before.ground) dust(particles, feet, p.y + p.h, 4);
  if (p.ground && p.run > 0.6 && p.vx && t % 9 === 0) dust(particles, feet - p.facing * 6, p.y + p.h, 1);
  return shake;
}

export const runGame = (g: CanvasRenderingContext2D, slot: Slot, control: Control) =>
  Effect.gen(function* () {
    let state = yield* loadGame(slot);
    control.onStatus?.(state.status);
    let t = 0;
    let save = false;
    let platform: Platform | undefined;
    let shake = 0;
    const particles: Particle[] = [];
    const down = new Set<string>();
    const held: Partial<Input> = {};
    yield* listenToKeys((code, pressed) => {
      if (pressed) down.add(code);
      else down.delete(code);
      if (!pressed || code !== 'Enter' || state.status === 'play' || control.paused) return;
      if (state.status === 'win' && control.onNext) return control.onNext();
      state = slot.fresh();
      control.onStatus?.(state.status);
      platform = undefined;
      save = true;
    });

    const advance = () => {
      if (control.paused) {
        down.clear();
        return;
      }
      const before = snapshot(state);
      step(state, {
        left: LEFT.some(k => down.has(k)),
        right: RIGHT.some(k => down.has(k)),
        jump: JUMP.some(k => down.has(k)),
        attack: ATTACK.some(k => down.has(k)),
        grab: GRAB.some(k => down.has(k)),
        ...held,
      });
      if (state.status !== before.status) control.onStatus?.(state.status);
      shake = Math.max(shake, effects(state, before, particles, t));
      const p = state.player;
      const standingOn = p.ground
        ? [...state.platforms, state.shelf].find(b => p.y + p.h === b.y && p.x < b.x + b.w && p.x + p.w > b.x)
        : undefined;
      if (standingOn && standingOn !== platform) {
        platform = standingOn;
        save = true;
      }
      updateParticles(particles);
      draw(g, state, t++, particles, shake, !!control.onNext);
      save ||=
        state.status !== before.status ||
        state.player.hearts !== before.hearts ||
        state.score !== before.score ||
        t % 30 === 0;
      shake *= 0.85;
      if (shake < 0.3) shake = 0;
    };
    const tick = Effect.sync(advance);

    yield* exposeForDev(() => ({
      state: () => state,
      held,
      run: (frames: number, input: Partial<Input> = {}) => {
        Object.assign(held, input);
        for (let f = 0; f < frames && state.status === 'play'; f++) advance();
        for (const k of Object.keys(input)) delete held[k as keyof Input];
        save = true;
        return state;
      },
    }));

    return yield* nextFrame.pipe(
      Effect.andThen(tick),
      Effect.andThen(
        Effect.suspend(() => {
          if (!save) return Effect.void;
          save = false;
          return saveGame(slot, state);
        })
      ),
      Effect.forever
    );
  }).pipe(Effect.scoped, Effect.provide(storage));
