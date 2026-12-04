import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // In development, forward API calls to Django so no CORS setup is needed.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
})
