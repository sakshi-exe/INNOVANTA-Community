import { afterEach, describe, expect, it, vi } from 'vitest'
import { isAttendeeTicketActive, ticketStatusToAttendee, toAttendee } from '../data/attendees'
import type { AttendeeTicketStatus, EventRegistrationRecord, UpiPaymentReceipt } from './database.types'
import {
  checkInEventAttendee,
  fetchMyEventPasses,
  lookupEventTicketStatus,
  reviewEventUpiPayment,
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
  it('builds a valid NPCI UPI payment URI with official UPI ID 9226084811@ptyes', () => {
    const uri = buildUpiPaymentUri({
      upiId: OFFICIAL_EVENT_UPI_ID,
      payeeName: OFFICIAL_EVENT_PAYEE_NAME,
      amountInr: 199,
      transactionNote: 'Brew & Build',
      transactionRef: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
    })
    expect(uri).toContain('pa=9226084811%40ptyes')
    expect(uri).toContain('pn=INNOVANTA')
    expect(uri).toContain('am=199.00')
    expect(uri).toContain('cu=INR')
    expect(formatInrFromPaise(19900)).toBe('₹199')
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
})
