import { usePageTitle } from '@frontend/shared';
import { Navigate, Outlet, RouteObject } from 'react-router-dom';
import { AirQualityProvider } from './state/air-quality-state';
import { Dashboard } from './ui/dashboard';
import { LocationsTable } from './ui/locations-table';
import { SensorsTable } from './ui/sensors-table';

function Titled({ title, children }: Readonly<{ title: string; children: React.ReactNode }>) {
  usePageTitle(title);
  return children;
}

export const airQualityRoutes: RouteObject[] = [
  {
    element: (
      <AirQualityProvider>
        <Outlet />
      </AirQualityProvider>
    ),
    children: [
      { index: true, element: <Navigate to="dashboard" replace /> },
      {
        path: 'dashboard',
        element: (
          <Titled title="Köstner - Air quality - Dashboard">
            <Dashboard />
          </Titled>
        ),
      },
      {
        path: 'sensors',
        element: (
          <Titled title="Köstner - Air quality - Sensors">
            <SensorsTable />
          </Titled>
        ),
      },
      {
        path: 'locations',
        element: (
          <Titled title="Köstner - Air quality - Locations">
            <LocationsTable />
          </Titled>
        ),
      },
    ],
  },
];
