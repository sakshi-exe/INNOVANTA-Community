import vercelConfigRaw from '../../vercel.json?raw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CHUNK_RELOAD_KEY,
  checkForUpdatedDeployment,
  extractEntryScriptPath,
  hasNewerDeployment,
  isChunkLoadError,
  triggerSingleReload,
} from './chunkReload'

function installBrowserStubs(options?: { hasDialog?: boolean; scriptSrc?: string }) {
  const store = new Map<string, string>()
  const reloadSpy = vi.fn()
  const sessionStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    },
  }
  vi.stubGlobal('window', {
    sessionStorage,
    location: { reload: reloadSpy },
  })
  vi.stubGlobal('document', {
    querySelector: (selector: string) => {
      if (selector.includes('script[type="module"]')) {
        const src = options?.scriptSrc ?? '/assets/index-OLD11111.js'
        return { getAttribute: () => src, src }
      }
      if (selector === '[role="dialog"]' && options?.hasDialog) {
        return {}
      }
      return null
    },
  })
  return { reloadSpy, sessionStorage }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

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

  it('detects when live index.html points to a newer entry bundle hash', () => {
    const oldScript = '/assets/index-OLD11111.js'
    const liveHtmlSame =
      '<!doctype html><html><head><script type="module" crossorigin src="/assets/index-OLD11111.js"></script></head></html>'
    const liveHtmlNew =
      '<!doctype html><html><head><script type="module" crossorigin src="/assets/index-NEW22222.js"></script></head></html>'

    expect(extractEntryScriptPath(liveHtmlNew)).toBe('/assets/index-NEW22222.js')
    expect(hasNewerDeployment(oldScript, liveHtmlSame)).toBe(false)
    expect(hasNewerDeployment(oldScript, liveHtmlNew)).toBe(true)
    expect(hasNewerDeployment('/src/main.tsx', liveHtmlNew)).toBe(false)
  })

  it('guards reload triggers with a 15-second cooldown in sessionStorage', () => {
    const { reloadSpy, sessionStorage } = installBrowserStubs()

    expect(triggerSingleReload()).toBe(true)
    expect(reloadSpy).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeTruthy()

    // Immediate retry within 15s is suppressed to avoid reload loops
    expect(triggerSingleReload()).toBe(false)
    expect(reloadSpy).toHaveBeenCalledTimes(1)
  })

  it('checks /index.html?v=... and reloads when a newer entry bundle is deployed (unless modal is open)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(
        new Response(
          '<!doctype html><html><head><script type="module" crossorigin src="/assets/index-NEW99999.js"></script></head></html>',
          { status: 200 },
        ),
      ),
    )

    // Does not disrupt an active dialog/modal
    const withDialog = installBrowserStubs({ hasDialog: true })
    await expect(checkForUpdatedDeployment({ force: true })).resolves.toBe(false)
    expect(withDialog.reloadSpy).not.toHaveBeenCalled()

    // Triggers reload once no dialog is open
    const withoutDialog = installBrowserStubs({ hasDialog: false })
    await expect(checkForUpdatedDeployment({ force: true })).resolves.toBe(true)
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(withoutDialog.reloadSpy).toHaveBeenCalledTimes(1)
  })

  it('excludes /assets/, /favicon., and /sw.js from SPA rewrite and disables HTML disk caching', () => {
    const config = JSON.parse(vercelConfigRaw) as {
      headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>
      rewrites?: Array<{ source: string; destination: string }>
    }

    const spaRewrite = config.rewrites?.find((rule) => rule.destination === '/index.html')
    expect(spaRewrite).toBeDefined()
    expect(spaRewrite?.source).toContain('assets/')
    expect(spaRewrite?.source).toContain('sw\\.js')
    expect(spaRewrite?.source).not.toBe('/(.*)')

    const htmlCacheHeader = config.headers?.find((rule) => rule.source === '/((?!assets/).*)')
    expect(htmlCacheHeader?.headers).toContainEqual({
      key: 'Cache-Control',
      value: 'no-cache, max-age=0, must-revalidate',
    })
  })
})
