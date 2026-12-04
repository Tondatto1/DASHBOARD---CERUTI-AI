import { defineConfig } from '@playwright/test';

if (process.env.CRM_E2E_DATABASE_NAME !== 'ceruti_crm_e2e') {
  throw new Error('CRM_E2E_DATABASE_NAME_MUST_BE_CERUTI_CRM_E2E');
}

function localUrl(name, fallback, allowedPorts) {
  const value = process.env[name] || fallback;
  let url;
  try { url = new URL(value); } catch { throw new Error(`${name}_INVALID`); }
  const host = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'http:' || !host || !allowedPorts.includes(Number(url.port))) {
    throw new Error(`${name}_MUST_BE_LOOPBACK`);
  }
  return url;
}

const dashboardUrl = localUrl('CRM_E2E_BASE_URL', 'http://127.0.0.1:3000', [3000]);
const apiTarget = localUrl('VITE_API_PROXY_TARGET', 'http://127.0.0.1:3101', [3101]);

export default defineConfig({
  testDir: './e2e/crm',
  testMatch: '**/*.spec.mjs',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: dashboardUrl.origin,
    browserName: 'chromium',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 3000',
    url: dashboardUrl.origin,
    reuseExistingServer: false,
    env: { ...process.env, VITE_API_PROXY_TARGET: apiTarget.origin },
    timeout: 30_000,
  },
});
