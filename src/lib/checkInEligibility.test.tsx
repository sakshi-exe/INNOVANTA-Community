import adminCenterSource from '../components/admin/AdminCommandCenter.tsx?raw'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CheckInDesk } from '../components/CheckInDesk'
import {
  canCheckInAttendee,
  getAttendeeCheckInStatusBadge,
  isAttendeeTicketActive,
  ticketStatusToAttendee,
  toAttendee,
  type Attendee,
  type AttendeeEvent,
} from '../data/attendees'
import type { EventRegistrationRecord } from './database.types'
import { checkInEventAttendee, setEventAttendeeCheckIn } from './publicData'
import * as supabaseModule from './supabase'

const sampleEvent: AttendeeEvent = {
  id: '22222222-3333-4444-8555-666666666666',
  name: 'AFTER HOURS',
  date: '2026-12-30',
  venue: 'Nagpur',
}

function makeAttendee(overrides: Partial<Attendee> = {}): Attendee {
  return {
    id: '11111111-2222-4333-8444-555555555555',
    ticketCode: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
    ticketActive: true,
    eventId: sampleEvent.id,
    eventName: sampleEvent.name,
    eventDate: sampleEvent.date,
    eventVenue: sampleEvent.venue,
    name: 'Aarav Mehta',
    email: 'aarav@example.com',
    registeredAt: '2026-12-28T10:00:00Z',
    status: 'CONFIRMED',
    paymentStatus: 'paid',
    amountPaise: 16900,
    upiTransactionRef: '435912345678',
    paymentId: '435912345678',
    ...overrides,
  }
}

function mockRpc(
  implementation: (
    fn: string,
    params?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>,
) {
  const rpcSpy = vi.fn(implementation)
  vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
    rpc: rpcSpy,
  } as unknown as ReturnType<typeof supabaseModule.getSupabaseClient>)
  return rpcSpy
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Check-In Desk payment-state eligibility & UI controls', () => {
  it('enforces strict canCheckInAttendee rules across paid, free, locked, rejected, refunded, cancelled, and checked-in states', () => {
    // Pending (awaiting UTR and pending review)
    expect(
      canCheckInAttendee(
        makeAttendee({
          paymentStatus: 'payment_pending',
          ticketActive: false,
          upiTransactionRef: undefined,
          paymentId: undefined,
        }),
      ),
    ).toBe(false)
    expect(
      canCheckInAttendee(
        makeAttendee({
          paymentStatus: 'payment_pending',
          ticketActive: true, // Even if a flag leaked true, payment_pending is blocked
        }),
      ),
    ).toBe(false)

    // Paid event with active confirmed ticket -> eligible
    expect(canCheckInAttendee(makeAttendee({ paymentStatus: 'paid', ticketActive: true }))).toBe(true)

    // Paid event without active ticket -> locked
    expect(canCheckInAttendee(makeAttendee({ paymentStatus: 'paid', ticketActive: false }))).toBe(false)
    expect(canCheckInAttendee(makeAttendee({ paymentStatus: 'paid', ticketActive: undefined }))).toBe(false)

    // Free events: not_required or paid allowed only when amountPaise <= 0
    expect(
      canCheckInAttendee(
        makeAttendee({
          paymentStatus: 'not_required',
          amountPaise: 0,
          ticketActive: true,
          upiTransactionRef: undefined,
          paymentId: undefined,
        }),
      ),
    ).toBe(true)
    expect(
      canCheckInAttendee(
        makeAttendee({
          paymentStatus: 'paid',
          amountPaise: 0,
          ticketActive: true,
        }),
      ),
    ).toBe(true)
    expect(
      canCheckInAttendee(
        makeAttendee({
          paymentStatus: 'not_required',
          amountPaise: 16900,
          ticketActive: true,
        }),
      ),
    ).toBe(false)
    expect(
      isAttendeeTicketActive(
        makeAttendee({
          paymentStatus: 'not_required',
          amountPaise: 16900,
          ticketActive: true,
        }),
      ),
    ).toBe(false)

    // Rejected, refunded, cancelled, checked-in, and missing payment status -> blocked
    expect(canCheckInAttendee(makeAttendee({ paymentStatus: 'failed', ticketActive: false }))).toBe(false)
    expect(canCheckInAttendee(makeAttendee({ paymentStatus: 'refunded', ticketActive: false }))).toBe(false)
    expect(canCheckInAttendee(makeAttendee({ status: 'CANCELLED', paymentStatus: 'paid', ticketActive: true }))).toBe(false)
    expect(canCheckInAttendee(makeAttendee({ status: 'CHECKED_IN', paymentStatus: 'paid', ticketActive: true }))).toBe(false)
    expect(canCheckInAttendee(makeAttendee({ paymentStatus: undefined, ticketActive: true }))).toBe(false)

    // Status labels match exact locked/rejected/refunded/cancelled/checked-in states
    expect(
      getAttendeeCheckInStatusBadge(makeAttendee({ paymentStatus: 'payment_pending', ticketActive: false })),
    ).toEqual({ label: 'Ticket Locked', tone: 'soon' })
    expect(
      getAttendeeCheckInStatusBadge(makeAttendee({ paymentStatus: 'failed', ticketActive: false })),
    ).toEqual({ label: 'Payment Rejected', tone: 'closed' })
    expect(
      getAttendeeCheckInStatusBadge(makeAttendee({ paymentStatus: 'refunded', ticketActive: false })),
    ).toEqual({ label: 'Refunded · Revoked', tone: 'closed' })
    expect(
      getAttendeeCheckInStatusBadge(makeAttendee({ status: 'CANCELLED', paymentStatus: 'paid', ticketActive: true })),
    ).toEqual({ label: 'Cancelled', tone: 'closed' })
    expect(
      getAttendeeCheckInStatusBadge(makeAttendee({ status: 'CHECKED_IN', paymentStatus: 'paid', ticketActive: true })),
    ).toEqual({ label: 'Checked in', tone: 'open' })

    // DB mapping keeps not_required paid-amount anomalies locked
    const malformedFreeRow: EventRegistrationRecord = {
      id: '33333333-4444-4555-8666-777777777777',
      event_id: sampleEvent.id,
      attendee_name: 'Anomaly User',
      attendee_email: 'anomaly@example.com',
      attendee_phone: null,
      college: null,
      city: null,
      course: null,
      academic_year: null,
      linkedin_url: null,
      interest: null,
      referral_source: null,
      ticket_code: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
      ticket_active: true,
      ticket_issued_at: null,
      status: 'confirmed',
      payment_status: 'not_required',
      payment_provider: null,
      payment_order_id: null,
      payment_id: null,
      upi_transaction_ref: null,
      payment_submitted_at: null,
      payment_reviewed_at: null,
      payment_reviewed_by: null,
      amount_paise: 16900,
      currency: 'INR',
      paid_at: null,
      registered_at: '2026-12-28T10:00:00Z',
      checked_in_at: null,
      checked_in_by: null,
    }
    expect(canCheckInAttendee(toAttendee(malformedFreeRow, sampleEvent))).toBe(false)
    expect(
      ticketStatusToAttendee({
        registration_id: malformedFreeRow.id,
        event_id: sampleEvent.id,
        event_name: sampleEvent.name,
        event_date: sampleEvent.date,
        event_venue: sampleEvent.venue,
        attendee_name: malformedFreeRow.attendee_name,
        attendee_email: malformedFreeRow.attendee_email,
        ticket_code: malformedFreeRow.ticket_code,
        status: 'confirmed',
        payment_status: 'not_required',
        ticket_active: true,
        ticket_issued_at: null,
        amount_paise: 16900,
        upi_transaction_ref: null,
        payment_submitted_at: null,
        payment_reviewed_at: null,
        registered_at: malformedFreeRow.registered_at,
        checked_in_at: null,
      }).ticketActive,
    ).toBe(false)
  })

  it('hides Check in button in CheckInDesk for all ineligible rows and keeps payment review separate', () => {
    const renderDesk = (attendees: Attendee[]) =>
      renderToStaticMarkup(
        <CheckInDesk
          open
          events={[sampleEvent]}
          attendees={attendees}
          onClose={vi.fn()}
          onCheckInByCode={vi.fn()}
          onToggleCheckIn={vi.fn()}
          onReviewPayment={vi.fn()}
          onAddAttendee={vi.fn()}
        />,
      )

    const extractRowActions = (html: string) =>
      html.match(/<div class="checkin-row-actions">[\s\S]*?<\/div>/)?.[0] ?? ''

    // 1. Awaiting UTR (₹169) -> no Check in button, no Verify/Reject (no UTR), shows Ticket Locked
    const awaitingUtrActions = extractRowActions(
      renderDesk([
        makeAttendee({
          paymentStatus: 'payment_pending',
          ticketActive: false,
          upiTransactionRef: undefined,
          paymentId: undefined,
        }),
      ]),
    )
    expect(awaitingUtrActions).not.toContain('Check in')
    expect(awaitingUtrActions).not.toContain('Verify payment')
    expect(awaitingUtrActions).toContain('Ticket Locked')

    // 2. Pending with UTR -> Verify payment & Reject available separately, Check in hidden, Ticket Locked shown
    const pendingWithUtrActions = extractRowActions(
      renderDesk([makeAttendee({ paymentStatus: 'payment_pending', ticketActive: false })]),
    )
    expect(pendingWithUtrActions).toContain('Verify payment')
    expect(pendingWithUtrActions).toContain('Reject')
    expect(pendingWithUtrActions).not.toContain('Check in')
    expect(pendingWithUtrActions).toContain('Ticket Locked')

    // 3. Paid + active confirmed ticket -> Check in & Pass rendered
    const paidActiveActions = extractRowActions(
      renderDesk([makeAttendee({ paymentStatus: 'paid', ticketActive: true, status: 'CONFIRMED' })]),
    )
    expect(paidActiveActions).toContain('Check in')
    expect(paidActiveActions).toContain('Pass')
    expect(paidActiveActions).not.toContain('Verify payment')

    // 4. Paid + inactive ticket -> Check in & Pass hidden, Ticket Locked rendered
    const paidLockedActions = extractRowActions(
      renderDesk([makeAttendee({ paymentStatus: 'paid', ticketActive: false, status: 'CONFIRMED' })]),
    )
    expect(paidLockedActions).not.toContain('Check in')
    expect(paidLockedActions).not.toContain('Pass')
    expect(paidLockedActions).toContain('Ticket Locked')

    // 5. Rejected -> Check in hidden, Payment Rejected rendered
    const rejectedActions = extractRowActions(
      renderDesk([makeAttendee({ paymentStatus: 'failed', ticketActive: false })]),
    )
    expect(rejectedActions).not.toContain('Check in')
    expect(rejectedActions).toContain('Payment Rejected')

    // 6. Refunded -> Check in hidden, Refunded · Revoked rendered
    const refundedActions = extractRowActions(
      renderDesk([makeAttendee({ paymentStatus: 'refunded', ticketActive: false })]),
    )
    expect(refundedActions).not.toContain('Check in')
    expect(refundedActions).toContain('Refunded · Revoked')

    // 7. Cancelled -> Check in hidden, Cancelled rendered
    const cancelledActions = extractRowActions(
      renderDesk([makeAttendee({ status: 'CANCELLED', paymentStatus: 'paid', ticketActive: true })]),
    )
    expect(cancelledActions).not.toContain('Check in')
    expect(cancelledActions).toContain('Cancelled')

    // 8. Checked-in (duplicate prevention) -> Check in button absent, Checked in badge + Certificate + Pass shown
    const checkedInActions = extractRowActions(
      renderDesk([
        makeAttendee({
          status: 'CHECKED_IN',
          checkedInAt: '2026-12-28T11:00:00Z',
          paymentStatus: 'paid',
          ticketActive: true,
        }),
      ]),
    )
    expect(checkedInActions).not.toContain('>Check in<')
    expect(checkedInActions).toContain('Checked in')
    expect(checkedInActions).toContain('Certificate')
    expect(checkedInActions).toContain('Pass')

    // 9. Free event (amountPaise = 0, not_required, ticketActive = true) -> Check in rendered
    const freeActiveActions = extractRowActions(
      renderDesk([
        makeAttendee({
          paymentStatus: 'not_required',
          amountPaise: 0,
          ticketActive: true,
          upiTransactionRef: undefined,
          paymentId: undefined,
        }),
      ]),
    )
    expect(freeActiveActions).toContain('Check in')
    expect(freeActiveActions).toContain('Pass')
  })

  it('guards AdminCommandCenter check-in button rendering & separate payment actions', () => {
    expect(adminCenterSource).toContain('const checkInEligible = canCheckInAttendee(att)')
    expect(adminCenterSource).toContain('{checkInEligible ? (')
    expect(adminCenterSource).toContain('<span className={`status ${statusBadge.tone}`}>{statusBadge.label}</span>')
    expect(adminCenterSource).toContain("att.paymentStatus === 'payment_pending' && submittedUtr")
    expect(adminCenterSource).toContain('disabled={checkingInId === att.id}')
  })

  it('preserves authoritative RPC check-in blocks for pending, rejected, refunded, cancelled, and duplicate scans', async () => {
    // Reversal or falsy check-in always rejects before calling Supabase RPC
    const noCallSpy = mockRpc(async () => ({ data: null, error: null }))
    await expect(setEventAttendeeCheckIn('11111111-2222-4333-8444-555555555555', false)).rejects.toThrow(
      'Check-in is single-use and cannot be reversed once recorded.',
    )
    expect(noCallSpy).not.toHaveBeenCalled()

    // Pending, rejected, refunded, cancelled, and duplicate check-in failures from Supabase RPC propagate intact
    for (const msg of [
      'Payment verification is still pending. Entry ticket is inactive.',
      'Payment was rejected. This ticket is inactive.',
      'Payment has been refunded. Ticket access has been revoked.',
      'A cancelled registration cannot be checked in.',
      'This ticket has already been checked in and cannot be reused.',
    ]) {
      mockRpc(async () => ({ data: null, error: { message: msg } }))
      await expect(
        setEventAttendeeCheckIn('11111111-2222-4333-8444-555555555555', true),
      ).rejects.toThrow(msg)
      await expect(checkInEventAttendee('9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d')).rejects.toThrow(msg)
    }
  })
})
