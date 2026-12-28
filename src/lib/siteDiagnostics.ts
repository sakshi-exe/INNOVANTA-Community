import { useEffect, useState } from 'react'
import {
  resolveAllSiteFeatures,
  SITE_CONTROL_STORAGE_KEY,
  SITE_FEATURE_CATALOG,
  type SiteFeatureKey,
} from './siteControl'
import { getSupabaseClientAsync, isSupabaseConfigured } from './supabaseConfig'

export type SiteErrorSource = 'boundary' | 'window.error' | 'unhandledrejection' | 'healthcheck' | 'payment'

export interface SiteErrorEntry {
  id: string
  timestamp: string
  feature: SiteFeatureKey | 'global'
  route: string
  source: SiteErrorSource
  message: string
  stack?: string
  count: number
}

export type HealthCheckStatus = 'pass' | 'warn' | 'fail'

export interface HealthCheckResult {
  id: string
  name: string
  status: HealthCheckStatus
  summary: string
  fixHint?: string
  relatedFeature?: SiteFeatureKey
  checkedAt: string
}

export const SITE_ERRORS_STORAGE_KEY = 'innovanta-site-errors-v1'
export const SITE_DIAGNOSTICS_UPDATED_EVENT = 'innovanta-site-diagnostics-updated'

const MAX_ERROR_ENTRIES = 50

function redactSensitive(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer [REDACTED]')
    .replace(/eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/g, '[JWT_REDACTED]')
    .replace(/([?&](?:apikey|access_token|refresh_token|token|authorization)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_REDACTED]')
    .replace(/\b\d{8,}\b/g, '[NUM_REDACTED]')
}

function currentRoute(): string {
  if (typeof window === 'undefined') return '/'
  return `${window.location.pathname}${window.location.search}` || '/'
}

function notifyDiagnosticsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SITE_DIAGNOSTICS_UPDATED_EVENT))
  }
}

export function loadSiteErrors(): SiteErrorEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(SITE_ERRORS_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is SiteErrorEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SiteErrorEntry).id === 'string' &&
        typeof (item as SiteErrorEntry).message === 'string',
    )
  } catch {
    return []
  }
}

function saveSiteErrors(entries: SiteErrorEntry[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SITE_ERRORS_STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ERROR_ENTRIES)))
    notifyDiagnosticsUpdated()
  } catch {
    // Ignore storage quota errors
  }
}

export function recordSiteError(input: {
  feature?: SiteFeatureKey | 'global'
  route?: string
  source: SiteErrorSource
  message: string
  stack?: string
}): SiteErrorEntry {
  const feature = input.feature ?? 'global'
  const route = (input.route ?? currentRoute()).slice(0, 200)
  const message = redactSensitive(input.message.trim() || 'Unknown runtime error').slice(0, 500)
  const stack = input.stack ? redactSensitive(input.stack.trim()).slice(0, 2000) : undefined
  const now = new Date().toISOString()

  const existing = loadSiteErrors()
  const matchIdx = existing.findIndex(
    (entry) => entry.feature === feature && entry.source === input.source && entry.message === message,
  )

  if (matchIdx >= 0) {
    const updated: SiteErrorEntry = {
      ...existing[matchIdx],
      timestamp: now,
      route,
      stack: stack ?? existing[matchIdx].stack,
      count: (existing[matchIdx].count || 1) + 1,
    }
    const next = [updated, ...existing.filter((_, i) => i !== matchIdx)]
    saveSiteErrors(next)
    return updated
  }

  const created: SiteErrorEntry = {
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now,
    feature,
    route,
    source: input.source,
    message,
    ...(stack ? { stack } : {}),
    count: 1,
  }
  saveSiteErrors([created, ...existing].slice(0, MAX_ERROR_ENTRIES))
  return created
}

export function clearSiteErrors(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(SITE_ERRORS_STORAGE_KEY)
    notifyDiagnosticsUpdated()
  } catch {
    // Ignore storage errors
  }
}

let globalCaptureInstalled = false

export function installGlobalErrorCapture(): () => void {
  if (typeof window === 'undefined' || globalCaptureInstalled) return () => {}
  globalCaptureInstalled = true

  const onError = (event: ErrorEvent) => {
    const err = event.error instanceof Error ? event.error : null
    recordSiteError({
      feature: 'global',
      source: 'window.error',
      message: err?.message || event.message || 'Uncaught script error',
      stack: err?.stack,
    })
  }

  const onRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection'
    const stack = reason instanceof Error ? reason.stack : undefined
    recordSiteError({
      feature: 'global',
      source: 'unhandledrejection',
      message,
      stack,
    })
  }

  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)

  return () => {
    globalCaptureInstalled = false
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onRejection)
  }
}

export function useSiteErrors(): SiteErrorEntry[] {
  const [errors, setErrors] = useState<SiteErrorEntry[]>(loadSiteErrors)

  useEffect(() => {
    const sync = () => setErrors(loadSiteErrors())
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === SITE_ERRORS_STORAGE_KEY) sync()
    }
    window.addEventListener(SITE_DIAGNOSTICS_UPDATED_EVENT, sync)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(SITE_DIAGNOSTICS_UPDATED_EVENT, sync)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  return errors
}

function isMissingTableError(error: { code?: string; message?: string }): boolean {
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    Boolean(error.message?.includes('Could not find the table'))
  )
}

function readEnvFlag(name: string): string {
  const metaEnv = (import.meta.env ?? {}) as Record<string, unknown>
  const val = metaEnv[name]
  return typeof val === 'string' ? val.trim() : ''
}

export async function runSiteHealthChecks(): Promise<HealthCheckResult[]> {
  const checkedAt = new Date().toISOString()
  const results: HealthCheckResult[] = []

  // 1. LocalStorage & persisted JSON integrity
  try {
    const probeKey = '__innovanta_health_probe__'
    window.localStorage.setItem(probeKey, '1')
    window.localStorage.removeItem(probeKey)

    const keysToInspect = [
      SITE_CONTROL_STORAGE_KEY,
      'innovanta-events-v1',
      'innovanta-projects-v1',
      'innovanta-teams-v2',
      'innovanta-team-members-v5',
    ]
    const corrupted: string[] = []
    for (const k of keysToInspect) {
      const raw = window.localStorage.getItem(k)
      if (raw) {
        try {
          JSON.parse(raw)
        } catch {
          corrupted.push(k)
        }
      }
    }

    if (corrupted.length > 0) {
      results.push({
        id: 'local-storage',
        name: 'Browser Storage & Cache Integrity',
        status: 'warn',
        summary: `Corrupted JSON found in localStorage keys: ${corrupted.join(', ')}.`,
        fixHint: 'Clear the affected keys in DevTools Application Storage or reset defaults.',
        checkedAt,
      })
    } else {
      results.push({
        id: 'local-storage',
        name: 'Browser Storage & Cache Integrity',
        status: 'pass',
        summary: 'localStorage read/write is available and all cached JSON stores parse cleanly.',
        checkedAt,
      })
    }
  } catch (caught) {
    results.push({
      id: 'local-storage',
      name: 'Browser Storage & Cache Integrity',
      status: 'fail',
      summary: caught instanceof Error ? caught.message : 'localStorage is blocked or unavailable.',
      fixHint: 'Check browser privacy/storage restrictions or private-browsing quota.',
      checkedAt,
    })
  }

  // 2. Site Control summary
  const flags = resolveAllSiteFeatures()
  const disabledFeatures = SITE_FEATURE_CATALOG.filter(
    (meta) => meta.key !== 'maintenanceMode' && !flags[meta.key].enabled,
  )
  const maintenanceOn = flags.maintenanceMode.enabled
  if (maintenanceOn || disabledFeatures.length > 0) {
    const parts: string[] = []
    if (maintenanceOn) parts.push('Maintenance Mode is ACTIVE')
    if (disabledFeatures.length > 0) {
      parts.push(`Disabled features: ${disabledFeatures.map((f) => f.label).join(', ')}`)
    }
    results.push({
      id: 'site-control',
      name: 'Site Control Flags',
      status: 'warn',
      summary: parts.join(' · '),
      fixHint: 'Review active kill switches in Club Control → Site Control & Kill Switches.',
      checkedAt,
    })
  } else {
    results.push({
      id: 'site-control',
      name: 'Site Control Flags',
      status: 'pass',
      summary: `All ${SITE_FEATURE_CATALOG.length - 1} user-facing features are enabled; Maintenance Mode is off.`,
      checkedAt,
    })
  }

  // 3. Environment configuration check
  const supabaseConfigured = isSupabaseConfigured()
  const turnstileKey = readEnvFlag('VITE_TURNSTILE_SITE_KEY')
  if (supabaseConfigured && !turnstileKey) {
    results.push({
      id: 'env-turnstile',
      name: 'Event RSVP Turnstile Protection',
      status: 'warn',
      summary: 'VITE_TURNSTILE_SITE_KEY is not set while Supabase is active.',
      fixHint: 'Set VITE_TURNSTILE_SITE_KEY in Vercel/.env.local so /events RSVP passes Cloudflare Turnstile.',
      relatedFeature: 'events',
      checkedAt,
    })
  } else {
    results.push({
      id: 'env-turnstile',
      name: 'Event RSVP Turnstile Protection',
      status: 'pass',
      summary: turnstileKey
        ? 'VITE_TURNSTILE_SITE_KEY is configured.'
        : 'Running in local mode (Turnstile only required with live Supabase registration).',
      checkedAt,
    })
  }

  // 4. Supabase Auth & Database Probes
  if (!supabaseConfigured) {
    results.push({
      id: 'supabase-conn',
      name: 'Supabase Backend Connection',
      status: 'warn',
      summary: 'Supabase env vars (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) are not configured; running in local fallback mode.',
      fixHint: 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY when ready to connect live backend.',
      checkedAt,
    })
    return results
  }

  try {
    const supabase = await getSupabaseClientAsync()
    const { error: sessionError } = await supabase.auth.getSession()
    results.push(
      sessionError
        ? {
            id: 'supabase-auth',
            name: 'Supabase Auth Session',
            status: 'fail',
            summary: sessionError.message,
            fixHint: 'Verify VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, and check Supabase Auth service status.',
            checkedAt,
          }
        : {
            id: 'supabase-auth',
            name: 'Supabase Auth Session',
            status: 'pass',
            summary: 'Supabase Auth client initialized and responded normally.',
            checkedAt,
          },
    )

    const tableProbes: {
      id: string
      name: string
      table: 'events' | 'projects' | 'opportunities' | 'community_teams' | 'site_feature_flags'
      selectCol: string
      relatedFeature?: SiteFeatureKey
      optionalProposal?: string
    }[] = [
      { id: 'db-events', name: 'Events Table (events)', table: 'events', selectCol: 'id', relatedFeature: 'events' },
      { id: 'db-projects', name: 'Projects Table (projects)', table: 'projects', selectCol: 'id', relatedFeature: 'projects' },
      { id: 'db-opportunities', name: 'Opportunities Table (opportunities)', table: 'opportunities', selectCol: 'id', relatedFeature: 'opportunities' },
      { id: 'db-community', name: 'Community Teams Table (community_teams)', table: 'community_teams', selectCol: 'id', relatedFeature: 'communityDirectory' },
      {
        id: 'db-flags',
        name: 'Remote Feature Flags (site_feature_flags)',
        table: 'site_feature_flags',
        selectCol: 'key',
        optionalProposal: 'supabase/proposals/site_feature_flags_proposal.sql',
      },
    ]

    const probeOutcomes = await Promise.all(
      tableProbes.map(async (probe) => {
        try {
          const { error } = await supabase.from(probe.table).select(probe.selectCol).limit(1)
          if (!error) {
            return {
              id: probe.id,
              name: probe.name,
              status: 'pass' as const,
              summary: `Query to public.${probe.table} succeeded.`,
              checkedAt,
            }
          }
          if (probe.optionalProposal && isMissingTableError(error)) {
            return {
              id: probe.id,
              name: probe.name,
              status: 'warn' as const,
              summary: 'Remote site_feature_flags table is not applied yet (falling back to local/env flags).',
              fixHint: `Promote and apply ${probe.optionalProposal} when ready for multi-admin remote kill switches.`,
              checkedAt,
            }
          }
          return {
            id: probe.id,
            name: probe.name,
            status: 'fail' as const,
            summary: `${error.code ?? 'ERROR'}: ${error.message}`,
            fixHint: isMissingTableError(error)
              ? 'Run Supabase migrations (supabase db push) so this table exists.'
              : 'Check Supabase RLS policies and network connectivity, or disable the affected feature temporarily.',
            ...(probe.relatedFeature ? { relatedFeature: probe.relatedFeature } : {}),
            checkedAt,
          }
        } catch (caught) {
          return {
            id: probe.id,
            name: probe.name,
            status: 'fail' as const,
            summary: caught instanceof Error ? caught.message : `Failed querying ${probe.table}.`,
            fixHint: 'Check network connectivity or temporarily disable the affected feature.',
            ...(probe.relatedFeature ? { relatedFeature: probe.relatedFeature } : {}),
            checkedAt,
          }
        }
      }),
    )
    results.push(...probeOutcomes)

    // Community public view probe
    try {
      const { error } = await supabase.from('community_members_public').select('id').limit(1)
      results.push(
        error
          ? {
              id: 'db-community-view',
              name: 'Community Directory View (community_members_public)',
              status: 'fail',
              summary: `${error.code ?? 'ERROR'}: ${error.message}`,
              fixHint: 'Apply supabase/migrations/20261206000000_community_members.sql.',
              relatedFeature: 'communityDirectory',
              checkedAt,
            }
          : {
              id: 'db-community-view',
              name: 'Community Directory View (community_members_public)',
              status: 'pass',
              summary: 'Public community directory view is reachable.',
              checkedAt,
            },
      )
    } catch (caught) {
      results.push({
        id: 'db-community-view',
        name: 'Community Directory View (community_members_public)',
        status: 'fail',
        summary: caught instanceof Error ? caught.message : 'Failed querying community_members_public.',
        relatedFeature: 'communityDirectory',
        checkedAt,
      })
    }

    // Event media storage bucket probe
    try {
      const { error } = await supabase.storage.from('event-media').list('', { limit: 1 })
      results.push(
        error
          ? {
              id: 'storage-event-media',
              name: 'Event Media Bucket (event-media)',
              status: 'fail',
              summary: error.message,
              fixHint: 'Verify the event-media storage bucket and RLS policies from initial_schema.sql.',
              relatedFeature: 'eventGallery',
              checkedAt,
            }
          : {
              id: 'storage-event-media',
              name: 'Event Media Bucket (event-media)',
              status: 'pass',
              summary: 'Storage bucket event-media is reachable.',
              checkedAt,
            },
      )
    } catch (caught) {
      results.push({
        id: 'storage-event-media',
        name: 'Event Media Bucket (event-media)',
        status: 'fail',
        summary: caught instanceof Error ? caught.message : 'Failed probing event-media storage.',
        relatedFeature: 'eventGallery',
        checkedAt,
      })
    }
  } catch (caught) {
    results.push({
      id: 'supabase-conn',
      name: 'Supabase Client Initialization',
      status: 'fail',
      summary: caught instanceof Error ? caught.message : 'Could not initialize Supabase client.',
      fixHint: 'Check VITE_SUPABASE_URL format (must be https://... except localhost).',
      checkedAt,
    })
  }

  return results
}

export function formatDiagnosticsReport(
  errors: SiteErrorEntry[],
  checks: HealthCheckResult[],
): string {
  const lines: string[] = [
    `INNOVANTA Diagnostics Report (${new Date().toISOString()})`,
    `URL: ${typeof window !== 'undefined' ? window.location.href : 'N/A'}`,
    '',
    '=== System & Function Checks ===',
  ]

  if (checks.length === 0) {
    lines.push('No health checks run yet.')
  } else {
    for (const c of checks) {
      lines.push(`[${c.status.toUpperCase()}] ${c.name}: ${c.summary}`)
      if (c.fixHint) lines.push(`  Fix: ${c.fixHint}`)
    }
  }

  lines.push('', '=== Recent Runtime Errors ===')
  if (errors.length === 0) {
    lines.push('No runtime errors recorded.')
  } else {
    for (const err of errors.slice(0, 20)) {
      lines.push(
        `[${err.timestamp}] (${err.source} | feature=${err.feature} | route=${err.route} | x${err.count}) ${err.message}`,
      )
      if (err.stack) {
        lines.push(err.stack.split('\n').slice(0, 4).join('\n'))
      }
    }
  }

  return lines.join('\n')
}
