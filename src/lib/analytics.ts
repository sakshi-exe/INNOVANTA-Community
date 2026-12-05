export interface AnalyticsSnapshot {
  enabled: boolean
  dntActive: boolean
  pageViews: Record<string, number>
  actions: Record<string, number>
  lastUpdated: string | null
}

const CONSENT_KEY = 'innovanta_analytics_consent_v1'
const STATS_KEY = 'innovanta_analytics_stats_v1'

export function isDoNotTrackEnabled(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & { msDoNotTrack?: string }
  const win = window as Window & { doNotTrack?: string }
  const dnt = nav.doNotTrack || win.doNotTrack || nav.msDoNotTrack
  return dnt === '1' || dnt === 'yes'
}

export function getAnalyticsConsent(): boolean {
  if (isDoNotTrackEnabled()) return false
  try {
    const raw = localStorage.getItem(CONSENT_KEY)
    if (raw === 'denied') return false
    return true
  } catch {
    return true
  }
}

export function setAnalyticsConsent(allowed: boolean): void {
  try {
    localStorage.setItem(CONSENT_KEY, allowed ? 'granted' : 'denied')
    if (!allowed) {
      localStorage.removeItem(STATS_KEY)
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function readStats(): {
  pageViews: Record<string, number>
  actions: Record<string, number>
  lastUpdated: string | null
} {
  try {
    const raw = localStorage.getItem(STATS_KEY)
    if (!raw) return { pageViews: {}, actions: {}, lastUpdated: null }
    const parsed = JSON.parse(raw)
    return {
      pageViews: parsed.pageViews && typeof parsed.pageViews === 'object' ? parsed.pageViews : {},
      actions: parsed.actions && typeof parsed.actions === 'object' ? parsed.actions : {},
      lastUpdated: typeof parsed.lastUpdated === 'string' ? parsed.lastUpdated : null,
    }
  } catch {
    return { pageViews: {}, actions: {}, lastUpdated: null }
  }
}

function writeStats(stats: {
  pageViews: Record<string, number>
  actions: Record<string, number>
  lastUpdated: string | null
}) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats))
  } catch {
    // Ignore storage quota errors
  }
}

export function trackPageView(pathname: string): void {
  if (!getAnalyticsConsent()) return
  const cleanPath = pathname.split('?')[0].split('#')[0] || '/'
  const stats = readStats()
  stats.pageViews[cleanPath] = (stats.pageViews[cleanPath] || 0) + 1
  stats.lastUpdated = new Date().toISOString()
  writeStats(stats)

  const plausible = (window as Window & { plausible?: (ev: string, opts?: unknown) => void }).plausible
  if (typeof plausible === 'function') {
    plausible('pageview', { u: cleanPath })
  }
}

export function trackEvent(actionName: string): void {
  if (!getAnalyticsConsent()) return
  const cleanAction = actionName.trim().slice(0, 64)
  if (!cleanAction) return
  const stats = readStats()
  stats.actions[cleanAction] = (stats.actions[cleanAction] || 0) + 1
  stats.lastUpdated = new Date().toISOString()
  writeStats(stats)

  const plausible = (window as Window & { plausible?: (ev: string) => void }).plausible
  if (typeof plausible === 'function') {
    plausible(cleanAction)
  }
}

export function getAnalyticsSnapshot(): AnalyticsSnapshot {
  const stats = readStats()
  return {
    enabled: getAnalyticsConsent(),
    dntActive: isDoNotTrackEnabled(),
    pageViews: stats.pageViews,
    actions: stats.actions,
    lastUpdated: stats.lastUpdated,
  }
}
