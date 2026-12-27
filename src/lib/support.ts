export const INNOVANTA_SUPPORT_PHONE = '9226084811'
export const INNOVANTA_SUPPORT_PHONE_HREF = 'tel:9226084811'
export const INNOVANTA_SUPPORT_EMAIL = 'hr.innovantaofficial@gmail.com'
export const INNOVANTA_SUPPORT_MAILTO = 'mailto:hr.innovantaofficial@gmail.com'

export const FRIENDLY_PAYMENT_SUBMIT_ERROR =
  'Having trouble submitting your payment reference? Contact INNOVANTA support.'

export const FRIENDLY_REGISTRATION_ERROR =
  'Your registration could not be completed. Please try again or contact support.'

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
 * Maps opaque database / network / migration failures to a friendly payment error message
 * while preserving actionable UTR / ownership validation feedback.
 */
export function formatUserFacingPaymentError(error: unknown): string {
  const raw = error instanceof Error ? error.message.trim() : ''
  if (!raw) return FRIENDLY_PAYMENT_SUBMIT_ERROR
  if (USER_FACING_PAYMENT_PATTERNS.some((pattern) => pattern.test(raw))) {
    return raw
  }
  return FRIENDLY_PAYMENT_SUBMIT_ERROR
}
