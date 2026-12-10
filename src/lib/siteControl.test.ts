import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_SITE_FLAGS,
  getEnvKillSwitch,
  loadLocalSiteFlags,
  resetAllSiteFeatureFlags,
  resolveAllSiteFeatures,
  resolveSiteFeature,
  saveLocalSiteFlags,
  setRemoteSiteFlagsForTest,
  setSiteFeatureFlag,
  SITE_CONTROL_STORAGE_KEY,
  SITE_CONTROL_UPDATED_EVENT,
  SITE_FEATURE_CATALOG,
  type SiteFeatureKey,
} from './siteControl'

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

describe('siteControl feature flags', () => {
  const originalWindow = globalThis.window

  beforeEach(() => {
    const storage = createMemoryStorage()
    const target = new EventTarget()
    const fakeWindow = {
      localStorage: storage,
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      dispatchEvent: target.dispatchEvent.bind(target),
    } as unknown as Window & typeof globalThis
    vi.stubGlobal('window', fakeWindow)
    setRemoteSiteFlagsForTest({})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    if (originalWindow !== undefined) {
      globalThis.window = originalWindow
    }
    setRemoteSiteFlagsForTest({})
  })

  it('resolves safe defaults with maintenanceMode false and all features true', () => {
    const all = resolveAllSiteFeatures({ env: {}, remote: {}, local: {} })
    for (const meta of SITE_FEATURE_CATALOG) {
      if (meta.key === 'maintenanceMode') {
        expect(all[meta.key]).toEqual({ enabled: false, source: 'default' })
      } else {
        expect(all[meta.key]).toEqual({ enabled: true, source: 'default' })
      }
    }
    expect(DEFAULT_SITE_FLAGS.maintenanceMode).toBe(false)
    expect(DEFAULT_SITE_FLAGS.events).toBe(true)
  })

  it('gives VITE_DISABLE_<FLAG_KEY>=true env kill switches highest priority', () => {
    setRemoteSiteFlagsForTest({ events: true, eventGallery: true, siteAssistant: true })
    saveLocalSiteFlags({ events: true, eventGallery: true, siteAssistant: true })

    const env = {
      VITE_DISABLE_events: 'true',
      VITE_DISABLE_EVENT_GALLERY: 'TRUE',
      VITE_DISABLE_SITEASSISTANT: true,
    }

    expect(getEnvKillSwitch('events', env)).toBe(true)
    expect(getEnvKillSwitch('eventGallery', env)).toBe(true)
    expect(getEnvKillSwitch('siteAssistant', env)).toBe(true)
    expect(getEnvKillSwitch('projects', env)).toBe(false)

    expect(resolveSiteFeature('events', { env })).toEqual({ enabled: false, source: 'env' })
    expect(resolveSiteFeature('eventGallery', { env })).toEqual({ enabled: false, source: 'env' })
    expect(resolveSiteFeature('siteAssistant', { env })).toEqual({ enabled: false, source: 'env' })
    expect(resolveSiteFeature('projects', { env })).toEqual({ enabled: true, source: 'default' })
  })

  it('supports import.meta.env kill switches via vi.stubEnv', () => {
    vi.stubEnv('VITE_DISABLE_blueprintCanvas', 'true')
    expect(resolveSiteFeature('blueprintCanvas')).toEqual({ enabled: false, source: 'env' })
  })

  it('toggles and resets localStorage overrides and dispatches update events', async () => {
    const onUpdated = vi.fn()
    window.addEventListener(SITE_CONTROL_UPDATED_EVENT, onUpdated)

    const result = await setSiteFeatureFlag('newsletter', false)
    expect(result).toEqual({ syncedRemote: false })
    expect(loadLocalSiteFlags()).toEqual({ newsletter: false })
    expect(resolveSiteFeature('newsletter', { env: {}, remote: {} })).toEqual({
      enabled: false,
      source: 'local',
    })

    await setSiteFeatureFlag('maintenanceMode', true)
    expect(resolveSiteFeature('maintenanceMode', { env: {}, remote: {} })).toEqual({
      enabled: true,
      source: 'local',
    })

    await resetAllSiteFeatureFlags()
    expect(window.localStorage.getItem(SITE_CONTROL_STORAGE_KEY)).toBeNull()
    expect(resolveSiteFeature('newsletter', { env: {}, remote: {} })).toEqual({
      enabled: true,
      source: 'default',
    })
    expect(resolveSiteFeature('maintenanceMode', { env: {}, remote: {} })).toEqual({
      enabled: false,
      source: 'default',
    })
    expect(onUpdated).toHaveBeenCalledTimes(3)
  })

  it('prioritizes remote Supabase flags over localStorage overrides and ignores malformed storage', () => {
    window.localStorage.setItem(SITE_CONTROL_STORAGE_KEY, '{not-valid-json')
    expect(loadLocalSiteFlags()).toEqual({})

    saveLocalSiteFlags({ projects: false, contactForms: false })
    const remote: Partial<Record<SiteFeatureKey, boolean>> = { projects: true }

    expect(resolveSiteFeature('projects', { env: {}, remote })).toEqual({
      enabled: true,
      source: 'supabase',
    })
    expect(resolveSiteFeature('contactForms', { env: {}, remote })).toEqual({
      enabled: false,
      source: 'local',
    })
  })
})
