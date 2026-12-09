import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, X } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { PhoneOtpLogin } from './PhoneOtpLogin'

interface LoginGateProps {
  open: boolean
  onSuccess: () => void
  onSkip: () => void
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  )
}

export function LoginGate({ open, onSuccess, onSkip }: LoginGateProps) {
  const { signIn, signUp, signInWithGoogle, configured } = useAuth()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!open) return null

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next)
    setError('')
    setNotice('')
    if (next === 'signup') setLoginMethod('password')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setNotice('')
    const trimmedEmail = email.trim().toLowerCase()

    if (!trimmedEmail) {
      setError('Please enter your email address.')
      return
    }
    if (!password.trim()) {
      setError('Please enter your password.')
      return
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your full name.')
      return
    }
    if (mode === 'signup' && password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'signup') {
        const hasSession = await signUp(name.trim(), trimmedEmail, password)
        if (!hasSession) {
          setNotice('Check your inbox for a verification link, then sign in to continue.')
          setMode('login')
          return
        }
      } else {
        await signIn(trimmedEmail, password)
      }
      onSuccess()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Authentication failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogle = async () => {
    setError('')
    setNotice('')
    try {
      await signInWithGoogle()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Google sign-in failed. Please try again.')
    }
  }

  return (
    <AnimatePresence>
      <motion.div
        className="login-gate-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
      >
        <motion.div
          className="login-gate-card"
          role="dialog"
          aria-modal="true"
          aria-label="Sign in or sign up for INNOVANTA"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        >
          <button
            type="button"
            className="modal-close"
            onClick={onSkip}
            aria-label="Browse without signing in"
          >
            <X size={16} strokeWidth={1.5} />
          </button>

          <div className="login-gate-brand">
            <img src="/assets/innovanta-symbol.png" alt="INNOVANTA" />
            <div>
              <span className="eyebrow">INNOVANTA ecosystem</span>
              <h2>Manifest · Build · Impact</h2>
            </div>
          </div>

          <p className="login-gate-copy">
            Sign in or create an account to access protected member routes, register for events,
            and collaborate on projects.
          </p>

          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'active' : ''}
              onClick={() => switchMode('login')}
            >
              Log in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={mode === 'signup' ? 'active' : ''}
              onClick={() => switchMode('signup')}
            >
              Sign up
            </button>
          </div>

          {mode === 'login' && (
            <div className="auth-method-tabs" role="tablist" aria-label="Login method">
              <button
                type="button"
                role="tab"
                aria-selected={loginMethod === 'password'}
                className={loginMethod === 'password' ? 'active' : ''}
                onClick={() => {
                  setLoginMethod('password')
                  setError('')
                }}
              >
                Password Login
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={loginMethod === 'otp'}
                className={loginMethod === 'otp' ? 'active' : ''}
                onClick={() => {
                  setLoginMethod('otp')
                  setError('')
                }}
              >
                Phone OTP Login
              </button>
            </div>
          )}

          {mode === 'login' && loginMethod === 'otp' ? (
            <PhoneOtpLogin headingVariant="modal" mode="login" onVerified={onSuccess} />
          ) : (
            <>
              <button
                type="button"
                className="google-login-btn"
                onClick={() => void handleGoogle()}
                disabled={!configured}
              >
                <GoogleMark />
                <span>Continue with Google</span>
              </button>

              <div className="login-divider">
                <span>or use email</span>
              </div>

              <form className="modal-form" onSubmit={(e) => void handleSubmit(e)}>
                {mode === 'signup' && (
                  <label>
                    Full name
                    <input
                      required
                      placeholder="Your full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={160}
                    />
                  </label>
                )}

                <label>
                  Email address
                  <input
                    required
                    type="email"
                    placeholder="you@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>

                <label>
                  Password
                  <input
                    required
                    type="password"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={mode === 'signup' ? 8 : undefined}
                  />
                </label>

                {!configured && (
                  <p className="auth-error">Authentication is unavailable until Supabase is configured.</p>
                )}
                {notice && <p className="auth-notice auth-success" role="status">{notice}</p>}
                {error && <p className="auth-error" role="alert">{error}</p>}

                <button type="submit" className="solid-button" disabled={!configured || submitting}>
                  {submitting ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}{' '}
                  <ArrowRight size={15} strokeWidth={1.5} />
                </button>
              </form>
            </>
          )}

          <button type="button" className="login-skip-link" onClick={onSkip}>
            Browse public pages without signing in
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
