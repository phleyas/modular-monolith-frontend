import { nxE2EPreset } from '@nx/cypress/plugins/cypress-preset';
import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    ...nxE2EPreset(import.meta.filename, {
      cypressDir: 'src',
      webServerCommands: {
        default: 'bunx nx run shell-mobile:serve',
        production: 'bunx nx run shell-mobile:serve-static',
      },
      ciWebServerCommand: 'bunx nx run shell-mobile:serve-static',
      ciBaseUrl: 'http://localhost:4200',
    }),
    baseUrl: 'http://localhost:4200',
  },
});
