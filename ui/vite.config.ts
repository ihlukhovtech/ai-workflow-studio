import react from '@vitejs/plugin-react'
import { LikeC4VitePlugin } from 'likec4/vite-plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), LikeC4VitePlugin({ workspace: 'likec4', ai: 'disabled' })],
  // The backend (./mvnw spring-boot:run) listens on :8080; the UI calls /api/... on its own origin.
  server: { proxy: { '/api': 'http://localhost:8080' } },
})
