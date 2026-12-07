import { defineConfig } from 'playwright/test';

const baseURL = 'http://127.0.0.1:8892';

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
        command: 'php tests/e2e/serve.php',
        url: baseURL + '/up',
        reuseExistingServer: false,
    },
});
