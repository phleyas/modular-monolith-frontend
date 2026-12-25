import { Effect, Option, Schema } from 'effect';
import {
  endWave,
  isKicking,
  isPushing,
  setWave,
  startKick,
  startPushing,
  startSlash,
  stopPushing,
  waveOf,
} from '../../../../shared/data/rules';
import { Cube, GameState, LevelDef, Player } from '../../../../shared/data/types';

const API =
  import.meta.env.VITE_API_BASE_URL ??
  (import.meta.env.DEV ? 'http://localhost:5000' : 'https://api.ignaciokoestner.de');
const CLIENT = 'hopper:client';
const RETRY_MS = 3000;

const Indices = Schema.Array(Schema.Int);
// between players, as text; each sends its own player every step and its level once a second, the leader also
// sends the world; `level` is the sender's level id, so players on different levels leave each other alone
export const PeerMessage = Schema.Union([
  Schema.TaggedStruct('player', {
    level: Schema.String,
    // how long the sender has played this level, in ms; an age rather than a time, so clocks need not agree
    played: Schema.Finite,
    player: Player,
    cooldown: Schema.Finite,
    // the pose state the game keeps outside the player, so the other player's kicks, waves and pushes show
    kick: Schema.Boolean,
    wave: Schema.optional(Schema.Finite),
    push: Schema.Boolean,
    got: Indices,
    killed: Indices,
    key: Schema.Boolean,
    // the cubes this player carries or just moved, by index
    cubes: Schema.Array(Schema.Struct({ i: Schema.Int, cube: Cube })),
  }),
  Schema.TaggedStruct('world', { level: Schema.String, state: GameState }),
  // the whole level, so the other player can follow onto it; `opened` is how long ago the sender opened it, in ms
  Schema.TaggedStruct('level', { def: LevelDef, opened: Schema.Finite }),
]);
export type PeerMessage = typeof PeerMessage.Type;
type Moves = Extract<PeerMessage, { _tag: 'player' }>;
// from the relay itself, as binary, so the other player can't send them
const RelayMessage = Schema.Union([
  Schema.TaggedStruct('role', { host: Schema.Boolean }),
  Schema.TaggedStruct('peer', { here: Schema.Boolean }),
]);
export type RelayMessage = typeof RelayMessage.Type;
const decodePeer = Schema.decodeUnknownOption(Schema.fromJsonString(PeerMessage));
const decodeRelay = Schema.decodeUnknownOption(Schema.fromJsonString(RelayMessage));

// per tab and kept over a reload, so the relay can give a dropped player back their place
const clientId = () => {
  const saved = sessionStorage.getItem(CLIENT);
  if (saved) return saved;
  const id = crypto.randomUUID();
  sessionStorage.setItem(CLIENT, id);
  return id;
};

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;

// copies in place, so the drawing's caches keyed by object (camera, cloth, squish) survive every update
export function merge<T extends object>(target: T, source: T): T {
  const into = target as Json;
  const from = source as Json;
  for (const key of Object.keys(into)) if (!(key in from)) delete into[key];
  for (const [key, value] of Object.entries(from)) {
    const current = into[key];
    if (Array.isArray(value) && Array.isArray(current) && current.length === value.length)
      value.forEach((item, i) => {
        if (isObject(item) && isObject(current[i])) merge(current[i], item);
        else current[i] = item;
      });
    else if (isObject(value) && isObject(current) && !Array.isArray(value) && !Array.isArray(current))
      merge(current, value);
    else into[key] = value;
  }
  return target;
}

export const poseOf = (player: Player) => ({
  kick: isKicking(player),
  wave: waveOf(player),
  push: isPushing(player),
});

export function setPose(player: Player, { kick, wave, push }: { kick: boolean; wave?: number; push: boolean }) {
  if (kick) startKick(player);
  else startSlash(player);
  if (wave === undefined) endWave(player);
  else setWave(player, wave);
  if (push) startPushing(player);
  else stopPushing(player);
}

const HEARD_PX = 2;
// shortcut: after this many host worlds (~1 s) the host's copy wins even if it never matched, e.g. a cube that fell differently
const HEARD_WITHIN = 20;
export const claim = (mine: Map<number, number>, i: number) => mine.set(i, HEARD_WITHIN);

// the guest takes the host's world but keeps its own player (and so its hearts), sword, points and win or loss
// `mine` counts down, per cube the guest just moved, how long it keeps its own copy until the host's world agrees
export function applyWorld(state: GameState, world: GameState, mine = new Map<number, number>()) {
  const { player, cooldown, grabbed, score, status } = state;
  // what the guest took stays taken until the host hears of it, so it can't be taken twice
  const coins = world.coins.map((gem, i) => ({ ...gem, got: gem.got || !!state.coins[i]?.got }));
  const enemies = world.enemies.map((enemy, i) => (state.enemies[i]?.dead ? state.enemies[i] : enemy));
  const key = { ...world.key, got: world.key.got || state.key.got };
  // held means held by this player: the guest keeps what it carries, and what the host carries is not on its head
  const cubes = world.cubes.map((cube, i) => {
    const own = state.cubes[i];
    if (own?.held) return own;
    if (own && mine.has(i)) {
      const left = (mine.get(i) ?? 0) - 1;
      const heard = Math.abs(cube.x - own.x) <= HEARD_PX && Math.abs(cube.y - own.y) <= HEARD_PX;
      if (!heard && left > 0) {
        mine.set(i, left);
        return own;
      }
      mine.delete(i);
    }
    return { ...cube, held: false };
  });
  merge(state, { ...world, player, cooldown, grabbed, score, status, coins, enemies, key, cubes });
}

// what the guest took is gone from the host's world too; the points stay the guest's
export function applyGuest(state: GameState, moves: Moves) {
  for (const i of moves.got) if (state.coins[i]) state.coins[i].got = true;
  if (moves.key) state.key.got = true;
  for (const i of moves.killed) if (state.enemies[i]) state.enemies[i].dead = true;
  // the guest moves the cubes it carries, pushes or knocks; one the host holds stays the host's
  for (const { i, cube } of moves.cubes)
    if (state.cubes[i] && !state.cubes[i].held) Object.assign(state.cubes[i], cube, { held: false });
}

// whoever came to the level first leads it and shares its world; the relay's role only breaks a tie
export const leads = (mySince: number, theirSince: number | undefined, relayHost: boolean) =>
  theirSince === undefined || mySince < theirSince || (mySince === theirSince && relayHost);

export const connect = (onRelay: (message: RelayMessage) => void, onPeer: (message: PeerMessage) => void) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      let socket: WebSocket | undefined;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let closed = false;
      const open = () => {
        socket = new WebSocket(`${API.replace(/^http/, 'ws')}/hopper/ws?id=${clientId()}`);
        socket.binaryType = 'arraybuffer';
        socket.onmessage = ({ data }) => {
          if (typeof data === 'string') {
            const message = decodePeer(data);
            if (Option.isSome(message)) onPeer(message.value);
          } else {
            const message = decodeRelay(new TextDecoder().decode(data));
            if (Option.isSome(message)) onRelay(message.value);
          }
        };
        // cut off, the player keeps the world it has and plays on alone until the relay is back
        socket.onclose = () => {
          onRelay({ _tag: 'role', host: true });
          if (!closed) retry = setTimeout(open, RETRY_MS);
        };
      };
      if (typeof WebSocket !== 'undefined') open();
      return {
        send: (message: PeerMessage) => {
          if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
        },
        close: () => {
          closed = true;
          clearTimeout(retry);
          socket?.close();
        },
      };
    }),
    link => Effect.sync(link.close)
  );
