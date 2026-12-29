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
import * as supabaseConfigModule from './supabaseConfig'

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
    vi.restoreAllMocks()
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
    vi.spyOn(supabaseConfigModule, 'isSupabaseConfigured').mockReturnValue(true)
    const getSession = vi.fn(async () => ({ data: { session: null }, error: null }))
    const limit = vi.fn(async () => ({ data: [], error: null }))
    const select = vi.fn(() => ({ limit }))
    const upsert = vi.fn(async () => ({ error: null }))
    const from = vi.fn(() => ({ select, upsert }))
    const list = vi.fn(async () => ({ data: [], error: null }))
    const storageFrom = vi.fn(() => ({ list }))
    vi.spyOn(supabaseConfigModule, 'getSupabaseClientAsync').mockResolvedValue({
      auth: { getSession },
      from,
      storage: { from: storageFrom },
    } as unknown as Awaited<ReturnType<typeof supabaseConfigModule.getSupabaseClientAsync>>)

    window.localStorage.setItem('innovanta-events-v1', '{broken-json')
    await setSiteFeatureFlag('eventGallery', false)

    const checks = await runSiteHealthChecks()
    const storageCheck = checks.find((c) => c.id === 'local-storage')
    const siteControlCheck = checks.find((c) => c.id === 'site-control')
    const authCheck = checks.find((c) => c.id === 'supabase-auth')
    const eventsDbCheck = checks.find((c) => c.id === 'db-events')
    const mediaBucketCheck = checks.find((c) => c.id === 'storage-event-media')

    expect(storageCheck?.status).toBe('warn')
    expect(storageCheck?.summary).toContain('innovanta-events-v1')
    expect(siteControlCheck?.status).toBe('warn')
    expect(siteControlCheck?.summary).toContain('Event Gallery')
    expect(authCheck?.status).toBe('pass')
    expect(eventsDbCheck?.status).toBe('pass')
    expect(mediaBucketCheck?.status).toBe('pass')
    expect(getSession).toHaveBeenCalledTimes(1)
    expect(from).toHaveBeenCalledWith('events')
    expect(from).toHaveBeenCalledWith('site_feature_flags')
    expect(storageFrom).toHaveBeenCalledWith('event-media')

    const report = formatDiagnosticsReport(loadSiteErrors(), checks)
    expect(report).toContain('System & Function Checks')
    expect(report).toContain('Browser Storage & Cache Integrity')
  })
})
