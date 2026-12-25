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
export const PeerMessage = Schema.Union([
  Schema.TaggedStruct('player', {
    level: Schema.String,
    played: Schema.Finite,
    player: Player,
    cooldown: Schema.Finite,
    kick: Schema.Boolean,
    wave: Schema.optional(Schema.Finite),
    push: Schema.Boolean,
    got: Indices,
    killed: Indices,
    key: Schema.Boolean,
    cubes: Schema.Array(Schema.Struct({ i: Schema.Int, cube: Cube })),
  }),
  Schema.TaggedStruct('world', { level: Schema.String, state: GameState }),
  Schema.TaggedStruct('level', { def: LevelDef, opened: Schema.Finite }),
]);
export type PeerMessage = typeof PeerMessage.Type;
type Moves = Extract<PeerMessage, { _tag: 'player' }>;
const RelayMessage = Schema.Union([
  Schema.TaggedStruct('role', { host: Schema.Boolean }),
  Schema.TaggedStruct('peer', { here: Schema.Boolean }),
]);
export type RelayMessage = typeof RelayMessage.Type;
const decodePeer = Schema.decodeUnknownOption(Schema.fromJsonString(PeerMessage));
const decodeRelay = Schema.decodeUnknownOption(Schema.fromJsonString(RelayMessage));

const clientId = () => {
  const saved = sessionStorage.getItem(CLIENT);
  if (saved) return saved;
  const id = crypto.randomUUID();
  sessionStorage.setItem(CLIENT, id);
  return id;
};

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;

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
const HEARD_WITHIN = 20;
export const claim = (mine: Map<number, number>, i: number) => mine.set(i, HEARD_WITHIN);

export function applyWorld(state: GameState, world: GameState, mine = new Map<number, number>()) {
  const { player, cooldown, grabbed, score, status } = state;
  const coins = world.coins.map((gem, i) => ({ ...gem, got: gem.got || !!state.coins[i]?.got }));
  const enemies = world.enemies.map((enemy, i) => (state.enemies[i]?.dead ? state.enemies[i] : enemy));
  const key = { ...world.key, got: world.key.got || state.key.got };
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

export function applyGuest(state: GameState, moves: Moves) {
  for (const i of moves.got) if (state.coins[i]) state.coins[i].got = true;
  if (moves.key) state.key.got = true;
  for (const i of moves.killed) if (state.enemies[i]) state.enemies[i].dead = true;
  for (const { i, cube } of moves.cubes)
    if (state.cubes[i] && !state.cubes[i].held) Object.assign(state.cubes[i], cube, { held: false });
}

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
