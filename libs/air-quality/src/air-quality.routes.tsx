import { lazyTitled } from '@frontend/shared';
import { Navigate, RouteObject } from 'react-router-dom';

export const airQualityRoutes: RouteObject[] = [
  { index: true, element: <Navigate to="dashboard" replace /> },
  {
    path: 'dashboard',
    lazy: lazyTitled('Köstner - Air quality - Dashboard', async () => (await import('./ui/dashboard')).Dashboard),
  },
  {
    path: 'map',
    lazy: lazyTitled('Köstner - Air quality - Map', async () => (await import('./ui/air-quality-map')).AirQualityMap),
  },
  {
    path: 'sensors',
    lazy: lazyTitled('Köstner - Air quality - Sensors', async () => (await import('./ui/sensors-table')).SensorsTable),
  },
  {
    path: 'locations',
    lazy: lazyTitled(
      'Köstner - Air quality - Locations',
      async () => (await import('./ui/locations-table')).LocationsTable
    ),
  },
];
