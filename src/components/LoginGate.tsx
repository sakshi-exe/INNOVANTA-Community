import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, X } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'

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
  const { configured, signIn, signInWithGoogle, signUp } = useAuth()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!open) return null

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next)
    setError('')
    setStatus('')
    setPassword('')
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setStatus('')

    if (!configured) {
      setError('Supabase authentication is not configured.')
      return
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your full name.')
      return
    }
    if (mode === 'signup' && password.length < 8) {
      setError('Choose a password with at least 8 characters.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'signup') {
        const hasSession = await signUp(name, email, password)
        if (!hasSession) {
          setStatus('Check your email to verify your account, then sign in to continue.')
          return
        }
      } else {
        await signIn(email, password)
      }
      onSuccess()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Authentication failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogleSignIn = async () => {
    setError('')
    setStatus('')
    if (!configured) {
      setError('Supabase authentication is not configured.')
      return
    }

    setSubmitting(true)
    try {
      await signInWithGoogle()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Google sign-in failed. Please try again.')
      setSubmitting(false)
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

          <button
            type="button"
            className="google-login-btn"
            onClick={() => void handleGoogleSignIn()}
            disabled={!configured || submitting}
          >
            <GoogleMark />
            <span>{submitting ? 'Connecting…' : 'Continue with Google'}</span>
          </button>

          <div className="login-divider">
            <span>or use email</span>
          </div>

          {!configured && (
            <p className="auth-error" role="alert">
              Supabase authentication is not configured.
            </p>
          )}
          {status && <p className="login-gate-copy" role="status">{status}</p>}

          <form className="modal-form" onSubmit={handleSubmit}>
            {mode === 'signup' && (
              <label>
                Full name
                <input
                  required
                  autoComplete="name"
                  placeholder="Your full name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
            )}

            <label>
              Email address
              <input
                required
                type="email"
                autoComplete="email"
                placeholder="you@domain.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>

            <label>
              Password
              <input
                required
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                minLength={mode === 'signup' ? 8 : undefined}
                placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>

            {error && <p className="auth-error" role="alert">{error}</p>}

            <button type="submit" className="solid-button" disabled={!configured || submitting}>
              {submitting
                ? 'Please wait…'
                : mode === 'login'
                  ? 'Log in'
                  : 'Create account'}{' '}
              <ArrowRight size={15} strokeWidth={1.5} />
            </button>
          </form>

          <button type="button" className="login-skip-link" onClick={onSkip}>
            Browse public pages without signing in
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
