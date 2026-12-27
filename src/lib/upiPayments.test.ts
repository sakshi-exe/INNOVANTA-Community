import migration20261226Sql from '../../supabase/migrations/20261226120000_enforce_irreversible_checkin_and_guards.sql?raw'
import migration20261227Sql from '../../supabase/migrations/20261227160000_enforce_mandatory_upi_utr.sql?raw'
import adminCommandCenterSource from '../components/admin/AdminCommandCenter.tsx?raw'
import eventsPageSource from '../components/EventsPage.tsx?raw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isAttendeeTicketActive, ticketStatusToAttendee, toAttendee } from '../data/attendees'
import type { AttendeeTicketStatus, EventRegistrationRecord, UpiPaymentReceipt } from './database.types'
import {
  checkInEventAttendee,
  fetchMyEventPasses,
  lookupEventTicketStatus,
  reviewEventUpiPayment,
  setEventAttendeeCheckIn,
  submitEventUpiUtr,
} from './publicData'
import * as supabaseModule from './supabase'
import { resolveRegistrationOutcome } from './registrationFlow'
import {
  buildUpiPaymentUri,
  formatInrFromPaise,
  OFFICIAL_EVENT_PAYEE_NAME,
  OFFICIAL_EVENT_UPI_ID,
  validateUpiUtr,
} from './upiPayments'

function mockRpc(
  implementation: (fn: string, params: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>,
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

describe('UPI QR helpers & UTR validation', () => {
  it('builds a valid NPCI UPI payment URI with official UPI ID thakaretushar5260-3@oksbi', () => {
    expect(OFFICIAL_EVENT_UPI_ID).toBe('thakaretushar5260-3@oksbi')

    const uri = buildUpiPaymentUri({
      upiId: OFFICIAL_EVENT_UPI_ID,
      payeeName: OFFICIAL_EVENT_PAYEE_NAME,
      amountInr: 169,
      transactionNote: 'AFTER HOURS',
      transactionRef: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
    })
    expect(uri).toContain('upi://pay?')
    expect(uri).toContain('pa=thakaretushar5260-3%40oksbi')
    expect(uri).toContain('pn=INNOVANTA')
    expect(uri).toContain('am=169.00')
    expect(uri).toContain('cu=INR')
    expect(uri).toContain('tn=AFTER+HOURS')
    expect(uri).toContain('tr=9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6')

    const decoded = new URL(uri)
    expect(decoded.searchParams.get('pa')).toBe('thakaretushar5260-3@oksbi')
    expect(eventsPageSource).toContain('OFFICIAL_EVENT_UPI_ID')
    expect(eventsPageSource).not.toContain('9226084811@ptyes')
    expect(adminCommandCenterSource).toContain('Official collection ID is locked to <strong>{OFFICIAL_EVENT_UPI_ID}</strong>')
    expect(adminCommandCenterSource).not.toContain('9226084811@ptyes')

    expect(formatInrFromPaise(16900)).toBe('₹169')
    expect(formatInrFromPaise(0)).toBe('Free')
  })

  it('rejects invalid, repeated-digit, or malformed UTRs', () => {
    expect(validateUpiUtr('')).toBeTruthy()
    expect(validateUpiUtr('1234567')).toBeTruthy()
    expect(validateUpiUtr('000000000000')).toBeTruthy()
    expect(validateUpiUtr('AAAAAAAAAAAA')).toBeTruthy()
    expect(validateUpiUtr('UTR-1234-5678')).toBeTruthy()
    expect(validateUpiUtr('435912345678')).toBeNull()
    expect(validateUpiUtr('AxisBank123456')).toBeNull()
  })
})

describe('UPI payment RPC flows (publicData)', () => {
  const sampleTicket = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d'
  const sampleRegId = '11111111-2222-4333-8444-555555555555'

  it('submits a valid UTR and keeps payment_status strictly payment_pending', async () => {
    const receipt: UpiPaymentReceipt = {
      id: sampleRegId,
      event_id: '22222222-3333-4444-8555-666666666666',
      ticket_code: sampleTicket,
      payment_status: 'payment_pending',
      payment_provider: 'upi_qr',
      upi_transaction_ref: '435912345678',
      amount_paise: 19900,
      currency: 'INR',
      payment_submitted_at: '2026-12-25T00:00:00Z',
    }
    const rpcSpy = mockRpc(async () => ({ data: receipt, error: null }))

    const result = await submitEventUpiUtr({
      ticketCode: sampleTicket,
      email: ' Builder@Example.COM ',
      utr: ' 435912345678 ',
      expectedAmountPaise: 19900,
    })

    expect(rpcSpy).toHaveBeenCalledWith('submit_event_upi_utr', {
      p_ticket_code: sampleTicket,
      p_email: 'builder@example.com',
      p_utr: '435912345678',
      p_expected_amount_paise: 19900,
    })
    expect(result.payment_status).toBe('payment_pending')
    expect(result.upi_transaction_ref).toBe('435912345678')
  })

  it('rejects invalid UTR locally before calling Supabase RPC', async () => {
    const rpcSpy = mockRpc(async () => ({ data: null, error: null }))

    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'builder@example.com',
        utr: '000000000',
        expectedAmountPaise: 19900,
      }),
    ).rejects.toThrow(/UTR \/ Reference ID/i)

    expect(rpcSpy).not.toHaveBeenCalled()
  })

  it('rejects unauthorized caller without a valid registration email', async () => {
    const rpcSpy = mockRpc(async () => ({
      data: null,
      error: { message: 'Registration ownership could not be verified for this ticket.' },
    }))

    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: '',
        utr: '435912345678',
      }),
    ).rejects.toThrow(/Registration email is required/i)
    expect(rpcSpy).not.toHaveBeenCalled()

    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'attacker@example.com',
        utr: '435912345678',
      }),
    ).rejects.toThrow(/ownership could not be verified/i)
  })

  it('rejects invalid or mismatched payable amounts', async () => {
    const rpcSpy = mockRpc(async () => ({
      data: null,
      error: { message: 'Payment amount does not match the official event fee.' },
    }))

    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'builder@example.com',
        utr: '435912345678',
        expectedAmountPaise: 0,
      }),
    ).rejects.toThrow(/amount is invalid/i)
    expect(rpcSpy).not.toHaveBeenCalled()

    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'builder@example.com',
        utr: '435912345678',
        expectedAmountPaise: 100,
      }),
    ).rejects.toThrow(/does not match the official event fee/i)
  })

  it('surfaces duplicate UTR and cross-column duplicate UTR rejections from the database RPC', async () => {
    mockRpc(async () => ({
      data: null,
      error: {
        code: '23505',
        message: 'This UPI transaction reference has already been submitted for another registration.',
      },
    }))

    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'builder@example.com',
        utr: '435912345678',
        expectedAmountPaise: 19900,
      }),
    ).rejects.toThrow(/already been submitted/i)

    // Cross-column collision (same UTR stored previously in payment_id) raises same 23505 guard
    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'builder@example.com',
        utr: '435912345678',
        expectedAmountPaise: 19900,
      }),
    ).rejects.toThrow(/already been submitted/i)
  })

  it('rejects cancelled or already-paid registrations and guards against server status escalation', async () => {
    mockRpc(async () => ({
      data: null,
      error: { message: 'Cancelled registrations cannot accept payments.' },
    }))
    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'builder@example.com',
        utr: '435912345678',
        expectedAmountPaise: 19900,
      }),
    ).rejects.toThrow(/Cancelled registrations/i)

    mockRpc(async () => ({
      data: null,
      error: { message: 'Payment has already been verified for this registration.' },
    }))
    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'builder@example.com',
        utr: '435912345678',
        expectedAmountPaise: 19900,
      }),
    ).rejects.toThrow(/already been verified/i)

    // Never accept a response that attempts to report payment_status='paid' during UTR submission
    mockRpc(async () => ({
      data: {
        id: sampleRegId,
        event_id: '22222222-3333-4444-8555-666666666666',
        ticket_code: sampleTicket,
        payment_status: 'paid',
        payment_provider: 'upi_qr',
        upi_transaction_ref: '435912345678',
        amount_paise: 19900,
        currency: 'INR',
        payment_submitted_at: '2026-12-25T00:00:00Z',
      },
      error: null,
    }))
    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'builder@example.com',
        utr: '435912345678',
        expectedAmountPaise: 19900,
      }),
    ).rejects.toThrow(/did not confirm/i)
  })

  it('allows authorized admins to approve or reject pending payments', async () => {
    const baseRecord: EventRegistrationRecord = {
      id: sampleRegId,
      event_id: '22222222-3333-4444-8555-666666666666',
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
      ticket_code: sampleTicket,
      ticket_active: true,
      ticket_issued_at: '2026-12-25T00:05:00Z',
      status: 'confirmed',
      payment_status: 'paid',
      payment_provider: 'upi_qr',
      payment_order_id: null,
      payment_id: '435912345678',
      upi_transaction_ref: '435912345678',
      payment_submitted_at: '2026-12-25T00:00:00Z',
      payment_reviewed_at: '2026-12-25T00:05:00Z',
      payment_reviewed_by: '99999999-9999-4999-8999-999999999999',
      amount_paise: 19900,
      currency: 'INR',
      paid_at: '2026-12-25T00:05:00Z',
      registered_at: '2026-12-24T23:55:00Z',
      checked_in_at: null,
      checked_in_by: null,
    }

    const approveSpy = mockRpc(async () => ({ data: baseRecord, error: null }))
    const approved = await reviewEventUpiPayment(sampleRegId, true)
    expect(approveSpy).toHaveBeenCalledWith('verify_event_upi_payment', {
      p_registration_id: sampleRegId,
      p_action: 'approve',
    })
    expect(approved.payment_status).toBe('paid')
    expect(approved.payment_reviewed_at).toBe('2026-12-25T00:05:00Z')
    expect(approved.payment_reviewed_by).toBe('99999999-9999-4999-8999-999999999999')
    const attendeeApproved = toAttendee(approved, {
      id: baseRecord.event_id,
      name: 'Brew & Build',
      date: '18 Oct 2026',
      venue: 'Nagpur',
    })
    expect(attendeeApproved.upiTransactionRef).toBe('435912345678')
    expect(attendeeApproved.paymentStatus).toBe('paid')

    const rejectSpy = mockRpc(async () => ({
      data: { ...baseRecord, payment_status: 'failed', ticket_active: false, ticket_issued_at: null, paid_at: null },
      error: null,
    }))
    const rejected = await reviewEventUpiPayment(sampleRegId, false)
    expect(rejectSpy).toHaveBeenCalledWith('verify_event_upi_payment', {
      p_registration_id: sampleRegId,
      p_action: 'reject',
    })
    expect(rejected.payment_status).toBe('failed')
    expect(rejected.ticket_active).toBe(false)
    expect(rejected.paid_at).toBeNull()
  })

  it('enforces active-ticket and paid gating for QR display, check-in, lookup, and free events', async () => {
    const pendingTicketRow: EventRegistrationRecord = {
      id: sampleRegId,
      event_id: '22222222-3333-4444-8555-666666666666',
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
      ticket_code: sampleTicket,
      ticket_active: false,
      ticket_issued_at: null,
      status: 'confirmed',
      payment_status: 'payment_pending',
      payment_provider: 'upi_qr',
      payment_order_id: null,
      payment_id: '435912345678',
      upi_transaction_ref: '435912345678',
      payment_submitted_at: '2026-12-25T00:00:00Z',
      payment_reviewed_at: null,
      payment_reviewed_by: null,
      amount_paise: 19900,
      currency: 'INR',
      paid_at: null,
      registered_at: '2026-12-24T23:55:00Z',
      checked_in_at: null,
      checked_in_by: null,
    }

    const eventMeta = { id: pendingTicketRow.event_id, name: 'Brew & Build', date: '18 Oct 2026', venue: 'Nagpur' }
    expect(isAttendeeTicketActive(toAttendee(pendingTicketRow, eventMeta))).toBe(false)
    expect(
      isAttendeeTicketActive(toAttendee({ ...pendingTicketRow, payment_status: 'failed', ticket_active: false }, eventMeta)),
    ).toBe(false)
    expect(
      isAttendeeTicketActive(toAttendee({ ...pendingTicketRow, payment_status: 'refunded', ticket_active: false }, eventMeta)),
    ).toBe(false)
    expect(
      isAttendeeTicketActive(toAttendee({ ...pendingTicketRow, payment_status: 'paid', status: 'cancelled', ticket_active: false }, eventMeta)),
    ).toBe(false)
    expect(
      isAttendeeTicketActive(toAttendee({ ...pendingTicketRow, payment_status: 'paid', ticket_active: true }, eventMeta)),
    ).toBe(true)
    expect(
      isAttendeeTicketActive(toAttendee({ ...pendingTicketRow, payment_status: 'not_required', amount_paise: 0, ticket_active: true }, eventMeta)),
    ).toBe(true)

    // Pending, duplicate, cancelled, and refunded check-in scans must all reject cleanly
    for (const msg of [
      'Payment verification is still pending. Entry ticket is inactive.',
      'This ticket has already been checked in and cannot be reused.',
      'A cancelled registration cannot be checked in.',
      'Payment has been refunded. Ticket access has been revoked.',
    ]) {
      mockRpc(async () => ({ data: null, error: { message: msg } }))
      await expect(checkInEventAttendee(sampleTicket)).rejects.toThrow(msg)
    }

    // Active approved scan succeeds and returns checked_in
    const checkedInRow: EventRegistrationRecord = {
      ...pendingTicketRow,
      payment_status: 'paid',
      ticket_active: true,
      ticket_issued_at: '2026-12-25T00:05:00Z',
      paid_at: '2026-12-25T00:05:00Z',
      status: 'checked_in',
      checked_in_at: '2026-12-25T01:00:00Z',
    }
    const checkInSpy = mockRpc(async () => ({ data: checkedInRow, error: null }))
    const checkedIn = await checkInEventAttendee(sampleTicket)
    expect(checkInSpy).toHaveBeenCalledWith('check_in_event_attendee', { p_ticket_code: sampleTicket })
    expect(checkedIn.status).toBe('checked_in')

    // Ownership-verified ticket lookup & member wallet lookup
    const ticketStatus: AttendeeTicketStatus = {
      registration_id: sampleRegId,
      event_id: pendingTicketRow.event_id,
      event_name: 'Brew & Build',
      event_date: '18 Oct 2026',
      event_venue: 'Nagpur',
      attendee_name: 'Aarav Mehta',
      attendee_email: 'aarav@example.com',
      ticket_code: sampleTicket,
      status: 'confirmed',
      payment_status: 'paid',
      ticket_active: true,
      ticket_issued_at: '2026-12-25T00:05:00Z',
      amount_paise: 19900,
      upi_transaction_ref: '435912345678',
      payment_submitted_at: '2026-12-25T00:00:00Z',
      payment_reviewed_at: '2026-12-25T00:05:00Z',
      registered_at: '2026-12-24T23:55:00Z',
      checked_in_at: null,
    }
    mockRpc(async () => ({ data: ticketStatus, error: null }))
    const lookedUp = await lookupEventTicketStatus(sampleTicket, ' AARAV@EXAMPLE.COM ')
    expect(ticketStatusToAttendee(lookedUp).ticketActive).toBe(true)

    mockRpc(async () => ({ data: [ticketStatus], error: null }))
    const walletPasses = await fetchMyEventPasses()
    expect(walletPasses).toHaveLength(1)
    expect(walletPasses[0]?.payment_status).toBe('paid')
  })

  it('rejects unauthorized admin actions and RPC failures instead of faking success', async () => {
    mockRpc(async () => ({
      data: null,
      error: { message: 'Only pending payments can be approved or rejected.' },
    }))
    await expect(reviewEventUpiPayment(sampleRegId, true)).rejects.toThrow(/Only pending payments/i)

    mockRpc(async () => ({
      data: null,
      error: { message: 'Admin access is required to verify payments.' },
    }))
    await expect(reviewEventUpiPayment(sampleRegId, true)).rejects.toThrow(/Admin access is required/i)

    mockRpc(async () => ({
      data: null,
      error: { code: 'PGRST202', message: 'Function not found' },
    }))
    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'builder@example.com',
        utr: '435912345678',
      }),
    ).rejects.toThrow(/No attendee data was changed/i)
  })

  it('routes paid registrations to UPI QR payment modal and protects against fee mismatches', () => {
    const baseRecord: EventRegistrationRecord = {
      id: sampleRegId,
      event_id: '22222222-3333-4444-8555-666666666666',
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
      ticket_code: sampleTicket,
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
      amount_paise: 19900,
      currency: 'INR',
      paid_at: null,
      registered_at: '2026-12-25T00:00:00Z',
      checked_in_at: null,
      checked_in_by: null,
    }

    const paidOutcome = resolveRegistrationOutcome({
      record: baseRecord,
      eventId: baseRecord.event_id,
      eventName: 'After Hours',
      eventDate: 'TBA',
      eventVenue: 'TBA',
      fallbackEmail: 'aarav@example.com',
      catalogFeePaise: 19900,
    })
    expect(paidOutcome.kind).toBe('upi_payment')
    if (paidOutcome.kind === 'upi_payment') {
      expect(paidOutcome.pendingPayment.amountPaise).toBe(19900)
      expect(paidOutcome.pendingPayment.ticketCode).toBe(sampleTicket)
      expect(paidOutcome.attendee.ticketActive).toBe(false)
    }

    // Mismatched free server record for a paid catalog event must fail loudly instead of issuing a free QR
    expect(() =>
      resolveRegistrationOutcome({
        record: { ...baseRecord, payment_status: 'not_required', amount_paise: 0 },
        eventId: baseRecord.event_id,
        eventName: 'After Hours',
        eventDate: 'TBA',
        eventVenue: 'TBA',
        fallbackEmail: 'aarav@example.com',
        catalogFeePaise: 19900,
      }),
    ).toThrow(/missing its server fee configuration/i)

    // True free event issues an active pass immediately
    const freeOutcome = resolveRegistrationOutcome({
      record: { ...baseRecord, payment_status: 'not_required', amount_paise: 0, ticket_active: true },
      eventId: baseRecord.event_id,
      eventName: 'Brew & Build',
      eventDate: '18 Oct 2026',
      eventVenue: 'Nagpur',
      fallbackEmail: 'aarav@example.com',
      catalogFeePaise: 0,
    })
    expect(freeOutcome.kind).toBe('free_pass')
    if (freeOutcome.kind === 'free_pass') {
      expect(freeOutcome.pass.ticketActive).toBe(true)
    }
  })

  it('enforces single-use irreversible check-in and rejects false or replay attempts', async () => {
    const rpcSpy = mockRpc(async () => ({ data: null, error: null }))

    await expect(setEventAttendeeCheckIn(sampleRegId, false)).rejects.toThrow(
      /single-use and cannot be reversed/i,
    )
    expect(rpcSpy).not.toHaveBeenCalled()

    mockRpc(async () => ({
      data: null,
      error: { message: 'This ticket has already been checked in and cannot be reused.' },
    }))
    await expect(setEventAttendeeCheckIn(sampleRegId, true)).rejects.toThrow(/already been checked in/i)
    await expect(checkInEventAttendee(sampleTicket)).rejects.toThrow(/already been checked in/i)

    mockRpc(async () => ({
      data: null,
      error: { message: 'Payment verification is still pending. Entry ticket is inactive.' },
    }))
    await expect(setEventAttendeeCheckIn(sampleRegId, true)).rejects.toThrow(/pending/i)

    const checkedInRecord: EventRegistrationRecord = {
      id: sampleRegId,
      event_id: '22222222-3333-4444-8555-666666666666',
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
      ticket_code: sampleTicket,
      ticket_active: true,
      ticket_issued_at: '2026-12-25T00:05:00Z',
      status: 'checked_in',
      payment_status: 'paid',
      payment_provider: 'upi_qr',
      payment_order_id: null,
      payment_id: '435912345678',
      upi_transaction_ref: '435912345678',
      payment_submitted_at: '2026-12-25T00:00:00Z',
      payment_reviewed_at: '2026-12-25T00:05:00Z',
      payment_reviewed_by: '33333333-4444-4555-8666-777777777777',
      amount_paise: 19900,
      currency: 'INR',
      paid_at: '2026-12-25T00:05:00Z',
      registered_at: '2026-12-24T23:55:00Z',
      checked_in_at: '2026-12-26T10:00:00Z',
      checked_in_by: '33333333-4444-4555-8666-777777777777',
    }
    const validRpcSpy = mockRpc(async () => ({ data: checkedInRecord, error: null }))
    const updated = await setEventAttendeeCheckIn(sampleRegId, true)
    expect(validRpcSpy).toHaveBeenCalledWith('set_event_attendee_check_in', {
      p_registration_id: sampleRegId,
      p_checked_in: true,
    })
    expect(updated.status).toBe('checked_in')
  })

  it('rejects null payment_status, non-boolean reversal, concurrent scans, and concurrent cross-column UTRs', async () => {
    // 1. NULL payment status must never be treated as active or eligible for check-in
    expect(
      isAttendeeTicketActive({
        status: 'CONFIRMED',
        paymentStatus: null as unknown as EventRegistrationRecord['payment_status'],
        ticketActive: undefined,
      }),
    ).toBe(false)

    expect(
      isAttendeeTicketActive(
        toAttendee(
          {
            id: sampleRegId,
            event_id: '22222222-3333-4444-8555-666666666666',
            attendee_name: 'Null Status',
            attendee_email: 'null@example.com',
            attendee_phone: null,
            college: null,
            city: null,
            course: null,
            academic_year: null,
            linkedin_url: null,
            interest: null,
            referral_source: null,
            ticket_code: sampleTicket,
            ticket_active: null as unknown as boolean,
            ticket_issued_at: null,
            status: 'confirmed',
            payment_status: null as unknown as EventRegistrationRecord['payment_status'],
            payment_provider: null,
            payment_order_id: null,
            payment_id: null,
            upi_transaction_ref: null,
            payment_submitted_at: null,
            payment_reviewed_at: null,
            payment_reviewed_by: null,
            amount_paise: null,
            currency: 'INR',
            paid_at: null,
            registered_at: '2026-12-26T00:00:00Z',
            checked_in_at: null,
            checked_in_by: null,
          },
          {
            id: '22222222-3333-4444-8555-666666666666',
            name: 'After Hours',
            date: 'TBA',
            venue: 'TBA',
          },
        ),
      ),
    ).toBe(false)

    // 8. Non-true values (false or null) passed to setEventAttendeeCheckIn must reject client-side
    const nullSpy = mockRpc(async () => ({ data: null, error: null }))
    await expect(
      setEventAttendeeCheckIn(sampleRegId, null as unknown as boolean),
    ).rejects.toThrow(/single-use and cannot be reversed/i)
    expect(nullSpy).not.toHaveBeenCalled()

    // 10 & 11. Concurrent QR check-in scans settle with at most one success and reject replay
    let alreadyCheckedIn = false
    mockRpc(async (fn) => {
      expect(fn).toBe('check_in_event_attendee')
      if (alreadyCheckedIn) {
        return {
          data: null,
          error: { message: 'This ticket has already been checked in and cannot be reused.' },
        }
      }
      alreadyCheckedIn = true
      return {
        data: {
          id: sampleRegId,
          event_id: '22222222-3333-4444-8555-666666666666',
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
          ticket_code: sampleTicket,
          ticket_active: true,
          ticket_issued_at: '2026-12-25T00:05:00Z',
          status: 'checked_in',
          payment_status: 'paid',
          payment_provider: 'upi_qr',
          payment_order_id: null,
          payment_id: '435912345678',
          upi_transaction_ref: '435912345678',
          payment_submitted_at: '2026-12-25T00:00:00Z',
          payment_reviewed_at: '2026-12-25T00:05:00Z',
          payment_reviewed_by: '33333333-4444-4555-8666-777777777777',
          amount_paise: 19900,
          currency: 'INR',
          paid_at: '2026-12-25T00:05:00Z',
          registered_at: '2026-12-24T23:55:00Z',
          checked_in_at: '2026-12-26T10:00:00Z',
          checked_in_by: '33333333-4444-4555-8666-777777777777',
        },
        error: null,
      }
    })
    const concurrentCheckIns = await Promise.allSettled([
      checkInEventAttendee(sampleTicket),
      checkInEventAttendee(sampleTicket),
    ])
    expect(concurrentCheckIns.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(concurrentCheckIns.filter((r) => r.status === 'rejected')).toHaveLength(1)

    // 13. Concurrent cross-column UTR submissions reject duplicates with 23505
    const usedRefs = new Set<string>(['LEGACYUTR123'])
    mockRpc(async (fn, params) => {
      expect(fn).toBe('submit_event_upi_utr')
      const utr = String(params.p_utr ?? '').toUpperCase()
      if (usedRefs.has(utr)) {
        return {
          data: null,
          error: {
            code: '23505',
            message: 'This UPI transaction reference has already been submitted for another registration.',
          },
        }
      }
      usedRefs.add(utr)
      return {
        data: {
          id: sampleRegId,
          event_id: '22222222-3333-4444-8555-666666666666',
          ticket_code: String(params.p_ticket_code),
          payment_status: 'payment_pending',
          payment_provider: 'upi_qr',
          upi_transaction_ref: utr,
          amount_paise: 19900,
          currency: 'INR',
          payment_submitted_at: '2026-12-26T10:00:00Z',
        },
        error: null,
      }
    })
    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'aarav@example.com',
        utr: 'LEGACYUTR123',
        expectedAmountPaise: 19900,
      }),
    ).rejects.toThrow(/already been submitted/i)

    const concurrentUtrs = await Promise.allSettled([
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'aarav@example.com',
        utr: 'CONCURRENTUTR99',
        expectedAmountPaise: 19900,
      }),
      submitEventUpiUtr({
        ticketCode: '88888888-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        email: 'other@example.com',
        utr: 'CONCURRENTUTR99',
        expectedAmountPaise: 19900,
      }),
    ])
    expect(concurrentUtrs.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(concurrentUtrs.filter((r) => r.status === 'rejected')).toHaveLength(1)

    // 16. Normal free-event check-in succeeds once and rejects replay
    let freeCheckedIn = false
    mockRpc(async () => {
      if (freeCheckedIn) {
        return {
          data: null,
          error: { message: 'This ticket has already been checked in and cannot be reused.' },
        }
      }
      freeCheckedIn = true
      return {
        data: {
          id: sampleRegId,
          event_id: '22222222-3333-4444-8555-666666666666',
          attendee_name: 'Free Attendee',
          attendee_email: 'free@example.com',
          attendee_phone: null,
          college: null,
          city: null,
          course: null,
          academic_year: null,
          linkedin_url: null,
          interest: null,
          referral_source: null,
          ticket_code: sampleTicket,
          ticket_active: true,
          ticket_issued_at: '2026-12-26T09:00:00Z',
          status: 'checked_in',
          payment_status: 'not_required',
          payment_provider: null,
          payment_order_id: null,
          payment_id: null,
          upi_transaction_ref: null,
          payment_submitted_at: null,
          payment_reviewed_at: null,
          payment_reviewed_by: null,
          amount_paise: 0,
          currency: 'INR',
          paid_at: null,
          registered_at: '2026-12-26T09:00:00Z',
          checked_in_at: '2026-12-26T10:00:00Z',
          checked_in_by: '33333333-4444-4555-8666-777777777777',
        },
        error: null,
      }
    })
    const freePassScan = await checkInEventAttendee(sampleTicket)
    expect(freePassScan.payment_status).toBe('not_required')
    expect(freePassScan.status).toBe('checked_in')
    await expect(checkInEventAttendee(sampleTicket)).rejects.toThrow(/cannot be reused/i)
  })

  it('verifies PostgreSQL hardening invariants in 20261226120000 migration SQL', () => {
    const sql = migration20261226Sql

    // NULL-safe payment checks (never use `payment_status not in (...)`)
    expect(sql).not.toMatch(/payment_status\s+not\s+in\s*\(/i)
    expect(sql).toMatch(/payment_status\s+is\s+distinct\s+from\s+'not_required'/i)
    expect(sql).toMatch(/payment_status\s+is\s+distinct\s+from\s+'paid'/i)
    expect(sql).toMatch(/ticket_active\s+is\s+distinct\s+from\s+true/i)

    // Pre-checked-in insert block BEFORE paid/free fee branch in prepare_event_registration_payment()
    const prepareMatch = sql.match(
      /create or replace function public\.prepare_event_registration_payment\(\)([\s\S]*?)create or replace function/i,
    )
    expect(prepareMatch).toBeTruthy()
    const prepareBody = prepareMatch?.[1] ?? ''
    const preCheckIdx = prepareBody.indexOf("New registrations cannot be created in a checked-in state")
    const feeBranchIdx = prepareBody.indexOf("if coalesce(fee, 0) > 0")
    expect(preCheckIdx).toBeGreaterThan(-1)
    expect(feeBranchIdx).toBeGreaterThan(preCheckIdx)
    expect(prepareBody).toContain('new.checked_in_at is not null')
    expect(prepareBody).toContain('new.checked_in_by is not null')

    // Irreversible check-in & metadata tampering guard
    expect(sql).toContain('if p_checked_in is distinct from true then')
    expect(sql).toContain('new.checked_in_at is distinct from old.checked_in_at')
    expect(sql).toContain('new.checked_in_by is distinct from old.checked_in_by')

    // Deterministic advisory lock ordering in enforce_unique_cross_column_upi_utr()
    expect(sql).toContain("least('upi_utr:' || lower(norm_upi), 'upi_utr:' || lower(norm_pay_id))")
    expect(sql).toContain("greatest('upi_utr:' || lower(norm_upi), 'upi_utr:' || lower(norm_pay_id))")

    // Fail-closed admin checks & search_path protection
    expect(sql).toContain('not coalesce((select public.is_admin()), false)')
    expect(sql).not.toContain('pg_catalog.')
    expect(sql).toContain("set search_path = ''")
    expect(sql).not.toMatch(/current_setting\(\s*'innovanta\./i)
  })

  it('enforces mandatory non-empty UTR across frontend, RPC client, and 20261227160000 SQL migration', async () => {
    // 1. Frontend inline validation rejects empty and whitespace-only UTR with required prompt
    expect(validateUpiUtr('')).toBe('Please enter your UPI transaction reference / UTR number.')
    expect(validateUpiUtr('   \t\n  ')).toBe(
      'Please enter your UPI transaction reference / UTR number.',
    )

    // Supports diverse valid UPI provider UTR lengths (8 to 35 alphanumeric characters)
    expect(validateUpiUtr('  43591234  ')).toBeNull()
    expect(validateUpiUtr('  UPI202612279876543210  ')).toBeNull()

    // 2. Client RPC guard rejects empty/whitespace UTR without invoking Supabase
    const rpcSpy = mockRpc(async () => ({ data: null, error: null }))
    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 'builder@example.com',
        utr: '   ',
        expectedAmountPaise: 16900,
      }),
    ).rejects.toThrow('Please enter your UPI transaction reference / UTR number.')
    expect(rpcSpy).not.toHaveBeenCalled()

    // 3. EventsPage disables payment submission until validateUpiUtr passes
    expect(eventsPageSource).toContain('disabled={upiSubmitting || Boolean(upiUtrValidationError)}')
    expect(eventsPageSource).toContain('aria-invalid={upiFieldTouched && Boolean(upiUtrValidationError)}')

    // 4. Backend SQL migration rejects null/empty/whitespace UTR, preserves payment_pending, requires admin approval,
    //    preserves duplicate UTR lock/check, and keeps free events working without UTR
    expect(migration20261227Sql).toContain("if p_utr is null or clean_utr = '' then")
    expect(migration20261227Sql).toContain(
      "raise exception 'Please enter your UPI transaction reference / UTR number.';",
    )
    expect(migration20261227Sql).toContain("payment_status = 'payment_pending'")
    expect(migration20261227Sql).toContain('ticket_active = false')
    expect(migration20261227Sql).toContain(
      "raise exception 'Cannot approve payment without a valid UPI transaction reference / UTR number.';",
    )
    expect(migration20261227Sql).toContain(
      "elsif new.payment_status is not distinct from 'not_required'::public.event_payment_status then",
    )
    expect(migration20261227Sql).toContain(
      "perform pg_advisory_xact_lock(hashtext('upi_utr:' || lower(clean_utr)));",
    )
  })

  it('prevents HTML5 pattern blocking trimmed UTRs and rejects masked recovery emails cleanly', async () => {
    // 1. UTR form uses noValidate so pasted whitespace doesn't silently block submit before trimming
    expect(eventsPageSource).toContain('<form noValidate onSubmit={(event) => {')
    expect(eventsPageSource).toContain('needsEmailConfirmation')

    // 2. Masked recovery emails are blocked client-side before sending an impossible ownership match to RPC
    const rpcSpy = mockRpc(async () => ({ data: null, error: null }))
    await expect(
      submitEventUpiUtr({
        ticketCode: sampleTicket,
        email: 's***@sbjit.edu.in',
        utr: '435912345678',
        expectedAmountPaise: 16900,
      }),
    ).rejects.toThrow('Registration email is required (full unmasked email) to verify ticket ownership.')
    expect(rpcSpy).not.toHaveBeenCalled()

    // 3. Pasted whitespace around a valid UTR trims & normalizes to uppercase before hitting RPC
    const validReceipt: UpiPaymentReceipt = {
      id: sampleRegId,
      event_id: '22222222-3333-4444-8555-666666666666',
      ticket_code: sampleTicket,
      payment_status: 'payment_pending',
      payment_provider: 'upi_qr',
      upi_transaction_ref: 'UPI4359123456',
      amount_paise: 16900,
      currency: 'INR',
      payment_submitted_at: '2026-12-27T15:00:00Z',
    }
    rpcSpy.mockResolvedValueOnce({ data: [validReceipt], error: null })
    const saved = await submitEventUpiUtr({
      ticketCode: sampleTicket,
      email: '  Sakshi@Sbjit.Edu.In ',
      utr: '  upi4359123456  ',
      expectedAmountPaise: 16900,
    })
    expect(saved.upi_transaction_ref).toBe('UPI4359123456')
    expect(rpcSpy).toHaveBeenCalledWith('submit_event_upi_utr', {
      p_ticket_code: sampleTicket,
      p_email: 'sakshi@sbjit.edu.in',
      p_utr: 'UPI4359123456',
      p_expected_amount_paise: 16900,
    })
  })
})
