import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, X } from 'lucide-react'

export type UserRole = 'member' | 'builder' | 'admin'

export interface AuthUser {
  name: string
  email: string
  role: UserRole
  provider?: 'google' | 'email'
}

interface AuthModalProps {
  mode: 'login' | 'signup' | null
  onClose: () => void
  onSwitchMode: (mode: 'login' | 'signup') => void
  onSuccess: (user: AuthUser) => void
}

export const ACCOUNTS_STORAGE_KEY = 'innovanta-accounts-v1'
export const ADMIN_PASSCODE = import.meta.env.VITE_ADMIN_PASSCODE || 'innovanta-admin'

export function normalizeRole(raw?: string): UserRole {
  const lower = (raw ?? '').toLowerCase()
  if (lower === 'admin') return 'admin'
  if (lower.includes('builder')) return 'builder'
  return 'member'
}

export function formatRoleLabel(role: UserRole): string {
  if (role === 'admin') return 'Admin'
  if (role === 'builder') return 'Builder'
  return 'Member'
}

export function AuthModal({ mode, onClose, onSwitchMode, onSuccess }: AuthModalProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<UserRole>('builder')
  const [adminCode, setAdminCode] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    setError('')
    setDone(false)
    setPassword('')
    setAdminCode('')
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
      const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY)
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
      if (role === 'admin' && adminCode !== ADMIN_PASSCODE) {
        setError('Invalid admin passcode for Admin role.')
        return
      }
      const existing = accounts.find((a) => a.email === trimmedEmail)
      if (existing) {
        setError('An account with this email already exists. Try logging in.')
        return
      }
      const newUser: AuthUser & { password: string } = {
        name: name.trim(),
        email: trimmedEmail,
        role,
        provider: 'email',
        password,
      }
      try {
        localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify([...accounts, newUser]))
      } catch {
        // ignore storage errors
      }
      setDone(true)
      onSuccess({ name: newUser.name, email: newUser.email, role: newUser.role, provider: 'email' })
      return
    }

    // Login mode
    const found = accounts.find((a) => a.email === trimmedEmail)
    if (found && found.password !== password) {
      setError('Incorrect password for this account.')
      return
    }
    const loggedInUser: AuthUser = found
      ? {
          name: found.name,
          email: found.email,
          role: normalizeRole(found.role),
          provider: found.provider ?? 'email',
        }
      : {
          name: trimmedEmail.split('@')[0],
          email: trimmedEmail,
          role: 'member',
          provider: 'email',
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
                    Role
                    <select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
                      <option value="member">Member (Events &amp; Community)</option>
                      <option value="builder">Builder (Projects &amp; Collaboration)</option>
                      <option value="admin">Admin (Manage Events, Passes &amp; Projects)</option>
                    </select>
                  </label>
                  {role === 'admin' && (
                    <label>
                      Admin passcode
                      <input
                        required
                        type="password"
                        placeholder="Enter admin passcode"
                        value={adminCode}
                        onChange={(e) => setAdminCode(e.target.value)}
                      />
                    </label>
                  )}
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
