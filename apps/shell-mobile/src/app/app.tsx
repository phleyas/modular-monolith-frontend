import { Dashboard } from '@frontend/air-quality/dashboard';
import { RepositoriesTable } from '@frontend/repositories';
import { createSignal, Show } from 'solid-js';

type Tab = 'trending-repositories' | 'air-quality';

const TITLES: Record<Tab, string> = { 'trending-repositories': 'Trending Repositories', 'air-quality': 'Air Quality' };

export function App() {
  const [tab, setTab] = createSignal<Tab>('trending-repositories');

  return (
    <ion-app>
      <ion-header>
        <ion-toolbar>
          <ion-title>{TITLES[tab()]}</ion-title>
        </ion-toolbar>
      </ion-header>
      <ion-content class="ion-padding">
        <Show when={tab() === 'trending-repositories'} fallback={<Dashboard />}>
          <RepositoriesTable />
        </Show>
      </ion-content>
      <ion-footer>
        <ion-toolbar>
          <ion-segment value={tab()} onIonChange={(e: CustomEvent) => setTab(e.detail.value as Tab)}>
            <ion-segment-button value="trending-repositories">
              <ion-label>Repos</ion-label>
            </ion-segment-button>
            <ion-segment-button value="air-quality">
              <ion-label>Air Quality</ion-label>
            </ion-segment-button>
          </ion-segment>
        </ion-toolbar>
      </ion-footer>
    </ion-app>
  );
}
