import { Route } from '@effect/ui';

const to = <T extends string>(tag: T) => () => ({ _tag: tag, params: {}, search: {} }) as const;

export const AppRoute = Route.union(
  {
    Home: Route.make('/home'),
    Trending: Route.make('/trending-repositories'),
    Dashboard: Route.make('/air-quality/dashboard'),
    Sensors: Route.make('/air-quality/sensors'),
    Locations: Route.make('/air-quality/locations'),
  },
  Route.redirect('/air-quality', to('Dashboard')),
  Route.redirect('/', to('Dashboard')),
  Route.redirect('/*', to('Home'))
);
