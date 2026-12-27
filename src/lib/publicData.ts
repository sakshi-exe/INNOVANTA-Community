
import {
  formatEventTimeRange,
  formatEventVenueLine,
  type EventMediaItem,
  type PastEventHighlight,
  type RegistrationStatus,
  type UpcomingEvent,
} from '../data/events'
import { invalidateFeaturedEventsCache } from './featuredEventsData'
import type {
  EventRegistrationRecord,
  Json,
  Tables,
  TablesInsert,
} from './database.types'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'
import { validateUpiUtr } from './upiPayments'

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
    ) {
      return []
    }

    return [
      {
        id,
        type,
        title,
        caption,
        ...(typeof url === 'string' ? { url } : {}),
      },
    ]
  })
}

function registrationStatus(
  status: Tables<'events'>['registration_status'],
): RegistrationStatus {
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
    time: formatEventTimeRange(row.start_time, row.end_time),
    endTime: row.end_time ?? undefined,
    format: row.format,
    venue: formatEventVenueLine(row.venue, row.location),
    location: row.location ?? undefined,
    shortDescription: row.short_description ?? undefined,
    description: row.description,
    registrationOpensAt: row.registration_opens_at ?? undefined,
    registrationDeadline: row.registration_deadline ?? undefined,
    capacity: row.capacity ?? undefined,
    entryFeePaise: row.entry_fee_paise ?? 0,
    contentStatus: row.content_status,
    registrationUrl: row.registration_url ?? undefined,
    registrationPlatform: row.registration_platform ?? undefined,
    media: readMedia(row.media),
  }
}

const PUBLIC_EVENTS_TTL_MS = 15_000
let cachedPublicEvents: EventCatalog | null = null
let cachedPublicEventsAt = 0
let inflightPublicEvents: Promise<EventCatalog | null> | null = null

export function invalidatePublicEventsCache(): void {
  cachedPublicEvents = null
  cachedPublicEventsAt = 0
  cachedFeaturedUpcoming = null
  cachedFeaturedUpcomingAt = 0
  invalidateFeaturedEventsCache()
}

function getTodayKey(): string {
  const today = new Date()
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')
}

// PUBLIC EVENTS
export async function fetchPublicEvents(): Promise<EventCatalog | null> {
  if (!isSupabaseConfigured()) return null
  if (cachedPublicEvents && Date.now() - cachedPublicEventsAt < PUBLIC_EVENTS_TTL_MS) {
    return cachedPublicEvents
  }
  if (inflightPublicEvents) {
    return inflightPublicEvents
  }

  inflightPublicEvents = (async () => {
    try {
      const { data, error } = await getSupabaseClient()
        .from('events')
        .select('*')
        .eq('content_status', 'published')
        .order('calendar_date', { ascending: true })

      if (error) throw new Error(error.message)

      const upcoming: UpcomingEvent[] = []
      const past: PastEventHighlight[] = []
      const todayKey = getTodayKey()

      for (const row of data) {
        const isPast =
          row.registration_status === 'completed' ||
          (Boolean(row.calendar_date) && row.calendar_date < todayKey)

        if (isPast) {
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

      // Upcoming: nearest event first
      upcoming.sort((a, b) =>
        (a.calendarDate || '').localeCompare(b.calendarDate || ''),
      )

      // Past: most recent event first
      past.sort((a, b) =>
        (b.calendarDate || '').localeCompare(a.calendarDate || ''),
      )

      const catalog = { upcoming, past }
      cachedPublicEvents = catalog
      cachedPublicEventsAt = Date.now()
      return catalog
    } finally {
      inflightPublicEvents = null
    }
  })()

  return inflightPublicEvents
}

let cachedFeaturedUpcoming: UpcomingEvent[] | null = null
let cachedFeaturedUpcomingAt = 0
let inflightFeaturedUpcoming: Promise<UpcomingEvent[] | null> | null = null

/**
 * Lightweight upcoming events query for homepage FeaturedEventsSection.
 * Selects only the columns needed for the featured ticket card (omitting
 * heavy media arrays and past-event highlights).
 */
export async function fetchFeaturedUpcomingEvents(): Promise<UpcomingEvent[] | null> {
  if (!isSupabaseConfigured()) return null
  if (cachedPublicEvents && Date.now() - cachedPublicEventsAt < PUBLIC_EVENTS_TTL_MS) {
    return cachedPublicEvents.upcoming
  }
  if (cachedFeaturedUpcoming && Date.now() - cachedFeaturedUpcomingAt < PUBLIC_EVENTS_TTL_MS) {
    return cachedFeaturedUpcoming
  }
  if (inflightFeaturedUpcoming) {
    return inflightFeaturedUpcoming
  }

  inflightFeaturedUpcoming = (async () => {
    try {
      const todayKey = getTodayKey()
      const { data, error } = await getSupabaseClient()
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

let cachedPublicProjects: Tables<'projects'>[] | null = null
let cachedPublicProjectsAt = 0
let inflightPublicProjects: Promise<Tables<'projects'>[] | null> | null = null

export function invalidatePublicProjectsCache(): void {
  cachedPublicProjects = null
  cachedPublicProjectsAt = 0
}

// PUBLIC PROJECTS
export async function fetchPublicProjects() {
  if (!isSupabaseConfigured()) return null
  if (cachedPublicProjects && Date.now() - cachedPublicProjectsAt < PUBLIC_EVENTS_TTL_MS) {
    return cachedPublicProjects
  }
  if (inflightPublicProjects) {
    return inflightPublicProjects
  }

  inflightPublicProjects = (async () => {
    try {
      const { data, error } = await getSupabaseClient()
        .from('projects')
        .select('*')
        .eq('status', 'published')
        .order('featured', { ascending: false })
        .order('created_at', { ascending: false })

      if (error) throw new Error(error.message)

      cachedPublicProjects = data
      cachedPublicProjectsAt = Date.now()
      return data
    } finally {
      inflightPublicProjects = null
    }
  })()

  return inflightPublicProjects
}

let cachedPublicOpportunities: Tables<'opportunities'>[] | null = null
let cachedPublicOpportunitiesAt = 0
let inflightPublicOpportunities: Promise<Tables<'opportunities'>[] | null> | null = null

export function invalidatePublicOpportunitiesCache(): void {
  cachedPublicOpportunities = null
  cachedPublicOpportunitiesAt = 0
}

// PUBLIC OPPORTUNITIES
export async function fetchPublicOpportunities() {
  if (!isSupabaseConfigured()) return null
  if (cachedPublicOpportunities && Date.now() - cachedPublicOpportunitiesAt < PUBLIC_EVENTS_TTL_MS) {
    return cachedPublicOpportunities
  }
  if (inflightPublicOpportunities) {
    return inflightPublicOpportunities
  }

  inflightPublicOpportunities = (async () => {
    try {
      const { data, error } = await getSupabaseClient()
        .from('opportunities')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) throw new Error(error.message)

      cachedPublicOpportunities = data
      cachedPublicOpportunitiesAt = Date.now()
      return data
    } finally {
      inflightPublicOpportunities = null
    }
  })()

  return inflightPublicOpportunities
}

// SAVE EVENT MEDIA
export async function saveEventMedia(
  eventId: string,
  media: EventMediaItem[],
) {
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

// SAVE EVENT POSTER
export async function saveEventPoster(
  eventId: string,
  posterImage?: string | null,
) {
  if (!isSupabaseConfigured()) return

  const { error } = await getSupabaseClient()
    .from('events')
    .update({ poster_image: posterImage ?? null })
    .eq('id', eventId)

  if (error) throw new Error(error.message)
}

function throwAttendeeOperationError(
  error: { code: string; message: string } | null,
  unavailableMessage: string,
) {
  if (!error) return

  if (['PGRST202', 'PGRST205', '42P01', '42883'].includes(error.code)) {
    throw new Error(
      `${unavailableMessage} No attendee data was changed.`,
    )
  }

  if (error.code === '22P02') {
    throw new Error('Enter a valid Ticket ID / Reference ID.')
  }

  throw new Error(error.message)
}

// REGISTER EVENT ATTENDEE
export async function registerEventAttendee(input: {
  eventId: string
  name: string
  email: string
  interest?: string
  details?: Record<string, string>
  turnstileToken: string
}) {
  const { data, error } = await getSupabaseClient()
    .functions.invoke<EventRegistrationRecord>('register-event', {
      body: {
        eventId: input.eventId,
        name: input.name,
        email: input.email,
        interest: input.interest ?? '',
        details: input.details ?? {},
        turnstileToken: input.turnstileToken,
      },
    })

  if (error) {
    if (error.context instanceof Response) {
      const responseBody = (await error.context.json()) as {
        error?: unknown
      }

      if (typeof responseBody.error === 'string') {
        throw new Error(responseBody.error)
      }
    }

    throw new Error(error.message)
  }

  const record = Array.isArray(data) ? data[0] : data
  if (!record || !record.id || !record.ticket_code) {
    throw new Error('Registration was saved without a valid ticket confirmation. Please contact support.')
  }

  return record
}

// FETCH EVENT REGISTRATIONS
export async function fetchEventRegistrations() {
  const { data, error } = await getSupabaseClient()
    .from('event_registrations')
    .select('*')
    .order('registered_at', { ascending: false })

  throwAttendeeOperationError(
    error,
    'Attendee management is unavailable because its Supabase proposal has not been applied.',
  )

  if (!data) {
    throw new Error('Supabase returned no attendee records.')
  }

  return data
}

// CREATE ADMIN EVENT REGISTRATION
export async function createAdminEventRegistration(input: {
  eventId: string
  name: string
  email: string
  interest?: string
}) {
  const { data, error } = await getSupabaseClient()
    .from('event_registrations')
    .insert({
      event_id: input.eventId,
      attendee_name: input.name,
      attendee_email: input.email,
      interest: input.interest?.trim() || null,
    })
    .select('*')
    .single()

  throwAttendeeOperationError(
    error,
    'Attendee passes cannot be issued because attendee storage has not been enabled in Supabase.',
  )

  if (!data) {
    throw new Error('Supabase did not return the saved attendee record.')
  }

  return data
}

export function isMaskedEmail(email: string): boolean {
  return email.includes('***')
}

// SUBMIT UPI UTR FOR MANUAL ADMIN VERIFICATION
export async function submitEventUpiUtr(input: {
  ticketCode: string
  email: string
  utr: string
  expectedAmountPaise?: number
}) {
  const cleanEmail = input.email.trim().toLowerCase()
  const cleanUtr = input.utr.trim().toUpperCase()
  if (!input.ticketCode.trim()) {
    throw new Error('Ticket reference is missing.')
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Registration email is required to verify ownership.')
  }
  if (isMaskedEmail(cleanEmail)) {
    throw new Error('Registration email is required (full unmasked email) to verify ticket ownership.')
  }
  const utrError = validateUpiUtr(cleanUtr)
  if (utrError) {
    throw new Error(utrError)
  }
  if (
    input.expectedAmountPaise !== undefined &&
    (!Number.isInteger(input.expectedAmountPaise) || input.expectedAmountPaise <= 0)
  ) {
    throw new Error('The event payment amount is invalid.')
  }

  const { data, error } = await getSupabaseClient().rpc('submit_event_upi_utr', {
    p_ticket_code: input.ticketCode.trim(),
    p_email: cleanEmail,
    p_utr: cleanUtr,
    ...(input.expectedAmountPaise !== undefined
      ? { p_expected_amount_paise: input.expectedAmountPaise }
      : {}),
  })
  throwAttendeeOperationError(
    error,
    'UPI payment submission is unavailable because the payment migration has not been applied.',
  )
  const receipt = Array.isArray(data) ? data[0] : data
  if (!receipt || !receipt.upi_transaction_ref || receipt.payment_status !== 'payment_pending') {
    throw new Error('The server did not confirm your UPI reference submission.')
  }
  return receipt
}

// ADMIN REVIEW OF UPI PAYMENT
export async function reviewEventUpiPayment(registrationId: string, approve: boolean) {
  if (!registrationId.trim()) {
    throw new Error('Registration ID is required for payment review.')
  }
  const { data, error } = await getSupabaseClient().rpc('verify_event_upi_payment', {
    p_registration_id: registrationId.trim(),
    p_action: approve ? 'approve' : 'reject',
  })
  throwAttendeeOperationError(
    error,
    'Payment review is unavailable. Apply the latest UPI payment migration before reviewing payments.',
  )
  const record = Array.isArray(data) ? data[0] : data
  if (!record) throw new Error('The server did not confirm the payment review.')
  return record
}

const TICKET_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

// SECURE TICKET / PAYMENT STATUS LOOKUP (OWNERSHIP VERIFIED)
export async function lookupEventTicketStatus(ticketCode: string, email: string) {
  const cleanTicket = ticketCode.trim()
  const cleanEmail = email.trim().toLowerCase()
  if (!cleanTicket || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Enter both a valid ticket ID and registered email address.')
  }
  if (!TICKET_UUID_PATTERN.test(cleanTicket)) {
    throw new Error('Enter a valid Ticket ID / Reference ID.')
  }

  const { data, error } = await getSupabaseClient().rpc('lookup_event_ticket_status', {
    p_ticket_code: cleanTicket,
    p_email: cleanEmail,
  })
  throwAttendeeOperationError(
    error,
    'Ticket status verification is unavailable because the latest ticket migration has not been applied.',
  )
  const record = Array.isArray(data) ? data[0] : data
  if (!record) {
    throw new Error('No matching registration was found for that ticket ID and email.')
  }
  return record
}

let inflightMyPasses: Promise<Awaited<ReturnType<typeof fetchMyEventPassesUncached>>> | null = null

async function fetchMyEventPassesUncached() {
  const { data, error } = await getSupabaseClient().rpc('get_my_event_passes')
  throwAttendeeOperationError(
    error,
    'Pass lookup is unavailable because the latest ticket migration has not been applied.',
  )
  return Array.isArray(data) ? data : []
}

// FETCH AUTHENTICATED MEMBER'S OWN EVENT PASSES (INFLIGHT-DEDUPLICATED)
export async function fetchMyEventPasses() {
  if (inflightMyPasses) {
    return inflightMyPasses
  }
  inflightMyPasses = fetchMyEventPassesUncached().finally(() => {
    inflightMyPasses = null
  })
  return inflightMyPasses
}

// CHECK IN EVENT ATTENDEE
export async function checkInEventAttendee(ticketCode: string) {
  const { data, error } = await getSupabaseClient().rpc(
    'check_in_event_attendee',
    {
      p_ticket_code: ticketCode.trim(),
    },
  )

  throwAttendeeOperationError(
    error,
    'Event check-in is unavailable because attendee storage has not been enabled in Supabase.',
  )

  const record = Array.isArray(data) ? data[0] : data
  if (!record || record.status !== 'checked_in') {
    throw new Error('The server did not confirm attendee check-in.')
  }

  return record
}

// UPDATE ATTENDEE CHECK-IN STATUS
export async function setEventAttendeeCheckIn(
  registrationId: string,
  checkedIn: boolean,
) {
  if (checkedIn !== true) {
    throw new Error('Check-in is single-use and cannot be reversed once recorded.')
  }

  const { data, error } = await getSupabaseClient().rpc(
    'set_event_attendee_check_in',
    {
      p_registration_id: registrationId,
      p_checked_in: true,
    },
  )

  throwAttendeeOperationError(
    error,
    'Event check-in is unavailable because attendee storage has not been enabled in Supabase.',
  )

  if (!data) {
    throw new Error('The server did not confirm the check-in update.')
  }

  return data
}

// CONTACT ENQUIRY
export async function createContactEnquiry(
  enquiry: Pick<
    TablesInsert<'contact_enquiries'>,
    'name' | 'email' | 'phone' | 'subject' | 'message'
  >,
) {
  const { error } = await getSupabaseClient()
    .from('contact_enquiries')
    .insert(enquiry)

  if (error) throw new Error(error.message)
}

// COLLABORATION ENQUIRY
export async function createCollaborationEnquiry(
  enquiry: Pick<
    TablesInsert<'collaboration_enquiries'>,
    'organization' | 'name' | 'email' | 'collaboration_type' | 'message'
  >,
) {
  const { error } = await getSupabaseClient()
    .from('collaboration_enquiries')
    .insert(enquiry)

  if (error) throw new Error(error.message)
}
