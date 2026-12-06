import react from '@vitejs/plugin-react'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const backend = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8000'

  return {
    plugins: [react()],
    cacheDir: 'node_modules/.vite-ktda',
    optimizeDeps: {
      include: [
        '@arcgis/core/views/2d/mapViewDeps.js',
        '@arcgis/core/views/2d/webglDeps.js',
      ],
      holdUntilCrawlEnd: true,
    },
    server: {
      proxy: {
        '/api/v1': { target: backend, changeOrigin: true },
      },
    },
  }
})
