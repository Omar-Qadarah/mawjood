import { defineConfig } from 'playwright/test';

const baseURL = 'http://127.0.0.1:8992';

export default defineConfig({
    testDir: './tests/e2e',
    workers: 1,
    use: {
        baseURL,
        browserName: 'chromium',
        channel: process.env.MAWJOOD_E2E_BROWSER_CHANNEL,
        trace: 'retain-on-failure',
    },
    webServer: {
        command: 'php tests/e2e/serve.php' + (process.env.MAWJOOD_DASHBOARD_FIXTURES === '1' ? ' --dashboard' : ''),
        url: baseURL + '/up',
        reuseExistingServer: false,
        timeout: process.env.MAWJOOD_DASHBOARD_FIXTURES === '1' ? 600000 : 60000,
    },
});
