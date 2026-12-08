import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

const VPS_BACKEND_URL = 'http://16.78.102.47:8000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: VPS_BACKEND_URL,
        changeOrigin: true,
      },
    },
  },
  preview: {
    proxy: {
      '/api': {
        target: VPS_BACKEND_URL,
        changeOrigin: true,
      },
    },
  },
})
