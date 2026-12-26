import { Effect } from 'effect';
import { tick } from './game';
import * as ecs from '../../../../shared/ecs/world';
import { attackOf } from './features/player/data/systems';
import { grabAction } from './features/puzzle/data/systems';
import { isPushing, overlaps, slideOf } from '../../../../shared/data/rules';
import type { GameState, Input, LevelDef, Platform, Player } from '../../../../shared/data/types';
import { ATTACK, GRAB, JUMP, LEFT, MENU, RIGHT, WAVE } from './features/controls/input';
import { listenToKeys } from './features/controls/keyboard';
import { advanceView, draw } from './draw';
import { loadGame, saveGame, type Slot } from './save';
import { burst, dust, Particle, updateParticles } from './features/scenery/particles';
import {
  applyGuest,
  applyWorld,
  claim,
  leads,
  merge,
  type PeerMessage,
  type RelayMessage,
} from './multiplayer';
import { HopperRelay } from './hopper-relay';

const STEP_MS = 1000 / 60;
const WORLD_EVERY = 3;
// the level the other player was last heard on, kept across levels
let peerLevel: string | undefined;
const LEVEL_EVERY = 60;
const indicesOf = <T>(items: T[], was: boolean[], now: (item: T) => boolean) =>
  items.flatMap((item, i) => (now(item) && !was[i] ? [i] : []));
const MAX_STEPS = 5;
const JITTER_MS = 1;

export const stepsDue = (behind: number, frameMs: number) => {
  const whole = Math.round(frameMs / STEP_MS) * STEP_MS;
  const snapped = Math.abs(frameMs - whole) < JITTER_MS ? whole : frameMs;
  const capped = Math.min(behind + snapped, MAX_STEPS * STEP_MS);
  const steps = Math.max(0, Math.floor((capped + JITTER_MS) / STEP_MS));
  return { steps, behind: capped - steps * STEP_MS };
};

const nextFrame = Effect.callback<number>(resume => {
  const id = requestAnimationFrame(now => resume(Effect.succeed(now)));
  return Effect.sync(() => cancelAnimationFrame(id));
});

const exposeForDev = (hook: () => object) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      if (import.meta.env.DEV) Object.assign(window, { hopper: hook() });
    }),
    () => Effect.sync(() => delete (window as { hopper?: unknown }).hopper)
  );

export type Hud = {
  status: GameState['status'];
  ended: boolean;
  score: number;
  hearts: number;
  goal: number;
  done: number;
  total: number;
  grab?: 'grab' | 'drop';
  attack?: 'kick' | 'slash';
  hz?: number;
  follow?: LevelDef;
};

// each plate, the gem and the portal is a goal; the plates and the gem can be done in any order, so: how many are
// done, out of how many, and the nearest one still to do
export const goalOf = (state: Pick<GameState, 'open' | 'key' | 'plates' | 'cubes' | 'player' | 'status'>) => {
  const { player } = state;
  const away = (box: { x: number; y: number }) => Math.hypot(box.x - player.x, box.y - player.y);
  const pressed = (plate: GameState['plates'][number]) =>
    state.open || state.cubes.some(cube => !cube.held && overlaps(cube, plate));
  const left = [
    ...state.plates.filter(plate => !pressed(plate)).map(plate => ({ goal: 0, away: away(plate) })),
    ...(state.key.got ? [] : [{ goal: 1, away: away(state.key) }]),
  ].sort((a, b) => a.away - b.away);
  const total = state.plates.length + 2;
  return { goal: left[0]?.goal ?? 2, done: total - 1 - left.length + Number(state.status === 'win'), total };
};

const RATE_SAMPLES = 30;
export const refreshRate = (gapsMs: number[]) => {
  const sorted = [...gapsMs].sort((a, b) => a - b);
  return Math.round(1000 / sorted[Math.floor(sorted.length / 2)]);
};
const INTERPOLATE_ABOVE_HZ = 65;
const TELEPORT = 60;

type Moved = { x: number; y: number };
const movers = (state: GameState): Moved[] => {
  const sim = ecs.simOf(state);
  return [ecs.player(sim), ...ecs.ledges(sim), ...ecs.enemies(sim), ...ecs.cubes(sim)];
};

export interface Control {
  paused: boolean;
  onHud?: (hud: Hud) => void;
  onNext?: () => void;
  onFollow?: (def: LevelDef) => void;
  onPause?: (paused: boolean) => void;
  touch?: Partial<Record<keyof Input, boolean>>;
}
export const pause = (control: Control, paused: boolean) => {
  control.paused = paused;
  control.touch = {};
  control.onPause?.(paused);
};
const snapshot = (state: GameState) => ({
  dead: state.enemies.map(enemy => enemy.dead),
  got: state.coins.map(gem => gem.got),
  status: state.status,
  hearts: state.player.hearts,
  score: state.score,
  key: state.key.got,
  held: state.cubes.map(cube => cube.held),
  cubeX: state.cubes.map(cube => cube.x),
  ground: state.player.ground,
  vy: state.player.vy,
  hurt: state.player.hurt,
  x: state.player.x,
  y: state.player.y,
});

function worldEffects(state: GameState, before: ReturnType<typeof snapshot>, particles: Particle[]) {
  let shake = 0;
  state.enemies.forEach((enemy, i) => {
    if (!enemy.dead || before.dead[i]) return;
    burst(particles, enemy.x + 12, enemy.y + 12, '#f15bb5', 18);
    shake = 4;
  });
  state.coins.forEach((gem, i) => {
    if (gem.got && !before.got[i]) burst(particles, gem.x + 8, gem.y + 8, '#7de2d1', 10);
  });
  if (state.key.got && !before.key) {
    burst(particles, state.key.x + 10, state.key.y + 10, '#ffd166', 28);
    shake = Math.max(shake, 5);
  }
  return shake;
}

function effects(state: GameState, before: ReturnType<typeof snapshot>, particles: Particle[], frame: number) {
  let shake = worldEffects(state, before, particles);
  if (state.status === 'win' && before.status !== 'win') {
    burst(particles, state.portalX + 30, state.portalY - 40, '#7de2d1', 36);
    shake = Math.max(shake, 4);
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
    let hz = 60;
    let lastPositions: [Moved, number, number][] = [];
    const particles: Particle[] = [];
    const level = slot.def.id;
    let since = Date.now();
    let relayHost = true;
    let peerSince: number | undefined;
    const leading = () => leads(since, peerSince, relayHost);
    let peerDef: LevelDef | undefined;
    const opened = Date.now();
    // the other player's level when this one opened: if they stay on it (say, retrying), this player doesn't go back
    const left = peerLevel;
    let followed = false;
    let other: Player | undefined;
    let otherCooldown = 0;
    let borrowed = false;
    let moves = { got: [] as number[], killed: [] as number[], key: false };
    const mine = new Map<number, number>();
    const onRelay = (message: RelayMessage) => {
      other = undefined;
      peerSince = undefined;
      if (message._tag === 'role') relayHost = message.host;
      else if (!message.here) peerDef = peerLevel = undefined;
    };
    const onLevel = (message: Extract<PeerMessage, { _tag: 'level' }>) => {
      peerDef = message.def.id === level ? undefined : message.def;
      // both moved on, or just met: whoever opened their level last goes to the other's
      const moved = peerDef && peerDef.id !== left;
      if (moved && !followed && control.onFollow && !leads(opened, Date.now() - message.opened, relayHost)) {
        followed = true;
        control.onFollow(message.def);
      }
    };
    const onPeer = (message: PeerMessage) => {
      peerLevel = message._tag === 'level' ? message.def.id : message.level;
      if (message._tag === 'level') return onLevel(message);
      if (message.level !== level) {
        other = undefined;
        peerSince = undefined;
        return;
      }
      peerDef = undefined;
      if (message._tag === 'world') {
        if (leading() || message.state.status !== 'play') return;
        if (borrowed) {
          const was = snapshot(state);
          applyWorld(state, message.state, mine);
          shake = Math.max(shake, worldEffects(state, was, particles));
        } else {
          const cubes = message.state.cubes.map(cube => ({ ...cube, held: false }));
          merge(state, { ...message.state, player: slot.fresh().player, cubes, cooldown: 0, score: 0, status: 'play' });
          platform = undefined;
        }
        borrowed = true;
        return;
      }
      other = merge(other ?? { ...message.player }, message.player);
      otherCooldown = message.cooldown;
      peerSince = Date.now() - message.played;
      if (leading()) {
        const was = snapshot(state);
        applyGuest(state, message);
        shake = Math.max(shake, worldEffects(state, was, particles));
      }
    };
    const relay = yield* HopperRelay;
    const link = yield* relay.connect(onRelay, onPeer);
    const down = new Set<string>();
    const held: Partial<Input> = {};
    yield* listenToKeys((code, pressed) => {
      if (pressed) down.add(code);
      else down.delete(code);
      if (pressed && MENU.includes(code)) return pause(control, !control.paused);
      if (!pressed || code !== 'Enter' || state.status === 'play' || control.paused) return;
      if (state.status === 'win' && peerDef && control.onFollow) return control.onFollow(peerDef);
      if (state.status === 'win' && control.onNext) return control.onNext();
      state = slot.fresh();
      platform = undefined;
      save = true;
      borrowed = false;
      since = Date.now();
    });

    const advance = () => {
      if (control.paused) {
        down.clear();
        return;
      }
      const before = snapshot(state);
      lastPositions = movers(state).map(body => [body, body.x, body.y]);
      const touch = control.touch ?? {};
      tick(
        state,
        {
          left: !!touch.left || LEFT.some(keyName => down.has(keyName)),
          right: !!touch.right || RIGHT.some(keyName => down.has(keyName)),
          jump: !!touch.jump || JUMP.some(keyName => down.has(keyName)),
          attack: !!touch.attack || ATTACK.some(keyName => down.has(keyName)),
          grab: !!touch.grab || GRAB.some(keyName => down.has(keyName)),
          wave: !!touch.wave || WAVE.some(keyName => down.has(keyName)),
          ...held,
        },
        other ? [{ player: other, cooldown: otherCooldown }] : []
      );
      shake = Math.max(shake, effects(state, before, particles, time));
      moves.got.push(...indicesOf(state.coins, before.got, gem => gem.got));
      moves.killed.push(...indicesOf(state.enemies, before.dead, enemy => enemy.dead));
      moves.key ||= state.key.got && !before.key;
      const cubes = state.cubes.flatMap((cube, i) =>
        cube.held || before.held[i] || (cube.x !== before.cubeX[i] && (isPushing(state.player) || slideOf(cube) !== 0))
          ? [{ i, cube }]
          : []
      );
      for (const { i } of cubes) claim(mine, i);
      link.send({
        _tag: 'player',
        level,
        played: Date.now() - since,
        player: state.player,
        cooldown: state.cooldown,
        ...moves,
        cubes,
      });
      moves = { got: [], killed: [], key: false };
      if (leading() && time % WORLD_EVERY === 0) link.send({ _tag: 'world', level, state });
      if (time % LEVEL_EVERY === 0) link.send({ _tag: 'level', def: slot.def, opened: Date.now() - opened });
      const player = state.player;
      const sim = ecs.simOf(state);
      const standingOn = player.ground
        ? ecs.ledges(sim).find(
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
      const ended = advanceView(state);
      time++;
      const hud: Hud = {
        status: state.status,
        ended,
        score: state.score,
        hearts: state.player.hearts,
        ...goalOf(state),
        grab: grabAction(ecs.simOf(state)),
        attack: attackOf(state.player),
        hz,
        follow: peerDef,
      };
      const hudText = JSON.stringify(hud);
      if (hudText !== shown) {
        shown = hudText;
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
    let last: number | undefined;
    let behind = 0;
    const gaps: number[] = [];
    const render = (alpha: number) => {
      const moved =
        alpha < 1 ? lastPositions.filter(([body, x, y]) => Math.hypot(body.x - x, body.y - y) < TELEPORT) : [];
      const now = moved.map(([body]) => [body.x, body.y]);
      for (const [body, x, y] of moved)
        Object.assign(body, { x: x + (body.x - x) * alpha, y: y + (body.y - y) * alpha });
      draw(ctx, state, time, particles, shake, alpha, other && { player: other, cooldown: otherCooldown });
      moved.forEach(([body], i) => Object.assign(body, { x: now[i][0], y: now[i][1] }));
    };
    const onFrame = (now: number) =>
      Effect.sync(() => {
        const gap = now - (last ?? now - STEP_MS);
        last = now;
        gaps.push(gap);
        if (gaps.length > RATE_SAMPLES) gaps.shift();
        if (gaps.length === RATE_SAMPLES && time % RATE_SAMPLES === 0) hz = refreshRate(gaps);
        const due = stepsDue(behind, gap);
        behind = due.behind;
        for (let i = 0; i < due.steps; i++) advance();
        if (control.paused) return;
        render(hz > INTERPOLATE_ABOVE_HZ ? Math.min(1, Math.max(0, behind / STEP_MS)) : 1);
      });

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
      Effect.andThen(onFrame),
      Effect.andThen(
        Effect.suspend(() => {
          if (!save || borrowed) return Effect.void;
          save = false;
          return saveGame(slot, state);
        })
      ),
      Effect.forever
    );
  }).pipe(Effect.scoped);
