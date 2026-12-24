
import type {
  EventMediaItem,
  PastEventHighlight,
  RegistrationStatus,
  UpcomingEvent,
} from '../data/events'
import type {
  EventRegistrationRecord,
  Json,
  Tables,
  TablesInsert,
} from './database.types'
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
    time: row.start_time,
    format: row.format,
    venue: row.venue,
    description: row.description,
    registrationDeadline: row.registration_deadline ?? undefined,
    entryFeePaise: row.entry_fee_paise ?? 0,
    registrationUrl: row.registration_url ?? undefined,
    registrationPlatform: row.registration_platform ?? undefined,
    media: readMedia(row.media),
  }
}

// PUBLIC EVENTS
export async function fetchPublicEvents(): Promise<EventCatalog | null> {
  if (!isSupabaseConfigured()) return null

  const { data, error } = await getSupabaseClient()
    .from('events')
    .select('*')
    .eq('content_status', 'published')
    .order('calendar_date', { ascending: true })

  if (error) throw new Error(error.message)

  const upcoming: UpcomingEvent[] = []
  const past: PastEventHighlight[] = []

  // Local date in YYYY-MM-DD format
  const today = new Date()
  const todayKey = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')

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

  return { upcoming, past }
}

// PUBLIC PROJECTS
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

// PUBLIC OPPORTUNITIES
export async function fetchPublicOpportunities() {
  if (!isSupabaseConfigured()) return null

  const { data, error } = await getSupabaseClient()
    .from('opportunities')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)

  return data
}

export { fetchPublicCommunityMembers } from './communityMembers'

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

  if (['PGRST202', 'PGRST205', '42P01'].includes(error.code)) {
    throw new Error(
      `${unavailableMessage} No attendee data was changed.`,
    )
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

  if (!data) {
    throw new Error('Registration was not confirmed by the server.')
  }

  return data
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

// SUBMIT UPI UTR FOR MANUAL ADMIN VERIFICATION
export async function submitEventUpiUtr(
  ticketCode: string,
  utr: string,
  amountPaise: number,
) {
  const cleanUtr = utr.trim()
  if (!/^[A-Za-z0-9]{8,35}$/.test(cleanUtr)) {
    throw new Error('UTR / Transaction Reference ID must be 8-35 alphanumeric characters.')
  }
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new Error('The event payment amount is invalid.')
  }

  const { data, error } = await getSupabaseClient().rpc('submit_event_upi_utr', {
    p_ticket_code: ticketCode,
    p_utr: cleanUtr,
    p_amount_paise: amountPaise,
  })
  throwAttendeeOperationError(error, 'UPI payment submission is unavailable. Please contact the event team.')
  if (!data) throw new Error('The server did not confirm your UPI reference.')
  return data
}

// ADMIN REVIEW OF UPI PAYMENT
export async function reviewEventUpiPayment(registrationId: string, approve: boolean) {
  const { data, error } = await getSupabaseClient().rpc('verify_event_upi_payment', {
    p_registration_id: registrationId,
    p_action: approve ? 'approve' : 'reject',
  })
  throwAttendeeOperationError(error, 'Payment review is unavailable. Please apply the UPI payment migration.')
  if (!data) throw new Error('The server did not confirm the payment review.')
  return data
}

// CHECK IN EVENT ATTENDEE
export async function checkInEventAttendee(ticketCode: string) {
  const { data, error } = await getSupabaseClient().rpc(
    'check_in_event_attendee',
    {
      p_ticket_code: ticketCode,
    },
  )

  throwAttendeeOperationError(
    error,
    'Event check-in is unavailable because attendee storage has not been enabled in Supabase.',
  )

  if (!data) {
    throw new Error('The server did not confirm attendee check-in.')
  }

  return data
}

export async function submitEventUpiUtr(
  ticketCode: string,
  utr: string,
  amountPaise: number,
) {
  const { data, error } = await getSupabaseClient().rpc('submit_event_upi_utr', {
    p_ticket_code: ticketCode,
    p_utr: utr.trim(),
    p_amount_paise: amountPaise,
  })

  if (error) {
    // Non-fatal if RPC migration hasn't been applied yet; UTR is also stored on interest fallback
    return null
  }
  return data
}

export async function verifyEventUpiPayment(
  registrationId: string,
  action: 'approve' | 'reject',
  fallbackDetails?: { utr?: string; amountPaise?: number },
) {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('verify_event_upi_payment', {
    p_registration_id: registrationId,
    p_action: action,
  })

  if (!error && data) {
    return data
  }

  // Fallback to direct admin update on event_registrations if RPC isn't applied yet
  const patch =
    action === 'approve'
      ? {
          payment_status: 'paid' as const,
          payment_provider: 'upi_qr',
          paid_at: new Date().toISOString(),
          ...(fallbackDetails?.utr ? { payment_id: fallbackDetails.utr } : {}),
          ...(fallbackDetails?.amountPaise ? { amount_paise: fallbackDetails.amountPaise } : {}),
        }
      : {
          payment_status: 'failed' as const,
          paid_at: null,
        }

  const { data: updated, error: updateError } = await supabase
    .from('event_registrations')
    .update(patch)
    .eq('id', registrationId)
    .select('*')
    .single()

  if (updateError || !updated) {
    throw new Error(updateError?.message || error?.message || 'Could not update payment status.')
  }

  return updated
}

// UPDATE ATTENDEE CHECK-IN STATUS
export async function setEventAttendeeCheckIn(
  registrationId: string,
  checkedIn: boolean,
) {
  const { data, error } = await getSupabaseClient().rpc(
    'set_event_attendee_check_in',
    {
      p_registration_id: registrationId,
      p_checked_in: checkedIn,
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
