import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import routePreviewPlugin from './dev/routePreviewPlugin.js'

export default defineConfig({
  plugins: [react(), tailwindcss(), routePreviewPlugin()],
  server: { port: 5173 },
})
