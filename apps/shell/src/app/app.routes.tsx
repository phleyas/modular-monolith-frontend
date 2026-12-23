import { airQualityRoutes } from '@frontend/air-quality';
import { hopperRoutes } from '@frontend/hopper';
import { lazyTitled, Titled } from '@frontend/shared';
import { Navigate, RouteObject } from 'react-router-dom';
import { Home } from '../ui/home';
import { App } from './app';

export const appRoutes: RouteObject[] = [
  {
    element: <App />,
    children: [
      {
        path: 'home',
        element: (
          <Titled title="Ignacio Köstner - Home">
            <Home />
          </Titled>
        ),
      },
      {
        path: 'trending-repositories',
        lazy: lazyTitled(
          'Köstner - Trending GitHub Repositories',
          async () => (await import('@frontend/repositories')).RepositoriesTable
        ),
      },
      { path: 'air-quality', children: airQualityRoutes },
      { path: 'hopper', children: hopperRoutes },
      { index: true, element: <Navigate to="/air-quality" replace /> },
      { path: '*', element: <Navigate to="/home" replace /> },
    ],
  },
];
