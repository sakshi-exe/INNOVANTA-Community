import { ticketStatusToAttendee, type Attendee } from '../data/attendees'
import { fetchMyEventPasses, lookupEventTicketStatus } from './publicData'
import {
  clearTicketRecoveryRefs,
  findRecoveryEmailForTicket,
  loadTicketRecoveryRefs,
  mergeRecoveredAttendees,
  removeTicketRecoveryRef,
  resolveRecoverableEmail,
  saveTicketRecoveryRef,
  TICKET_RECOVERY_STORAGE_KEY,
  type StoredTicketRecoveryRef,
} from './ticketRecoveryStorage'

export {
  clearTicketRecoveryRefs,
  findRecoveryEmailForTicket,
  loadTicketRecoveryRefs,
  mergeRecoveredAttendees,
  removeTicketRecoveryRef,
  resolveRecoverableEmail,
  saveTicketRecoveryRef,
  TICKET_RECOVERY_STORAGE_KEY,
  type StoredTicketRecoveryRef,
}

function isPermanentLookupMiss(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return /No matching registration|ownership could not be verified|valid ticket ID/i.test(message)
}

/**
 * Fetches fresh authoritative registration/pass state from Supabase using:
 * 1) `get_my_event_passes()` for the authenticated user's verified email, and
 * 2) `lookup_event_ticket_status(ticket_code, email)` for locally remembered non-sensitive lookup refs.
 */
export async function recoverAttendeePassesFromSupabase(options: {
  userId?: string | null
  userEmail?: string | null
}): Promise<Attendee[]> {
  const byTicketCode = new Map<string, Attendee>()

  if (options.userEmail?.trim()) {
    try {
      const accountRows = await fetchMyEventPasses()
      for (const row of accountRows) {
        const attendee = ticketStatusToAttendee(row)
        byTicketCode.set(attendee.ticketCode.toLowerCase(), attendee)
      }
    } catch {
      // Fall back to explicit ticket-code + email lookup refs below
    }
  }

  const refs = loadTicketRecoveryRefs(options.userId)
  const pendingLookups = refs.filter(
    (ref) => !byTicketCode.has(ref.ticketCode.toLowerCase()),
  )

  if (pendingLookups.length > 0) {
    const settled = await Promise.allSettled(
      pendingLookups.map(async (ref) => {
        const row = await lookupEventTicketStatus(ref.ticketCode, ref.email)
        return { ref, attendee: ticketStatusToAttendee(row) }
      }),
    )

    for (let i = 0; i < settled.length; i += 1) {
      const item = settled[i]
      const ref = pendingLookups[i]
      if (!item || !ref) continue
      if (item.status === 'fulfilled') {
        byTicketCode.set(item.value.attendee.ticketCode.toLowerCase(), item.value.attendee)
      } else if (isPermanentLookupMiss(item.reason)) {
        removeTicketRecoveryRef(ref.ticketCode)
      }
    }
  }

  return Array.from(byTicketCode.values()).sort(
    (a, b) => Date.parse(b.registeredAt) - Date.parse(a.registeredAt),
  )
}
