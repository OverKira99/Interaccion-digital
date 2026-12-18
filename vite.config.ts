import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import roomsPlugin from './server/plugin'

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? './',
  plugins: [roomsPlugin(), react()],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.enlaceclaro/**'] },
    watch: { ignored: ['**/.enlaceclaro/**'] },
  },
})
