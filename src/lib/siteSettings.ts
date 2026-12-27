import type { OpenRole } from '../data/communityDepartments'
import type { ProjectSubmission } from '../data/projects'
import type {
  ClubBroadcast,
  NewsletterSubscriber,
  RecruitmentConfig,
} from './clubStore'
import type { EventFeesMap, UpiPaymentConfig } from './upiPayments'
import type { Json } from './database.types'
import { getSupabaseClientAsync, isSupabaseConfigured } from './supabaseConfig'

export const SITE_SETTINGS_UPDATED_EVENT = 'innovanta:site-settings-updated'

export type SiteSettingKey =
  | 'club_broadcast'
  | 'recruitment_config'
  | 'open_roles'
  | 'notice_board'
  | 'drive_gallery_url'
  | 'upi_payment_config'
  | 'event_fees'

export interface SiteSettingsBundle {
  club_broadcast?: ClubBroadcast
  recruitment_config?: RecruitmentConfig
  open_roles?: OpenRole[]
  notice_board?: unknown[]
  drive_gallery_url?: string
  upi_payment_config?: UpiPaymentConfig
  event_fees?: EventFeesMap
}

const SITE_SETTINGS_TTL_MS = 15_000
let cachedSiteSettings: SiteSettingsBundle | null = null
let cachedSiteSettingsAt = 0
let inflightSiteSettings: Promise<SiteSettingsBundle | null> | null = null

export function invalidateSiteSettingsCache(): void {
  cachedSiteSettings = null
  cachedSiteSettingsAt = 0
}

export async function fetchAllSiteSettings(): Promise<SiteSettingsBundle | null> {
  if (!isSupabaseConfigured()) return null
  if (cachedSiteSettings && Date.now() - cachedSiteSettingsAt < SITE_SETTINGS_TTL_MS) {
    return cachedSiteSettings
  }
  if (inflightSiteSettings) {
    return inflightSiteSettings
  }

  inflightSiteSettings = (async () => {
    try {
      const supabase = await getSupabaseClientAsync()
      const { data, error } = await supabase
        .from('site_settings')
        .select('key, value')

      if (error || !data) return null

      const bundle: SiteSettingsBundle = {}
      for (const row of data) {
        if (row.key === 'club_broadcast' && row.value && typeof row.value === 'object') {
          bundle.club_broadcast = row.value as unknown as ClubBroadcast
        } else if (row.key === 'recruitment_config' && row.value && typeof row.value === 'object') {
          bundle.recruitment_config = row.value as unknown as RecruitmentConfig
        } else if (row.key === 'open_roles' && Array.isArray(row.value)) {
          bundle.open_roles = row.value as unknown as OpenRole[]
        } else if (row.key === 'notice_board' && Array.isArray(row.value)) {
          bundle.notice_board = row.value as unknown[]
        } else if (row.key === 'drive_gallery_url' && typeof row.value === 'string') {
          bundle.drive_gallery_url = row.value
        } else if (row.key === 'upi_payment_config' && row.value && typeof row.value === 'object') {
          bundle.upi_payment_config = row.value as unknown as UpiPaymentConfig
        } else if (row.key === 'event_fees' && row.value && typeof row.value === 'object') {
          bundle.event_fees = row.value as unknown as EventFeesMap
        }
      }
      cachedSiteSettings = bundle
      cachedSiteSettingsAt = Date.now()
      return bundle
    } catch {
      return null
    } finally {
      inflightSiteSettings = null
    }
  })()

  return inflightSiteSettings
}

export async function fetchSiteSetting<T>(key: SiteSettingKey, fallback: T): Promise<T> {
  if (!isSupabaseConfigured()) return fallback
  try {
    const bundle = await fetchAllSiteSettings()
    const value = bundle?.[key]
    if (value !== undefined && value !== null) {
      return value as unknown as T
    }
    return fallback
  } catch {
    return fallback
  }
}

export async function saveSiteSetting<T>(
  key: SiteSettingKey,
  value: T,
  updatedBy?: string | null,
): Promise<void> {
  if (!isSupabaseConfigured()) return
  const supabase = await getSupabaseClientAsync()
  const { error } = await supabase
    .from('site_settings')
    .upsert(
      {
        key,
        value: value as unknown as Json,
        updated_by: updatedBy ?? null,
      },
      { onConflict: 'key' },
    )

  if (error) {
    throw new Error(error.message)
  }

  invalidateSiteSettingsCache()

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SITE_SETTINGS_UPDATED_EVENT, { detail: { key } }))
  }
}

const siteSettingsSubscribers = new Set<() => void>()
let sharedSiteSettingsChannel: { unsubscribe?: () => void } | null = null
let sharedSiteSettingsChannelPending = false
let sharedSiteSettingsIdleCancel: (() => void) | null = null

export function subscribeToSiteSettings(onChange: () => void): () => void {
  if (!isSupabaseConfigured()) return () => {}
  try {
    siteSettingsSubscribers.add(onChange)
    if (!sharedSiteSettingsChannel && !sharedSiteSettingsChannelPending && !sharedSiteSettingsIdleCancel) {
      const openChannel = () => {
        sharedSiteSettingsIdleCancel = null
        if (siteSettingsSubscribers.size === 0 || sharedSiteSettingsChannel || sharedSiteSettingsChannelPending) return
        sharedSiteSettingsChannelPending = true
        void getSupabaseClientAsync()
          .then((supabase) => {
            sharedSiteSettingsChannelPending = false
            if (siteSettingsSubscribers.size === 0 || sharedSiteSettingsChannel) return
            const channel = supabase
              .channel('site-settings-sync-shared')
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'site_settings' },
                () => {
                  invalidateSiteSettingsCache()
                  for (const listener of siteSettingsSubscribers) {
                    try {
                      listener()
                    } catch {
                      // ignore individual subscriber failures
                    }
                  }
                },
              )
              .subscribe()
            sharedSiteSettingsChannel = channel as unknown as { unsubscribe?: () => void }
          })
          .catch(() => {
            sharedSiteSettingsChannelPending = false
          })
      }

      if (typeof window !== 'undefined') {
        const win = window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
          cancelIdleCallback?: (id: number) => void
        }
        if (typeof win.requestIdleCallback === 'function') {
          const idleId = win.requestIdleCallback(openChannel, { timeout: 2500 })
          sharedSiteSettingsIdleCancel = () => win.cancelIdleCallback?.(idleId)
        } else {
          const timerId = window.setTimeout(openChannel, 1800)
          sharedSiteSettingsIdleCancel = () => window.clearTimeout(timerId)
        }
      } else {
        openChannel()
      }
    }

    return () => {
      siteSettingsSubscribers.delete(onChange)
      if (siteSettingsSubscribers.size === 0) {
        if (sharedSiteSettingsIdleCancel) {
          sharedSiteSettingsIdleCancel()
          sharedSiteSettingsIdleCancel = null
        }
        if (sharedSiteSettingsChannel) {
          const channelToRemove = sharedSiteSettingsChannel
          sharedSiteSettingsChannel = null
          void getSupabaseClientAsync().then((supabase) => {
            void supabase.removeChannel(
              channelToRemove as unknown as Parameters<typeof supabase.removeChannel>[0],
            )
          })
        }
      }
    }
  } catch {
    return () => {}
  }
}

export async function submitNewsletterToSupabase(email: string, source: string): Promise<void> {
  if (!isSupabaseConfigured()) return
  const cleanEmail = email.trim().toLowerCase()
  if (!cleanEmail) return
  const supabase = await getSupabaseClientAsync()
  const { error } = await supabase
    .from('newsletter_subscribers')
    .upsert({ email: cleanEmail, source }, { onConflict: 'email', ignoreDuplicates: true })

  if (error) {
    // Fallback to normal insert if unique index isn't matched by onConflict name
    if (error.code === '42P10') {
      const { error: insertErr } = await supabase
        .from('newsletter_subscribers')
        .insert({ email: cleanEmail, source })
      if (insertErr && insertErr.code !== '23505') throw new Error(insertErr.message)
      return
    }
    if (error.code !== '23505') throw new Error(error.message)
  }
}

export async function fetchNewsletterSubscribersFromSupabase(): Promise<NewsletterSubscriber[]> {
  if (!isSupabaseConfigured()) return []
  const supabase = await getSupabaseClientAsync()
  const { data, error } = await supabase
    .from('newsletter_subscribers')
    .select('*')
    .order('created_at', { ascending: false })

  if (error || !data) return []
  return data.map((row) => ({
    id: row.id,
    email: row.email,
    interest: row.source,
    subscribedAt: row.created_at,
  }))
}

export async function deleteNewsletterSubscriberFromSupabase(id: string): Promise<void> {
  if (!isSupabaseConfigured()) return
  const supabase = await getSupabaseClientAsync()
  const { error } = await supabase
    .from('newsletter_subscribers')
    .delete()
    .eq('id', id)
  if (error) throw new Error(error.message)
}

export async function submitProjectProposalToSupabase(
  proposal: Omit<ProjectSubmission, 'id' | 'submittedAt' | 'reviewStatus'>,
): Promise<ProjectSubmission | null> {
  if (!isSupabaseConfigured()) return null
  const supabase = await getSupabaseClientAsync()
  const { data, error } = await supabase
    .from('project_submissions')
    .insert({
      title: proposal.title.trim(),
      kind: proposal.kind,
      summary: proposal.summary.trim(),
      proposer_name: proposal.proposerName.trim(),
      proposer_email: proposal.proposerEmail.trim(),
      linkedin: proposal.linkedin?.trim() || null,
      github: proposal.github?.trim() || null,
      review_status: 'Pending',
    })
    .select('*')
    .single()

  if (error) throw new Error(error.message)
  if (!data) return null

  return {
    id: data.id,
    title: data.title,
    kind: data.kind,
    summary: data.summary,
    proposerName: data.proposer_name,
    proposerEmail: data.proposer_email,
    ...(data.linkedin ? { linkedin: data.linkedin } : {}),
    ...(data.github ? { github: data.github } : {}),
    submittedAt: data.submitted_at,
    reviewStatus: data.review_status,
  }
}

export async function fetchProjectSubmissionsFromSupabase(): Promise<ProjectSubmission[]> {
  if (!isSupabaseConfigured()) return []
  const supabase = await getSupabaseClientAsync()
  const { data, error } = await supabase
    .from('project_submissions')
    .select('*')
    .order('submitted_at', { ascending: false })

  if (error || !data) return []
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    kind: row.kind,
    summary: row.summary,
    proposerName: row.proposer_name,
    proposerEmail: row.proposer_email,
    ...(row.linkedin ? { linkedin: row.linkedin } : {}),
    ...(row.github ? { github: row.github } : {}),
    submittedAt: row.submitted_at,
    reviewStatus: row.review_status,
  }))
}

export async function updateProjectSubmissionStatusInSupabase(
  id: string,
  reviewStatus: ProjectSubmission['reviewStatus'],
): Promise<void> {
  if (!isSupabaseConfigured()) return
  const supabase = await getSupabaseClientAsync()
  const { error } = await supabase
    .from('project_submissions')
    .update({ review_status: reviewStatus })
    .eq('id', id)
  if (error) throw new Error(error.message)
}

export async function deleteProjectSubmissionFromSupabase(id: string): Promise<void> {
  if (!isSupabaseConfigured()) return
  const supabase = await getSupabaseClientAsync()
  const { error } = await supabase
    .from('project_submissions')
    .delete()
    .eq('id', id)
  if (error) throw new Error(error.message)
}
