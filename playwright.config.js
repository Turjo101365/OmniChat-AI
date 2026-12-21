// End-to-end tests: the built app and the real API, with a stand-in model so
// no provider keys are needed. Run: npm run build && npx playwright install chromium && npm run test:e2e
import { defineConfig, devices } from '@playwright/test';

const PORT = 5055;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /smoke\.spec\.js/ },
  ],
  webServer: {
    command: 'node server/server.js',
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      PORT: String(PORT),
      NODE_ENV: 'test',
      E2E_FAKE_MODEL: 'true',
      DB_HOST: '127.0.0.1',
      DB_PORT: '1',
      AUTH_RATE_LIMIT: '1000',
      OCR_ENABLED: 'false',
    },
  },
});
