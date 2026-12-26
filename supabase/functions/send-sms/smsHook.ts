export type SmsProviderName = 'twilio' | 'msg91'

export interface SendSmsHookPayload {
  user?: {
    id?: string
    phone?: string
  }
  sms?: {
    otp?: string
  }
}

export interface SendSmsResult {
  status: number
  body: Record<string, unknown>
  retryAfter?: string
}

export type EnvReader = (key: string) => string | undefined

const MAX_WEBHOOK_PAYLOAD_BYTES = 20 * 1024
const WEBHOOK_TOLERANCE_SECONDS = 300

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

function bytesToBase64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes)
  let binary = ''
  for (let i = 0; i < view.length; i++) {
    binary += String.fromCharCode(view[i])
  }
  return btoa(binary)
}

function extractWebhookSecretKeys(rawSecrets: string): Uint8Array[] {
  return rawSecrets
    .split(/[|,]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== 'v1')
    .map((part) => part.replace(/^v1,/, '').replace(/^whsec_/, '').trim())
    .filter(Boolean)
    .map((b64) => base64ToBytes(b64))
}

/**
 * Verifies Supabase Auth Standard Webhooks headers (`webhook-id`,
 * `webhook-timestamp`, `webhook-signature`) using HMAC-SHA256.
 * Supports key rotation via `|`-separated secrets (`v1,whsec_...`).
 */
export async function verifyStandardWebhookSignature(
  rawBody: string,
  headers: Headers,
  rawSecretHeader: string,
  nowEpochSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  const webhookId = headers.get('webhook-id')?.trim() ?? ''
  const webhookTimestamp = headers.get('webhook-timestamp')?.trim() ?? ''
  const webhookSignature = headers.get('webhook-signature')?.trim() ?? ''

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return false
  }

  const ts = Number(webhookTimestamp)
  if (!Number.isFinite(ts) || Math.abs(nowEpochSeconds - ts) > WEBHOOK_TOLERANCE_SECONDS) {
    return false
  }

  const candidateSignatures = webhookSignature
    .split(/\s+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.startsWith('v1,'))
    .map((entry) => entry.slice(3))

  if (candidateSignatures.length === 0) {
    return false
  }

  const secrets = extractWebhookSecretKeys(rawSecretHeader)
  if (secrets.length === 0) {
    return false
  }

  const signedContent = new TextEncoder().encode(`${webhookId}.${webhookTimestamp}.${rawBody}`)

  for (const secretBytes of secrets) {
    try {
      const keyData = Uint8Array.from(secretBytes)
      const cryptoKey = await crypto.subtle.importKey(
        'raw',
        keyData,
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign'],
      )
      const digest = await crypto.subtle.sign('HMAC', cryptoKey, signedContent)
      const expected = bytesToBase64(digest)
      if (candidateSignatures.some((sig) => constantTimeEqual(sig, expected))) {
        return true
      }
    } catch {
      // Ignore malformed candidate secret and continue checking rotated secrets
    }
  }

  return false
}

export function normalizeHookPhone(rawPhone: unknown): string | null {
  if (typeof rawPhone !== 'string') return null
  const digits = rawPhone.replace(/\D/g, '')
  if (digits.length < 8 || digits.length > 15 || digits.startsWith('0')) return null
  return `+${digits}`
}

export function resolveSmsProvider(env: EnvReader): SmsProviderName | null {
  const explicit = env('SMS_PROVIDER')?.trim().toLowerCase()
  if (explicit === 'twilio' || explicit === 'msg91') {
    return explicit
  }
  if (explicit) {
    return null
  }
  if (env('MSG91_AUTH_KEY')?.trim() && env('MSG91_TEMPLATE_ID')?.trim()) {
    return 'msg91'
  }
  if (
    env('TWILIO_ACCOUNT_SID')?.trim() &&
    env('TWILIO_AUTH_TOKEN')?.trim() &&
    (env('TWILIO_MESSAGING_SERVICE_SID')?.trim() || env('TWILIO_PHONE_NUMBER')?.trim())
  ) {
    return 'twilio'
  }
  return null
}

function hookError(httpCode: number, message: string, retryable = false): SendSmsResult {
  return {
    status: httpCode,
    body: {
      error: {
        http_code: httpCode,
        message,
      },
    },
    ...(retryable ? { retryAfter: 'true' } : {}),
  }
}

async function sendViaTwilio(
  phoneE164: string,
  otp: string,
  env: EnvReader,
  fetchImpl: typeof fetch,
): Promise<SendSmsResult> {
  const accountSid = env('TWILIO_ACCOUNT_SID')?.trim()
  const authToken = env('TWILIO_AUTH_TOKEN')?.trim()
  const messagingServiceSid = env('TWILIO_MESSAGING_SERVICE_SID')?.trim()
  const fromNumber = env('TWILIO_PHONE_NUMBER')?.trim()

  if (!accountSid || !authToken || (!messagingServiceSid && !fromNumber)) {
    return hookError(500, 'Twilio SMS credentials are not configured.')
  }

  const params = new URLSearchParams({
    To: phoneE164,
    Body: `Your INNOVANTA verification code is ${otp}. Valid for 5 minutes. Do not share this code.`,
  })
  if (messagingServiceSid) {
    params.set('MessagingServiceSid', messagingServiceSid)
  } else if (fromNumber) {
    params.set('From', fromNumber)
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
    },
    body: params,
  })

  let payload: Record<string, unknown> = {}
  try {
    payload = (await response.json()) as Record<string, unknown>
  } catch {
    payload = {}
  }

  if (!response.ok) {
    const retryable = response.status === 429 || response.status >= 500
    const detail =
      typeof payload.message === 'string' && payload.message.trim()
        ? payload.message.trim()
        : `Twilio SMS failed with HTTP ${response.status}.`
    return hookError(retryable ? response.status : 500, detail, retryable)
  }

  return { status: 200, body: {} }
}

async function sendViaMsg91(
  phoneE164: string,
  otp: string,
  env: EnvReader,
  fetchImpl: typeof fetch,
): Promise<SendSmsResult> {
  const authKey = env('MSG91_AUTH_KEY')?.trim()
  const templateId = env('MSG91_TEMPLATE_ID')?.trim()
  const otpVarName = env('MSG91_OTP_VAR')?.trim() || 'otp'

  if (!authKey || !templateId) {
    return hookError(500, 'MSG91 SMS credentials are not configured.')
  }

  // MSG91 Flow v5 API expects international mobile digits without leading '+'
  const mobileDigits = phoneE164.slice(1)

  const response = await fetchImpl('https://control.msg91.com/api/v5/flow', {
    method: 'POST',
    headers: {
      authkey: authKey,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      template_id: templateId,
      short_url: '0',
      recipients: [
        {
          mobiles: mobileDigits,
          [otpVarName]: otp,
        },
      ],
    }),
  })

  let payload: Record<string, unknown> = {}
  try {
    payload = (await response.json()) as Record<string, unknown>
  } catch {
    payload = {}
  }

  const providerType = typeof payload.type === 'string' ? payload.type.toLowerCase() : ''
  if (!response.ok || providerType === 'error') {
    const retryable = response.status === 429 || response.status >= 500
    const detail =
      typeof payload.message === 'string' && payload.message.trim()
        ? payload.message.trim()
        : `MSG91 SMS failed with HTTP ${response.status}.`
    return hookError(retryable ? response.status : 500, detail, retryable)
  }

  return { status: 200, body: {} }
}

export async function handleSendSmsHookRequest(
  request: Request,
  options: {
    env: EnvReader
    fetchImpl?: typeof fetch
    nowEpochSeconds?: number
  },
): Promise<SendSmsResult> {
  if (request.method !== 'POST') {
    return hookError(405, 'Method not allowed.')
  }

  const hookSecret = options.env('SEND_SMS_HOOK_SECRET')?.trim()
  if (!hookSecret) {
    return hookError(500, 'SEND_SMS_HOOK_SECRET is not configured.')
  }

  const rawBody = await request.text()
  if (rawBody.length > MAX_WEBHOOK_PAYLOAD_BYTES) {
    return hookError(400, 'Webhook payload exceeds size limit.')
  }

  const verified = await verifyStandardWebhookSignature(
    rawBody,
    request.headers,
    hookSecret,
    options.nowEpochSeconds,
  )
  if (!verified) {
    return hookError(401, 'Invalid webhook signature.')
  }

  let parsed: SendSmsHookPayload
  try {
    parsed = JSON.parse(rawBody) as SendSmsHookPayload
  } catch {
    return hookError(400, 'Invalid JSON webhook payload.')
  }

  const phone = normalizeHookPhone(parsed?.user?.phone)
  const otp = typeof parsed?.sms?.otp === 'string' ? parsed.sms.otp.trim() : ''
  if (!phone || !/^\d{4,10}$/.test(otp)) {
    return hookError(400, 'Webhook payload is missing a valid recipient phone number or OTP.')
  }

  const provider = resolveSmsProvider(options.env)
  if (!provider) {
    return hookError(
      500,
      'No SMS provider is configured. Set SMS_PROVIDER (twilio or msg91) and provider credentials.',
    )
  }

  const fetchImpl = options.fetchImpl ?? fetch
  try {
    return provider === 'msg91'
      ? await sendViaMsg91(phone, otp, options.env, fetchImpl)
      : await sendViaTwilio(phone, otp, options.env, fetchImpl)
  } catch {
    return hookError(503, 'SMS provider request failed due to a network error.', true)
  }
}
