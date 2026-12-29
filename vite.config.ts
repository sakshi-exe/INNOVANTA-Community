import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/** Preloads /events chunk, its static JS imports, and CSS in parallel with entry scripts only on /events navigations. */
function eventsRoutePreloadPlugin(): Plugin {
  return {
    name: 'innovanta-events-route-preload',
    enforce: 'post',
    transformIndexHtml(html, ctx) {
      if (!ctx.bundle) return html
      const assetFiles = Object.keys(ctx.bundle)
      const eventsJsKey = assetFiles.find((f) => /^assets\/EventsPage-.*\.js$/.test(f))
      const eventsCss = assetFiles.filter((f) => /^assets\/(EventsPage|EventsShared)-.*\.css$/.test(f))
      if (!eventsJsKey && eventsCss.length === 0) return html

      const jsUrls = new Set<string>()
      if (eventsJsKey) {
        jsUrls.add(`/${eventsJsKey}`)
        const chunk = ctx.bundle[eventsJsKey]
        if (chunk && chunk.type === 'chunk') {
          for (const imported of chunk.imports) {
            jsUrls.add(`/${imported}`)
          }
        }
      }
      const jsList = JSON.stringify(Array.from(jsUrls))
      const cssList = JSON.stringify(eventsCss.map((f) => `/${f}`))
      const snippet = `<script>(function(){var p=location.pathname;if(p!=='/events'&&p!=='/events/')return;${jsList}.forEach(function(u){var e=document.createElement('link');e.rel='modulepreload';e.crossOrigin='';e.href=u;document.head.appendChild(e);});${cssList}.forEach(function(u){var e=document.createElement('link');e.rel='preload';e.as='style';e.crossOrigin='';e.href=u;document.head.appendChild(e);});})();</script>`
      return html.replace('</head>', `    ${snippet}\n  </head>`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), eventsRoutePreloadPlugin()],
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
          },
        },
      },
    },
  }
})
