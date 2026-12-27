import {
  formatEventTimeRange,
  formatEventVenueLine,
  isTbaValue,
  type PastEventHighlight,
  type RegistrationStatus,
  type UpcomingEvent,
} from '../data/events'
import type { ContentStatus, EventRegistrationStatus, Tables, TablesUpdate } from './database.types'
import { invalidatePublicEventsCache } from './publicData'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

export { isTbaValue, formatEventTimeRange, formatEventVenueLine }

export function isValidIsoCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const utc = new Date(Date.UTC(year, month - 1, day))
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  )
}

export function formatDisplayDateFromIso(isoDate: string): string {
  if (!isValidIsoCalendarDate(isoDate)) return ''
  const [year, monthStr, dayStr] = isoDate.trim().split('-')
  const monthName = MONTH_NAMES[Number(monthStr) - 1]
  return `${Number(dayStr)} ${monthName} ${year}`
}

export interface EventEditDraft {
  id: string
  name: string
  category: string
  shortDescription: string
  description: string
  dateIsTba: boolean
  calendarDate: string
  dateLabel: string
  timeIsTba: boolean
  startTime: string
  endTime: string
  format: 'In-Person' | 'Online' | 'Hybrid'
  venueIsTba: boolean
  venue: string
  location: string
  posterImage: string
  posterTag: string
  registrationOpensAt: string
  registrationDeadline: string
  registrationStatus: EventRegistrationStatus
  contentStatus: ContentStatus
  entryFeeInr: string
  capacity: string
  registrationUrl: string
  registrationPlatform: string
}

export function buildEventEditDraft(
  source: Tables<'events'> | UpcomingEvent | PastEventHighlight,
): EventEditDraft {
  if ('date_label' in source) {
    const dateIsTba = isTbaValue(source.date_label)
    const timeIsTba = isTbaValue(source.start_time)
    const venueIsTba = isTbaValue(source.venue)
    return {
      id: source.id,
      name: source.name,
      category: source.category || 'Community',
      shortDescription: source.short_description ?? '',
      description: source.description ?? '',
      dateIsTba,
      calendarDate: isValidIsoCalendarDate(source.calendar_date) ? source.calendar_date : '',
      dateLabel: dateIsTba ? '' : source.date_label,
      timeIsTba,
      startTime: timeIsTba ? '' : source.start_time,
      endTime: source.end_time ?? '',
      format: source.format === 'Online' || source.format === 'Hybrid' ? source.format : 'In-Person',
      venueIsTba,
      venue: venueIsTba ? '' : source.venue,
      location: source.location ?? '',
      posterImage: source.poster_image ?? '',
      posterTag: source.poster_tag ?? '',
      registrationOpensAt: source.registration_opens_at ?? '',
      registrationDeadline: source.registration_deadline ?? '',
      registrationStatus: source.registration_status,
      contentStatus: source.content_status,
      entryFeeInr: String(Math.round((source.entry_fee_paise ?? 0) / 100)),
      capacity: source.capacity ? String(source.capacity) : '',
      registrationUrl: source.registration_url ?? '',
      registrationPlatform: source.registration_platform ?? '',
    }
  }

  const isUpcoming = 'status' in source
  const dateIsTba = isTbaValue(source.date)
  const rawTime = isUpcoming ? source.time : 'TBA'
  const timeIsTba = isTbaValue(rawTime)
  const venueIsTba = isTbaValue(source.venue)
  const regStatus: EventRegistrationStatus = isUpcoming
    ? source.status === 'OPEN'
      ? 'open'
      : source.status === 'CLOSED'
        ? 'closed'
        : 'coming_soon'
    : 'completed'

  return {
    id: source.id,
    name: source.name,
    category: isUpcoming ? source.category || 'Community' : 'Community',
    shortDescription: isUpcoming ? (source.shortDescription ?? '') : '',
    description: source.description ?? '',
    dateIsTba,
    calendarDate: isValidIsoCalendarDate(source.calendarDate) ? source.calendarDate : '',
    dateLabel: dateIsTba ? '' : source.date,
    timeIsTba,
    startTime: timeIsTba ? '' : rawTime,
    endTime: isUpcoming ? (source.endTime ?? '') : '',
    format: isUpcoming ? source.format : 'In-Person',
    venueIsTba,
    venue: venueIsTba ? '' : source.venue,
    location: isUpcoming ? (source.location ?? '') : '',
    posterImage: isUpcoming ? (source.posterImage ?? '') : '',
    posterTag: isUpcoming ? (source.posterTag ?? '') : source.date,
    registrationOpensAt: isUpcoming ? (source.registrationOpensAt ?? '') : '',
    registrationDeadline: isUpcoming ? (source.registrationDeadline ?? '') : '',
    registrationStatus: regStatus,
    contentStatus: isUpcoming ? (source.contentStatus ?? 'published') : 'published',
    entryFeeInr: isUpcoming ? String(Math.round((source.entryFeePaise ?? 0) / 100)) : '0',
    capacity: isUpcoming && source.capacity ? String(source.capacity) : '',
    registrationUrl: isUpcoming ? (source.registrationUrl ?? '') : '',
    registrationPlatform: isUpcoming ? (source.registrationPlatform ?? 'INNOVANTA Portal') : '',
  }
}

export function validateAndBuildEventUpdatePayload(
  draft: EventEditDraft,
  options?: {
    previousPosterTag?: string | null
    previousDateLabel?: string | null
    todayKey?: string
  },
): {
  update: TablesUpdate<'events'>
  resolvedDateLabel: string
  resolvedCalendarDate: string
  resolvedTimeDisplay: string
  resolvedVenueDisplay: string
} {
  const cleanName = draft.name.trim()
  if (cleanName.length < 2 || cleanName.length > 180) {
    throw new Error('Event title must be between 2 and 180 characters.')
  }

  const cleanCategory = draft.category.trim() || 'Community'
  const cleanShortDesc = draft.shortDescription.trim()
  if (cleanShortDesc.length > 320) {
    throw new Error('Short description must be 320 characters or fewer.')
  }

  const cleanDescription = draft.description.trim()
  if (!cleanDescription) {
    throw new Error('Full event description is required.')
  }

  const todayKey = options?.todayKey ?? new Date().toISOString().slice(0, 10)
  let resolvedCalendarDate = draft.calendarDate.trim()
  let resolvedDateLabel = ''

  if (draft.dateIsTba) {
    resolvedDateLabel = 'To Be Announced'
    if (
      draft.registrationStatus !== 'completed' &&
      (!isValidIsoCalendarDate(resolvedCalendarDate) || resolvedCalendarDate < todayKey)
    ) {
      resolvedCalendarDate = '2027-12-31'
    } else if (!isValidIsoCalendarDate(resolvedCalendarDate)) {
      resolvedCalendarDate = todayKey
    }
  } else {
    if (!isValidIsoCalendarDate(resolvedCalendarDate)) {
      throw new Error('Please choose a valid event calendar date or mark Date as TBA.')
    }
    const candidateLabel = draft.dateLabel.trim()
    resolvedDateLabel =
      candidateLabel && !isTbaValue(candidateLabel)
        ? candidateLabel
        : formatDisplayDateFromIso(resolvedCalendarDate)
  }

  let resolvedStartTime = 'TBA'
  let resolvedEndTime: string | null = null
  if (!draft.timeIsTba) {
    resolvedStartTime = draft.startTime.trim()
    if (!resolvedStartTime || isTbaValue(resolvedStartTime)) {
      throw new Error('Enter a start time or mark Time as To Be Announced.')
    }
    const cleanEnd = draft.endTime.trim()
    resolvedEndTime = cleanEnd && !isTbaValue(cleanEnd) ? cleanEnd : null
  }

  let resolvedVenue = 'TBA'
  let resolvedLocation: string | null = null
  if (!draft.venueIsTba) {
    resolvedVenue = draft.venue.trim()
    if (!resolvedVenue || isTbaValue(resolvedVenue)) {
      throw new Error('Enter a venue or mark Venue as To Be Announced.')
    }
    const cleanLoc = draft.location.trim()
    resolvedLocation = cleanLoc && !isTbaValue(cleanLoc) ? cleanLoc : null
  }

  const parsedFee = Number(draft.entryFeeInr)
  if (!Number.isFinite(parsedFee) || parsedFee < 0 || parsedFee > 100_000) {
    throw new Error('Ticket price must be 0 or a valid positive amount.')
  }
  const entryFeePaise = Math.round(parsedFee * 100)

  let parsedCapacity: number | null = null
  const cleanCapacity = draft.capacity.trim()
  if (cleanCapacity !== '') {
    const capNum = Number(cleanCapacity)
    if (!Number.isInteger(capNum) || capNum < 1 || capNum > 100_000) {
      throw new Error('Event capacity must be a whole number of at least 1, or blank for unlimited.')
    }
    parsedCapacity = capNum
  }

  const prevTag = (options?.previousPosterTag ?? '').trim()
  const prevLabel = (options?.previousDateLabel ?? '').trim()
  let resolvedPosterTag = draft.posterTag.trim()
  if (
    !resolvedPosterTag ||
    (prevTag && (isTbaValue(prevTag) || prevTag === prevLabel) && resolvedPosterTag === prevTag)
  ) {
    resolvedPosterTag = resolvedDateLabel
  }

  const update: TablesUpdate<'events'> = {
    name: cleanName,
    category: cleanCategory,
    short_description: cleanShortDesc || null,
    description: cleanDescription,
    calendar_date: resolvedCalendarDate,
    date_label: resolvedDateLabel,
    start_time: resolvedStartTime,
    end_time: resolvedEndTime,
    format: draft.format,
    venue: resolvedVenue,
    location: resolvedLocation,
    content_status: draft.contentStatus,
    registration_status: draft.registrationStatus,
    registration_opens_at: draft.registrationOpensAt.trim() || null,
    registration_deadline: draft.registrationDeadline.trim() || null,
    capacity: parsedCapacity,
    entry_fee_paise: entryFeePaise,
    poster_image: draft.posterImage.trim() || null,
    poster_tag: resolvedPosterTag || null,
    registration_url: draft.registrationUrl.trim() || null,
    registration_platform: draft.registrationPlatform.trim() || null,
    updated_at: new Date().toISOString(),
  }

  return {
    update,
    resolvedDateLabel,
    resolvedCalendarDate,
    resolvedTimeDisplay: formatEventTimeRange(resolvedStartTime, resolvedEndTime),
    resolvedVenueDisplay: formatEventVenueLine(resolvedVenue, resolvedLocation),
  }
}

export async function updateEventInSupabase(
  eventId: string,
  payload: TablesUpdate<'events'>,
  isAuthorizedAdmin: boolean,
): Promise<Tables<'events'>> {
  if (!isAuthorizedAdmin) {
    throw new Error('Only authorized administrators can edit events.')
  }
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase must be configured to update events.')
  }

  const { data, error } = await getSupabaseClient()
    .from('events')
    .update(payload)
    .eq('id', eventId)
    .select('*')
    .single()

  if (error) {
    if (error.code === '42703') {
      throw new Error(
        'Database schema is missing event edit columns. Apply migration 20261227140000_event_edit_metadata_columns.sql in Supabase SQL Editor.',
      )
    }
    throw new Error(error.message)
  }

  invalidatePublicEventsCache()
  return data
}

export function eventRowToUpcomingEvent(row: Tables<'events'>): UpcomingEvent {
  const status: RegistrationStatus =
    row.registration_status === 'open'
      ? 'OPEN'
      : row.registration_status === 'closed'
        ? 'CLOSED'
        : 'COMING SOON'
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
    status,
    contentStatus: row.content_status,
    registrationUrl: row.registration_url ?? undefined,
    registrationPlatform: row.registration_platform ?? undefined,
  }
}
