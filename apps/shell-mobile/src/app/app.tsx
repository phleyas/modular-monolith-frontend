import { AirQualityProvider, Dashboard } from '@frontend/air-quality';
import { RepositoriesTable } from '@frontend/repositories';
import {
  IonApp,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonLabel,
  IonTabBar,
  IonTabButton,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { playCircle, radio } from 'ionicons/icons';
import { useState } from 'react';

type Tab = 'trending-repositories' | 'air-quality';

const TITLES: Record<Tab, string> = { 'trending-repositories': 'Trending Repositories', 'air-quality': 'Air Quality' };

export function App() {
  const [tab, setTab] = useState<Tab>('trending-repositories');

  return (
    <IonApp>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{TITLES[tab]}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {tab === 'trending-repositories' ? (
          <RepositoriesTable />
        ) : (
          <AirQualityProvider>
            <Dashboard />
          </AirQualityProvider>
        )}
      </IonContent>
      <IonFooter>
        <IonTabBar slot="bottom" selectedTab={tab} onIonTabsDidChange={e => setTab(e.detail.tab as Tab)}>
          <IonTabButton tab="trending-repositories" onClick={() => setTab('trending-repositories')}>
            <IonIcon icon={playCircle} />
            <IonLabel>Repos</IonLabel>
          </IonTabButton>
          <IonTabButton tab="air-quality" onClick={() => setTab('air-quality')}>
            <IonIcon icon={radio} />
            <IonLabel>Air Quality</IonLabel>
          </IonTabButton>
        </IonTabBar>
      </IonFooter>
    </IonApp>
  );
}
