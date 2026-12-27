import type { RegistrationStatus, UpcomingEvent } from '../data/events'
import type { Tables } from './database.types'
import { getSupabaseClientAsync, isSupabaseConfigured } from './supabaseConfig'

const FEATURED_EVENTS_TTL_MS = 15_000
let cachedFeaturedUpcoming: UpcomingEvent[] | null = null
let cachedFeaturedUpcomingAt = 0
let inflightFeaturedUpcoming: Promise<UpcomingEvent[] | null> | null = null

export function invalidateFeaturedEventsCache(): void {
  cachedFeaturedUpcoming = null
  cachedFeaturedUpcomingAt = 0
}

function registrationStatus(
  status: Tables<'events'>['registration_status'],
): RegistrationStatus {
  if (status === 'open') return 'OPEN'
  if (status === 'closed') return 'CLOSED'
  return 'COMING SOON'
}

function getTodayKey(): string {
  const today = new Date()
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')
}

/**
 * Lightweight upcoming events query for homepage FeaturedEventsSection.
 * Keeps registration/payment/community modules out of the homepage entry bundle.
 */
export async function fetchFeaturedUpcomingEvents(): Promise<UpcomingEvent[] | null> {
  if (!isSupabaseConfigured()) return null
  if (
    cachedFeaturedUpcoming &&
    Date.now() - cachedFeaturedUpcomingAt < FEATURED_EVENTS_TTL_MS
  ) {
    return cachedFeaturedUpcoming
  }
  if (inflightFeaturedUpcoming) {
    return inflightFeaturedUpcoming
  }

  inflightFeaturedUpcoming = (async () => {
    try {
      const todayKey = getTodayKey()
      const supabase = await getSupabaseClientAsync()
      const { data, error } = await supabase
        .from('events')
        .select(
          'id, name, category, poster_tag, poster_image, calendar_date, date_label, start_time, format, venue, description, registration_deadline, entry_fee_paise, registration_url, registration_platform, registration_status',
        )
        .eq('content_status', 'published')
        .neq('registration_status', 'completed')
        .order('calendar_date', { ascending: true })

      if (error) throw new Error(error.message)

      const upcoming: UpcomingEvent[] = []
      for (const row of data) {
        if (row.calendar_date && row.calendar_date < todayKey) continue
        upcoming.push({
          id: row.id,
          name: row.name,
          category: row.category,
          posterTag: row.poster_tag ?? row.date_label,
          posterImage: row.poster_image ?? undefined,
          calendarDate: row.calendar_date,
          date: row.date_label,
          time: row.start_time,
          format: row.format,
          venue: row.venue,
          description: row.description,
          registrationDeadline: row.registration_deadline ?? undefined,
          entryFeePaise: row.entry_fee_paise ?? 0,
          registrationUrl: row.registration_url ?? undefined,
          registrationPlatform: row.registration_platform ?? undefined,
          media: [],
          status: registrationStatus(row.registration_status),
        })
      }

      upcoming.sort((a, b) =>
        (a.calendarDate || '').localeCompare(b.calendarDate || ''),
      )

      cachedFeaturedUpcoming = upcoming
      cachedFeaturedUpcomingAt = Date.now()
      return upcoming
    } finally {
      inflightFeaturedUpcoming = null
    }
  })()

  return inflightFeaturedUpcoming
}
