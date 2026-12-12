import { defineConfig } from '@playwright/test';
const DB = process.env.E2E_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/rft_e2e';
export default defineConfig({
  testDir: 'e2e', globalSetup: './e2e/global-setup.ts', workers: 1, timeout: 60_000, reporter: 'list',
  use: { baseURL: 'http://localhost:5173', trace: 'off', screenshot: 'only-on-failure', launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {} },
  webServer: [
    { command: 'npm run start -w @rft/api', url: 'http://localhost:3100/api/health', reuseExistingServer: false, timeout: 60_000,
      env: { PORT: '3100', DATABASE_URL: DB, JWT_SECRET: 'e2e-secret-e2e-secret-e2e-secret-1234', AUTH_RATE_LIMIT: '1000', NODE_ENV: 'test', FRONTEND_URL: 'http://localhost:5173', CRON_SECRET: 'e2e-cron-secret-123456' } },
    { command: 'npm run dev -w @rft/web -- --port 5173', url: 'http://localhost:5173', reuseExistingServer: false, env: { VITE_PROXY: 'http://localhost:3100' } },
  ],
});
