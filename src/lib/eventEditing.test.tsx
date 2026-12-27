import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminEventEditModal } from '../components/admin/AdminEventEditModal'
import { UpcomingEventShowcase } from '../components/UpcomingEventShowcase'
import type { Tables } from './database.types'
import {
  buildEventEditDraft,
  eventRowToUpcomingEvent,
  formatDisplayDateFromIso,
  isTbaValue,
  isValidIsoCalendarDate,
  updateEventInSupabase,
  validateAndBuildEventUpdatePayload,
} from './eventEditing'
import * as featuredEventsModule from './featuredEventsData'
import * as publicDataModule from './publicData'
import * as supabaseModule from './supabase'

afterEach(() => {
  vi.restoreAllMocks()
})

const sampleTbaRow: Tables<'events'> = {
  id: 'cfac2d0b-631f-4621-ac2e-c52096b1ab91',
  name: 'AFTER HOURS',
  category: 'Community',
  short_description: null,
  description: 'An evening of high energy games, music, and connections.',
  calendar_date: '2027-12-31',
  date_label: 'To Be Announced',
  start_time: 'TBA',
  end_time: null,
  format: 'In-Person',
  venue: 'TBA',
  location: null,
  content_status: 'published',
  registration_status: 'open',
  registration_opens_at: null,
  registration_deadline: null,
  capacity: null,
  registration_url: null,
  registration_platform: 'Official Registration Portal',
  registration_fields: ['full_name', 'email'],
  entry_fee_paise: 16900,
  poster_tag: 'To Be Announced',
  poster_image: 'https://example.com/poster.png',
  media: [],
  highlights: [],
  speakers: [],
  collaborators: [],
  communities: [],
  outcomes: [],
  created_by: 'admin-1',
  created_at: '2026-12-20T10:00:00Z',
  updated_at: '2026-12-20T10:00:00Z',
}

describe('Admin Event Editing & Dynamic TBA Support', () => {
  it('validates calendar dates and converts a TBA event date, time, and venue into actual confirmed values and back', () => {
    expect(isValidIsoCalendarDate('2027-01-17')).toBe(true)
    expect(isValidIsoCalendarDate('2027-02-30')).toBe(false)
    expect(formatDisplayDateFromIso('2027-01-17')).toBe('17 January 2027')
    expect(isTbaValue('To Be Announced')).toBe(true)
    expect(isTbaValue('17 January 2027')).toBe(false)

    // Pre-filled draft detects TBA flags cleanly
    const initialDraft = buildEventEditDraft(sampleTbaRow)
    expect(initialDraft.dateIsTba).toBe(true)
    expect(initialDraft.timeIsTba).toBe(true)
    expect(initialDraft.venueIsTba).toBe(true)
    expect(initialDraft.entryFeeInr).toBe('169')

    // Admin finalizes date, start/end time, venue, location, capacity, and registration window
    const finalizedDraft = {
      ...initialDraft,
      dateIsTba: false,
      calendarDate: '2027-01-17',
      dateLabel: '17 January 2027',
      timeIsTba: false,
      startTime: '6:00 PM',
      endTime: '9:30 PM',
      venueIsTba: false,
      venue: 'Turf Lounge',
      location: 'Trimurti Nagar, Nagpur',
      shortDescription: 'Evening builder meetup and music.',
      registrationOpensAt: '1 January 2027',
      registrationDeadline: '15 January 2027, 11:59 PM',
      capacity: '120',
    }

    const built = validateAndBuildEventUpdatePayload(finalizedDraft, {
      previousPosterTag: sampleTbaRow.poster_tag,
      previousDateLabel: sampleTbaRow.date_label,
    })

    expect(built.update.calendar_date).toBe('2027-01-17')
    expect(built.update.date_label).toBe('17 January 2027')
    expect(built.update.poster_tag).toBe('17 January 2027')
    expect(built.update.start_time).toBe('6:00 PM')
    expect(built.update.end_time).toBe('9:30 PM')
    expect(built.update.venue).toBe('Turf Lounge')
    expect(built.update.location).toBe('Trimurti Nagar, Nagpur')
    expect(built.update.capacity).toBe(120)
    expect(built.resolvedTimeDisplay).toBe('6:00 PM – 9:30 PM')
    expect(built.resolvedVenueDisplay).toBe('Turf Lounge, Trimurti Nagar, Nagpur')

    // Showcase renders finalized date, time, and venue with no TBA label
    const updatedRow: Tables<'events'> = { ...sampleTbaRow, ...built.update } as Tables<'events'>
    const publicModel = eventRowToUpcomingEvent(updatedRow)
    const showcaseHtml = renderToStaticMarkup(
      <UpcomingEventShowcase
        event={publicModel}
        index={0}
        isAdmin={false}
        canRegister={true}
        hasExistingPass={false}
        onRegisterModal={() => {}}
        onViewPass={() => {}}
        onOpenGallery={() => {}}
      />,
    )
    expect(showcaseHtml).toContain('17 January 2027')
    expect(showcaseHtml).toContain('6:00 PM – 9:30 PM')
    expect(showcaseHtml).toContain('Turf Lounge, Trimurti Nagar, Nagpur')
    expect(showcaseHtml).not.toContain('Date to be announced')
    expect(showcaseHtml).not.toContain('Venue to be announced')

    // Admin reverts date, time, and venue back to TBA
    const reverted = validateAndBuildEventUpdatePayload(
      {
        ...finalizedDraft,
        dateIsTba: true,
        timeIsTba: true,
        venueIsTba: true,
      },
      {
        previousPosterTag: updatedRow.poster_tag,
        previousDateLabel: updatedRow.date_label,
        todayKey: '2026-12-27',
      },
    )
    expect(reverted.update.date_label).toBe('To Be Announced')
    expect(reverted.update.start_time).toBe('TBA')
    expect(reverted.update.end_time).toBeNull()
    expect(reverted.update.venue).toBe('TBA')
    expect(reverted.update.location).toBeNull()

    // Rejects invalid non-TBA calendar dates and invalid capacity
    expect(() =>
      validateAndBuildEventUpdatePayload({
        ...finalizedDraft,
        calendarDate: '2027-02-30',
      }),
    ).toThrow(/valid event calendar date/i)

    expect(() =>
      validateAndBuildEventUpdatePayload({
        ...finalizedDraft,
        capacity: '0',
      }),
    ).toThrow(/capacity/i)
  })

  it('updates published events in-place without inserting duplicates, preserves unrelated fields, and clears caches', async () => {
    vi.spyOn(supabaseModule, 'isSupabaseConfigured').mockReturnValue(true)
    const invPublic = vi.spyOn(publicDataModule, 'invalidatePublicEventsCache')
    const invFeatured = vi.spyOn(featuredEventsModule, 'invalidateFeaturedEventsCache')

    const single = vi.fn(async () => ({
      data: {
        ...sampleTbaRow,
        calendar_date: '2027-01-17',
        date_label: '17 January 2027',
        start_time: '6:00 PM',
        end_time: '9:30 PM',
        venue: 'Turf Lounge',
      },
      error: null,
    }))
    const select = vi.fn(() => ({ single }))
    const eq = vi.fn(() => ({ select }))
    const update = vi.fn(() => ({ eq }))
    const insert = vi.fn()
    const from = vi.fn(() => ({ update, insert }))

    vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
      from,
    } as unknown as ReturnType<typeof supabaseModule.getSupabaseClient>)

    const draft = buildEventEditDraft(sampleTbaRow)
    const { update: payload } = validateAndBuildEventUpdatePayload({
      ...draft,
      dateIsTba: false,
      calendarDate: '2027-01-17',
      dateLabel: '17 January 2027',
      timeIsTba: false,
      startTime: '6:00 PM',
      endTime: '9:30 PM',
      venueIsTba: false,
      venue: 'Turf Lounge',
    })

    const saved = await updateEventInSupabase(sampleTbaRow.id, payload, true)

    expect(from).toHaveBeenCalledWith('events')
    expect(update).toHaveBeenCalledTimes(1)
    expect(insert).not.toHaveBeenCalled()
    expect(eq).toHaveBeenCalledWith('id', sampleTbaRow.id)
    // Unrelated columns & registration associations remain untouched
    expect((payload as Record<string, unknown>).id).toBeUndefined()
    expect((payload as Record<string, unknown>).media).toBeUndefined()
    expect((payload as Record<string, unknown>).registration_fields).toBeUndefined()
    expect(saved.id).toBe(sampleTbaRow.id)
    expect(invPublic).toHaveBeenCalledTimes(1)
    expect(invFeatured).toHaveBeenCalledTimes(1)
  })

  it('prevents unauthorized non-admin edits fail-closed and renders pre-filled edit modal', async () => {
    const getClientSpy = vi.spyOn(supabaseModule, 'getSupabaseClient')
    const draft = buildEventEditDraft(sampleTbaRow)
    const { update } = validateAndBuildEventUpdatePayload(draft)

    await expect(updateEventInSupabase(sampleTbaRow.id, update, false)).rejects.toThrow(
      /authorized administrators/i,
    )
    expect(getClientSpy).not.toHaveBeenCalled()

    const modalHtml = renderToStaticMarkup(
      <AdminEventEditModal
        initialDraft={draft}
        previousRow={sampleTbaRow}
        supabaseReady={true}
        isAuthorizedAdmin={true}
        onClose={() => {}}
        onSave={async () => {}}
      />,
    )
    expect(modalHtml).toContain('Edit AFTER HOURS')
    expect(modalHtml).toContain('Save Changes')
    expect(modalHtml).toContain('Cancel')
    expect(modalHtml).toContain('Existing registrations, ticket codes, payment records')
  })
})
