const ENQUIRIES_KEY = 'innovanta_enquiries_v1'
const RATE_LIMIT_KEY = 'innovanta_last_enquiry_ts'
const COOLDOWN_MS = 10_000

export interface EnquiryPayload {
  kind: 'collaboration' | 'contact'
  name: string
  email: string
  phone?: string
  organization?: string
  designation?: string
  category: string
  message: string
  honeypot?: string
}

export interface StoredEnquiry extends Omit<EnquiryPayload, 'honeypot'> {
  id: string
  submittedAt: string
}

/** Validates an external URL and permits only https: / http: protocols. */
export function sanitizeHttpUrl(raw?: string | null): string | undefined {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return undefined
  const candidate = /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href
    }
    return undefined
  } catch {
    return undefined
  }
}

/** Strips ASCII control characters and angle-bracket tags to prevent injection. */
export function sanitizeText(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength)
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_RE = /^[+\d()\s.-]{7,20}$/
let enquirySubmissionInFlight = false

export function loadEnquiries(): StoredEnquiry[] {
  try {
    const raw = localStorage.getItem(ENQUIRIES_KEY)
    const parsed = raw ? (JSON.parse(raw) as StoredEnquiry[]) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function validateAndSaveEnquiry(
  payload: EnquiryPayload,
): Promise<{ ok: true; record: StoredEnquiry } | { ok: false; error: string }> {
  // Silent bot trap: reject if hidden honeypot field was filled
  if (payload.honeypot && payload.honeypot.trim().length > 0) {
    return { ok: false, error: 'Unable to submit enquiry. Please refresh and try again.' }
  }

  // Client-side rate-limit cooldown
  try {
    const lastTs = Number(localStorage.getItem(RATE_LIMIT_KEY) || '0')
    const now = Date.now()
    if (lastTs && now - lastTs < COOLDOWN_MS) {
      const waitSec = Math.ceil((COOLDOWN_MS - (now - lastTs)) / 1000)
      return { ok: false, error: `Please wait ${waitSec}s before sending another enquiry.` }
    }
  } catch {
    // Ignore storage errors
  }

  const name = sanitizeText(payload.name, 100)
  const email = sanitizeText(payload.email, 160).toLowerCase()
  const phone = sanitizeText(payload.phone || '', 30)
  const organization = sanitizeText(payload.organization || '', 120)
  const designation = sanitizeText(payload.designation || '', 100)
  const category = sanitizeText(payload.category, 80)
  const message = sanitizeText(payload.message, 2000)

  if (name.length < 2) {
    return { ok: false, error: 'Please enter your full name (at least 2 characters).' }
  }
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: 'Please enter a valid official email address.' }
  }
  if (phone && !PHONE_RE.test(phone)) {
    return { ok: false, error: 'Please enter a valid contact number (digits, +, spaces, or hyphens).' }
  }
  if (payload.kind === 'collaboration' && organization.length < 2) {
    return { ok: false, error: 'Please enter your organization or institution name.' }
  }
  if (message.length < 10) {
    return { ok: false, error: 'Please provide at least 10 characters in your proposal or enquiry.' }
  }

  const { isSupabaseConfigured } = await import('./supabaseConfig')
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error:
        'Enquiry submission is currently unavailable because server storage is not configured. Please contact INNOVANTA directly.',
    }
  }

  const { createCollaborationEnquiry, createContactEnquiry } = await import('./publicData')

  if (enquirySubmissionInFlight) {
    return {
      ok: false,
      error: 'Your enquiry is already being submitted. Please wait a moment.',
    }
  }

  enquirySubmissionInFlight = true
  try {
    if (payload.kind === 'collaboration') {
      const extraMeta = [
        designation ? `Designation: ${designation}` : '',
        phone ? `Phone: ${phone}` : '',
      ]
        .filter(Boolean)
        .join(' | ')
      const persistedMessage = extraMeta ? `${message}\n\n[${extraMeta}]` : message

      await createCollaborationEnquiry({
        organization,
        name,
        email,
        collaboration_type: category || 'Institutional partnership',
        message: persistedMessage,
      })
    } else {
      await createContactEnquiry({
        name,
        email,
        phone: phone || null,
        subject: category || 'General enquiry',
        message,
      })
    }
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message.trim() : ''
    if (rawMsg && !/PGRST|permission|policy|row-level|fetch|network/i.test(rawMsg)) {
      return { ok: false, error: rawMsg }
    }
    return {
      ok: false,
      error: 'Could not deliver your enquiry to the server right now. Please try again in a moment.',
    }
  } finally {
    enquirySubmissionInFlight = false
  }

  const record: StoredEnquiry = {
    id: `enq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: payload.kind,
    name,
    email,
    phone: phone || undefined,
    organization: organization || undefined,
    designation: designation || undefined,
    category,
    message,
    submittedAt: new Date().toISOString(),
  }

  try {
    const existingRaw = localStorage.getItem(ENQUIRIES_KEY)
    const existing: StoredEnquiry[] = existingRaw ? JSON.parse(existingRaw) : []
    const next = [record, ...(Array.isArray(existing) ? existing : [])].slice(0, 50)
    localStorage.setItem(ENQUIRIES_KEY, JSON.stringify(next))
    localStorage.setItem(RATE_LIMIT_KEY, String(Date.now()))
  } catch {
    // Ignore storage errors
  }

  return { ok: true, record }
}
