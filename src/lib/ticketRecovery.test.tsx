import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthProvider'
import { isAttendeeTicketActive, ticketStatusToAttendee } from '../data/attendees'
import { AccountSection } from '../components/AccountSection'
import { DigitalPassCard } from '../components/DigitalPassCard'
import type { AttendeeTicketStatus, EventRegistrationRecord } from './database.types'
import {
  checkInEventAttendee,
  lookupEventTicketStatus,
  reviewEventUpiPayment,
} from './publicData'
import { resolveRegistrationOutcome } from './registrationFlow'
import * as supabaseModule from './supabase'
import {
  clearTicketRecoveryRefs,
  loadTicketRecoveryRefs,
  mergeRecoveredAttendees,
  recoverAttendeePassesFromSupabase,
  resolveRecoverableEmail,
  saveTicketRecoveryRef,
  TICKET_RECOVERY_STORAGE_KEY,
} from './ticketRecovery'

function mockRpc(
  implementation: (
    fn: string,
    params?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>,
) {
  const rpcSpy = vi.fn(implementation)
  vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
    rpc: rpcSpy,
  } as unknown as ReturnType<typeof supabaseModule.getSupabaseClient>)
  return rpcSpy
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.get(key) ?? null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
  }
}

const originalWindow = globalThis.window

beforeEach(() => {
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: createMemoryStorage() },
    configurable: true,
    writable: true,
  })
  clearTicketRecoveryRefs()
})

afterEach(() => {
  clearTicketRecoveryRefs()
  Object.defineProperty(globalThis, 'window', {
    value: originalWindow,
    configurable: true,
    writable: true,
  })
  vi.restoreAllMocks()
})

describe('Ticket persistence, recovery & admin approval sync lifecycle', () => {
  const eventId = '9061ab47-c141-468a-b8be-1951d6074f07'
  const freeEventId = '00000000-0000-4000-8000-000000000101'
  const regId = '11111111-2222-4333-8444-555555555555'
  const ticketCode = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d'
  const freeRegId = '22222222-3333-4444-8555-666666666666'
  const freeTicketCode = '7c9e6679-7425-40de-944b-e07fc1f90ae7'

  it('1–7. recovers tickets across refresh/reopen, keeps pending locked, and activates QR after admin approval', async () => {
    // 1. User registers for paid event AFTER HOURS (₹1) -> payment_pending, ticket_active=false
    const registeredRecord: EventRegistrationRecord = {
      id: regId,
      event_id: eventId,
      attendee_name: 'Aarav Mehta',
      attendee_email: 'aarav@example.com',
      attendee_phone: null,
      college: null,
      city: null,
      course: null,
      academic_year: null,
      linkedin_url: null,
      interest: null,
      referral_source: null,
      ticket_code: ticketCode,
      ticket_active: false,
      ticket_issued_at: null,
      status: 'confirmed',
      payment_status: 'payment_pending',
      payment_provider: 'upi_qr',
      payment_order_id: null,
      payment_id: null,
      upi_transaction_ref: null,
      payment_submitted_at: null,
      payment_reviewed_at: null,
      payment_reviewed_by: null,
      amount_paise: 100,
      currency: 'INR',
      paid_at: null,
      registered_at: '2026-12-26T12:00:00Z',
      checked_in_at: null,
      checked_in_by: null,
    }

    const outcome = resolveRegistrationOutcome({
      record: registeredRecord,
      eventId,
      eventName: 'AFTER HOURS',
      eventDate: 'TBA',
      eventVenue: 'TBA',
      fallbackEmail: 'aarav@example.com',
      catalogFeePaise: 100,
    })
    expect(outcome.kind).toBe('upi_payment')
    if (outcome.kind !== 'upi_payment') return

    // Save non-sensitive recovery reference on registration (no service keys, no payment status cached)
    saveTicketRecoveryRef({
      registrationId: outcome.attendee.id,
      eventId,
      ticketCode: outcome.attendee.ticketCode,
      email: 'aarav@example.com',
      ownerUserId: 'auth-user-1',
    })
    const storedRaw = window.localStorage.getItem(TICKET_RECOVERY_STORAGE_KEY) ?? ''
    expect(storedRaw).toContain(ticketCode)
    expect(storedRaw).not.toContain('service_role')
    expect(storedRaw).not.toContain('ticket_active')

    // 2–4. Simulate page refresh & browser reopen: server state is payment_pending + UTR submitted, still locked
    let serverStatus: AttendeeTicketStatus = {
      registration_id: regId,
      event_id: eventId,
      event_name: 'AFTER HOURS',
      event_date: 'TBA',
      event_venue: 'TBA',
      attendee_name: 'A***',
      attendee_email: 'a***@example.com',
      ticket_code: ticketCode,
      status: 'confirmed',
      payment_status: 'payment_pending',
      ticket_active: false,
      ticket_issued_at: null,
      amount_paise: 100,
      upi_transaction_ref: '435912345678',
      payment_submitted_at: '2026-12-26T12:02:00Z',
      payment_reviewed_at: null,
      registered_at: '2026-12-26T12:00:00Z',
      checked_in_at: null,
    }

    mockRpc(async (fn) => {
      if (fn === 'get_my_event_passes') return { data: [serverStatus], error: null }
      if (fn === 'lookup_event_ticket_status') return { data: serverStatus, error: null }
      return { data: null, error: null }
    })

    const recoveredPending = await recoverAttendeePassesFromSupabase({
      userId: 'auth-user-1',
      userEmail: 'aarav@example.com',
    })
    expect(recoveredPending).toHaveLength(1)
    expect(recoveredPending[0]?.ticketCode).toBe(ticketCode)
    expect(isAttendeeTicketActive(recoveredPending[0]!)).toBe(false)
    // Masked server email still resolves cleanly to the unmasked local recovery email for UTR submit
    expect(
      resolveRecoverableEmail(recoveredPending[0]!, {
        authUserEmail: 'aarav@example.com',
        currentUserId: 'auth-user-1',
      }),
    ).toBe('aarav@example.com')

    // 5. Admin approves payment
    mockRpc(async (fn, params) => {
      expect(fn).toBe('verify_event_upi_payment')
      expect(params).toEqual({ p_registration_id: regId, p_action: 'approve' })
      return {
        data: {
          ...registeredRecord,
          payment_status: 'paid',
          ticket_active: true,
          ticket_issued_at: '2026-12-26T12:05:00Z',
          upi_transaction_ref: '435912345678',
          payment_id: '435912345678',
          paid_at: '2026-12-26T12:05:00Z',
          payment_reviewed_at: '2026-12-26T12:05:00Z',
        },
        error: null,
      }
    })
    const approved = await reviewEventUpiPayment(regId, true)
    expect(approved.payment_status).toBe('paid')
    expect(approved.ticket_active).toBe(true)

    // 6–7. Polling / post-approval refresh updates attendee ticket to active with exact same ticketCode
    serverStatus = {
      ...serverStatus,
      attendee_name: 'Aarav Mehta',
      payment_status: 'paid',
      ticket_active: true,
      ticket_issued_at: '2026-12-26T12:05:00Z',
      payment_reviewed_at: '2026-12-26T12:05:00Z',
    }
    mockRpc(async (fn) => {
      if (fn === 'get_my_event_passes') return { data: [serverStatus], error: null }
      if (fn === 'lookup_event_ticket_status') return { data: serverStatus, error: null }
      return { data: null, error: null }
    })

    const recoveredApproved = await recoverAttendeePassesFromSupabase({
      userId: 'auth-user-1',
      userEmail: 'aarav@example.com',
    })
    const merged = mergeRecoveredAttendees(recoveredPending, recoveredApproved)
    expect(merged).toHaveLength(1)
    expect(merged[0]?.ticketCode).toBe(ticketCode)
    expect(isAttendeeTicketActive(merged[0]!)).toBe(true)
  })

  it('8–10. rejects wrong email lookup, invalid ticket codes, and duplicate QR scans', async () => {
    // 8. Wrong email cannot look up another attendee's ticket and never saves a recovery ref
    mockRpc(async () => ({
      data: null,
      error: { message: 'No matching registration was found for that ticket ID and email.' },
    }))
    await expect(lookupEventTicketStatus(ticketCode, 'stranger@example.com')).rejects.toThrow(
      /No matching registration/i,
    )
    expect(loadTicketRecoveryRefs(null)).toHaveLength(0)

    // 9. Invalid ticket code rejects locally before calling RPC and handles 22P02 cleanly
    const spy = mockRpc(async () => ({ data: null, error: null }))
    await expect(lookupEventTicketStatus('invalid-ticket-id', 'aarav@example.com')).rejects.toThrow(
      /valid Ticket ID/i,
    )
    expect(spy).not.toHaveBeenCalled()

    // 10. Duplicate QR check-in scan is rejected after first check-in succeeds
    let scannedOnce = false
    mockRpc(async (fn) => {
      expect(fn).toBe('check_in_event_attendee')
      if (scannedOnce) {
        return {
          data: null,
          error: { message: 'This ticket has already been checked in and cannot be reused.' },
        }
      }
      scannedOnce = true
      return {
        data: {
          id: regId,
          event_id: eventId,
          attendee_name: 'Aarav Mehta',
          attendee_email: 'aarav@example.com',
          attendee_phone: null,
          college: null,
          city: null,
          course: null,
          academic_year: null,
          linkedin_url: null,
          interest: null,
          referral_source: null,
          ticket_code: ticketCode,
          ticket_active: true,
          ticket_issued_at: '2026-12-26T12:05:00Z',
          status: 'checked_in',
          payment_status: 'paid',
          payment_provider: 'upi_qr',
          payment_order_id: null,
          payment_id: '435912345678',
          upi_transaction_ref: '435912345678',
          payment_submitted_at: '2026-12-26T12:02:00Z',
          payment_reviewed_at: '2026-12-26T12:05:00Z',
          payment_reviewed_by: 'admin-1',
          amount_paise: 100,
          currency: 'INR',
          paid_at: '2026-12-26T12:05:00Z',
          registered_at: '2026-12-26T12:00:00Z',
          checked_in_at: '2026-12-26T13:00:00Z',
          checked_in_by: 'admin-1',
        },
        error: null,
      }
    })
    const firstScan = await checkInEventAttendee(ticketCode)
    expect(firstScan.status).toBe('checked_in')
    await expect(checkInEventAttendee(ticketCode)).rejects.toThrow(/already been checked in/i)
  })

  it('11. recovers free-event tickets after refresh via ticket_code + email and scopes/clears per user', async () => {
    saveTicketRecoveryRef({
      registrationId: freeRegId,
      eventId: freeEventId,
      ticketCode: freeTicketCode,
      email: 'college-email@example.edu',
      ownerUserId: 'auth-user-2',
    })

    // Another signed-in user must NOT inherit auth-user-2's local recovery refs
    expect(loadTicketRecoveryRefs('auth-user-1')).toHaveLength(0)
    expect(loadTicketRecoveryRefs('auth-user-2')).toHaveLength(1)

    const freeServerStatus: AttendeeTicketStatus = {
      registration_id: freeRegId,
      event_id: freeEventId,
      event_name: 'Brew & Build',
      event_date: '18 Oct 2026',
      event_venue: 'Nagpur',
      attendee_name: 'Diya Kulkarni',
      attendee_email: 'c***@example.edu',
      ticket_code: freeTicketCode,
      status: 'confirmed',
      payment_status: 'not_required',
      ticket_active: true,
      ticket_issued_at: '2026-12-26T11:00:00Z',
      amount_paise: 0,
      upi_transaction_ref: null,
      payment_submitted_at: null,
      payment_reviewed_at: null,
      registered_at: '2026-12-26T11:00:00Z',
      checked_in_at: null,
    }

    const rpcSpy = mockRpc(async (fn, params) => {
      if (fn === 'get_my_event_passes') return { data: [], error: null }
      if (fn === 'lookup_event_ticket_status') {
        expect(params).toEqual({
          p_ticket_code: freeTicketCode,
          p_email: 'college-email@example.edu',
        })
        return { data: freeServerStatus, error: null }
      }
      return { data: null, error: null }
    })

    const recovered = await recoverAttendeePassesFromSupabase({
      userId: 'auth-user-2',
      userEmail: 'personal@example.com',
    })
    expect(rpcSpy).toHaveBeenCalledWith('get_my_event_passes')
    expect(rpcSpy).toHaveBeenCalledWith('lookup_event_ticket_status', {
      p_ticket_code: freeTicketCode,
      p_email: 'college-email@example.edu',
    })
    expect(recovered).toHaveLength(1)
    expect(recovered[0]?.ticketCode).toBe(freeTicketCode)
    expect(isAttendeeTicketActive(recovered[0]!)).toBe(true)
    expect(ticketStatusToAttendee(freeServerStatus).ticketActive).toBe(true)

    clearTicketRecoveryRefs()
    expect(loadTicketRecoveryRefs('auth-user-2')).toHaveLength(0)
  })

  it('renders AFTER HOURS collectible pass theme and strictly gates active QR rendering', () => {
    const activeHtml = renderToStaticMarkup(
      <DigitalPassCard
        attendee={{
          id: regId,
          eventId,
          eventName: 'AFTER HOURS',
          eventDate: '10 January 2027',
          eventTime: '7:00 PM',
          eventVenue: 'Turf Arena, Nagpur',
          ticketCode,
          ticketActive: true,
          name: 'Sakshi Rakhade',
          email: 'sakshi@sbjit.edu.in',
          registeredAt: '2026-12-26T12:00:00Z',
          status: 'CONFIRMED',
          paymentStatus: 'paid',
          amountPaise: 100,
          upiTransactionRef: '12345678901',
        }}
        onDone={() => {}}
      />,
    )
    expect(activeHtml).toContain('is-after-hours')
    expect(activeHtml).toContain('INNOVANTA PRESENTS')
    expect(activeHtml).toContain('AFTER HOURS')
    expect(activeHtml).toContain('Get Together')
    expect(activeHtml).toContain('Real Conversations')
    expect(activeHtml).toContain('MANIFEST')
    expect(activeHtml).toContain('SCAN FOR ENTRY')
    expect(activeHtml).toContain('10 January 2027 · 7:00 PM')
    expect(activeHtml).toContain('Turf Arena, Nagpur')
    expect(activeHtml).toContain('12345678901')
    expect(activeHtml).toContain('Scannable QR code for ticket ' + ticketCode)
    expect(activeHtml).toContain('Copy Ticket ID')
    expect(activeHtml).toContain('Print pass')

    const pendingHtml = renderToStaticMarkup(
      <DigitalPassCard
        attendee={{
          id: regId,
          eventId,
          eventName: 'AFTER HOURS',
          eventDate: 'TBA',
          eventVenue: 'TBA',
          ticketCode,
          ticketActive: false,
          name: 'S***',
          email: 's***@sbjit.edu.in',
          registeredAt: '2026-12-26T12:00:00Z',
          status: 'CONFIRMED',
          paymentStatus: 'payment_pending',
          amountPaise: 100,
          upiTransactionRef: '12345678901',
        }}
        onRefreshStatus={() => {}}
      />,
    )
    expect(pendingHtml).toContain('Payment Pending')
    expect(pendingHtml).toContain('QR Locked')
    expect(pendingHtml).toContain('Refresh status')
    expect(pendingHtml).not.toContain('Scannable QR code for ticket')
    expect(pendingHtml).not.toContain('Print pass')

    const otherEventHtml = renderToStaticMarkup(
      <DigitalPassCard
        attendee={{
          id: freeRegId,
          eventId: freeEventId,
          eventName: 'Brew &amp; Build',
          eventDate: '18 October 2026',
          eventVenue: 'Ofis India, Nagpur',
          ticketCode: freeTicketCode,
          ticketActive: true,
          name: 'Diya Kulkarni',
          email: 'diya@example.com',
          registeredAt: '2026-12-26T11:00:00Z',
          status: 'CONFIRMED',
          paymentStatus: 'not_required',
        }}
      />,
    )
    expect(otherEventHtml).toContain('is-editorial')
    expect(otherEventHtml).not.toContain('is-after-hours')
    expect(otherEventHtml).not.toContain('Get Together')
    expect(otherEventHtml).toContain('Complimentary Pass')
    expect(otherEventHtml).toContain('Scannable QR code for ticket ' + freeTicketCode)

    const accountHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AuthProvider>
          <AccountSection
            user={{
              name: 'Sakshi Rakhade',
              email: 'sakshi@sbjit.edu.in',
              role: 'member',
              phone: '+919876543210',
              phoneVerified: true,
              provider: 'email',
            }}
          />
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(accountHtml).toContain('Sakshi Rakhade')
    expect(accountHtml).toContain('Passes &amp; Certificates')
    expect(accountHtml).toContain('Profile &amp; Security')
    expect(accountHtml).toContain('Activity')
    expect(accountHtml).toContain('Event passes')
    expect(accountHtml).toContain('Certificates')
  })
})
