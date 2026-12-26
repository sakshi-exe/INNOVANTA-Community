import { describe, expect, it, vi } from 'vitest'
import {
  handleSendSmsHookRequest,
  normalizeHookPhone,
  resolveSmsProvider,
  verifyStandardWebhookSignature,
} from '../../supabase/functions/send-sms/smsHook.ts'
import {
  mapPhoneOtpAuthError,
  maskPhoneNumber,
  normalizeE164,
} from '../components/PhoneOtpLogin'

async function signWebhook(
  rawBody: string,
  secretBase64: string,
  webhookId = 'msg_123456',
  timestampSeconds = 1798310000,
): Promise<{ headers: Headers; timestampSeconds: number }> {
  const keyBytes = Uint8Array.from(atob(secretBase64), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const payload = new TextEncoder().encode(`${webhookId}.${timestampSeconds}.${rawBody}`)
  const sigBuf = await crypto.subtle.sign('HMAC', key, payload)
  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sigBuf)))

  return {
    timestampSeconds,
    headers: new Headers({
      'webhook-id': webhookId,
      'webhook-timestamp': String(timestampSeconds),
      'webhook-signature': `v1,${sigB64}`,
    }),
  }
}

describe('Send SMS Hook & Phone OTP integration', () => {
  const secretB64 = 'MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE='
  const fullSecret = `v1,whsec_${secretB64}`

  it('verifies Standard Webhooks signatures including rotated secrets and rejects replays/forgeries', async () => {
    const body = JSON.stringify({ user: { phone: '+919876543210' }, sms: { otp: '482913' } })
    const { headers, timestampSeconds } = await signWebhook(body, secretB64)

    expect(
      await verifyStandardWebhookSignature(body, headers, fullSecret, timestampSeconds + 10),
    ).toBe(true)

    // Key rotation with pipe-delimited secrets
    expect(
      await verifyStandardWebhookSignature(
        body,
        headers,
        `v1,whsec_QUJDREVGMTIzNDU2Nzg5MEFCQ0RFRjEyMzQ1Njc4OTA=|${fullSecret}`,
        timestampSeconds + 10,
      ),
    ).toBe(true)

    // Reject expired timestamps (>5 min window)
    expect(
      await verifyStandardWebhookSignature(body, headers, fullSecret, timestampSeconds + 305),
    ).toBe(false)

    // Reject tampered body
    expect(
      await verifyStandardWebhookSignature(
        body.replace('482913', '999999'),
        headers,
        fullSecret,
        timestampSeconds + 10,
      ),
    ).toBe(false)
  })

  it('dispatches verified OTP requests to MSG91 Flow v5 without leading + on mobile', async () => {
    const rawBody = JSON.stringify({
      user: { id: 'usr_1', phone: '+919876543210' },
      sms: { otp: '654321' },
    })
    const { headers, timestampSeconds } = await signWebhook(rawBody, secretB64)
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ type: 'success' }), { status: 200 }))

    const envMap: Record<string, string> = {
      SEND_SMS_HOOK_SECRET: fullSecret,
      SMS_PROVIDER: 'msg91',
      MSG91_AUTH_KEY: 'msg91-key',
      MSG91_TEMPLATE_ID: 'tmpl_999',
      MSG91_OTP_VAR: 'code',
    }

    const res = await handleSendSmsHookRequest(
      new Request('https://example.supabase.co/functions/v1/send-sms', {
        method: 'POST',
        headers,
        body: rawBody,
      }),
      {
        env: (k) => envMap[k],
        fetchImpl: fetchSpy as unknown as typeof fetch,
        nowEpochSeconds: timestampSeconds,
      },
    )

    expect(res.status).toBe(200)
    expect(res.body).toEqual({})
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://control.msg91.com/api/v5/flow')
    expect(JSON.parse(String(init.body))).toEqual({
      template_id: 'tmpl_999',
      short_url: '0',
      recipients: [{ mobiles: '919876543210', code: '654321' }],
    })
  })

  it('dispatches verified OTP requests to Twilio and marks rate-limit errors retryable', async () => {
    const rawBody = JSON.stringify({
      user: { id: 'usr_2', phone: '+14155552671' },
      sms: { otp: '112233' },
    })
    const { headers, timestampSeconds } = await signWebhook(rawBody, secretB64)
    const fetchSpy = vi.fn(
      async () => new Response(JSON.stringify({ sid: 'SM123', status: 'queued' }), { status: 201 }),
    )

    const envMap: Record<string, string> = {
      SEND_SMS_HOOK_SECRET: fullSecret,
      TWILIO_ACCOUNT_SID: 'AC123',
      TWILIO_AUTH_TOKEN: 'tok_secret',
      TWILIO_MESSAGING_SERVICE_SID: 'MG123',
    }

    const res = await handleSendSmsHookRequest(
      new Request('https://example.supabase.co/functions/v1/send-sms', {
        method: 'POST',
        headers,
        body: rawBody,
      }),
      {
        env: (k) => envMap[k],
        fetchImpl: fetchSpy as unknown as typeof fetch,
        nowEpochSeconds: timestampSeconds,
      },
    )

    expect(res.status).toBe(200)
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json')
    const params = new URLSearchParams(String(init.body))
    expect(params.get('To')).toBe('+14155552671')
    expect(params.get('MessagingServiceSid')).toBe('MG123')
    expect(params.get('Body')).toContain('112233')

    // Rate limit 429 propagates retry-after header for Supabase Auth retries
    const rateLimited = await handleSendSmsHookRequest(
      new Request('https://example.supabase.co/functions/v1/send-sms', {
        method: 'POST',
        headers,
        body: rawBody,
      }),
      {
        env: (k) => envMap[k],
        fetchImpl: (async () =>
          new Response(JSON.stringify({ message: 'Too many requests' }), {
            status: 429,
          })) as unknown as typeof fetch,
        nowEpochSeconds: timestampSeconds,
      },
    )
    expect(rateLimited.status).toBe(429)
    expect(rateLimited.retryAfter).toBe('true')
  })

  it('rejects unconfigured providers cleanly and formats frontend E.164 / error messages', async () => {
    expect(normalizeHookPhone('919876543210')).toBe('+919876543210')
    expect(normalizeHookPhone('0123')).toBeNull()
    expect(resolveSmsProvider(() => undefined)).toBeNull()
    expect(
      resolveSmsProvider((k) => ({ MSG91_AUTH_KEY: 'k', MSG91_TEMPLATE_ID: 't' }[k])),
    ).toBe('msg91')

    expect(normalizeE164('+91', '098765 43210')).toBe('+919876543210')
    expect(maskPhoneNumber('+919876543210')).toBe('+919 *****3210')
    expect(
      mapPhoneOtpAuthError(
        new Error('duplicate key value violates unique constraint "profiles_phone_unique_idx"'),
        'verify',
      ),
    ).toBe('This mobile number is already linked to another account.')
    expect(mapPhoneOtpAuthError(new Error('phone_provider_disabled'), 'send')).toContain(
      'Send SMS Hook',
    )
  })
})
