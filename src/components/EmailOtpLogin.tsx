import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { ArrowRight, CheckCircle2, MailCheck } from 'lucide-react'
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase'
import './PhoneOtpLogin.css'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const OTP_LENGTH = 6
const RESEND_COOLDOWN_SECONDS = 60

interface EmailOtpLoginProps {
  onVerified: (email: string) => void
  headingVariant?: 'modal' | 'page'
  mode?: 'login' | 'signup'
  title?: string
  subtitle?: string
  onBack?: () => void
  backLabel?: string
}

export function normalizeEmailAddress(rawEmail: string): string {
  return rawEmail.trim().toLowerCase()
}

export function maskEmailAddress(email: string): string {
  const clean = normalizeEmailAddress(email)
  const atIndex = clean.indexOf('@')
  if (atIndex <= 1) return clean
  const local = clean.slice(0, atIndex)
  const domain = clean.slice(atIndex)
  return `${local[0]}***${local.slice(-1)}${domain}`
}

export function mapEmailOtpAuthError(error: unknown, phase: 'send' | 'verify'): string {
  const rawMessage = error instanceof Error ? error.message : String(error ?? '')
  const lower = rawMessage.toLowerCase()

  if (
    lower.includes('rate limit') ||
    lower.includes('too many') ||
    lower.includes('security purposes') ||
    lower.includes('429')
  ) {
    return 'Too many email code requests. Please wait a minute before trying again.'
  }

  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('timeout')) {
    return 'Network error while reaching the authentication service. Please check your connection and try again.'
  }

  if (phase === 'send') {
    if (lower.includes('otp_disabled') || lower.includes('email_provider_disabled')) {
      return 'Email OTP sign-in is currently unavailable. Please continue with Google.'
    }
    if (lower.includes('invalid') && lower.includes('email')) {
      return 'Please enter a valid email address.'
    }
    return rawMessage || 'Unable to send a 6-digit verification code right now. Please try again.'
  }

  if (lower.includes('expired')) {
    return 'This verification code has expired. Request a new 6-digit code and try again.'
  }

  if (lower.includes('invalid') || lower.includes('token') || lower.includes('otp') || lower.includes('incorrect')) {
    return 'The verification code is incorrect or expired. Please check the 6 digits and try again.'
  }

  return rawMessage || 'Email verification failed. Please try again.'
}

export async function requestEmailOtp(email: string): Promise<string> {
  const cleanEmail = normalizeEmailAddress(email)
  if (!EMAIL_PATTERN.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.')
  }
  if (!isSupabaseConfigured()) {
    throw new Error('Email verification requires a configured Supabase backend.')
  }
  const { error } = await getSupabaseClient().auth.signInWithOtp({
    email: cleanEmail,
    options: { shouldCreateUser: true },
  })
  if (error) throw error
  return cleanEmail
}

export async function verifyEmailOtpCode(email: string, token: string): Promise<string> {
  const cleanEmail = normalizeEmailAddress(email)
  const cleanToken = token.trim()
  if (!EMAIL_PATTERN.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.')
  }
  if (!/^\d{6}$/.test(cleanToken)) {
    throw new Error('Please enter the complete 6-digit verification code.')
  }
  if (!isSupabaseConfigured()) {
    throw new Error('Email verification requires a configured Supabase backend.')
  }
  const { error } = await getSupabaseClient().auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: 'email',
  })
  if (error) throw error
  return cleanEmail
}

export function EmailOtpLogin({
  onVerified,
  headingVariant = 'modal',
  mode = 'login',
  title,
  subtitle,
  onBack,
  backLabel = 'Back to Google sign-in',
}: EmailOtpLoginProps) {
  const [step, setStep] = useState<'email' | 'verify'>('email')
  const [emailInput, setEmailInput] = useState('')
  const [digits, setDigits] = useState<string[]>(() => Array(OTP_LENGTH).fill(''))
  const [cooldown, setCooldown] = useState(0)
  const [sending, setSending] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [verified, setVerified] = useState(false)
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

  const normalizedEmail = normalizeEmailAddress(emailInput)
  const otpValue = digits.join('')

  const defaultTitle =
    mode === 'signup' ? 'Join with Email' : 'Continue with Email'
  const defaultSubtitle =
    mode === 'signup'
      ? 'Enter your email address and we will send a 6-digit verification code.'
      : 'Enter your email address to receive a 6-digit sign-in code.'

  const handleSendOtp = async (e?: FormEvent) => {
    e?.preventDefault()
    if (sending || verifying) return
    setError('')
    setNotice('')

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setError('Please enter a valid email address.')
      return
    }

    setSending(true)
    try {
      await requestEmailOtp(normalizedEmail)
      setDigits(Array(OTP_LENGTH).fill(''))
      setVerified(false)
      setStep('verify')
      setCooldown(RESEND_COOLDOWN_SECONDS)
      setNotice('A 6-digit verification code has been sent to your email.')
    } catch (caught) {
      setError(mapEmailOtpAuthError(caught, 'send'))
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
      await requestEmailOtp(normalizedEmail)
      setDigits(Array(OTP_LENGTH).fill(''))
      setCooldown(RESEND_COOLDOWN_SECONDS)
      setNotice('A new 6-digit verification code has been sent to your email.')
      inputRefs.current[0]?.focus()
    } catch (caught) {
      setError(mapEmailOtpAuthError(caught, 'send'))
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
      const confirmedEmail = await verifyEmailOtpCode(normalizedEmail, otpValue)
      setVerified(true)
      setNotice('Email verified. Signing you in…')
      onVerified(confirmedEmail)
    } catch (caught) {
      setError(mapEmailOtpAuthError(caught, 'verify'))
    } finally {
      setVerifying(false)
    }
  }

  const handleChangeEmail = () => {
    if (sending || verifying) return
    setStep('email')
    setDigits(Array(OTP_LENGTH).fill(''))
    setVerified(false)
    setError('')
    setNotice('')
  }

  if (step === 'email') {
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

        <label className="otp-phone-label">
          <span>Email address</span>
          <input
            required
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@domain.com"
            className="otp-email-input"
            value={emailInput}
            onChange={(e) => {
              setEmailInput(e.target.value)
              if (error) setError('')
            }}
            disabled={sending}
          />
        </label>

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
          <button
            className="solid-button"
            type="submit"
            disabled={sending}
            style={{ flex: onBack ? '0 1 auto' : 1 }}
          >
            {sending ? 'Sending code…' : 'Send 6-digit code'}{' '}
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
          <h4>Enter verification code</h4>
        ) : (
          <h2>Enter verification code</h2>
        )}
        <p>
          Enter the 6-digit code sent to{' '}
          <strong className="otp-masked-email">{maskEmailAddress(normalizedEmail)}</strong>.
        </p>
      </div>

      {notice && (
        <p className="otp-notice" role="status">
          {verified ? (
            <CheckCircle2 size={15} strokeWidth={1.6} aria-hidden="true" />
          ) : (
            <MailCheck size={15} strokeWidth={1.6} aria-hidden="true" />
          )}
          <span>{notice}</span>
        </p>
      )}

      <div className="otp-boxes" role="group" aria-label="6-digit email verification code">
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
            disabled={verifying || sending || verified}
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
        disabled={verifying || sending || verified || otpValue.length !== OTP_LENGTH}
      >
        {verifying ? 'Verifying…' : verified ? 'Verified' : 'Verify & Continue'}{' '}
        {!verifying && !verified && <ArrowRight size={15} strokeWidth={1.5} />}
      </button>

      <div className="otp-actions">
        <button
          type="button"
          className="otp-link-btn"
          onClick={() => void handleResend()}
          disabled={cooldown > 0 || sending || verifying || verified}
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
          onClick={handleChangeEmail}
          disabled={sending || verifying || verified}
        >
          Change email address
        </button>
      </div>
    </form>
  )
}
