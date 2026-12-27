import { toAttendee, type Attendee } from '../data/attendees'
import type { EventRegistrationRecord } from './database.types'

export const EVENT_OCCUPATION_OPTIONS = [
  { value: 'Student', label: 'Student' },
  { value: 'Working professional', label: 'Working professional' },
  { value: 'Entrepreneur', label: 'Entrepreneur' },
  { value: 'Freelancer', label: 'Freelancer' },
  { value: 'Homemaker / household member', label: 'Homemaker / household member' },
  { value: 'Other', label: 'Other interested individual' },
] as const

export const PENDING_EVENT_REGISTRATION_KEY = 'innovanta-pending-event-registration-v1'
const PENDING_REGISTRATION_TTL_MS = 30 * 60 * 1000

export interface PendingEventRegistrationIntent {
  eventId: string
  eventName?: string
  returnPath: string
  savedAt: number
}

export function sanitizeInternalReturnPath(raw?: string | null): string {
  if (typeof raw !== 'string') return '/events'
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/events'
  return trimmed
}

export function savePendingEventRegistration(intent: {
  eventId: string
  eventName?: string
  returnPath?: string
}): void {
  if (typeof window === 'undefined' || !intent.eventId.trim()) return
  const payload: PendingEventRegistrationIntent = {
    eventId: intent.eventId.trim(),
    ...(intent.eventName?.trim() ? { eventName: intent.eventName.trim() } : {}),
    returnPath: sanitizeInternalReturnPath(intent.returnPath),
    savedAt: Date.now(),
  }
  try {
    window.sessionStorage.setItem(PENDING_EVENT_REGISTRATION_KEY, JSON.stringify(payload))
  } catch {
    // ignore storage errors
  }
}

export function readPendingEventRegistration(
  now = Date.now(),
): PendingEventRegistrationIntent | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(PENDING_EVENT_REGISTRATION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PendingEventRegistrationIntent> | null
    if (
      !parsed ||
      typeof parsed.eventId !== 'string' ||
      !parsed.eventId.trim() ||
      typeof parsed.savedAt !== 'number' ||
      now - parsed.savedAt > PENDING_REGISTRATION_TTL_MS
    ) {
      window.sessionStorage.removeItem(PENDING_EVENT_REGISTRATION_KEY)
      return null
    }
    return {
      eventId: parsed.eventId.trim(),
      ...(typeof parsed.eventName === 'string' && parsed.eventName.trim()
        ? { eventName: parsed.eventName.trim() }
        : {}),
      returnPath: sanitizeInternalReturnPath(parsed.returnPath),
      savedAt: parsed.savedAt,
    }
  } catch {
    try {
      window.sessionStorage.removeItem(PENDING_EVENT_REGISTRATION_KEY)
    } catch {
      // ignore storage errors
    }
    return null
  }
}

export function clearPendingEventRegistration(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(PENDING_EVENT_REGISTRATION_KEY)
  } catch {
    // ignore storage errors
  }
}

export function resolvePostLoginDestination(input: {
  adminAllowed: boolean
  fallbackDestination: string
  pendingEvent?: PendingEventRegistrationIntent | null
}): string {
  if (input.pendingEvent) {
    return sanitizeInternalReturnPath(input.pendingEvent.returnPath)
  }
  return input.adminAllowed ? '/admin' : input.fallbackDestination
}

export type EventRegistrationTarget =
  | { kind: 'internal' }
  | { kind: 'external'; url: string }
  | { kind: 'invalid_external'; message: string }

/**
 * Resolves how an OPEN event should handle registration:
 * - No registration_url (null / undefined / '') uses INNOVANTA's built-in registration modal.
 * - Valid http(s) URLs open the configured external registration link.
 * - Whitespace-only, incomplete placeholders (https://forms.gle/), or invalid/unsafe URLs
 *   return an actionable message instead of rendering a dead or broken link.
 */
export function resolveEventRegistrationTarget(event: {
  name?: string
  registrationUrl?: string | null
}): EventRegistrationTarget {
  const raw = event.registrationUrl
  if (raw === null || raw === undefined || raw === '') {
    return { kind: 'internal' }
  }

  const trimmed = raw.trim()
  const label = event.name?.trim() || 'this event'
  if (
    !trimmed ||
    trimmed.toLowerCase() === 'https://forms.gle/' ||
    trimmed.toLowerCase() === 'http://forms.gle/'
  ) {
    return {
      kind: 'invalid_external',
      message: `Registration link for ${label} is missing or incomplete. Please contact the event organizers.`,
    }
  }

  try {
    const parsed = new URL(trimmed)
    const isHttp = parsed.protocol === 'https:' || parsed.protocol === 'http:'
    const validHost =
      Boolean(parsed.hostname) &&
      (parsed.hostname.includes('.') || parsed.hostname === 'localhost')
    if (!isHttp || !validHost) {
      return {
        kind: 'invalid_external',
        message: `Registration link for ${label} is invalid. Please contact the event organizers.`,
      }
    }
    return { kind: 'external', url: parsed.toString() }
  } catch {
    return {
      kind: 'invalid_external',
      message: `Registration link for ${label} is invalid. Please contact the event organizers.`,
    }
  }
}

export function normalizeReferralCode(raw: string): string {
  return raw.trim().toUpperCase()
}

export interface PendingUpiPaymentState {
  id: string
  ticketCode: string
  email: string
  amountPaise: number
  eventName: string
  submittedUtr?: string
}

export type RegistrationOutcome =
  | { kind: 'upi_payment'; pendingPayment: PendingUpiPaymentState; attendee: Attendee }
  | { kind: 'free_pass'; pass: Attendee }

/**
 * Resolves the post-registration UI destination strictly from server registration state
 * and event fee configuration. Paid registrations ALWAYS route to the UPI QR modal
 * and never issue an active free pass.
 */
export function resolveRegistrationOutcome(input: {
  record: EventRegistrationRecord
  eventId: string
  eventName: string
  eventDate: string
  eventVenue: string
  fallbackEmail: string
  catalogFeePaise?: number
}): RegistrationOutcome {
  const { record, eventId, eventName, eventDate, eventVenue, fallbackEmail, catalogFeePaise = 0 } = input
  const attendee = toAttendee(record, {
    id: eventId,
    name: eventName,
    date: eventDate,
    venue: eventVenue,
  })

  if (record.status === 'cancelled') {
    throw new Error('This registration is cancelled and cannot issue a ticket.')
  }

  if (record.payment_status === 'failed' || record.payment_status === 'refunded') {
    throw new Error(
      record.payment_status === 'refunded'
        ? 'This registration has been refunded and its ticket has been revoked.'
        : 'Previous payment verification failed for this registration. Contact the event organizers.',
    )
  }

  const authoritativeAmountPaise =
    (record.amount_paise ?? 0) > 0 ? record.amount_paise! : catalogFeePaise

  if (record.payment_status === 'payment_pending' || authoritativeAmountPaise > 0) {
    if (record.payment_status === 'paid' && record.ticket_active) {
      return { kind: 'free_pass', pass: attendee }
    }
    if (authoritativeAmountPaise <= 0) {
      throw new Error('The payable event fee could not be verified by the server.')
    }
    if (record.payment_status === 'not_required' && catalogFeePaise > 0) {
      throw new Error(
        'This paid event is missing its server fee configuration (entry_fee_paise). No active pass was issued—please ask an organizer to save the event fee.',
      )
    }
    return {
      kind: 'upi_payment',
      attendee,
      pendingPayment: {
        id: record.id,
        ticketCode: record.ticket_code,
        email: record.attendee_email || fallbackEmail,
        amountPaise: authoritativeAmountPaise,
        eventName,
        ...(record.upi_transaction_ref ? { submittedUtr: record.upi_transaction_ref } : {}),
      },
    }
  }

  return { kind: 'free_pass', pass: attendee }
}
