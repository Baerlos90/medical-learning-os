import { defineConfig } from '@playwright/test';

// Test della versione desktop (Electron). Prima: `npm run build:desktop`.
export default defineConfig({
  testDir: 'e2e-desktop',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
});
