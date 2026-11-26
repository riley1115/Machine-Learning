import { env } from 'node:process'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

const apiProxyTarget = env.VITE_API_PROXY_TARGET
const proxy = apiProxyTarget ? { '/api': { target: apiProxyTarget } } : undefined
const frontendRoot = fileURLToPath(new URL('./', import.meta.url))
const sharedAnalyticsSource = fileURLToPath(new URL('../../frontend/src/', import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { dedupe: ['react', 'react-dom', 'recharts'] },
  server: { proxy, fs: { allow: [frontendRoot, sharedAnalyticsSource] } },
  preview: { proxy },
})
