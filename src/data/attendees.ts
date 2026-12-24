import type { EventPaymentStatus, EventRegistrationRecord } from '../lib/database.types'
import { parseUtrTag } from '../lib/upiPayments'

export type AttendeeStatus = 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED'

export interface Attendee {
  id: string
  ticketCode: string
  eventId: string
  eventName: string
  eventDate: string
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
}

export interface AttendeeEvent {
  id: string
  name: string
  date: string
  venue: string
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

  return {
    id: row.id,
    ticketCode: row.ticket_code,
    eventId: row.event_id,
    eventName: event?.name ?? 'Event details unavailable',
    eventDate: event?.date ?? '',
    eventVenue: event?.venue ?? '',
    name: row.attendee_name,
    email: row.attendee_email,
    ...(row.interest ? { interest: row.interest } : {}),
    registeredAt: row.registered_at,
    paymentStatus: row.payment_status,
    ...(upiTransactionRef ? { upiTransactionRef } : {}),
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
