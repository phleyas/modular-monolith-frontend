import { Config, Context, Effect, Layer } from 'effect';

export class ApiConfig extends Context.Service<ApiConfig, { readonly basePath: string }>()('@hopper/ApiConfig') {
  static readonly layer = Layer.effect(
    ApiConfig,
    Effect.gen(function* () {
      const basePath = yield* Config.String('VITE_API_BASE_URL').pipe(
        Config.withDefault(import.meta.env.DEV ? 'http://localhost:5000' : 'https://api.ignaciokoestner.de')
      );
      return { basePath };
    })
  );
  static readonly testLayer = Layer.succeed(ApiConfig, { basePath: 'http://test.invalid' });
}
