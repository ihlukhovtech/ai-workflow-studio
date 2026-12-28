import react from '@vitejs/plugin-react'
import { LikeC4VitePlugin } from 'likec4/vite-plugin'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), LikeC4VitePlugin({ workspace: 'likec4', ai: 'disabled' })],
  // The backend (./mvnw spring-boot:run) listens on :8080; the UI calls /api/... on its own origin.
  // The e2e tests point it at their own backend on :8081 (playwright.config.ts).
  // changeOrigin: false keeps the caller's Host, so the backend refuses a foreign one here too, also with `--host`
  // (ADR 0004). A plain string in place of this object would turn it on.
  server: { proxy: { '/api': { target: process.env.STUDIO_API ?? 'http://localhost:8080', changeOrigin: false } } },
  // Vite's scan misses these two (LikeC4's generated code imports them). Found late, they rebuild the dependency
  // cache while a page is open, and its lazy Mermaid modules fail to load: a flaky e2e on a fresh install.
  optimizeDeps: { include: ['likec4/react', 'likec4/vite-plugin/internal'] },
  // e2e/ holds Playwright tests: they run with `npm run e2e`, not with Vitest.
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
})
