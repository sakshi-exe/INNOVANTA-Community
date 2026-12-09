import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { ArrowRight, Smartphone } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import './PhoneOtpLogin.css'

const OTP_LENGTH = 6
const RESEND_COOLDOWN_SECONDS = 60

const COUNTRY_CODES = [
  { code: '+91', label: 'IN (+91)' },
  { code: '+1', label: 'US (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+61', label: 'AU (+61)' },
  { code: '+65', label: 'SG (+65)' },
  { code: '+971', label: 'AE (+971)' },
  { code: '+49', label: 'DE (+49)' },
  { code: '+81', label: 'JP (+81)' },
] as const

interface PhoneOtpLoginProps {
  onVerified: (phoneE164: string) => void
  headingVariant?: 'modal' | 'page'
  mode?: 'login' | 'link'
}

export function normalizePhoneToE164(countryCode: string, rawInput: string): string | null {
  const digits = rawInput.replace(/\D/g, '').replace(/^0+/, '')
  const prefix = countryCode.startsWith('+') ? countryCode : `+${countryCode.replace(/\D/g, '')}`
  if (!digits) return null

  const candidate = `${prefix}${digits}`
  if (prefix === '+91' && digits.length !== 10) return null
  if (!/^\+[1-9]\d{7,14}$/.test(candidate)) return null
  return candidate
}

export function maskPhoneNumber(phoneE164: string): string {
  const trimmed = phoneE164.trim()
  if (trimmed.length <= 6) return trimmed
  const match = /^(\+\d{1,3})(\d+)(\d{4})$/.exec(trimmed)
  if (!match) return `***${trimmed.slice(-4)}`
  return `${match[1]} ${'*'.repeat(Math.max(4, match[2].length))}${match[3]}`
}

export function mapPhoneOtpError(error: unknown, phase: 'send' | 'verify', mode: 'login' | 'link'): string {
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

  if (
    lower.includes('already') ||
    lower.includes('duplicate') ||
    lower.includes('unique') ||
    lower.includes('23505') ||
    lower.includes('phone_exists')
  ) {
    return mode === 'link'
      ? 'This mobile number cannot be linked to this account. Please use a different mobile number.'
      : 'Unable to send a verification code to this number. Please check your registered mobile number or use Password Login.'
  }

  if (phase === 'send') {
    if (
      lower.includes('signups not allowed') ||
      lower.includes('user not found') ||
      lower.includes('phone_provider_disabled') ||
      lower.includes('sms') ||
      lower.includes('provider')
    ) {
      return 'Unable to send a verification code right now. Please check your registered mobile number or use Password Login.'
    }
    return 'Unable to send the SMS verification code right now. Please try again.'
  }

  if (lower.includes('expired')) {
    return 'This verification code has expired. Please request a new code.'
  }

  if (lower.includes('invalid') || lower.includes('token') || lower.includes('otp')) {
    return 'The verification code is incorrect or expired. Please check the 6 digits and try again.'
  }

  return 'Verification failed. Please try again.'
}

export function PhoneOtpLogin({
  onVerified,
  headingVariant = 'modal',
  mode = 'login',
}: PhoneOtpLoginProps) {
  const { configured, sendPhoneOtp, verifyPhoneOtp, requestPhoneLinkOtp, verifyPhoneLinkOtp } = useAuth()
  const [step, setStep] = useState<'phone' | 'verify'>('phone')
  const [countryCode, setCountryCode] = useState<string>('+91')
  const [phoneInput, setPhoneInput] = useState('')
  const [activePhoneE164, setActivePhoneE164] = useState('')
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

  const otpValue = digits.join('')

  const handleSendOtp = async (e?: FormEvent) => {
    e?.preventDefault()
    if (sending || verifying) return
    setError('')
    setNotice('')

    const normalized = normalizePhoneToE164(countryCode, phoneInput)
    if (!normalized) {
      setError(
        countryCode === '+91'
          ? 'Please enter a valid 10-digit mobile number.'
          : 'Please enter a valid mobile number.',
      )
      return
    }

    if (!configured) {
      setError('Phone OTP login requires Supabase Auth and an SMS provider to be configured. Please use Password Login.')
      return
    }

    setSending(true)
    try {
      if (mode === 'link') {
        await requestPhoneLinkOtp(normalized)
      } else {
        await sendPhoneOtp(normalized)
      }
      setActivePhoneE164(normalized)
      setDigits(Array(OTP_LENGTH).fill(''))
      setStep('verify')
      setCooldown(RESEND_COOLDOWN_SECONDS)
      setNotice('A 6-digit verification code has been sent via SMS.')
    } catch (caught) {
      setError(mapPhoneOtpError(caught, 'send', mode))
    } finally {
      setSending(false)
    }
  }

  const handleResend = async () => {
    if (cooldown > 0 || sending || verifying || !activePhoneE164) return
    setError('')
    setNotice('')

    if (!configured) {
      setError('Phone OTP login requires Supabase Auth to be configured.')
      return
    }

    setSending(true)
    try {
      if (mode === 'link') {
        await requestPhoneLinkOtp(activePhoneE164)
      } else {
        await sendPhoneOtp(activePhoneE164)
      }
      setDigits(Array(OTP_LENGTH).fill(''))
      setCooldown(RESEND_COOLDOWN_SECONDS)
      setNotice('A new 6-digit verification code has been sent.')
      inputRefs.current[0]?.focus()
    } catch (caught) {
      setError(mapPhoneOtpError(caught, 'send', mode))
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
    if (verifying || sending || !activePhoneE164) return
    setError('')
    setNotice('')

    if (otpValue.length !== OTP_LENGTH || !/^\d{6}$/.test(otpValue)) {
      setError('Please enter the complete 6-digit verification code.')
      return
    }

    if (!configured) {
      setError('Phone OTP login requires Supabase Auth to be configured.')
      return
    }

    setVerifying(true)
    try {
      if (mode === 'link') {
        await verifyPhoneLinkOtp(activePhoneE164, otpValue)
      } else {
        await verifyPhoneOtp(activePhoneE164, otpValue)
      }
      onVerified(activePhoneE164)
    } catch (caught) {
      setError(mapPhoneOtpError(caught, 'verify', mode))
    } finally {
      setVerifying(false)
    }
  }

  const handleChangeNumber = () => {
    if (sending || verifying) return
    setStep('phone')
    setDigits(Array(OTP_LENGTH).fill(''))
    setError('')
    setNotice('')
  }

  if (step === 'phone') {
    const headingText = mode === 'link' ? 'Link & Verify Mobile Number' : 'Login with Phone OTP'
    const descText =
      mode === 'link'
        ? 'Enter your mobile number to verify and link it to your existing account.'
        : "Enter your registered mobile number and we'll send you a 6-digit verification code."

    return (
      <form className="otp-form" onSubmit={(e) => void handleSendOtp(e)} noValidate>
        <div className="otp-header">
          {headingVariant === 'modal' ? <h4>{headingText}</h4> : <h2>{headingText}</h2>}
          <p>{descText}</p>
        </div>

        <label className="otp-phone-label">
          Mobile number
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
              placeholder="Enter your mobile number"
              value={phoneInput}
              onChange={(e) => {
                setPhoneInput(e.target.value)
                if (error) setError('')
              }}
              disabled={sending}
            />
          </div>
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
          <h4>Verify your mobile number</h4>
        ) : (
          <h2>Verify your mobile number</h2>
        )}
        <p>
          Enter the 6-digit verification code sent to{' '}
          <strong className="otp-masked-phone">{maskPhoneNumber(activePhoneE164)}</strong>.
        </p>
      </div>

      {notice && (
        <p className="otp-notice" role="status">
          <Smartphone size={15} strokeWidth={1.6} aria-hidden="true" />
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
        {verifying ? 'Verifying…' : mode === 'link' ? 'Verify & Link' : 'Verify & Login'}{' '}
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
          onClick={handleChangeNumber}
          disabled={sending || verifying}
        >
          Change Mobile Number
        </button>
      </div>
    </form>
  )
}
