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
import { GameState, Player } from '../../../../shared/data/types';

const API =
  import.meta.env.VITE_API_BASE_URL ??
  (import.meta.env.DEV ? 'http://localhost:5000' : 'https://api.ignaciokoestner.de');
const CLIENT = 'hopper:client';
const RETRY_MS = 3000;

const Indices = Schema.Array(Schema.Int);
// between players, as text; each sends its own player every step, the host also sends the world
export const PeerMessage = Schema.Union([
  Schema.TaggedStruct('player', {
    player: Player,
    cooldown: Schema.Finite,
    // the pose state the game keeps outside the player, so the other player's kicks, waves and pushes show
    kick: Schema.Boolean,
    wave: Schema.optional(Schema.Finite),
    push: Schema.Boolean,
    got: Indices,
    killed: Indices,
    key: Schema.Boolean,
  }),
  Schema.TaggedStruct('world', { state: GameState }),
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

// the guest takes the host's world but keeps its own player (and so its hearts), sword, points and win or loss
export function applyWorld(state: GameState, world: GameState) {
  const { player, cooldown, grabbed, score } = state;
  const status = state.status === 'play' && world.status === 'win' ? 'win' : state.status;
  // what the guest took stays taken until the host hears of it, so it can't be taken twice
  const coins = world.coins.map((gem, i) => ({ ...gem, got: gem.got || !!state.coins[i]?.got }));
  const enemies = world.enemies.map((enemy, i) => (state.enemies[i]?.dead ? state.enemies[i] : enemy));
  const key = { ...world.key, got: world.key.got || state.key.got };
  merge(state, { ...world, player, cooldown, grabbed, score, status, coins, enemies, key });
}

// what the guest took is gone from the host's world too; the points stay the guest's
export function applyGuest(state: GameState, moves: Moves) {
  for (const i of moves.got) if (state.coins[i]) state.coins[i].got = true;
  if (moves.key) state.key.got = true;
  for (const i of moves.killed) if (state.enemies[i]) state.enemies[i].dead = true;
}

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
