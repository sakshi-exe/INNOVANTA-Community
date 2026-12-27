export interface UpiPaymentConfig {
  upiId: string
  payeeName: string
}

export interface EventFeeEntry {
  feeInr: number
  upiId?: string
  payeeName?: string
}

export type EventFeesMap = Record<string, EventFeeEntry>

export const OFFICIAL_EVENT_UPI_ID = 'thakaretushar5260-3@oksbi'
export const OFFICIAL_EVENT_PAYEE_NAME = 'INNOVANTA'
// Drop-in path if an official static UPI QR image asset (e.g. '/assets/official-upi-qr.png') is added later.
export const OFFICIAL_EVENT_UPI_QR_ASSET: string | null = null

export const defaultUpiPaymentConfig: UpiPaymentConfig = {
  upiId: OFFICIAL_EVENT_UPI_ID,
  payeeName: OFFICIAL_EVENT_PAYEE_NAME,
}

/**
 * Builds an NPCI-compliant `upi://pay` URI for QR code generation and mobile app deep-linking.
 */
export function buildUpiPaymentUri(params: {
  upiId: string
  payeeName: string
  amountInr: number
  transactionNote: string
  transactionRef?: string
}): string {
  const pa = params.upiId.trim()
  if (!pa) return ''
  const pn = params.payeeName.trim() || 'INNOVANTA'
  const am = Math.max(0, Number(params.amountInr) || 0).toFixed(2)
  const tn = params.transactionNote.trim().slice(0, 80) || 'INNOVANTA Event'

  const query = new URLSearchParams({
    pa,
    pn,
    am,
    cu: 'INR',
    tn,
  })
  if (params.transactionRef?.trim()) {
    query.set('tr', params.transactionRef.trim().slice(0, 35))
  }
  return `upi://pay?${query.toString()}`
}

/**
 * Validates a mandatory UPI UTR / transaction reference ID (8–35 alphanumeric chars,
 * trimmed of leading/trailing whitespace, rejecting empty/whitespace-only values and repeated characters).
 */
export function validateUpiUtr(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return 'Please enter your UPI transaction reference / UTR number.'
  if (!/^[A-Za-z0-9]{8,35}$/.test(trimmed) || /^(.)\1+$/i.test(trimmed)) {
    return 'UTR / Reference ID must be 8–35 valid letters or digits (no spaces or special characters).'
  }
  return null
}

/**
 * Extracts a `[UPI UTR: <utr> | ₹<amt>]` tag if stored inside `interest` as a fallback.
 */
export function parseUtrTag(interest?: string | null): { utr: string; feeInr?: number } | null {
  if (!interest) return null
  const match = interest.match(/\[UPI UTR:\s*([A-Za-z0-9]{8,35})(?:\s*\|\s*₹(\d+(?:\.\d+)?))?\]/i)
  if (!match?.[1]) return null
  return {
    utr: match[1],
    feeInr: match[2] ? Number(match[2]) : undefined,
  }
}

export function formatInrFromPaise(paise?: number | null): string {
  if (!paise || paise <= 0) return 'Free'
  const rupees = paise / 100
  return Number.isInteger(rupees) ? `₹${rupees}` : `₹${rupees.toFixed(2)}`
}
