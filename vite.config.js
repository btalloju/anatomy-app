import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { workoutApi } from './server/vite-plugin.js'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    workoutApi(),
  ],
  // A fixed port, so an assistant never posts to the wrong server.
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
})
