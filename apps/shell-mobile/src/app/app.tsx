import { AirQualityProvider, Dashboard } from '@frontend/air-quality';
import { RepositoriesTable } from '@frontend/repositories';
import {
  IonApp,
  IonContent,
  IonFooter,
  IonHeader,
  IonLabel,
  IonPage,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useState } from 'react';

type Tab = 'trending-repositories' | 'air-quality';

const TITLES: Record<Tab, string> = { 'trending-repositories': 'Trending Repositories', 'air-quality': 'Air Quality' };

export function App() {
  const [tab, setTab] = useState<Tab>('trending-repositories');

  return (
    <IonApp>
      <IonPage>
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
          <IonToolbar>
            <IonSegment value={tab} onIonChange={e => setTab(e.detail.value as Tab)}>
              <IonSegmentButton value="trending-repositories">
                <IonLabel>Repos</IonLabel>
              </IonSegmentButton>
              <IonSegmentButton value="air-quality">
                <IonLabel>Air Quality</IonLabel>
              </IonSegmentButton>
            </IonSegment>
          </IonToolbar>
        </IonFooter>
      </IonPage>
    </IonApp>
  );
}
