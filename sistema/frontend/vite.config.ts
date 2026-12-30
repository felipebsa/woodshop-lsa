import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// No desenvolvimento, as telas ficam na 4341 e conversam com a API da 4340. No ar, a própria API entrega as telas prontas.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } },
  server: { port: 4341, proxy: { '/api': process.env.API_URL ?? 'http://localhost:4340' } },
})
