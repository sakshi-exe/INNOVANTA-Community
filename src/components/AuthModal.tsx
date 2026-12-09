import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { PhoneOtpLogin } from './PhoneOtpLogin'

interface AuthModalProps {
  mode: 'login' | 'signup' | null
  onClose: () => void
  onSwitchMode: (mode: 'login' | 'signup') => void
  onSuccess: () => void
}

function GoogleMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  )
}

export function AuthModal({ mode, onClose, onSwitchMode, onSuccess }: AuthModalProps) {
  const { signIn, signUp, signInWithGoogle, configured } = useAuth()
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    setError('')
    setNotice('')
    setDone(false)
    setPassword('')
    setSubmitting(false)
    if (mode === 'signup') {
      setLoginMethod('password')
    }
  }, [mode])

  if (!mode) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    setNotice('')
    const trimmedEmail = email.trim().toLowerCase()

    if (!trimmedEmail || !password.trim()) {
      setError('Please enter your email and password.')
      return
    }

    if (mode === 'signup') {
      if (!name.trim()) {
        setError('Please enter your full name.')
        return
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setError('Please enter a valid email address.')
        return
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.')
        return
      }
    }

    setSubmitting(true)
    try {
      if (mode === 'signup') {
        const hasSession = await signUp(name.trim(), trimmedEmail, password)
        if (!hasSession) {
          setNotice('Check your inbox for a verification link, then sign in to continue.')
          return
        }
      } else {
        await signIn(trimmedEmail, password)
      }
      setDone(true)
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
        className="modal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
      >
        <motion.div
          className="event-modal auth-modal"
          role="dialog"
          aria-modal="true"
          aria-label={mode === 'login' ? 'Log in to INNOVANTA' : 'Create an INNOVANTA account'}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="modal-close"
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
          >
            <X size={16} strokeWidth={1.5} />
          </button>

          {done ? (
            <div className="modal-success">
              <CheckCircle2 size={32} strokeWidth={1.5} />
              <h3>{mode === 'login' ? 'Signed in' : 'Account created'}</h3>
              <p>Welcome to INNOVANTA. Your session is active in this browser.</p>
              <button type="button" className="solid-button" onClick={onClose}>
                Continue
              </button>
            </div>
          ) : (
            <div className="modal-form">
              <div className="auth-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  className={mode === 'login' ? 'active' : ''}
                  onClick={() => onSwitchMode('login')}
                >
                  Log in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  className={mode === 'signup' ? 'active' : ''}
                  onClick={() => onSwitchMode('signup')}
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

              <h3>{mode === 'login' ? 'Log in to INNOVANTA' : 'Create your account'}</h3>

              {mode === 'login' && loginMethod === 'otp' ? (
                <PhoneOtpLogin
                  headingVariant="modal"
                  mode="login"
                  onVerified={() => {
                    setDone(true)
                    onSuccess()
                  }}
                />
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
                          placeholder="Your name"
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

                    {mode === 'login' && (
                      <div className="auth-forgot-row">
                        <Link className="auth-forgot-link" to="/forgot-password" onClick={onClose}>
                          Forgot password?
                        </Link>
                      </div>
                    )}

                    {!configured && (
                      <p className="auth-error" role="alert">
                        Authentication is unavailable until Supabase is configured.
                      </p>
                    )}
                    {notice && (
                      <p className="auth-notice auth-success" role="status">
                        {notice}
                      </p>
                    )}
                    {error && (
                      <p className="auth-error" role="alert">
                        {error}
                      </p>
                    )}

                    <button className="solid-button" type="submit" disabled={!configured || submitting}>
                      {submitting
                        ? 'Please wait…'
                        : mode === 'login'
                          ? 'Log in'
                          : 'Create account'}{' '}
                      {!submitting && <ArrowRight size={15} strokeWidth={1.5} />}
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
