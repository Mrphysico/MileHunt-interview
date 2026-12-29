import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: { manualChunks: { media: ['mediasoup-client'] } },
    },
  },
  server: {
    port: 5186,
    strictPort: true,
    proxy: { '/socket.io': { target: 'http://127.0.0.1:3000', ws: true } },
  },
})
