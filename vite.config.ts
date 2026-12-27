import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    // Map the existing Vercel TURNSTILE_SITE_KEY to the public Vite key.
    // Only this public site key is exposed; TURNSTILE_SECRET_KEY stays server-side.
    define: {
      'import.meta.env.VITE_TURNSTILE_SITE_KEY': JSON.stringify(
        env.VITE_TURNSTILE_SITE_KEY || env.TURNSTILE_SITE_KEY || '',
      ),
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/react-router') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'vendor-react'
            }
            if (id.includes('node_modules/@supabase/')) {
              return 'vendor-supabase'
            }
            if (id.includes('node_modules/framer-motion/')) {
              return 'vendor-motion'
            }
          },
        },
      },
    },
  }
})
