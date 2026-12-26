import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { ArrowRight, MessageSquareCheck } from 'lucide-react'
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase'
import './PhoneOtpLogin.css'

const E164_PHONE_PATTERN = /^\+[1-9]\d{7,14}$/

/** Normalizes a country code + local number into an E.164 phone number. */
export function normalizeE164(countryCode: string, rawPhone: string): string {
  const trimmed = rawPhone.trim()
  if (trimmed.startsWith('+')) {
    return `+${trimmed.slice(1).replace(/\D/g, '')}`
  }
  const digits = trimmed.replace(/\D/g, '').replace(/^0+/, '')
  return `${countryCode}${digits}`
}

type PhoneOtpMode = 'login' | 'signup' | 'phone_change'

/** Requests an OTP for the given phone through Supabase Auth only. */
async function requestPhoneOtp(phone: string, mode: PhoneOtpMode): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error('Phone verification requires a configured Supabase backend.')
  }
  const supabase = getSupabaseClient()
  if (mode === 'phone_change') {
    const { error } = await supabase.auth.updateUser({ phone })
    if (error) throw error
    return
  }
  const { error } = await supabase.auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: mode === 'signup' },
  })
  if (error) throw error
}

/** Verifies an OTP through Supabase Auth. */
async function verifyPhoneOtp(phone: string, token: string, mode: PhoneOtpMode): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error('Phone verification requires a configured Supabase backend.')
  }
  const { error } = await getSupabaseClient().auth.verifyOtp({
    phone,
    token,
    type: mode === 'phone_change' ? 'phone_change' : 'sms',
  })
  if (error) throw error
}
const OTP_LENGTH = 6
const RESEND_COOLDOWN_SECONDS = 60

const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+61', label: 'AU +61' },
  { code: '+65', label: 'SG +65' },
  { code: '+971', label: 'AE +971' },
] as const

interface PhoneOtpLoginProps {
  onVerified: (phone: string) => void
  headingVariant?: 'modal' | 'page'
  mode?: PhoneOtpMode
  title?: string
  subtitle?: string
  verifyButtonLabel?: string
  onBack?: () => void
  backLabel?: string
}

export function normalizePhoneNumber(countryCode: string, rawPhone: string): string {
  return normalizeE164(countryCode, rawPhone)
}

export function maskPhoneNumber(phone: string): string {
  const trimmed = phone.trim()
  if (trimmed.length <= 6) return trimmed
  const prefixMatch = trimmed.match(/^\+\d{1,3}/)
  const prefix = prefixMatch ? prefixMatch[0] : ''
  const rest = trimmed.slice(prefix.length)
  if (rest.length <= 4) return `${prefix} ****`
  return `${prefix} ${'*'.repeat(Math.max(4, rest.length - 4))}${rest.slice(-4)}`
}

export function mapPhoneOtpAuthError(error: unknown, phase: 'send' | 'verify'): string {
  const rawMessage = error instanceof Error ? error.message : String(error ?? '')
  const lower = rawMessage.toLowerCase()

  if (
    lower.includes('already registered') ||
    lower.includes('already in use') ||
    lower.includes('profiles_phone_unique_idx') ||
    lower.includes('duplicate key')
  ) {
    return 'This mobile number is already linked to another account.'
  }

  if (lower.includes('no registered account') || lower.includes('only be used once')) {
    return rawMessage
  }

  if (
    lower.includes('rate limit') ||
    lower.includes('too many') ||
    lower.includes('security purposes') ||
    lower.includes('429')
  ) {
    return 'Too many SMS verification requests. Please wait a minute before trying again.'
  }

  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('timeout')) {
    return 'Network error while reaching the authentication service. Please check your connection and try again.'
  }

  if (phase === 'send') {
    if (
      lower.includes('otp_disabled') ||
      lower.includes('phone_provider_disabled') ||
      lower.includes('sms_send_failed') ||
      lower.includes('error running hook') ||
      lower.includes('send_sms_hook_secret')
    ) {
      return 'SMS delivery is not configured on Supabase yet. Enable the Send SMS Hook and add your Twilio or MSG91 API keys.'
    }
    if (lower.includes('signups not allowed') || lower.includes('user not found')) {
      return 'No account found for this phone number yet. Switch to Sign up with Google or create an account first.'
    }
    if (lower.includes('invalid') && lower.includes('phone')) {
      return 'Please enter a valid mobile number with country code.'
    }
    return rawMessage || 'Unable to send the SMS verification code right now. Please try again.'
  }

  if (lower.includes('expired')) {
    return 'This verification code has expired. Please request a new code.'
  }

  if (lower.includes('invalid') || lower.includes('token') || lower.includes('otp') || lower.includes('incorrect')) {
    return 'The verification code is incorrect or expired. Please check the 6 digits and try again.'
  }

  return rawMessage || 'Phone verification failed. Please try again.'
}

export function PhoneOtpLogin({
  onVerified,
  headingVariant = 'modal',
  mode = 'login',
  title,
  subtitle,
  verifyButtonLabel,
  onBack,
  backLabel = 'Back',
}: PhoneOtpLoginProps) {
  const [step, setStep] = useState<'phone' | 'verify'>('phone')
  const [countryCode, setCountryCode] = useState<string>('+91')
  const [phoneInput, setPhoneInput] = useState('')
  const [digits, setDigits] = useState<string[]>(() => Array(OTP_LENGTH).fill(''))
  const [cooldown, setCooldown] = useState(0)
  const [sending, setSending] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const inputRefs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => {
      setCooldown((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  useEffect(() => {
    if (step === 'verify') {
      inputRefs.current[0]?.focus()
    }
  }, [step])

  const normalizedPhone = normalizePhoneNumber(countryCode, phoneInput)
  const otpValue = digits.join('')

  const defaultTitle =
    mode === 'signup'
      ? 'Verify your mobile number'
      : mode === 'phone_change'
        ? 'Verify new mobile number'
        : 'Login with Phone OTP'

  const defaultSubtitle =
    mode === 'signup'
      ? 'Complete account creation with a 6-digit SMS OTP. Each mobile number can only be used once.'
      : mode === 'phone_change'
        ? 'Enter your new mobile number. We will send a 6-digit OTP to confirm it belongs to you.'
        : 'Verify with your registered mobile number to prevent fake accounts. We will send a 6-digit SMS code.'

  const handleSendOtp = async (e?: FormEvent) => {
    e?.preventDefault()
    if (sending || verifying) return
    setError('')
    setNotice('')

    if (!E164_PHONE_PATTERN.test(normalizedPhone)) {
      setError('Please enter a valid mobile number (8 to 15 digits with country code).')
      return
    }

    setSending(true)
    try {
      await requestPhoneOtp(normalizedPhone, mode)
      setDigits(Array(OTP_LENGTH).fill(''))
      setStep('verify')
      setCooldown(RESEND_COOLDOWN_SECONDS)
      setNotice('A 6-digit SMS verification code has been sent to your phone.')
    } catch (caught) {
      setError(mapPhoneOtpAuthError(caught, 'send'))
    } finally {
      setSending(false)
    }
  }

  const handleResend = async () => {
    if (cooldown > 0 || sending || verifying) return
    setError('')
    setNotice('')

    setSending(true)
    try {
      await requestPhoneOtp(normalizedPhone, mode)
      setDigits(Array(OTP_LENGTH).fill(''))
      setCooldown(RESEND_COOLDOWN_SECONDS)
      setNotice('A new 6-digit SMS verification code has been sent.')
      inputRefs.current[0]?.focus()
    } catch (caught) {
      setError(mapPhoneOtpAuthError(caught, 'send'))
    } finally {
      setSending(false)
    }
  }

  const handleDigitChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, '')
    setError('')

    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev]
        next[index] = ''
        return next
      })
      return
    }

    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, OTP_LENGTH).split('')
      setDigits((prev) => {
        const next = [...prev]
        for (let i = 0; i < OTP_LENGTH; i++) {
          if (i < pasted.length) next[i] = pasted[i]
        }
        return next
      })
      const focusIdx = Math.min(pasted.length - 1, OTP_LENGTH - 1)
      inputRefs.current[focusIdx]?.focus()
      return
    }

    setDigits((prev) => {
      const next = [...prev]
      next[index] = cleaned
      return next
    })
    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleDigitKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        setDigits((prev) => {
          const next = [...prev]
          next[index] = ''
          return next
        })
      } else if (index > 0) {
        inputRefs.current[index - 1]?.focus()
      }
      return
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault()
      inputRefs.current[index - 1]?.focus()
      return
    }
    if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault()
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH)
    if (!text) return
    e.preventDefault()
    setError('')
    const next = Array(OTP_LENGTH).fill('')
    for (let i = 0; i < text.length; i++) {
      next[i] = text[i]
    }
    setDigits(next)
    const focusIdx = Math.min(text.length - 1, OTP_LENGTH - 1)
    inputRefs.current[focusIdx]?.focus()
  }

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault()
    if (verifying || sending) return
    setError('')

    if (otpValue.length !== OTP_LENGTH || !/^\d{6}$/.test(otpValue)) {
      setError('Please enter the complete 6-digit verification code.')
      return
    }

    setVerifying(true)
    try {
      await verifyPhoneOtp(normalizedPhone, otpValue, mode)
      onVerified(normalizedPhone)
    } catch (caught) {
      setError(mapPhoneOtpAuthError(caught, 'verify'))
    } finally {
      setVerifying(false)
    }
  }

  const handleChangePhone = () => {
    if (sending || verifying) return
    setStep('phone')
    setDigits(Array(OTP_LENGTH).fill(''))
    setError('')
    setNotice('')
  }

  if (step === 'phone') {
    return (
      <form className="otp-form" onSubmit={(e) => void handleSendOtp(e)} noValidate>
        <div className="otp-header">
          {headingVariant === 'modal' ? (
            <h4>{title ?? defaultTitle}</h4>
          ) : (
            <h2>{title ?? defaultTitle}</h2>
          )}
          <p>{subtitle ?? defaultSubtitle}</p>
        </div>

        <div className="otp-phone-label">
          <span>Mobile number</span>
          <div className="otp-phone-row">
            <select
              aria-label="Country code"
              className="otp-country-select"
              value={countryCode}
              onChange={(e) => {
                setCountryCode(e.target.value)
                if (error) setError('')
              }}
              disabled={sending}
            >
              {COUNTRY_CODES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="98765 43210"
              value={phoneInput}
              onChange={(e) => {
                setPhoneInput(e.target.value)
                if (error) setError('')
              }}
              disabled={sending}
            />
          </div>
        </div>

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <div className="otp-actions" style={{ justifyContent: onBack ? 'space-between' : 'flex-start' }}>
          {onBack && (
            <button type="button" className="otp-link-btn" onClick={onBack} disabled={sending}>
              {backLabel}
            </button>
          )}
          <button className="solid-button" type="submit" disabled={sending} style={{ flex: onBack ? '0 1 auto' : 1 }}>
            {sending ? 'Sending SMS OTP…' : 'Send OTP'}{' '}
            {!sending && <ArrowRight size={15} strokeWidth={1.5} />}
          </button>
        </div>
      </form>
    )
  }

  return (
    <form className="otp-form" onSubmit={(e) => void handleVerify(e)} noValidate>
      <div className="otp-header">
        {headingVariant === 'modal' ? (
          <h4>Verify your phone</h4>
        ) : (
          <h2>Verify your phone</h2>
        )}
        <p>
          Enter the 6-digit SMS verification code sent to{' '}
          <strong className="otp-masked-email">{maskPhoneNumber(normalizedPhone)}</strong>.
        </p>
      </div>

      {notice && (
        <p className="otp-notice" role="status">
          <MessageSquareCheck size={15} strokeWidth={1.6} aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}

      <div className="otp-boxes" role="group" aria-label="6-digit SMS verification code">
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el
            }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            maxLength={6}
            aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
            className="otp-box"
            value={digit}
            onChange={(e) => handleDigitChange(index, e.target.value)}
            onKeyDown={(e) => handleDigitKeyDown(index, e)}
            onPaste={handlePaste}
            disabled={verifying || sending}
          />
        ))}
      </div>

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}

      <button
        className="solid-button"
        type="submit"
        disabled={verifying || sending || otpValue.length !== OTP_LENGTH}
      >
        {verifying
          ? 'Verifying…'
          : verifyButtonLabel ??
            (mode === 'signup'
              ? 'Verify & Create Account'
              : mode === 'phone_change'
                ? 'Verify & Update Phone'
                : 'Verify & Login')}{' '}
        {!verifying && <ArrowRight size={15} strokeWidth={1.5} />}
      </button>

      <div className="otp-actions">
        <button
          type="button"
          className="otp-link-btn"
          onClick={() => void handleResend()}
          disabled={cooldown > 0 || sending || verifying}
        >
          {sending
            ? 'Sending…'
            : cooldown > 0
              ? `Resend OTP in ${cooldown}s`
              : 'Resend OTP'}
        </button>
        <button
          type="button"
          className="otp-link-btn"
          onClick={handleChangePhone}
          disabled={sending || verifying}
        >
          Change phone number
        </button>
      </div>
    </form>
  )
}
