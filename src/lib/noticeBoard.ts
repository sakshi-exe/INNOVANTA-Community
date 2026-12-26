import { fetchSiteSetting, saveSiteSetting } from './siteSettings'
import { isSupabaseConfigured } from './supabaseConfig'

export type NoticeCategory = 'Announcement' | 'Event' | 'Recruitment' | 'Deadline'

export interface NoticeItem {
  id: string
  title: string
  body: string
  category: NoticeCategory
  pinned: boolean
  ctaLabel?: string
  ctaPath?: string
  expiresAt?: string
  createdAt: string
  authorName?: string
}

const NOTICES_STORAGE_KEY = 'innovanta-notice-board-v1'

export const defaultNotices: NoticeItem[] = [
  {
    id: 'notice-welcome-cohort',
    title: 'Welcome to the INNOVANTA Notice Board',
    body: 'Official club announcements, event updates, team recruitment windows, and key deadlines are posted here for every member.',
    category: 'Announcement',
    pinned: true,
    ctaLabel: 'Explore Community',
    ctaPath: '/community',
    createdAt: '2026-12-12T00:00:00.000Z',
    authorName: 'INNOVANTA Core',
  },
]

export function isNoticeActive(notice: NoticeItem, nowMs = Date.now()): boolean {
  if (!notice.expiresAt) return true
  const raw = notice.expiresAt.trim()
  if (!raw) return true
  // Support YYYY-MM-DD by treating expiry as end of that local/UTC day
  const expiryMs = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? Date.parse(`${raw}T23:59:59.999Z`)
    : Date.parse(raw)
  if (!Number.isFinite(expiryMs)) return true
  return expiryMs >= nowMs
}

export function sortNotices(notices: NoticeItem[]): NoticeItem[] {
  return [...notices].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return Date.parse(b.createdAt) - Date.parse(a.createdAt)
  })
}

export function loadLocalNotices(): NoticeItem[] {
  if (typeof window === 'undefined') return defaultNotices
  try {
    const raw = window.localStorage.getItem(NOTICES_STORAGE_KEY)
    if (!raw) return defaultNotices
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as NoticeItem[]) : defaultNotices
  } catch {
    return defaultNotices
  }
}

export function saveLocalNotices(notices: NoticeItem[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(NOTICES_STORAGE_KEY, JSON.stringify(notices))
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchNotices(): Promise<NoticeItem[]> {
  const local = loadLocalNotices()
  if (!isSupabaseConfigured()) return sortNotices(local)
  const remote = await fetchSiteSetting<NoticeItem[] | null>('notice_board', null)
  if (Array.isArray(remote)) {
    saveLocalNotices(remote)
    return sortNotices(remote)
  }
  return sortNotices(local)
}

export async function saveNotices(notices: NoticeItem[], updatedBy?: string | null): Promise<NoticeItem[]> {
  const sorted = sortNotices(notices)
  saveLocalNotices(sorted)
  if (isSupabaseConfigured()) {
    await saveSiteSetting('notice_board', sorted, updatedBy)
  }
  return sorted
}
