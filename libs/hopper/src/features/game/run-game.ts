import { Effect } from 'effect';
import { tick } from './sim/game';
import * as ecs from './data/world';
import { attackOf } from './components/kick/system';
import { grabAction } from './components/crate/system';
import { overlaps } from '../../shared/level/rules';
import { isPushing, slideOf } from './data/state';
import type { Input, LevelDef, Realm } from '../../shared/level/types';
import type { Body, GameState, Hero, Status } from './data/world';
import { MENU } from './features/controls/data/input';
import { listenToKeys } from './features/controls/data/keyboard';
import { clearKeys, pollInput, pressKey, releaseKey } from './components/input/system';
import type { World } from './components/render/scenery/world';
import { renderSystem } from './components/render/system';
import { loadGame, saveGame, type Slot } from './session/save';
import { burst, dust, scenerySystem } from './components/scenery/system';
import {
  applyGuest,
  applyWorld,
  claim,
  leads,
  merge,
  type PeerMessage,
  type RelayMessage,
} from './session/multiplayer';
import { HopperRelay } from './session/hopper-relay';

const STEP_MS = 1000 / 60;
const WORLD_EVERY = 3;
// the level the other player was last heard on, kept across levels
let peerLevel: string | undefined;
// the levels this player has been on: the partner still being on one of them is no reason to go back
const visited = new Set<string>();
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

const dropLocalHolds = (state: ecs.GameState) => {
  for (const cube of ecs.cratesOf(state)) {
    const item = ecs.crate(state, cube);
    if (item.holder === ecs.REMOTE_HOLDER) continue;
    item.held = false;
    delete item.holder;
  }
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

export type Travel = { realm: Realm; x: number; pitX?: number };

export type Hud = {
  status: Status;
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
export const goalOf = (state: GameState) => {
  const player = ecs.body(state, ecs.playerOf(state));
  const away = (box: { x: number; y: number }) => Math.hypot(box.x - player.x, box.y - player.y);
  const plates = ecs.platesOf(state);
  const cubes = ecs.cratesOf(state);
  const pressed = (plate: ecs.Entity) =>
    ecs.session(state).open ||
    cubes.some(cube => !ecs.crate(state, cube).held && overlaps(ecs.body(state, cube), ecs.body(state, plate)));
  const left = [
    ...plates.filter(plate => !pressed(plate)).map(plate => ({ goal: 0, away: away(ecs.body(state, plate)) })),
    ...(ecs.pickup(state, ecs.keyEntity(state)).got
      ? []
      : [{ goal: 1, away: away(ecs.body(state, ecs.keyEntity(state))) }]),
  ].sort((a, b) => a.away - b.away);
  const total = plates.length + 2;
  return {
    goal: left[0]?.goal ?? 2,
    done: total - 1 - left.length + Number(ecs.session(state).status === 'win'),
    total,
  };
};

const RATE_SAMPLES = 30;
export const refreshRate = (gapsMs: number[]) => {
  const sorted = [...gapsMs].sort((a, b) => a - b);
  return Math.round(1000 / sorted[Math.floor(sorted.length / 2)]);
};
const INTERPOLATE_ABOVE_HZ = 65;
const TELEPORT = 60;

type Moved = { x: number; y: number };
const movers = (state: GameState): Moved[] => [
  ecs.body(state, ecs.playerOf(state)),
  ...ecs.platformsOf(state).map(platform => ecs.body(state, platform)),
  ecs.body(state, ecs.shelfOf(state)),
  ...ecs.enemiesOf(state).map(enemy => ecs.body(state, enemy)),
  ...ecs.cratesOf(state).map(cube => ecs.body(state, cube)),
];

export interface Control {
  paused: boolean;
  onHud?: (hud: Hud) => void;
  onNext?: () => void;
  onFollow?: (def: LevelDef) => void;
  onTravel?: (travel: Travel, state: GameState) => void;
  onPause?: (paused: boolean) => void;
  touch?: Partial<Record<keyof Input, boolean>>;
}
export const pause = (control: Control, paused: boolean) => {
  control.paused = paused;
  control.touch = {};
  control.onPause?.(paused);
};
const snapshot = (state: GameState) => ({
  dead: ecs.enemiesOf(state).map(enemy => ecs.has(state, enemy, 'dead')),
  got: ecs.gemsOf(state).map(gem => ecs.pickup(state, gem).got),
  status: ecs.session(state).status,
  hearts: ecs.health(state, ecs.playerOf(state)).hearts,
  score: ecs.session(state).score,
  key: ecs.pickup(state, ecs.keyEntity(state)).got,
  held: ecs.cratesOf(state).map(cube => ecs.crate(state, cube).held),
  cubeX: ecs.cratesOf(state).map(cube => ecs.body(state, cube).x),
  ground: ecs.grounded(state, ecs.playerOf(state)).on,
  vy: ecs.velocity(state, ecs.playerOf(state)).vy,
  hurt: ecs.health(state, ecs.playerOf(state)).hurt,
  x: ecs.body(state, ecs.playerOf(state)).x,
  y: ecs.body(state, ecs.playerOf(state)).y,
});

function worldEffects(state: GameState, before: ReturnType<typeof snapshot>) {
  let shake = 0;
  ecs.enemiesOf(state).forEach((enemy, i) => {
    if (!ecs.has(state, enemy, 'dead') || before.dead[i]) return;
    burst(state, ecs.body(state, enemy).x + 12, ecs.body(state, enemy).y + 12, '#f15bb5', 18);
    shake = 4;
  });
  ecs.gemsOf(state).forEach((gem, i) => {
    if (ecs.pickup(state, gem).got && !before.got[i])
      burst(state, ecs.body(state, gem).x + 8, ecs.body(state, gem).y + 8, '#7de2d1', 10);
  });
  if (ecs.pickup(state, ecs.keyEntity(state)).got && !before.key) {
    burst(
      state,
      ecs.body(state, ecs.keyEntity(state)).x + 10,
      ecs.body(state, ecs.keyEntity(state)).y + 10,
      '#ffd166',
      28
    );
    shake = Math.max(shake, 5);
  }
  return shake;
}

function effects(state: GameState, before: ReturnType<typeof snapshot>, frame: number) {
  let shake = worldEffects(state, before);
  if (ecs.session(state).status === 'win' && before.status !== 'win') {
    const portal = ecs.portal(ecs.simOf(state));
    burst(state, (portal?.x ?? 0) + 30, (portal?.y ?? 0) - 40, '#7de2d1', 36);
    shake = Math.max(shake, 4);
  }
  const player = ecs.heroOf(state, ecs.playerOf(state));
  if (player.health.hurt > before.hurt) shake = 7;
  if (Math.abs(player.body.x - before.x) > 60 || Math.abs(player.body.y - before.y) > 60) {
    burst(state, before.x + player.body.w / 2, before.y + player.body.h, '#c9b6ff', 14);
    burst(state, player.body.x + player.body.w / 2, player.body.y + player.body.h, '#c9b6ff', 14);
  }
  const feet = player.body.x + player.body.w / 2;
  if (player.grounded.on && !before.ground && before.vy > 2) dust(state, feet, player.body.y + player.body.h, 8);
  if (!player.grounded.on && before.ground) dust(state, feet, player.body.y + player.body.h, 4);
  if (player.grounded.on && player.locomotion.run > 0.6 && player.velocity.vx && frame % 9 === 0)
    dust(state, feet - player.facing.value * 6, player.body.y + player.body.h, 1);
  return shake;
}

// the hero just left a random level: the app opens the next one
const leaveFor = (state: GameState, was: Status, control: Control) => {
  const { travel } = ecs.session(state);
  if (travel && was !== 'travel') control.onTravel?.(travel, state);
};

export const runGame = (world: World, slot: Slot, control: Control) =>
  Effect.gen(function* () {
    let state = yield* loadGame(slot);
    // a key let go while the previous level was closing never reported its release
    clearKeys();
    let shown = '';
    let time = 0;
    let save = false;
    let platform: Body | undefined;
    let shake = 0;
    let hz = 60;
    let lastPositions: [Moved, number, number][] = [];
    const level = slot.def.id;
    let since = Date.now();
    let relayHost = true;
    let peerSince: number | undefined;
    const leading = () => leads(since, peerSince, relayHost);
    let peerDef: LevelDef | undefined;
    const opened = Date.now();
    // the other player's level when this one opened: if they stay on it (say, retrying), this player doesn't go back
    const left = peerLevel;
    const passed = new Set(visited);
    visited.add(level);
    let followed = false;
    let other: Hero | undefined;
    let otherCooldown = 0;
    let borrowed = false;
    let moves = { got: [] as number[], killed: [] as number[], key: false };
    const mine = new Map<number, number>();
    const onRelay = (message: RelayMessage) => {
      other = undefined;
      peerSince = undefined;
      if (message._tag === 'role') relayHost = message.host;
      else if (!message.here) {
        peerDef = peerLevel = undefined;
        visited.clear();
        visited.add(level);
      }
    };
    const onLevel = (message: Extract<PeerMessage, { _tag: 'level' }>) => {
      peerDef = message.def.id === level || passed.has(message.def.id) ? undefined : message.def;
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
        if (leading() || ecs.session(message.state as GameState).status !== 'play') return;
        if (borrowed) {
          const was = snapshot(state);
          applyWorld(state, message.state as GameState, mine);
          shake = Math.max(shake, worldEffects(state, was));
        } else {
          const incoming = structuredClone(message.state as GameState);
          applyWorld(state, incoming, mine);
          dropLocalHolds(state);
          Object.assign(ecs.session(state), { cooldown: 0, score: 0, status: 'play' as const });
          platform = undefined;
        }
        borrowed = true;
        return;
      }
      other = merge(other ?? { ...(message.player as Hero) }, message.player as Hero);
      otherCooldown = message.cooldown;
      peerSince = Date.now() - message.played;
      if (leading()) {
        const was = snapshot(state);
        applyGuest(state, message);
        shake = Math.max(shake, worldEffects(state, was));
      }
    };
    const relay = yield* HopperRelay;
    const link = yield* relay.connect(onRelay, onPeer);
    const held: Partial<Input> = {};
    yield* listenToKeys((code, pressed) => {
      if (pressed) pressKey(code);
      else releaseKey(code);
      if (pressed && MENU.includes(code)) return pause(control, !control.paused);
      if (!pressed || code !== 'Enter' || ['play', 'travel'].includes(ecs.session(state).status) || control.paused)
        return;
      if (ecs.session(state).status === 'win' && peerDef && control.onFollow) return control.onFollow(peerDef);
      if (ecs.session(state).status === 'win' && control.onNext) return control.onNext();
      state = slot.fresh();
      platform = undefined;
      save = true;
      borrowed = false;
      since = Date.now();
    });

    const advance = () => {
      if (control.paused) {
        clearKeys();
        return;
      }
      const before = snapshot(state);
      lastPositions = movers(state).map(body => [body, body.x, body.y]);
      tick(state, pollInput(control.touch ?? {}, held), other ? [{ player: other, cooldown: otherCooldown }] : []);
      shake = Math.max(shake, effects(state, before, time));
      leaveFor(state, before.status, control);
      moves.got.push(...indicesOf(ecs.gemsOf(state), before.got, gem => ecs.pickup(state, gem).got));
      moves.killed.push(...indicesOf(ecs.enemiesOf(state), before.dead, enemy => ecs.has(state, enemy, 'dead')));
      moves.key ||= ecs.pickup(state, ecs.keyEntity(state)).got && !before.key;
      const cubes = ecs.cratesOf(state).flatMap((cube, i) =>
        ecs.crate(state, cube).held ||
        before.held[i] ||
        (ecs.body(state, cube).x !== before.cubeX[i] &&
          (isPushing(state, ecs.playerOf(state)) || slideOf(state, cube) !== 0))
          ? [
              {
                i,
                cube: {
                  body: { ...ecs.body(state, cube) },
                  velocity: { ...ecs.velocity(state, cube) },
                  crate: { ...ecs.crate(state, cube) },
                },
              },
            ]
          : []
      );
      for (const { i } of cubes) claim(mine, i);
      link.send({
        _tag: 'player',
        level,
        played: Date.now() - since,
        player: ecs.heroOf(state, ecs.playerOf(state)),
        cooldown: ecs.session(state).cooldown,
        ...moves,
        cubes,
      });
      moves = { got: [], killed: [], key: false };
      if (leading() && time % WORLD_EVERY === 0) link.send({ _tag: 'world', level, state });
      if (time % LEVEL_EVERY === 0) link.send({ _tag: 'level', def: slot.def, opened: Date.now() - opened });
      const player = ecs.heroOf(state, ecs.playerOf(state));
      const sim = ecs.simOf(state);
      const standingOn = player.grounded.on
        ? ecs
            .ledges(sim)
            .find(
              platform =>
                player.body.y + player.body.h === platform.y &&
                player.body.x < platform.x + platform.w &&
                player.body.x + player.body.w > platform.x
            )
        : undefined;
      if (standingOn && standingOn !== platform) {
        platform = standingOn;
        save = true;
      }
      scenerySystem(ecs.simOf(state));
      const ended = renderSystem(ecs.simOf(state));
      time++;
      const hud: Hud = {
        status: ecs.session(state).status,
        ended,
        score: ecs.session(state).score,
        hearts: ecs.health(state, ecs.playerOf(state)).hearts,
        ...goalOf(state),
        grab: grabAction(ecs.simOf(state)),
        attack: attackOf(state, ecs.playerOf(state)),
        hz,
        follow: peerDef,
      };
      const hudText = JSON.stringify(hud);
      if (hudText !== shown) {
        shown = hudText;
        control.onHud?.(hud);
      }
      save ||=
        ecs.session(state).status !== before.status ||
        ecs.health(state, ecs.playerOf(state)).hearts !== before.hearts ||
        ecs.session(state).score !== before.score ||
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
      renderSystem(ecs.simOf(state), {
        world,
        time,
        shake,
        alpha,
        other: other && { player: other, cooldown: otherCooldown },
      });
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
        for (let frame = 0; frame < frames && ecs.session(state).status === 'play'; frame++) advance();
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
