const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  timeout: 60 * 1000,
  expect: {
    timeout: 10 * 1000
  },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: './playwright-report' }]
  ],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1280, height: 800 },
    video: {
      mode: 'retain-on-failure',
      size: { width: 640, height: 400 }
    },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        ...(process.env.CI ? { channel: 'chrome' } : {})
      }
    }
  ],
  webServer: {
    command: 'node serve-build.js',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30 * 1000
  }
});
