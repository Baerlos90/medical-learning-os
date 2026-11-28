import { defineConfig, devices } from '@playwright/test';

// E2E sulla build di produzione (service worker incluso).
// Prima volta: `npx playwright install chromium`. In alternativa PW_CHROME_PATH=percorso di Chrome.
const executablePath = process.env.PW_CHROME_PATH || undefined;

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4174/', launchOptions: { executablePath, args: ['--no-sandbox'] } },
  webServer: {
    command: 'npm run build && npx vite preview --port 4174 --strictPort',
    port: 4174,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 860 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    // Motore di Safari: `npx playwright install webkit` poi `npm run e2e:webkit`
    ...(process.env.PW_WEBKIT ? [{ name: 'iphone-webkit', use: { ...devices['iPhone 14'], launchOptions: {} } }] : []),
  ],
});
