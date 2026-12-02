import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

const root = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte()],
  resolve: {
    alias: {
      '@components': path.resolve(root, 'src/components'),
      '@lib': path.resolve(root, 'src/lib'),
      '@assets': path.resolve(root, 'src/assets'),
    },
  },
  build: {
    // Rapier's compat build inlines its WebAssembly binary as base64.
    chunkSizeWarningLimit: 4000,
  },
})
