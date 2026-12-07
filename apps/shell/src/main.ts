import './styles.css';
import { Router } from '@effect/ui';
import { BrowserHost, BrowserRouter } from '@effect/ui/html';
import { AirQualityApi } from '@frontend/air-quality';
import { Effect, Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { App } from './app';
import { AppRoute } from './routes';

declare const API_BASE_URL: string;
declare const API_BASE_URL_LOCAL: string;

const host = BrowserHost.mount(App, Router.props(AppRoute), document.getElementById('app') as HTMLElement).pipe(
  Layer.provide([
    BrowserRouter.layer({ routes: AppRoute }),
    FetchHttpClient.layer,
    AirQualityApi.layer(import.meta.env.DEV ? API_BASE_URL_LOCAL : API_BASE_URL),
  ])
);

Effect.runFork(Layer.launch(host));
