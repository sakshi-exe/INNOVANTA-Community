import type { Attendee } from '../data/attendees'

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

export function clearTicketRecoveryRefs(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(TICKET_RECOVERY_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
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

export function removeTicketRecoveryRef(ticketCode: string): void {
  const cleanCode = ticketCode.trim().toLowerCase()
  if (!cleanCode) return
  const remaining = loadAllStoredRefsUnfiltered().filter(
    (entry) => entry.ticketCode.toLowerCase() !== cleanCode,
  )
  writeTicketRecoveryRefs(remaining)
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
