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
      const handler = (pressed: boolean) => (event: KeyboardEvent) => {
        if ([...LEFT, ...RIGHT, ...JUMP, ...ATTACK, ...GRAB].includes(event.code)) event.preventDefault();
        onKey(event.code, pressed);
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

export type Hud = { status: GameState['status']; ended: boolean; score: number; hearts: number; goal: number };

export interface Control {
  paused: boolean;
  onHud?: (hud: Hud) => void;
  onNext?: () => void;
  touch?: Partial<Record<keyof Input, boolean>>;
}
const snapshot = (state: GameState) => ({
  dead: state.enemies.map(enemy => enemy.dead),
  got: state.coins.map(gem => gem.got),
  status: state.status,
  hearts: state.player.hearts,
  score: state.score,
  key: state.key.got,
  ground: state.player.ground,
  vy: state.player.vy,
  hurt: state.player.hurt,
  x: state.player.x,
  y: state.player.y,
});

function effects(state: GameState, before: ReturnType<typeof snapshot>, particles: Particle[], frame: number) {
  let shake = 0;
  state.enemies.forEach((enemy, i) => {
    if (!enemy.dead || before.dead[i]) return;
    burst(particles, enemy.x + 12, enemy.y + 12, '#f15bb5', 18);
    shake = 4;
  });
  state.coins.forEach((gem, i) => {
    if (gem.got && !before.got[i]) burst(particles, gem.x + 8, gem.y + 8, '#7de2d1', 10);
  });
  if (state.status === 'win' && before.status !== 'win') {
    burst(particles, state.portalX + 30, state.portalY - 40, '#7de2d1', 36);
    shake = Math.max(shake, 4);
  }
  if (state.key.got && !before.key) {
    burst(particles, state.key.x + 10, state.key.y + 10, '#ffd166', 28);
    shake = Math.max(shake, 5);
  }
  const player = state.player;
  if (player.hurt > before.hurt) shake = 7;
  if (Math.abs(player.x - before.x) > 60 || Math.abs(player.y - before.y) > 60) {
    burst(particles, before.x + player.w / 2, before.y + player.h, '#c9b6ff', 14);
    burst(particles, player.x + player.w / 2, player.y + player.h, '#c9b6ff', 14);
  }
  const feet = player.x + player.w / 2;
  if (player.ground && !before.ground && before.vy > 2) dust(particles, feet, player.y + player.h, 8);
  if (!player.ground && before.ground) dust(particles, feet, player.y + player.h, 4);
  if (player.ground && player.run > 0.6 && player.vx && frame % 9 === 0)
    dust(particles, feet - player.facing * 6, player.y + player.h, 1);
  return shake;
}

export const runGame = (ctx: CanvasRenderingContext2D, slot: Slot, control: Control) =>
  Effect.gen(function* () {
    let state = yield* loadGame(slot);
    let shown = '';
    let time = 0;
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
      platform = undefined;
      save = true;
    });

    const advance = () => {
      if (control.paused) {
        down.clear();
        return;
      }
      const before = snapshot(state);
      const touch = control.touch ?? {};
      step(state, {
        left: !!touch.left || LEFT.some(keyName => down.has(keyName)),
        right: !!touch.right || RIGHT.some(keyName => down.has(keyName)),
        jump: !!touch.jump || JUMP.some(keyName => down.has(keyName)),
        attack: !!touch.attack || ATTACK.some(keyName => down.has(keyName)),
        grab: !!touch.grab || GRAB.some(keyName => down.has(keyName)),
        ...held,
      });
      shake = Math.max(shake, effects(state, before, particles, time));
      const player = state.player;
      const standingOn = player.ground
        ? [...state.platforms, state.shelf].find(
            platform =>
              player.y + player.h === platform.y &&
              player.x < platform.x + platform.w &&
              player.x + player.w > platform.x
          )
        : undefined;
      if (standingOn && standingOn !== platform) {
        platform = standingOn;
        save = true;
      }
      updateParticles(particles);
      const ended = draw(ctx, state, time++, particles, shake);
      const hud: Hud = {
        status: state.status,
        ended,
        score: state.score,
        hearts: state.player.hearts,
        goal: state.key.got ? 2 : Number(state.open),
      };
      if (JSON.stringify(hud) !== shown) {
        shown = JSON.stringify(hud);
        control.onHud?.(hud);
      }
      save ||=
        state.status !== before.status ||
        state.player.hearts !== before.hearts ||
        state.score !== before.score ||
        time % 30 === 0;
      shake *= 0.85;
      if (shake < 0.3) shake = 0;
    };
    const tick = Effect.sync(advance);

    yield* exposeForDev(() => ({
      state: () => state,
      held,
      run: (frames: number, input: Partial<Input> = {}) => {
        Object.assign(held, input);
        for (let frame = 0; frame < frames && state.status === 'play'; frame++) advance();
        for (const keyName of Object.keys(input)) delete held[keyName as keyof Input];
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
