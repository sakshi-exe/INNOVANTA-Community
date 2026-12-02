import type { EventMediaItem, PastEventHighlight, RegistrationStatus, UpcomingEvent } from '../data/events'
import type { Json, Tables, TablesInsert } from './database.types'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'

export interface EventCatalog {
  upcoming: UpcomingEvent[]
  past: PastEventHighlight[]
}

function isObject(value: Json): value is { [key: string]: Json | undefined } {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readMedia(value: Json): EventMediaItem[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isObject(item)) return []
    const { id, type, title, caption, url } = item
    if (
      typeof id !== 'string' ||
      (type !== 'photo' && type !== 'video') ||
      typeof title !== 'string' ||
      typeof caption !== 'string' ||
      (url !== undefined && typeof url !== 'string')
    ) return []
    return [{ id, type, title, caption, ...(typeof url === 'string' ? { url } : {}) }]
  })
}

function registrationStatus(status: Tables<'events'>['registration_status']): RegistrationStatus {
  if (status === 'open') return 'OPEN'
  if (status === 'closed') return 'CLOSED'
  return 'COMING SOON'
}

function publicEvent(row: Tables<'events'>) {
  return {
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
    registrationUrl: row.registration_url ?? undefined,
    registrationPlatform: row.registration_platform ?? undefined,
    media: readMedia(row.media),
  }
}

export async function fetchPublicEvents(): Promise<EventCatalog | null> {
  if (!isSupabaseConfigured()) return null
  const { data, error } = await getSupabaseClient()
    .from('events')
    .select('*')
    .eq('content_status', 'published')
    .order('calendar_date', { ascending: false })
  if (error) throw new Error(error.message)

  const upcoming: UpcomingEvent[] = []
  const past: PastEventHighlight[] = []
  for (const row of data) {
    if (row.registration_status === 'completed') {
      past.push({
        ...publicEvent(row),
        highlights: row.highlights,
        speakers: row.speakers,
        collaborators: row.collaborators,
        communities: row.communities,
        outcomes: row.outcomes,
        media: readMedia(row.media),
      })
    } else {
      upcoming.push({
        ...publicEvent(row),
        status: registrationStatus(row.registration_status),
      })
    }
  }
  return { upcoming, past }
}

export async function fetchPublicProjects() {
  if (!isSupabaseConfigured()) return null
  const { data, error } = await getSupabaseClient()
    .from('projects')
    .select('*')
    .eq('status', 'published')
    .order('featured', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return data
}

export async function fetchPublicOpportunities() {
  if (!isSupabaseConfigured()) return null
  const { data, error } = await getSupabaseClient()
    .from('opportunities')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return data
}

export async function saveEventMedia(eventId: string, media: EventMediaItem[]) {
  if (!isSupabaseConfigured()) return
  const jsonMedia: Json[] = media.map((item) => ({
    id: item.id,
    type: item.type,
    title: item.title,
    caption: item.caption,
    ...(item.url ? { url: item.url } : {}),
  }))
  const { error } = await getSupabaseClient()
    .from('events')
    .update({ media: jsonMedia })
    .eq('id', eventId)
  if (error) throw new Error(error.message)
}

export async function saveEventPoster(eventId: string, posterImage?: string | null) {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient()
    .from('events')
    .update({ poster_image: posterImage ?? null })
    .eq('id', eventId)
  if (error) throw new Error(error.message)
}

export async function createContactEnquiry(
  enquiry: Pick<TablesInsert<'contact_enquiries'>, 'name' | 'email' | 'phone' | 'subject' | 'message'>,
) {
  const { error } = await getSupabaseClient().from('contact_enquiries').insert(enquiry)
  if (error) throw new Error(error.message)
}

export async function createCollaborationEnquiry(
  enquiry: Pick<TablesInsert<'collaboration_enquiries'>, 'organization' | 'name' | 'email' | 'collaboration_type' | 'message'>,
) {
  const { error } = await getSupabaseClient().from('collaboration_enquiries').insert(enquiry)
  if (error) throw new Error(error.message)
}
