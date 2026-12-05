import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, X } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'

interface AuthModalProps {
  mode: 'login' | 'signup' | null
  onClose: () => void
  onSwitchMode: (mode: 'login' | 'signup') => void
}

export function AuthModal({ mode, onClose, onSwitchMode }: AuthModalProps) {
  const { configured, signIn, signUp } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  const switchMode = (next: 'login' | 'signup') => {
    if (next === mode) return
    setError('')
    setSuccessMessage('')
    setDone(false)
    setPassword('')
    onSwitchMode(next)
  }

  if (!mode) return null

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccessMessage('')

    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your full name.')
      return
    }
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'signup') {
        const hasSession = await signUp(name, email, password)
        setSuccessMessage(
          hasSession
            ? 'Welcome to INNOVANTA. Your Supabase session is active.'
            : 'Your account was created. Check your email to verify it before signing in.',
        )
      } else {
        await signIn(email, password)
        setSuccessMessage('Welcome back. Your Supabase session is active.')
      }
      setDone(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Authentication failed. Please try again.')
    } finally {
      setSubmitting(false)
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
          onClick={(event) => event.stopPropagation()}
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
              <p>{successMessage}</p>
              <button type="button" className="solid-button" onClick={onClose}>
                Continue
              </button>
            </div>
          ) : (
            <form className="modal-form" onSubmit={handleSubmit}>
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

              <h3>{mode === 'login' ? 'Log in to INNOVANTA' : 'Create your account'}</h3>

              {!configured && (
                <p className="auth-error" role="alert">
                  Supabase is not configured. Set its public URL and anon key to enable authentication.
                </p>
              )}

              {mode === 'signup' && (
                <label>
                  Full name
                  <input
                    required
                    autoComplete="name"
                    placeholder="Your name"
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

              <button className="solid-button" type="submit" disabled={!configured || submitting}>
                {submitting ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}{' '}
                <ArrowRight size={15} strokeWidth={1.5} />
              </button>
            </form>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
