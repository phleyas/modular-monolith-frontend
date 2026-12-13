import { Redirect, titled } from '@frontend/shared';
import { lazy } from 'solid-js';

export const airQualityRoutes = [
  { path: '/', component: () => <Redirect to="/air-quality/dashboard" /> },
  {
    path: '/dashboard',
    component: lazy(async () => ({
      default: titled('Köstner - Air quality - Dashboard', (await import('./ui/dashboard')).Dashboard),
    })),
  },
  {
    path: '/sensors',
    component: lazy(async () => ({
      default: titled('Köstner - Air quality - Sensors', (await import('./ui/sensors-table')).SensorsTable),
    })),
  },
  {
    path: '/locations',
    component: lazy(async () => ({
      default: titled('Köstner - Air quality - Locations', (await import('./ui/locations-table')).LocationsTable),
    })),
  },
];
