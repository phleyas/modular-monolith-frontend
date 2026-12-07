import type { CapacitorConfig } from '@capacitor/cli';

// 10.0.2.2 is the Android emulator's alias for the host machine.
const config: CapacitorConfig = {
  appId: 'com.ignaciokoestner.app',
  appName: 'shell-mobile',
  webDir: '../../dist/apps/shell-mobile/browser',
  // eslint-disable-next-line sonarjs/no-hardcoded-ip
  server: { cleartext: true, androidScheme: 'http', allowNavigation: ['10.0.2.2'] },
};

export default config;
