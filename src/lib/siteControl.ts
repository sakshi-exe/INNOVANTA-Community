import { useEffect, useState } from 'react'
import { getSupabaseClientAsync, isSupabaseConfigured } from './supabaseConfig'

export type SiteFeatureKey =
  | 'introSplash'
  | 'blueprintCanvas'
  | 'globalSearch'
  | 'siteAssistant'
  | 'events'
  | 'eventGallery'
  | 'projects'
  | 'opportunities'
  | 'communityDirectory'
  | 'contactForms'
  | 'newsletter'
  | 'maintenanceMode'

export type SiteFeatureSource = 'env' | 'supabase' | 'local' | 'default'

export interface SiteFeatureResolution {
  enabled: boolean
  source: SiteFeatureSource
}

export interface SiteFeatureMeta {
  key: SiteFeatureKey
  label: string
  description: string
  surface: string
  envVar: string
  defaultEnabled: boolean
}

export const SITE_CONTROL_STORAGE_KEY = 'innovanta-site-control-v1'
export const SITE_CONTROL_UPDATED_EVENT = 'innovanta-site-control-updated'

export const SITE_FEATURE_CATALOG: readonly SiteFeatureMeta[] = [
  {
    key: 'introSplash',
    label: 'Intro Splash',
    description: 'Animated opening splash overlay on initial page load.',
    surface: 'Global Shell',
    envVar: 'VITE_DISABLE_introSplash',
    defaultEnabled: true,
  },
  {
    key: 'blueprintCanvas',
    label: 'Blueprint Hero Canvas',
    description: 'Interactive 3D/motion blueprint canvas background on hero & page headers.',
    surface: 'Hero & Headers',
    envVar: 'VITE_DISABLE_blueprintCanvas',
    defaultEnabled: true,
  },
  {
    key: 'globalSearch',
    label: 'Global Search (Ctrl+K)',
    description: 'Quick-search modal across pages, events, projects, teams, and roles.',
    surface: 'Navbar & Footer',
    envVar: 'VITE_DISABLE_globalSearch',
    defaultEnabled: true,
  },
  {
    key: 'siteAssistant',
    label: 'Site Assistant',
    description: 'Floating INNOVANTA Guide Q&A assistant widget.',
    surface: 'Floating Widget',
    envVar: 'VITE_DISABLE_siteAssistant',
    defaultEnabled: true,
  },
  {
    key: 'events',
    label: 'Events & RSVP',
    description: 'Events calendar, event catalog, registration modal, and digital passes.',
    surface: '/events',
    envVar: 'VITE_DISABLE_events',
    defaultEnabled: true,
  },
  {
    key: 'eventGallery',
    label: 'Event Gallery',
    description: 'Event photo & video gallery modal and admin media uploads.',
    surface: '/events modal',
    envVar: 'VITE_DISABLE_eventGallery',
    defaultEnabled: true,
  },
  {
    key: 'projects',
    label: 'Projects & Idea Pitch',
    description: 'Student project catalog and public project/idea submission modal.',
    surface: '/projects',
    envVar: 'VITE_DISABLE_projects',
    defaultEnabled: true,
  },
  {
    key: 'opportunities',
    label: 'Opportunities Board',
    description: 'Filterable fellowships, internships, and competition listings.',
    surface: '/opportunities',
    envVar: 'VITE_DISABLE_opportunities',
    defaultEnabled: true,
  },
  {
    key: 'communityDirectory',
    label: 'Community Directory',
    description: 'Live team-wise directory, recruitment pods, and community page.',
    surface: '/community',
    envVar: 'VITE_DISABLE_communityDirectory',
    defaultEnabled: true,
  },
  {
    key: 'contactForms',
    label: 'Collaborate & Contact Forms',
    description: 'Partnership and general enquiry forms with validation & rate limiting.',
    surface: '/collaborate, /contact',
    envVar: 'VITE_DISABLE_contactForms',
    defaultEnabled: true,
  },
  {
    key: 'newsletter',
    label: 'Footer Newsletter',
    description: 'Community Dispatch email signup form in the site footer.',
    surface: 'Footer',
    envVar: 'VITE_DISABLE_newsletter',
    defaultEnabled: true,
  },
  {
    key: 'maintenanceMode',
    label: 'Maintenance Mode',
    description: 'Displays a global maintenance notice screen on public routes (admins retain /admin access).',
    surface: 'Global Public Routes',
    envVar: 'VITE_DISABLE_maintenanceMode',
    defaultEnabled: false,
  },
] as const

export const DEFAULT_SITE_FLAGS: Record<SiteFeatureKey, boolean> = {
  introSplash: true,
  blueprintCanvas: true,
  globalSearch: true,
  siteAssistant: true,
  events: true,
  eventGallery: true,
  projects: true,
  opportunities: true,
  communityDirectory: true,
  contactForms: true,
  newsletter: true,
  maintenanceMode: false,
}

export type SiteFlagsMap = Record<SiteFeatureKey, boolean>
export type SiteFlagResolutionsMap = Record<SiteFeatureKey, SiteFeatureResolution>

const ALL_FEATURE_KEYS = Object.keys(DEFAULT_SITE_FLAGS) as SiteFeatureKey[]

function isSiteFeatureKey(value: string): value is SiteFeatureKey {
  return value in DEFAULT_SITE_FLAGS
}

function toUpperSnake(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase()
}

function isEnvKillSwitchTrue(value: unknown): boolean {
  if (value === true) return true
  if (typeof value === 'string') return value.trim().toLowerCase() === 'true'
  return false
}

export type EnvRecord = Record<string, string | boolean | undefined>

function readStaticViteEnv(): EnvRecord {
  const out: EnvRecord = {}
  const entries: [string, string | boolean | undefined][] = [
    ['VITE_DISABLE_introSplash', import.meta.env.VITE_DISABLE_introSplash],
    ['VITE_DISABLE_INTRO_SPLASH', import.meta.env.VITE_DISABLE_INTRO_SPLASH],
    ['VITE_DISABLE_blueprintCanvas', import.meta.env.VITE_DISABLE_blueprintCanvas],
    ['VITE_DISABLE_BLUEPRINT_CANVAS', import.meta.env.VITE_DISABLE_BLUEPRINT_CANVAS],
    ['VITE_DISABLE_globalSearch', import.meta.env.VITE_DISABLE_globalSearch],
    ['VITE_DISABLE_GLOBAL_SEARCH', import.meta.env.VITE_DISABLE_GLOBAL_SEARCH],
    ['VITE_DISABLE_siteAssistant', import.meta.env.VITE_DISABLE_siteAssistant],
    ['VITE_DISABLE_SITE_ASSISTANT', import.meta.env.VITE_DISABLE_SITE_ASSISTANT],
    ['VITE_DISABLE_events', import.meta.env.VITE_DISABLE_events],
    ['VITE_DISABLE_EVENTS', import.meta.env.VITE_DISABLE_EVENTS],
    ['VITE_DISABLE_eventGallery', import.meta.env.VITE_DISABLE_eventGallery],
    ['VITE_DISABLE_EVENT_GALLERY', import.meta.env.VITE_DISABLE_EVENT_GALLERY],
    ['VITE_DISABLE_projects', import.meta.env.VITE_DISABLE_projects],
    ['VITE_DISABLE_PROJECTS', import.meta.env.VITE_DISABLE_PROJECTS],
    ['VITE_DISABLE_opportunities', import.meta.env.VITE_DISABLE_opportunities],
    ['VITE_DISABLE_OPPORTUNITIES', import.meta.env.VITE_DISABLE_OPPORTUNITIES],
    ['VITE_DISABLE_communityDirectory', import.meta.env.VITE_DISABLE_communityDirectory],
    ['VITE_DISABLE_COMMUNITY_DIRECTORY', import.meta.env.VITE_DISABLE_COMMUNITY_DIRECTORY],
    ['VITE_DISABLE_contactForms', import.meta.env.VITE_DISABLE_contactForms],
    ['VITE_DISABLE_CONTACT_FORMS', import.meta.env.VITE_DISABLE_CONTACT_FORMS],
    ['VITE_DISABLE_newsletter', import.meta.env.VITE_DISABLE_newsletter],
    ['VITE_DISABLE_NEWSLETTER', import.meta.env.VITE_DISABLE_NEWSLETTER],
    ['VITE_DISABLE_maintenanceMode', import.meta.env.VITE_DISABLE_maintenanceMode],
    ['VITE_DISABLE_MAINTENANCE_MODE', import.meta.env.VITE_DISABLE_MAINTENANCE_MODE],
  ]
  for (const [k, v] of entries) {
    if (v !== undefined) out[k] = v
  }
  return out
}

function readImportMetaEnv(): EnvRecord {
  const maybeProcess = (globalThis as { process?: { env?: EnvRecord } }).process
  const procEnv = maybeProcess?.env ?? {}
  const metaEnv = (import.meta.env ?? {}) as EnvRecord
  return {
    ...procEnv,
    ...metaEnv,
    ...readStaticViteEnv(),
  }
}

export function getEnvKillSwitch(key: SiteFeatureKey, env: EnvRecord = readImportMetaEnv()): boolean {
  const candidates = [
    `VITE_DISABLE_${key}`,
    `VITE_DISABLE_${toUpperSnake(key)}`,
    `VITE_DISABLE_${key.toUpperCase()}`,
  ]
  return candidates.some((name) => isEnvKillSwitchTrue(env[name]))
}

export function loadLocalSiteFlags(): Partial<SiteFlagsMap> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(SITE_CONTROL_STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: Partial<SiteFlagsMap> = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (isSiteFeatureKey(k) && typeof v === 'boolean') {
        result[k] = v
      }
    }
    return result
  } catch {
    return {}
  }
}

export function saveLocalSiteFlags(overrides: Partial<SiteFlagsMap>): void {
  if (typeof window === 'undefined') return
  try {
    const cleaned: Partial<SiteFlagsMap> = {}
    for (const [k, v] of Object.entries(overrides)) {
      if (isSiteFeatureKey(k) && typeof v === 'boolean') {
        cleaned[k] = v
      }
    }
    if (Object.keys(cleaned).length === 0) {
      window.localStorage.removeItem(SITE_CONTROL_STORAGE_KEY)
    } else {
      window.localStorage.setItem(SITE_CONTROL_STORAGE_KEY, JSON.stringify(cleaned))
    }
    window.dispatchEvent(new Event(SITE_CONTROL_UPDATED_EVENT))
  } catch {
    // Ignore storage quota / restricted storage errors
  }
}

let remoteFlagsCache: Partial<SiteFlagsMap> = {}
let remoteSyncStarted = false

export function getRemoteSiteFlagsSnapshot(): Partial<SiteFlagsMap> {
  return { ...remoteFlagsCache }
}

export function setRemoteSiteFlagsForTest(flags: Partial<SiteFlagsMap>): void {
  remoteFlagsCache = { ...flags }
}

export function resolveSiteFeature(
  key: SiteFeatureKey,
  options?: {
    env?: EnvRecord
    remote?: Partial<SiteFlagsMap>
    local?: Partial<SiteFlagsMap>
  },
): SiteFeatureResolution {
  const env = options?.env ?? readImportMetaEnv()
  if (getEnvKillSwitch(key, env)) {
    return { enabled: false, source: 'env' }
  }

  const remote = options?.remote ?? remoteFlagsCache
  if (typeof remote[key] === 'boolean') {
    return { enabled: remote[key], source: 'supabase' }
  }

  const local = options?.local ?? loadLocalSiteFlags()
  if (typeof local[key] === 'boolean') {
    return { enabled: local[key], source: 'local' }
  }

  return { enabled: DEFAULT_SITE_FLAGS[key], source: 'default' }
}

export function resolveAllSiteFeatures(options?: {
  env?: EnvRecord
  remote?: Partial<SiteFlagsMap>
  local?: Partial<SiteFlagsMap>
}): SiteFlagResolutionsMap {
  const env = options?.env ?? readImportMetaEnv()
  const remote = options?.remote ?? remoteFlagsCache
  const local = options?.local ?? loadLocalSiteFlags()
  const out = {} as SiteFlagResolutionsMap
  for (const key of ALL_FEATURE_KEYS) {
    out[key] = resolveSiteFeature(key, { env, remote, local })
  }
  return out
}

export function isSiteFeatureEnabled(key: SiteFeatureKey): boolean {
  return resolveSiteFeature(key).enabled
}

function notifySiteControlUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SITE_CONTROL_UPDATED_EVENT))
  }
}

const SITE_FLAGS_TTL_MS = 30_000
let lastRemoteFlagsFetchAt = 0
let inflightRemoteFlags: Promise<void> | null = null

export async function refreshRemoteSiteFlags(force = false): Promise<void> {
  if (!isSupabaseConfigured()) return
  if (!force && lastRemoteFlagsFetchAt > 0 && Date.now() - lastRemoteFlagsFetchAt < SITE_FLAGS_TTL_MS) {
    return
  }
  if (inflightRemoteFlags) {
    return inflightRemoteFlags
  }

  inflightRemoteFlags = (async () => {
    try {
      const supabase = await getSupabaseClientAsync()
      const { data, error } = await supabase
        .from('site_feature_flags')
        .select('key, enabled')
      if (error || !Array.isArray(data)) return

      const next: Partial<SiteFlagsMap> = {}
      for (const row of data) {
        if (isSiteFeatureKey(row.key) && typeof row.enabled === 'boolean') {
          next[row.key] = row.enabled
        }
      }
      remoteFlagsCache = next
      lastRemoteFlagsFetchAt = Date.now()
      notifySiteControlUpdated()
    } catch {
      // Fail silently when Supabase table or network is unavailable
    } finally {
      inflightRemoteFlags = null
    }
  })()

  return inflightRemoteFlags
}

export function initSiteControlSync(): void {
  if (remoteSyncStarted || typeof window === 'undefined' || !isSupabaseConfigured()) return
  remoteSyncStarted = true
  void refreshRemoteSiteFlags()

  const startRealtime = () => {
    void getSupabaseClientAsync()
      .then((supabase) => {
        supabase
          .channel('site_feature_flags_sync')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'site_feature_flags' },
            () => {
              void refreshRemoteSiteFlags(true)
            },
          )
          .subscribe()
      })
      .catch(() => {
        // Fail silently if Realtime subscription cannot start
      })
  }

  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
  }
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(startRealtime, { timeout: 2500 })
  } else {
    window.setTimeout(startRealtime, 1800)
  }
}

export async function setSiteFeatureFlag(
  key: SiteFeatureKey,
  enabled: boolean,
  userId?: string | null,
): Promise<{ syncedRemote: boolean }> {
  const local = loadLocalSiteFlags()
  local[key] = enabled
  saveLocalSiteFlags(local)

  if (!isSupabaseConfigured()) {
    return { syncedRemote: false }
  }

  try {
    const meta = SITE_FEATURE_CATALOG.find((item) => item.key === key)
    const supabase = await getSupabaseClientAsync()
    const { error } = await supabase
      .from('site_feature_flags')
      .upsert(
        {
          key,
          enabled,
          description: meta?.description ?? '',
          updated_by: userId ?? null,
        },
        { onConflict: 'key' },
      )
    if (error) return { syncedRemote: false }

    remoteFlagsCache = { ...remoteFlagsCache, [key]: enabled }
    notifySiteControlUpdated()
    return { syncedRemote: true }
  } catch {
    return { syncedRemote: false }
  }
}

export async function resetAllSiteFeatureFlags(userId?: string | null): Promise<{ syncedRemote: boolean }> {
  saveLocalSiteFlags({})

  if (!isSupabaseConfigured()) {
    return { syncedRemote: false }
  }

  try {
    const rows = SITE_FEATURE_CATALOG.map((meta) => ({
      key: meta.key,
      enabled: meta.defaultEnabled,
      description: meta.description,
      updated_by: userId ?? null,
    }))
    const supabase = await getSupabaseClientAsync()
    const { error } = await supabase
      .from('site_feature_flags')
      .upsert(rows, { onConflict: 'key' })
    if (error) return { syncedRemote: false }

    remoteFlagsCache = { ...DEFAULT_SITE_FLAGS }
    notifySiteControlUpdated()
    return { syncedRemote: true }
  } catch {
    return { syncedRemote: false }
  }
}

export function useSiteControl(): SiteFlagResolutionsMap {
  const [resolutions, setResolutions] = useState<SiteFlagResolutionsMap>(() => resolveAllSiteFeatures())

  useEffect(() => {
    initSiteControlSync()

    const sync = () => {
      setResolutions(resolveAllSiteFeatures())
    }
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === SITE_CONTROL_STORAGE_KEY) sync()
    }

    window.addEventListener(SITE_CONTROL_UPDATED_EVENT, sync)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(SITE_CONTROL_UPDATED_EVENT, sync)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  return resolutions
}

export function useSiteFeature(key: SiteFeatureKey): SiteFeatureResolution {
  const resolutions = useSiteControl()
  return resolutions[key]
}
