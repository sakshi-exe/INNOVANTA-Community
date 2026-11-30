import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, X } from 'lucide-react'

export interface AuthUser {
  name: string
  email: string
  role: string
}

interface AuthModalProps {
  mode: 'login' | 'signup' | null
  onClose: () => void
  onSwitchMode: (mode: 'login' | 'signup') => void
  onSuccess: (user: AuthUser) => void
}

const USERS_KEY = 'innovanta-accounts-v1'

export function AuthModal({ mode, onClose, onSwitchMode, onSuccess }: AuthModalProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('Builder / Developer')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    setError('')
    setDone(false)
    setPassword('')
  }, [mode])

  if (!mode) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const trimmedEmail = email.trim().toLowerCase()

    if (!trimmedEmail || !password.trim()) {
      setError('Please enter your email and password.')
      return
    }

    let accounts: Array<AuthUser & { password: string }> = []
    try {
      const raw = localStorage.getItem(USERS_KEY)
      if (raw) accounts = JSON.parse(raw)
    } catch {
      accounts = []
    }

    if (mode === 'signup') {
      if (!name.trim()) {
        setError('Please enter your full name.')
        return
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.')
        return
      }
      const existing = accounts.find((a) => a.email === trimmedEmail)
      if (existing) {
        setError('An account with this email already exists. Try logging in.')
        return
      }
      const newUser = { name: name.trim(), email: trimmedEmail, role, password }
      try {
        localStorage.setItem(USERS_KEY, JSON.stringify([...accounts, newUser]))
      } catch {
        // ignore storage errors
      }
      setDone(true)
      onSuccess({ name: newUser.name, email: newUser.email, role: newUser.role })
      return
    }

    // Login mode
    const found = accounts.find((a) => a.email === trimmedEmail)
    if (found && found.password !== password) {
      setError('Incorrect password for this account.')
      return
    }
    const loggedInUser: AuthUser = found
      ? { name: found.name, email: found.email, role: found.role }
      : {
          name: trimmedEmail.split('@')[0],
          email: trimmedEmail,
          role: 'Member',
        }
    setDone(true)
    onSuccess(loggedInUser)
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
            <form className="modal-form" onSubmit={handleSubmit}>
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

              <h3>{mode === 'login' ? 'Log in to INNOVANTA' : 'Create your account'}</h3>

              {mode === 'signup' && (
                <>
                  <label>
                    Full name
                    <input
                      required
                      placeholder="Your name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <label>
                    Primary interest
                    <select value={role} onChange={(e) => setRole(e.target.value)}>
                      <option value="Builder / Developer">Builder / Developer</option>
                      <option value="Researcher">Researcher</option>
                      <option value="Designer">Designer</option>
                      <option value="Entrepreneur">Entrepreneur</option>
                      <option value="Organizer / Partner">Organizer / Partner</option>
                    </select>
                  </label>
                </>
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
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>

              {error && <p className="auth-error">{error}</p>}

              <button className="solid-button" type="submit">
                {mode === 'login' ? 'Log in' : 'Create account'}{' '}
                <ArrowRight size={15} strokeWidth={1.5} />
              </button>
            </form>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
