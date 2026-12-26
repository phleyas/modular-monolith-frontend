import { Context, Effect, Layer, Option, Scope } from 'effect';
import { ApiConfig } from '../../../../shared/data/api-config';
import { decodePeerMessage, decodeRelayMessage, type PeerMessage, type RelayMessage } from './multiplayer';

const CLIENT = 'hopper:client';

export type RelayLink = {
  readonly send: (message: PeerMessage) => void;
  readonly close: () => void;
};

const clientId = () => {
  const saved = sessionStorage.getItem(CLIENT);
  if (saved) return saved;
  const id = crypto.randomUUID();
  sessionStorage.setItem(CLIENT, id);
  return id;
};

export class HopperRelay extends Context.Service<
  HopperRelay,
  {
    readonly connect: (
      onRelay: (message: RelayMessage) => void,
      onPeer: (message: PeerMessage) => void
    ) => Effect.Effect<RelayLink, never, Scope.Scope>;
  }
>()('@hopper/HopperRelay') {
  static readonly layer = Layer.effect(
    HopperRelay,
    Effect.gen(function* () {
      const { basePath } = yield* ApiConfig;

      const connect = (
        onRelay: (message: RelayMessage) => void,
        onPeer: (message: PeerMessage) => void
      ) =>
        Effect.acquireRelease(
          Effect.sync(() => {
            let socket: WebSocket | undefined;
            let retry: ReturnType<typeof setTimeout> | undefined;
            let closed = false;
            const open = () => {
              socket = new WebSocket(`${basePath.replace(/^http/, 'ws')}/hopper/ws?id=${clientId()}`);
              socket.binaryType = 'arraybuffer';
              socket.onmessage = ({ data }) => {
                if (typeof data === 'string') {
                  const message = decodePeerMessage(data);
                  if (Option.isSome(message)) onPeer(message.value);
                } else {
                  const message = decodeRelayMessage(new TextDecoder().decode(data));
                  if (Option.isSome(message)) onRelay(message.value);
                }
              };
              socket.onclose = () => {
                onRelay({ _tag: 'role', host: true });
                if (!closed) retry = setTimeout(open, 3000);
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

      return HopperRelay.of({ connect });
    })
  ).pipe(Layer.provide(ApiConfig.layer));
}