import { lazyTitled } from '@frontend/shared';
import { RouteObject } from 'react-router-dom';

export const hopperRoutes: RouteObject[] = [
  {
    index: true,
    lazy: lazyTitled('Köstner - Gem Hopper', async () => (await import('./features/menu/ui/menu')).HopperMenu),
  },
];
