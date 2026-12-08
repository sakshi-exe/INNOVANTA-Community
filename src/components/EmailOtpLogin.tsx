import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { ArrowRight, MailCheck } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import './EmailOtpLogin.css'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const OTP_LENGTH = 6
const RESEND_COOLDOWN_SECONDS = 60

interface EmailOtpLoginProps {
  onVerified: (email: string) => void
  headingVariant?: 'modal' | 'page'
}

export function maskEmailAddress(email: string): string {
  const trimmed = email.trim()
  const atIndex = trimmed.indexOf('@')
  if (atIndex <= 0) return trimmed
  const local = trimmed.slice(0, atIndex)
  const domain = trimmed.slice(atIndex)
  if (local.length <= 2) return `${local[0]}***${domain}`
  return `${local.slice(0, 2)}***${domain}`
}

export function mapOtpAuthError(error: unknown, phase: 'send' | 'verify'): string {
  const rawMessage = error instanceof Error ? error.message : String(error ?? '')
  const lower = rawMessage.toLowerCase()

  if (
    lower.includes('rate limit') ||
    lower.includes('too many') ||
    lower.includes('security purposes') ||
    lower.includes('429')
  ) {
    return 'Too many verification requests. Please wait a minute before trying again.'
  }

  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('timeout')) {
    return 'Network error while reaching the authentication service. Please check your connection and try again.'
  }

  if (phase === 'send') {
    if (
      lower.includes('signups not allowed') ||
      lower.includes('user not found') ||
      lower.includes('otp_disabled')
    ) {
      return 'Unable to send a verification code to this email. Please check your registered email or use Password Login.'
    }
    return 'Unable to send the verification code right now. Please try again.'
  }

  if (lower.includes('expired')) {
    return 'This verification code has expired. Please request a new code.'
  }

  if (lower.includes('invalid') || lower.includes('token') || lower.includes('otp')) {
    return 'The verification code is incorrect or expired. Please check the 6 digits and try again.'
  }

  return 'Verification failed. Please try again.'
}

export function EmailOtpLogin({ onVerified, headingVariant = 'modal' }: EmailOtpLoginProps) {
  const { configured, sendEmailOtp, verifyEmailOtp } = useAuth()
  const [step, setStep] = useState<'email' | 'verify'>('email')
  const [email, setEmail] = useState('')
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

  const trimmedEmail = email.trim().toLowerCase()
  const otpValue = digits.join('')

  const handleSendOtp = async (e?: FormEvent) => {
    e?.preventDefault()
    if (sending || verifying) return
    setError('')
    setNotice('')

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.')
      return
    }

    if (!configured) {
      setError('Email OTP login requires Supabase Auth to be configured. Please use Password Login or configure Supabase.')
      return
    }

    setSending(true)
    try {
      await sendEmailOtp(trimmedEmail)
      setDigits(Array(OTP_LENGTH).fill(''))
      setStep('verify')
      setCooldown(RESEND_COOLDOWN_SECONDS)
      setNotice('A 6-digit verification code has been sent to your email.')
    } catch (caught) {
      setError(mapOtpAuthError(caught, 'send'))
    } finally {
      setSending(false)
    }
  }

  const handleResend = async () => {
    if (cooldown > 0 || sending || verifying) return
    setError('')
    setNotice('')

    if (!configured) {
      setError('Email OTP login requires Supabase Auth to be configured.')
      return
    }

    setSending(true)
    try {
      await sendEmailOtp(trimmedEmail)
      setDigits(Array(OTP_LENGTH).fill(''))
      setCooldown(RESEND_COOLDOWN_SECONDS)
      setNotice('A new 6-digit verification code has been sent.')
      inputRefs.current[0]?.focus()
    } catch (caught) {
      setError(mapOtpAuthError(caught, 'send'))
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

    // Handle multi-digit paste or autofill into a single input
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
    setNotice('')

    if (otpValue.length !== OTP_LENGTH || !/^\d{6}$/.test(otpValue)) {
      setError('Please enter the complete 6-digit verification code.')
      return
    }

    if (!configured) {
      setError('Email OTP login requires Supabase Auth to be configured.')
      return
    }

    setVerifying(true)
    try {
      await verifyEmailOtp(trimmedEmail, otpValue)
      onVerified(trimmedEmail)
    } catch (caught) {
      setError(mapOtpAuthError(caught, 'verify'))
    } finally {
      setVerifying(false)
    }
  }

  const handleChangeEmail = () => {
    if (sending || verifying) return
    setStep('email')
    setDigits(Array(OTP_LENGTH).fill(''))
    setError('')
    setNotice('')
  }

  if (step === 'email') {
    return (
      <form className="otp-form" onSubmit={(e) => void handleSendOtp(e)} noValidate>
        <div className="otp-header">
          {headingVariant === 'modal' ? (
            <h4>Login with Email OTP</h4>
          ) : (
            <h2>Login with Email OTP</h2>
          )}
          <p>Enter your registered email address and we&apos;ll send you a verification code.</p>
        </div>

        <label className="otp-email-label">
          Email address
          <input
            required
            type="email"
            autoComplete="email"
            placeholder="you@domain.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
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

        <button className="solid-button" type="submit" disabled={sending}>
          {sending ? 'Sending OTP…' : 'Send OTP'}{' '}
          {!sending && <ArrowRight size={15} strokeWidth={1.5} />}
        </button>
      </form>
    )
  }

  return (
    <form className="otp-form" onSubmit={(e) => void handleVerify(e)} noValidate>
      <div className="otp-header">
        {headingVariant === 'modal' ? (
          <h4>Verify your email</h4>
        ) : (
          <h2>Verify your email</h2>
        )}
        <p>
          Enter the 6-digit verification code sent to{' '}
          <strong className="otp-masked-email">{maskEmailAddress(trimmedEmail)}</strong>.
        </p>
      </div>

      {notice && (
        <p className="otp-notice" role="status">
          <MailCheck size={15} strokeWidth={1.6} aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}

      <div className="otp-boxes" role="group" aria-label="6-digit verification code">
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
        {verifying ? 'Verifying…' : 'Verify & Login'}{' '}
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
          onClick={handleChangeEmail}
          disabled={sending || verifying}
        >
          Change email
        </button>
      </div>
    </form>
  )
}
