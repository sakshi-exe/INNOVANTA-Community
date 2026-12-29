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
