import react from '@vitejs/plugin-react'
import { LikeC4VitePlugin } from 'likec4/vite-plugin'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), LikeC4VitePlugin({ workspace: 'likec4', ai: 'disabled' })],
  // The backend (./mvnw spring-boot:run) listens on :8080; the UI calls /api/... on its own origin.
  // The e2e tests point it at their own backend on :8081 (playwright.config.ts).
  server: { proxy: { '/api': process.env.STUDIO_API ?? 'http://localhost:8080' } },
  // e2e/ holds Playwright tests: they run with `npm run e2e`, not with Vitest.
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
})
