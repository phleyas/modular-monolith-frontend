import { airQualityRoutes } from '@frontend/air-quality';
import { Redirect, titled } from '@frontend/shared';
import { createRouter } from '@solidjs/router';
import { lazy } from 'solid-js';
import { Home } from '../ui/home';

export const appRoutes = [
  { path: '/', component: () => <Redirect to="/air-quality" /> },
  { path: '/home', component: titled('Ignacio Köstner - Home', Home) },
  {
    path: '/trending-repositories',
    component: lazy(async () => ({
      default: titled('Köstner - Trending GitHub Repositories', (await import('@frontend/repositories')).RepositoriesTable),
    })),
  },
  { path: '/air-quality', children: airQualityRoutes },
  { path: '*', component: () => <Redirect to="/home" /> },
];

export const Router = createRouter({ routes: appRoutes });
