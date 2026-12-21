import { Effect } from 'effect';
import { initialState, step } from '../data/game';
import { ATTACK, GRAB, JUMP, LEFT, RIGHT } from './input';
import { draw } from './render/draw';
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

export const runGame = (g: CanvasRenderingContext2D) =>
  Effect.gen(function* () {
    let state = initialState();
    let t = 0;
    const particles: Particle[] = [];
    const down = new Set<string>();
    yield* listenToKeys((code, pressed) => {
      if (pressed) down.add(code);
      else down.delete(code);
      if (pressed && code === 'Enter' && state.status !== 'play') state = initialState();
    });

    const tick = Effect.sync(() => {
      const deadBefore = state.enemies.map(e => e.dead);
      const gotBefore = state.coins.map(c => c.got);
      const { ground: wasGround, vy: fallSpeed } = state.player;
      step(state, {
        left: LEFT.some(k => down.has(k)),
        right: RIGHT.some(k => down.has(k)),
        jump: JUMP.some(k => down.has(k)),
        attack: ATTACK.some(k => down.has(k)),
        grab: GRAB.some(k => down.has(k)),
      });
      state.enemies.forEach((e, i) => {
        if (e.dead && !deadBefore[i]) burst(particles, e.x + 12, e.y + 12, '#f15bb5', 14);
      });
      state.coins.forEach((c, i) => {
        if (c.got && !gotBefore[i]) burst(particles, c.x + 8, c.y + 8, '#7de2d1', 8);
      });
      const p = state.player;
      if (p.ground && !wasGround && fallSpeed > 2) dust(particles, p.x + p.w / 2, p.y + p.h, 8);
      if (!p.ground && wasGround) dust(particles, p.x + p.w / 2, p.y + p.h, 4);
      updateParticles(particles);
      draw(g, state, t++, particles);
    });

    return yield* nextFrame.pipe(Effect.andThen(tick), Effect.forever);
  }).pipe(Effect.scoped);
