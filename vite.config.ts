/// <reference types="vitest" />

import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { ios } from './parts.json'
import { version } from './package.json'

// Set DEV_SERVER_PROXY=https://your-navidrome to sign in to http://localhost:5173
// without the server allowing cross-origin requests.
const devProxyTarget = process.env.DEV_SERVER_PROXY
const devProxy = devProxyTarget
  ? Object.fromEntries(
      ['/rest', '/auth', '/api'].map((path) => [path, { target: devProxyTarget, changeOrigin: true }])
    )
  : undefined

const updateRepo = process.env.UPDATE_REPO ?? 'LOLCODED/music-player'
const updateFeed = process.env.UPDATE_FEED_URL ?? `https://github.com/${updateRepo}/releases/latest/download`

const versionFile: Plugin = {
  name: 'version-file',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) })
  },
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __IOS_PART__: ios.version,
    __UPDATE_REPO__: JSON.stringify(updateRepo),
    __UPDATE_FEED__: JSON.stringify(updateFeed),
  },
  server: { proxy: devProxy },
  plugins: [
    react(),
    tailwindcss(),
    versionFile,
  ],
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-dom/client'],
          router: ['react-router-dom'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
  },
})
