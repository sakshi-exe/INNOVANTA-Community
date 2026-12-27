import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Origin': '*',
}

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405)

  let input: unknown
  try {
    input = await request.json()
  } catch {
    return jsonResponse({ error: 'The registration request is invalid.' }, 400)
  }
  if (!isRecord(input)) {
    return jsonResponse({ error: 'The registration request is invalid.' }, 400)
  }

  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  const eventId = typeof input.eventId === 'string' ? input.eventId : ''
  const interest = typeof input.interest === 'string' ? input.interest.trim() : ''
  const token = typeof input.turnstileToken === 'string' ? input.turnstileToken : ''
  const rawDetails = isRecord(input.details) ? input.details : {}
  const allowedDetailKeys = [
    'phone',
    'occupation',
    'college',
    'city',
    'course',
    'academic_year',
    'linkedin_url',
    'referral_source',
    'referral_code',
  ]
  const details: Record<string, string> = {}
  for (const key of allowedDetailKeys) {
    const value = rawDetails[key]
    if (value !== undefined && value !== null) {
      if (typeof value !== 'string' || value.length > 500) return jsonResponse({ error: 'Registration details are invalid.' }, 400)
      const trimmed = value.trim()
      if (key === 'referral_code') {
        if (trimmed.length > 64) return jsonResponse({ error: 'Registration details are invalid.' }, 400)
        details[key] = trimmed.toUpperCase()
      } else if (key === 'occupation') {
        if (trimmed.length > 80) return jsonResponse({ error: 'Registration details are invalid.' }, 400)
        details[key] = trimmed
      } else {
        details[key] = trimmed
      }
    }
  }

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId) ||
    name.length < 1 ||
    name.length > 120 ||
    email.length < 3 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    interest.length > 500 ||
    token.length < 1 ||
    token.length > 2048
  ) {
    return jsonResponse({ error: 'Registration details are invalid.' }, 400)
  }

  const turnstileSecret = Deno.env.get('TURNSTILE_SECRET_KEY')
  const allowedHostnames = (Deno.env.get('TURNSTILE_ALLOWED_HOSTNAMES') ?? '')
    .split(',')
    .map((hostname) => hostname.trim().toLowerCase())
    .filter(Boolean)
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!turnstileSecret || allowedHostnames.length === 0 || !supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Secure event registration is not configured.' }, 503)
  }

  let verificationResponse: Response
  try {
    verificationResponse = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: turnstileSecret, response: token }),
    })
  } catch {
    return jsonResponse({ error: 'Security verification is temporarily unavailable.' }, 503)
  }

  if (!verificationResponse.ok) {
    return jsonResponse({ error: 'Security verification is temporarily unavailable.' }, 503)
  }

  let verification: Record<string, unknown>
  try {
    const responseBody: unknown = await verificationResponse.json()
    if (!isRecord(responseBody)) {
      return jsonResponse({ error: 'Security verification is temporarily unavailable.' }, 503)
    }
    verification = responseBody
  } catch {
    return jsonResponse({ error: 'Security verification is temporarily unavailable.' }, 503)
  }
  if (
    verification.success !== true ||
    verification.action !== 'event_registration' ||
    typeof verification.hostname !== 'string' ||
    !allowedHostnames.includes(verification.hostname.toLowerCase())
  ) {
    return jsonResponse({ error: 'Security verification failed. Please try again.' }, 400)
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data, error } = await supabase.rpc('register_for_event', {
    p_event_id: eventId,
    p_name: name,
    p_email: email,
    p_interest: interest || null,
    p_details: details,
  })

  if (error) {
    const publicErrors = [
      'This event is not open for registration.',
      'This event uses its official external registration link.',
      'This email is already registered for this event.',
      'Registration details are invalid.',
    ]
    const publicMessage = publicErrors.find((message) => error.message.includes(message))
    return jsonResponse(
      { error: publicMessage ?? 'The registration could not be saved. Please try again later.' },
      publicMessage ? 400 : 500,
    )
  }

  if (!data) return jsonResponse({ error: 'Registration was not confirmed by the server.' }, 500)
  return jsonResponse(data, 200)
})
