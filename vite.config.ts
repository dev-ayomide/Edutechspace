/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { siteAddress, siteMeta } from './scripts/site-meta'

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    siteMeta(siteAddress({ ...process.env, ...loadEnv(mode, process.cwd(), '') })),
  ],
  resolve: {
    alias: [
      // The investor demo (src/demo) is only built with `--mode demo` (npm run build:demo). Any other production
      // build swaps it for empty stand-ins, so none of the demo code or sample data ever ships to the live site.
      ...(mode === 'production'
        ? [
            { find: '@/demo/client', replacement: fileURLToPath(new URL('./src/demo/stub-client.ts', import.meta.url)) },
            { find: '@/demo/demo-login', replacement: fileURLToPath(new URL('./src/demo/stub-login.tsx', import.meta.url)) },
          ]
        : []),
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
    ],
  },
  // A production build can never be a demo build, even if VITE_DEMO_MODE=true is set in the host's environment
  // (a stray variable must not be able to break or replace the live site). The demo uses `--mode demo`.
  define: mode === 'production' ? { 'import.meta.env.VITE_DEMO_MODE': '"false"' } : {},
  server: { port: 5173, host: true },
  build: {
    rollupOptions: {
      output: {
        // Large libraries get their own long-lived files, so an app update does not re-download them.
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//.test(id))
            return 'vendor-react'
          if (/node_modules\/@supabase\//.test(id)) return 'vendor-supabase'
          if (/node_modules\/(@tanstack|zod|react-hook-form|@hookform)\//.test(id))
            return 'vendor-data'
          return undefined
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    exclude: ['e2e/**', 'node_modules/**'],
  },
}))
