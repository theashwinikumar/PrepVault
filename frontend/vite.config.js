import localApi from "../scripts/local-api.mjs"

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'

const frontendRoot = fileURLToPath(
  new URL('.', import.meta.url)
)

const tailwindConfig = fileURLToPath(
  new URL('../tailwind.config.js', import.meta.url)
)

export default defineConfig({
  root: frontendRoot,

  base: '/',

  publicDir: fileURLToPath(
    new URL('./public', import.meta.url)
  ),

  plugins: [react(), localApi()],

  css: {
    postcss: {
      plugins: [
        tailwindcss({
          config: tailwindConfig
        }),
        autoprefixer()
      ]
    }
  },

  resolve: {
    dedupe: ['react', 'react-dom'],
  },

  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },

  preview: {
    proxy: {
      '/api': {
        target: process.env.PREVIEW_API_TARGET || 'https://prepvault-backend-ojpk.onrender.com',
        changeOrigin: true,
      },
    },
  },

  build: {
    outDir: fileURLToPath(
      new URL('../dist', import.meta.url)
    ),

    emptyOutDir: true,
  },
})
