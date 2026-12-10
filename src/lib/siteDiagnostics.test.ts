import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setSiteFeatureFlag } from './siteControl'
import {
  clearSiteErrors,
  formatDiagnosticsReport,
  loadSiteErrors,
  recordSiteError,
  runSiteHealthChecks,
  SITE_DIAGNOSTICS_UPDATED_EVENT,
} from './siteDiagnostics'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.get(key) ?? null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, value)
    },
  }
}

describe('siteDiagnostics error capture and health checks', () => {
  const originalWindow = globalThis.window

  beforeEach(() => {
    const storage = createMemoryStorage()
    const target = new EventTarget()
    const fakeWindow = {
      localStorage: storage,
      location: { pathname: '/events', search: '', href: 'https://innovanta.test/events' },
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      dispatchEvent: target.dispatchEvent.bind(target),
    } as unknown as Window & typeof globalThis
    vi.stubGlobal('window', fakeWindow)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    if (originalWindow !== undefined) {
      globalThis.window = originalWindow
    }
  })

  it('records, redacts tokens, deduplicates repeated errors, and clears logs', () => {
    const onUpdate = vi.fn()
    window.addEventListener(SITE_DIAGNOSTICS_UPDATED_EVENT, onUpdate)

    recordSiteError({
      feature: 'events',
      source: 'boundary',
      message: 'Auth failed with Bearer secret-token-123 and eyJhbGciOi.payload.sig',
      stack: 'Error: boom\n  at EventsPage.tsx:42',
    })

    recordSiteError({
      feature: 'events',
      source: 'boundary',
      message: 'Auth failed with Bearer secret-token-123 and eyJhbGciOi.payload.sig',
    })

    const errors = loadSiteErrors()
    expect(errors).toHaveLength(1)
    expect(errors[0].count).toBe(2)
    expect(errors[0].route).toBe('/events')
    expect(errors[0].message).toContain('Bearer [REDACTED]')
    expect(errors[0].message).toContain('[JWT_REDACTED]')
    expect(errors[0].message).not.toContain('secret-token-123')

    clearSiteErrors()
    expect(loadSiteErrors()).toEqual([])
    expect(onUpdate).toHaveBeenCalledTimes(3)
  })

  it('runs health checks and reports corrupted storage and disabled features', async () => {
    window.localStorage.setItem('innovanta-events-v1', '{broken-json')
    await setSiteFeatureFlag('eventGallery', false)

    const checks = await runSiteHealthChecks()
    const storageCheck = checks.find((c) => c.id === 'local-storage')
    const siteControlCheck = checks.find((c) => c.id === 'site-control')

    expect(storageCheck?.status).toBe('warn')
    expect(storageCheck?.summary).toContain('innovanta-events-v1')
    expect(siteControlCheck?.status).toBe('warn')
    expect(siteControlCheck?.summary).toContain('Event Gallery')

    const report = formatDiagnosticsReport(loadSiteErrors(), checks)
    expect(report).toContain('System & Function Checks')
    expect(report).toContain('Browser Storage & Cache Integrity')
  })
})
