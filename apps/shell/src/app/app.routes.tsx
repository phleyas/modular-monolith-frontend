import { airQualityRoutes } from '@frontend/air-quality';
import { usePageTitle } from '@frontend/shared';
import { Navigate, RouteObject } from 'react-router-dom';
import { Home } from '../ui/home';
import { App } from './app';

function Titled({ title, children }: Readonly<{ title: string; children: React.ReactNode }>) {
  usePageTitle(title);
  return children;
}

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
        lazy: async () => {
          const { RepositoriesTable } = await import('@frontend/repositories');
          return {
            Component: () => (
              <Titled title="Köstner - Trending GitHub Repositories">
                <RepositoriesTable />
              </Titled>
            ),
          };
        },
      },
      { path: 'air-quality', children: airQualityRoutes },
      { index: true, element: <Navigate to="/air-quality" replace /> },
      { path: '*', element: <Navigate to="/home" replace /> },
    ],
  },
];
