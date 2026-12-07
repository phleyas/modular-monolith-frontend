import { Route } from '@effect/ui';

const to = <T extends string>(tag: T) => () => ({ _tag: tag, params: {}, search: {} }) as const;

export const AppRoute = Route.union(
  {
    Trending: Route.make('/tabs/trending-repositories'),
    AirQuality: Route.make('/tabs/air-quality'),
  },
  Route.redirect('/*', to('Trending'))
);
