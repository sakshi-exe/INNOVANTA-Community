import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockFetchPublicEvents,
  mockFetchPublicProjects,
  mockFetchPublicOpportunities,
  mockFetchEventRegistrations,
} = vi.hoisted(() => ({
  mockFetchPublicEvents: vi.fn(),
  mockFetchPublicProjects: vi.fn(),
  mockFetchPublicOpportunities: vi.fn(),
  mockFetchEventRegistrations: vi.fn(),
}))

vi.mock('./supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabaseClient: vi.fn(),
}))

vi.mock('./publicData', () => ({
  fetchPublicEvents: mockFetchPublicEvents,
  fetchPublicProjects: mockFetchPublicProjects,
  fetchPublicOpportunities: mockFetchPublicOpportunities,
  fetchEventRegistrations: mockFetchEventRegistrations,
  invalidatePublicEventsCache: vi.fn(),
  invalidatePublicProjectsCache: vi.fn(),
  invalidatePublicOpportunitiesCache: vi.fn(),
}))

import { loadAllPublicFromSupabase } from './adminSync'

describe('loadAllPublicFromSupabase anonymous vs admin safety', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetchPublicEvents.mockResolvedValue({
      upcoming: [
        {
          id: 'ev-1',
          name: 'AFTER HOURS',
          category: 'Community',
          posterTag: 'Open',
          calendarDate: '2027-01-17',
          date: '17 January 2027',
          time: '6:00 PM',
          format: 'In-Person',
          venue: 'Nagpur',
          description: 'Desc',
          status: 'OPEN',
        },
      ],
      past: [],
    })
    mockFetchPublicProjects.mockResolvedValue([])
    mockFetchPublicOpportunities.mockResolvedValue([])
    mockFetchEventRegistrations.mockResolvedValue([
      {
        id: 'reg-1',
        event_id: 'ev-1',
        attendee_name: 'Attendee One',
        attendee_email: 'attendee@example.com',
        interest: 'AI',
        ticket_code: '00000000-0000-0000-0000-000000000001',
        status: 'registered',
        registered_at: '2026-12-20T00:00:00Z',
        checked_in_at: null,
        payment_status: 'paid',
        payment_amount_paise: 100,
        amount_paise: 100,
        payment_id: null,
        upi_transaction_ref: '123456789012',
        payment_submitted_at: null,
        payment_reviewed_at: null,
        payment_reviewed_by: null,
        payment_notes: null,
        ticket_active: true,
        checked_in_by: null,
        phone: null,
        college: null,
        city: null,
        course: null,
        academic_year: null,
        linkedin_url: null,
        referral_source: null,
        motivation: null,
        payment_provider: null,
      },
    ])
  })

  it('never queries protected event_registrations during anonymous/default catalog loads', async () => {
    const catalog = await loadAllPublicFromSupabase()

    expect(mockFetchPublicEvents).toHaveBeenCalledTimes(1)
    expect(mockFetchPublicProjects).toHaveBeenCalledTimes(1)
    expect(mockFetchPublicOpportunities).toHaveBeenCalledTimes(1)
    expect(mockFetchEventRegistrations).not.toHaveBeenCalled()
    expect(catalog?.upcoming).toHaveLength(1)
    expect(catalog?.attendees).toEqual([])
  })

  it('loads event_registrations only when includeRegistrations is explicitly true (admin)', async () => {
    const catalog = await loadAllPublicFromSupabase({ includeRegistrations: true })

    expect(mockFetchEventRegistrations).toHaveBeenCalledTimes(1)
    expect(catalog?.attendees).toHaveLength(1)
    expect(catalog?.attendees[0]?.name).toBe('Attendee One')
  })
})
