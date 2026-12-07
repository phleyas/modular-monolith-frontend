import { usePageTitle } from '@frontend/shared';
import { ComponentType } from 'react';
import { Navigate, RouteObject } from 'react-router-dom';

const titled = (title: string, load: () => Promise<ComponentType>) => async () => {
  const Page = await load();
  return {
    Component: () => {
      usePageTitle(title);
      return <Page />;
    },
  };
};

export const airQualityRoutes: RouteObject[] = [
  { index: true, element: <Navigate to="dashboard" replace /> },
  {
    path: 'dashboard',
    lazy: titled('Köstner - Air quality - Dashboard', async () => (await import('./ui/dashboard')).Dashboard),
  },
  {
    path: 'sensors',
    lazy: titled('Köstner - Air quality - Sensors', async () => (await import('./ui/sensors-table')).SensorsTable),
  },
  {
    path: 'locations',
    lazy: titled(
      'Köstner - Air quality - Locations',
      async () => (await import('./ui/locations-table')).LocationsTable
    ),
  },
];
