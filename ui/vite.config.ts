import react from '@vitejs/plugin-react'
import { LikeC4VitePlugin } from 'likec4/vite-plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), LikeC4VitePlugin({ workspace: 'likec4', ai: 'disabled' })],
})
