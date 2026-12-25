import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests (AGENTS.md, "Test levels"): the real UI, API and PostgreSQL together.
 * Ports 8081 and 5174, so a local studio on :8080 / :5173 keeps running. See e2e/README.md.
 */
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:5174', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: './e2e/backend.sh',
      url: 'http://localhost:8081/actuator/health',
      timeout: 240_000,
      reuseExistingServer: !process.env.CI,
      stdout: 'pipe',
    },
    {
      command: 'npx vite --port 5174 --strictPort --bypass-lock', // a dev Vite of this project may run alongside
      url: 'http://localhost:5174',
      env: { STUDIO_API: 'http://localhost:8081' },
      timeout: 60_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
})
