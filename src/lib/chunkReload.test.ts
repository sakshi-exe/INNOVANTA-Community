import vercelConfigRaw from '../../vercel.json?raw'
import { describe, expect, it } from 'vitest'
import { isChunkLoadError } from './chunkReload'

describe('stale chunk reload detection and Vercel asset routing', () => {
  it('treats HTML MIME type fallback errors from stale chunks as chunk-load errors', () => {
    expect(
      isChunkLoadError(new TypeError("'text/html' is not a valid JavaScript MIME type.")),
    ).toBe(true)
    expect(
      isChunkLoadError(
        new TypeError(
          'Failed to load module script: Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of "text/html".',
        ),
      ),
    ).toBe(true)
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module'))).toBe(true)
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(new Error('Ordinary validation failure'))).toBe(false)
  })

  it('excludes /assets/ and /favicon. from the Vercel SPA index.html rewrite', () => {
    const config = JSON.parse(vercelConfigRaw) as {
      headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>
      rewrites?: Array<{ source: string; destination: string }>
    }

    const spaRewrite = config.rewrites?.find((rule) => rule.destination === '/index.html')
    expect(spaRewrite).toBeDefined()
    expect(spaRewrite?.source).toContain('assets/')
    expect(spaRewrite?.source).not.toBe('/(.*)')

    const htmlCacheHeader = config.headers?.find((rule) => rule.source === '/((?!assets/).*)')
    expect(htmlCacheHeader?.headers).toContainEqual({
      key: 'Cache-Control',
      value: 'public, max-age=0, must-revalidate',
    })
  })
})
