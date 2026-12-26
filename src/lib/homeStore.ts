import { defaultUpcomingEvents, type UpcomingEvent } from '../data/events'

export const HOME_CLUB_KEYS = {
  upcomingEvents: 'innovanta-events-v1',
  clubUpdates: 'innovanta-club-updates-v1',
  newsletter: 'innovanta-newsletter-v1',
} as const

export interface NewsletterSubscriber {
  id?: string
  email: string
  interest: string
  subscribedAt: string
}

export interface ClubBroadcast {
  active: boolean
  tag: 'Announcement' | 'Event Alert' | 'Recruitment' | 'Showcase'
  headline: string
  message: string
  ctaLabel: string
  ctaPath: string
  updatedAt: string
}

export const defaultBroadcast: ClubBroadcast = {
  active: false,
  tag: 'Announcement',
  headline: 'Fall 2026 Build Season is live',
  message:
    'Explore upcoming gatherings, submit a prototype, or apply to join an INNOVANTA core pod.',
  ctaLabel: 'Explore events',
  ctaPath: '/events',
  updatedAt: new Date().toISOString(),
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function loadNewsletterSubscribers(): NewsletterSubscriber[] {
  const parsed = readJson<NewsletterSubscriber[]>(HOME_CLUB_KEYS.newsletter, [])
  return Array.isArray(parsed) ? parsed : []
}

export function saveNewsletterSubscribers(subscribers: NewsletterSubscriber[]): void {
  writeJson(HOME_CLUB_KEYS.newsletter, subscribers)
}

export function addNewsletterSubscriber(
  email: string,
  interest: string,
): NewsletterSubscriber[] {
  const clean = email.trim().toLowerCase()
  const existing = loadNewsletterSubscribers()
  if (existing.some((s) => s.email === clean)) return existing
  const next: NewsletterSubscriber[] = [
    { email: clean, interest, subscribedAt: new Date().toISOString() },
    ...existing,
  ]
  writeJson(HOME_CLUB_KEYS.newsletter, next)
  return next
}

export function loadClubBroadcast(): ClubBroadcast {
  return readJson<ClubBroadcast>(HOME_CLUB_KEYS.clubUpdates, defaultBroadcast)
}

export function loadUpcomingEvents(): UpcomingEvent[] {
  const parsed = readJson<UpcomingEvent[]>(
    HOME_CLUB_KEYS.upcomingEvents,
    defaultUpcomingEvents,
  )
  return Array.isArray(parsed) ? parsed : defaultUpcomingEvents
}
