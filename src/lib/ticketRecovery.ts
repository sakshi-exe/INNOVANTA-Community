import { ticketStatusToAttendee, type Attendee } from '../data/attendees'
import { fetchMyEventPasses, lookupEventTicketStatus } from './publicData'

export const TICKET_RECOVERY_STORAGE_KEY = 'innovanta-ticket-recovery-v1'
const MAX_RECOVERY_REFS = 20
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export interface StoredTicketRecoveryRef {
  registrationId: string
  eventId: string
  ticketCode: string
  email: string
  ownerUserId?: string
  savedAt: string
}

function isValidRecoveryRef(value: unknown): value is StoredTicketRecoveryRef {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.registrationId === 'string' &&
    typeof candidate.eventId === 'string' &&
    typeof candidate.ticketCode === 'string' &&
    UUID_PATTERN.test(candidate.ticketCode.trim()) &&
    typeof candidate.email === 'string' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate.email.trim()) &&
    typeof candidate.savedAt === 'string' &&
    (candidate.ownerUserId === undefined || typeof candidate.ownerUserId === 'string')
  )
}

export function loadTicketRecoveryRefs(currentUserId?: string | null): StoredTicketRecoveryRef[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(TICKET_RECOVERY_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(isValidRecoveryRef)
      .filter((entry) => !entry.ownerUserId || (currentUserId && entry.ownerUserId === currentUserId))
      .slice(0, MAX_RECOVERY_REFS)
  } catch {
    return []
  }
}

function writeTicketRecoveryRefs(refs: StoredTicketRecoveryRef[]): void {
  if (typeof window === 'undefined') return
  try {
    if (refs.length === 0) {
      window.localStorage.removeItem(TICKET_RECOVERY_STORAGE_KEY)
      return
    }
    window.localStorage.setItem(
      TICKET_RECOVERY_STORAGE_KEY,
      JSON.stringify(refs.slice(0, MAX_RECOVERY_REFS)),
    )
  } catch {
    // ignore storage quota errors
  }
}

export function saveTicketRecoveryRef(input: {
  registrationId: string
  eventId: string
  ticketCode: string
  email: string
  ownerUserId?: string
}): StoredTicketRecoveryRef[] {
  const cleanTicket = input.ticketCode.trim()
  const cleanEmail = input.email.trim().toLowerCase()
  if (!UUID_PATTERN.test(cleanTicket) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return loadTicketRecoveryRefs(input.ownerUserId)
  }
  const existing = loadAllStoredRefsUnfiltered()
  const nextEntry: StoredTicketRecoveryRef = {
    registrationId: input.registrationId,
    eventId: input.eventId,
    ticketCode: cleanTicket,
    email: cleanEmail,
    ...(input.ownerUserId ? { ownerUserId: input.ownerUserId } : {}),
    savedAt: new Date().toISOString(),
  }
  const filtered = existing.filter(
    (entry) =>
      entry.ticketCode.toLowerCase() !== cleanTicket.toLowerCase() &&
      !(entry.eventId === input.eventId && entry.email === cleanEmail),
  )
  const next = [nextEntry, ...filtered].slice(0, MAX_RECOVERY_REFS)
  writeTicketRecoveryRefs(next)
  return loadTicketRecoveryRefs(input.ownerUserId)
}

function loadAllStoredRefsUnfiltered(): StoredTicketRecoveryRef[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(TICKET_RECOVERY_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isValidRecoveryRef)
  } catch {
    return []
  }
}

export function removeTicketRecoveryRef(ticketCode: string): void {
  const cleanCode = ticketCode.trim().toLowerCase()
  if (!cleanCode) return
  const remaining = loadAllStoredRefsUnfiltered().filter(
    (entry) => entry.ticketCode.toLowerCase() !== cleanCode,
  )
  writeTicketRecoveryRefs(remaining)
}

export function clearTicketRecoveryRefs(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(TICKET_RECOVERY_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}

export function findRecoveryEmailForTicket(
  ticketCode: string,
  currentUserId?: string | null,
): string | undefined {
  const cleanCode = ticketCode.trim().toLowerCase()
  if (!cleanCode) return undefined
  return loadTicketRecoveryRefs(currentUserId).find(
    (entry) => entry.ticketCode.toLowerCase() === cleanCode,
  )?.email
}

export function resolveRecoverableEmail(
  attendee: Pick<Attendee, 'ticketCode' | 'email'>,
  options?: { authUserEmail?: string | null; currentUserId?: string | null },
): string {
  const storedEmail = findRecoveryEmailForTicket(attendee.ticketCode, options?.currentUserId)
  if (storedEmail) return storedEmail
  if (attendee.email && !attendee.email.includes('***')) return attendee.email.trim().toLowerCase()
  if (options?.authUserEmail?.trim()) return options.authUserEmail.trim().toLowerCase()
  return attendee.email.trim().toLowerCase()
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

export function mergeRecoveredAttendees(existing: Attendee[], recovered: Attendee[]): Attendee[] {
  if (recovered.length === 0) return existing
  const merged = new Map<string, Attendee>()
  for (const item of recovered) {
    merged.set(item.id, item)
  }
  for (const item of existing) {
    if (!merged.has(item.id)) {
      merged.set(item.id, item)
    }
  }
  return Array.from(merged.values()).sort(
    (a, b) => Date.parse(b.registeredAt) - Date.parse(a.registeredAt),
  )
}
