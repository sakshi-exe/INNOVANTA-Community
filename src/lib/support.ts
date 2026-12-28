import { recordSiteError } from './siteDiagnostics'

export const INNOVANTA_SUPPORT_PHONE = '9226084811'
export const INNOVANTA_SUPPORT_PHONE_HREF = 'tel:9226084811'
export const INNOVANTA_SUPPORT_EMAIL = 'hr.innovantaofficial@gmail.com'
export const INNOVANTA_SUPPORT_MAILTO = 'mailto:hr.innovantaofficial@gmail.com'

export const FRIENDLY_PAYMENT_SUBMIT_ERROR =
  'Having trouble submitting your payment reference? Contact INNOVANTA support.'

export const FRIENDLY_REGISTRATION_ERROR =
  'Your registration could not be completed. Please try again or contact support.'

export type PaymentErrorCategory =
  | 'validation'
  | 'network'
  | 'timeout'
  | 'http'
  | 'rpc'
  | 'unknown'

export interface PaymentErrorClassification {
  category: PaymentErrorCategory
  code?: string
  userMessage: string
  diagnosticMessage: string
}

const USER_FACING_REGISTRATION_PATTERNS = [
  /already registered/i,
  /not open for registration/i,
  /official external registration link/i,
  /registration details are invalid/i,
  /security verification/i,
  /complete the security check/i,
  /valid name and email/i,
  /valid email/i,
  /select your profile/i,
  /sign in/i,
]

const USER_FACING_PAYMENT_PATTERNS = [
  /please enter your upi transaction reference/i,
  /utr \/ reference id must be/i,
  /utr \/ transaction reference id must be/i,
  /already been submitted/i,
  /registration email is required/i,
  /ticket reference is missing/i,
  /enter a valid ticket id/i,
  /registration record was not found/i,
  /no valid payable fee/i,
  /event payment amount is invalid/i,
  /payment amount does not match/i,
  /official event fee/i,
  /already been verified/i,
  /refunded/i,
  /rejected/i,
  /not awaiting payment/i,
  /does not require a payment/i,
  /cancelled registrations cannot accept payments/i,
  /ownership could not be verified/i,
  /copy the upi id manually/i,
]

const TIMEOUT_ERROR_PATTERN = /\b(timed out|timeout|deadline exceeded|etimedout|aborted)\b/i
const NETWORK_ERROR_PATTERN =
  /failed to fetch|load failed|networkerror|network request failed|failed to send a request|functionsfetcherror|err_network|err_internet_disconnected|offline|econnrefused|enotfound|connection reset|network\s+error/i
const RPC_CODE_PATTERN = /^(PGRST\d{3}|[0-9A-Z]{5})$/
const RPC_MESSAGE_PATTERN =
  /\b(PGRST\d{3}|42P01|42883|22P02|23505|migration has not been applied|schema cache|postgres(?:ql)?|rpc)\b/i
const HTTP_STATUS_PATTERN = /\b(?:http|status(?:\s+code)?|non-2xx)\D*([45]\d{2})\b|\b([45]\d{2})\b/i
const HTTP_MESSAGE_PATTERN =
  /functionshttperror|non-2xx|internal server error|bad gateway|service unavailable|gateway timeout|too many requests|unauthorized|forbidden/i

const DEDUP_WINDOW_MS = 5_000
let loggedPaymentErrorObjects = new WeakSet<object>()
let lastLoggedSignature = ''
let lastLoggedAt = 0

export function resetPaymentErrorDeduplicationForTest(): void {
  loggedPaymentErrorObjects = new WeakSet<object>()
  lastLoggedSignature = ''
  lastLoggedAt = 0
}

function readErrorProps(error: unknown): {
  name: string
  message: string
  code?: string
  status?: number
} {
  if (error instanceof Error) {
    const extra = error as Error & { code?: unknown; status?: unknown; statusCode?: unknown }
    const rawStatus = typeof extra.status === 'number' ? extra.status : extra.statusCode
    return {
      name: error.name || 'Error',
      message: error.message.trim(),
      code: typeof extra.code === 'string' ? extra.code.trim() : undefined,
      status: typeof rawStatus === 'number' ? rawStatus : undefined,
    }
  }
  if (error && typeof error === 'object') {
    const obj = error as Record<string, unknown>
    const rawStatus = typeof obj.status === 'number' ? obj.status : obj.statusCode
    return {
      name: typeof obj.name === 'string' ? obj.name : 'ObjectError',
      message: typeof obj.message === 'string' ? obj.message.trim() : '',
      code: typeof obj.code === 'string' ? obj.code.trim() : undefined,
      status: typeof rawStatus === 'number' ? rawStatus : undefined,
    }
  }
  return {
    name: typeof error,
    message: typeof error === 'string' ? error.trim() : '',
  }
}

/**
 * Classifies a payment submission failure into a strict, non-PII diagnostic category
 * without ever echoing UTRs, emails, phone numbers, tokens, or registration fields.
 */
export function classifyPaymentError(error: unknown): PaymentErrorClassification {
  const { name, message, code, status } = readErrorProps(error)

  if (message && USER_FACING_PAYMENT_PATTERNS.some((pattern) => pattern.test(message))) {
    return {
      category: 'validation',
      userMessage: message,
      diagnosticMessage: 'Payment failure [validation]: Payment input or registration state validation rejected submission.',
    }
  }

  if (name === 'AbortError' || TIMEOUT_ERROR_PATTERN.test(message)) {
    return {
      category: 'timeout',
      code: name === 'AbortError' ? 'AbortError' : 'TIMEOUT',
      userMessage: FRIENDLY_PAYMENT_SUBMIT_ERROR,
      diagnosticMessage:
        name === 'AbortError'
          ? 'Payment failure [timeout]: Request aborted/timed out (AbortError).'
          : 'Payment failure [timeout]: Request timed out awaiting server confirmation.',
    }
  }

  if (NETWORK_ERROR_PATTERN.test(message) || (name === 'TypeError' && /fetch|network|load failed/i.test(message))) {
    return {
      category: 'network',
      userMessage: FRIENDLY_PAYMENT_SUBMIT_ERROR,
      diagnosticMessage: 'Payment failure [network]: Network request failed before server response.',
    }
  }

  const rpcCodeMatch =
    (code && RPC_CODE_PATTERN.test(code) ? code : undefined) ??
    message.match(/\b(PGRST\d{3}|42P01|42883|22P02|23505)\b/i)?.[1]?.toUpperCase()
  if (rpcCodeMatch || RPC_MESSAGE_PATTERN.test(message)) {
    return {
      category: 'rpc',
      ...(rpcCodeMatch ? { code: rpcCodeMatch } : {}),
      userMessage: FRIENDLY_PAYMENT_SUBMIT_ERROR,
      diagnosticMessage: rpcCodeMatch
        ? `Payment failure [rpc]: Database RPC submission failed (${rpcCodeMatch}).`
        : 'Payment failure [rpc]: Database RPC submission failed.',
    }
  }

  const statusMatch =
    status && status >= 400 && status <= 599
      ? String(status)
      : (() => {
          const m = message.match(HTTP_STATUS_PATTERN)
          return m?.[1] ?? m?.[2]
        })()
  if (statusMatch || HTTP_MESSAGE_PATTERN.test(message) || name === 'FunctionsHttpError') {
    return {
      category: 'http',
      ...(statusMatch ? { code: `HTTP ${statusMatch}` } : {}),
      userMessage: FRIENDLY_PAYMENT_SUBMIT_ERROR,
      diagnosticMessage: statusMatch
        ? `Payment failure [http]: Server returned HTTP ${statusMatch} during payment submission.`
        : 'Payment failure [http]: Server returned an HTTP error during payment submission.',
    }
  }

  return {
    category: 'unknown',
    userMessage: FRIENDLY_PAYMENT_SUBMIT_ERROR,
    diagnosticMessage: 'Payment failure [unknown]: Unexpected error during payment submission.',
  }
}

/**
 * Maps opaque technical / network / SDK failures to a friendly registration error message
 * while preserving actionable user validation messages.
 */
export function formatUserFacingRegistrationError(error: unknown): string {
  const raw = error instanceof Error ? error.message.trim() : ''
  if (!raw) return FRIENDLY_REGISTRATION_ERROR
  if (USER_FACING_REGISTRATION_PATTERNS.some((pattern) => pattern.test(raw))) {
    return raw
  }
  return FRIENDLY_REGISTRATION_ERROR
}

/**
 * Records a sanitized, deduplicated payment failure category in Admin Diagnostics and
 * returns a safe user-facing message (preserving validation guidance, using a friendly
 * support fallback for network/HTTP/RPC/timeout/unexpected failures).
 */
export function formatUserFacingPaymentError(error: unknown): string {
  const classified = classifyPaymentError(error)

  const alreadyLoggedObject =
    error !== null && typeof error === 'object' && loggedPaymentErrorObjects.has(error)

  if (!alreadyLoggedObject) {
    if (error !== null && typeof error === 'object') {
      loggedPaymentErrorObjects.add(error)
    }

    const now = Date.now()
    const signature = `${classified.category}:${classified.code ?? ''}:${classified.diagnosticMessage}`
    const withinDedupWindow = signature === lastLoggedSignature && now - lastLoggedAt < DEDUP_WINDOW_MS

    if (!withinDedupWindow) {
      lastLoggedSignature = signature
      lastLoggedAt = now
      const route = typeof window !== 'undefined' ? window.location.pathname || '/events' : '/events'
      recordSiteError({
        feature: 'events',
        source: 'payment',
        route,
        message: classified.diagnosticMessage,
      })
    }
  }

  return classified.userMessage
}
