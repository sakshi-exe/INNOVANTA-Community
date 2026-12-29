import type {
  AttendeeTicketStatus,
  EventPaymentStatus,
  EventRegistrationRecord,
} from '../lib/database.types'
import { parseUtrTag } from '../lib/upiPayments'

export type AttendeeStatus = 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED'

export interface Attendee {
  id: string
  ticketCode: string
  ticketActive?: boolean
  ticketIssuedAt?: string
  eventId: string
  eventName: string
  eventDate: string
  eventTime?: string
  eventVenue: string
  name: string
  email: string
  interest?: string
  registeredAt: string
  status: AttendeeStatus
  checkedInAt?: string
  paymentStatus?: EventPaymentStatus
  paymentId?: string
  amountPaise?: number
  upiTransactionRef?: string
  paymentSubmittedAt?: string
  paymentReviewedAt?: string
  paymentReviewedBy?: string
}

export interface AttendeeEvent {
  id: string
  name: string
  date: string
  time?: string
  venue: string
}

export function hasValidAttendeePayment(
  attendee: Pick<Attendee, 'paymentStatus' | 'amountPaise'>,
): boolean {
  if (attendee.paymentStatus === 'paid') return true
  if (attendee.paymentStatus === 'not_required') {
    const amount = attendee.amountPaise ?? 0
    return Number.isFinite(amount) && amount <= 0
  }
  return false
}

export function isAttendeeTicketActive(
  attendee: Pick<Attendee, 'status' | 'paymentStatus' | 'ticketActive' | 'amountPaise'>,
): boolean {
  if (attendee.status === 'CANCELLED') return false
  if (attendee.ticketActive !== undefined) {
    if (attendee.ticketActive !== true) return false
  }
  if (attendee.paymentStatus === undefined) {
    return attendee.ticketActive === undefined || attendee.ticketActive === true
  }
  return hasValidAttendeePayment(attendee)
}

/**
 * Strict check-in eligibility guard: requires a CONFIRMED registration,
 * explicitly active ticket, and verified payment (paid, or not_required
 * solely when amountPaise <= 0).
 */
export function canCheckInAttendee(
  attendee: Pick<Attendee, 'status' | 'paymentStatus' | 'ticketActive' | 'amountPaise'>,
): boolean {
  if (attendee.status !== 'CONFIRMED') return false
  if (attendee.ticketActive !== true) return false
  return hasValidAttendeePayment(attendee)
}

export interface AttendeeStatusPresentation {
  label: string
  tone: 'open' | 'soon' | 'closed'
}

/**
 * Returns a consistent human-readable status pill for attendee check-in
 * controls whenever check-in is already completed or locked/ineligible.
 */
export function getAttendeeCheckInStatusBadge(
  attendee: Pick<Attendee, 'status' | 'paymentStatus' | 'ticketActive' | 'amountPaise'>,
): AttendeeStatusPresentation {
  if (attendee.status === 'CHECKED_IN') {
    return { label: 'Checked in', tone: 'open' }
  }
  if (attendee.status === 'CANCELLED') {
    return { label: 'Cancelled', tone: 'closed' }
  }
  if (attendee.paymentStatus === 'failed') {
    return { label: 'Payment Rejected', tone: 'closed' }
  }
  if (attendee.paymentStatus === 'refunded') {
    return { label: 'Refunded · Revoked', tone: 'closed' }
  }
  if (!canCheckInAttendee(attendee)) {
    return { label: 'Ticket Locked', tone: 'soon' }
  }
  return { label: 'Ticket Active', tone: 'open' }
}

export function toAttendee(row: EventRegistrationRecord, event?: AttendeeEvent): Attendee {
  const utrFallback = !row.payment_id ? parseUtrTag(row.interest) : null
  const paymentId = row.upi_transaction_ref ?? row.payment_id ?? utrFallback?.utr
  const upiTransactionRef = row.upi_transaction_ref ?? row.payment_id ?? utrFallback?.utr
  const amountPaise =
    row.amount_paise ?? (utrFallback?.feeInr ? Math.round(utrFallback.feeInr * 100) : undefined)
  const paymentStatus: EventPaymentStatus | undefined =
    row.payment_status && row.payment_status !== 'not_required'
      ? row.payment_status
      : utrFallback
        ? 'payment_pending'
        : row.payment_status
  const computedTicketActive =
    row.status !== 'cancelled' &&
    (paymentStatus === 'paid' ||
      (paymentStatus === 'not_required' && (amountPaise ?? 0) <= 0)) &&
    (row.ticket_active === undefined ? true : row.ticket_active === true)

  return {
    id: row.id,
    ticketCode: row.ticket_code,
    ticketActive: computedTicketActive,
    ...(row.ticket_issued_at ? { ticketIssuedAt: row.ticket_issued_at } : {}),
    eventId: row.event_id,
    eventName: event?.name ?? 'Event details unavailable',
    eventDate: event?.date ?? '',
    ...(event?.time ? { eventTime: event.time } : {}),
    eventVenue: event?.venue ?? '',
    name: row.attendee_name,
    email: row.attendee_email,
    ...(row.interest ? { interest: row.interest } : {}),
    registeredAt: row.registered_at,
    paymentStatus: row.payment_status,
    ...(upiTransactionRef ? { upiTransactionRef } : {}),
    ...(row.payment_submitted_at ? { paymentSubmittedAt: row.payment_submitted_at } : {}),
    ...(row.payment_reviewed_at ? { paymentReviewedAt: row.payment_reviewed_at } : {}),
    ...(row.payment_reviewed_by ? { paymentReviewedBy: row.payment_reviewed_by } : {}),
    status:
      row.status === 'checked_in'
        ? 'CHECKED_IN'
        : row.status === 'cancelled'
          ? 'CANCELLED'
          : 'CONFIRMED',
    ...(row.checked_in_at ? { checkedInAt: row.checked_in_at } : {}),
    ...(paymentStatus ? { paymentStatus } : {}),
    ...(paymentId ? { paymentId } : {}),
    ...(amountPaise !== undefined ? { amountPaise } : {}),
  }
}

export function ticketStatusToAttendee(row: AttendeeTicketStatus): Attendee {
  return {
    id: row.registration_id,
    ticketCode: row.ticket_code,
    ticketActive:
      row.status !== 'cancelled' &&
      Boolean(row.ticket_active) &&
      (row.payment_status === 'paid' ||
        (row.payment_status === 'not_required' && (row.amount_paise ?? 0) <= 0)),
    ...(row.ticket_issued_at ? { ticketIssuedAt: row.ticket_issued_at } : {}),
    eventId: row.event_id,
    eventName: row.event_name,
    eventDate: row.event_date,
    eventVenue: row.event_venue,
    name: row.attendee_name,
    email: row.attendee_email,
    registeredAt: row.registered_at,
    status:
      row.status === 'checked_in'
        ? 'CHECKED_IN'
        : row.status === 'cancelled'
          ? 'CANCELLED'
          : 'CONFIRMED',
    ...(row.checked_in_at ? { checkedInAt: row.checked_in_at } : {}),
    paymentStatus: row.payment_status,
    ...(row.upi_transaction_ref
      ? { upiTransactionRef: row.upi_transaction_ref, paymentId: row.upi_transaction_ref }
      : {}),
    ...(row.amount_paise !== null && row.amount_paise !== undefined ? { amountPaise: row.amount_paise } : {}),
    ...(row.payment_submitted_at ? { paymentSubmittedAt: row.payment_submitted_at } : {}),
    ...(row.payment_reviewed_at ? { paymentReviewedAt: row.payment_reviewed_at } : {}),
  }
}

export const ATTENDEES_STORAGE_KEY = 'innovanta-attendees-v1'

export function generateTicketCode(eventName: string): string {
  const prefix = eventName
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? 'X')
    .join('') || 'EV'
  const num = Math.floor(1000 + Math.random() * 9000)
  return `INV-${prefix}-${num}`
}

export const defaultAttendees: Attendee[] = [
  {
    id: 'att-1',
    ticketCode: 'INV-BB-1042',
    eventId: 'brew-and-build',
    eventName: 'Brew & Build',
    eventDate: '18 October 2026',
    eventVenue: 'Venue to be announced',
    name: 'Aarav Mehta',
    email: 'aarav.mehta@example.com',
    interest: 'AI agents & developer tools',
    registeredAt: '2026-10-02T10:15:00Z',
    status: 'CHECKED_IN',
    checkedInAt: '2026-10-18T11:32:00Z',
  },
  {
    id: 'att-2',
    ticketCode: 'INV-BB-2089',
    eventId: 'brew-and-build',
    eventName: 'Brew & Build',
    eventDate: '18 October 2026',
    eventVenue: 'Venue to be announced',
    name: 'Diya Kulkarni',
    email: 'diya.k@example.com',
    interest: 'Product design & systems',
    registeredAt: '2026-10-03T14:20:00Z',
    status: 'CONFIRMED',
  },
  {
    id: 'att-3',
    ticketCode: 'INV-BB-3154',
    eventId: 'brew-and-build',
    eventName: 'Brew & Build',
    eventDate: '18 October 2026',
    eventVenue: 'Venue to be announced',
    name: 'Rohan Nair',
    email: 'rohan.nair@example.com',
    interest: 'Hardware & robotics',
    registeredAt: '2026-10-04T09:05:00Z',
    status: 'CONFIRMED',
  },
]
