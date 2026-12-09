import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import {
  findAccountByEmail,
  findAccountByPhone,
  loadStoredAccounts,
  normalizeEmail,
  registerVerifiedAccount,
} from '../lib/accountRegistry'
import { loadAuthorizedAdminEmails } from '../lib/clubStore'
import { maskPhoneNumber, PhoneOtpLogin } from './PhoneOtpLogin'

export type UserRole = 'member' | 'builder' | 'admin'

export interface AuthUser {
  name: string
  email: string
  phone?: string
  phoneVerified?: boolean
  role: UserRole
  provider?: 'google' | 'email' | 'phone'
}

interface AuthModalProps {
  mode: 'login' | 'signup' | null
  onClose: () => void
  onSwitchMode: (mode: 'login' | 'signup') => void
  onSuccess: (user: AuthUser) => void
}

export const ACCOUNTS_STORAGE_KEY = 'innovanta-accounts-v1'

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

function mapPasswordLoginError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '')
  const lower = raw.toLowerCase()
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please try again.'
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address before logging in.'
  }
  if (lower.includes('rate limit') || lower.includes('too many') || lower.includes('429')) {
    return 'Too many login attempts. Please wait a moment and try again.'
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Network error while signing in. Please check your connection and try again.'
  }
  return 'We could not sign you in. Please check your details and try again.'
}

export function AuthModal({ mode, onClose, onSwitchMode, onSuccess }: AuthModalProps) {
  const supaAuth = useAuth()
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<UserRole>('builder')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [pendingSignup, setPendingSignup] = useState<{
    name: string
    email: string
    role: UserRole
    password: string
  } | null>(null)

  useEffect(() => {
    setError('')
    setDone(false)
    setPassword('')
    setSubmitting(false)
    setPendingSignup(null)
    if (mode === 'signup') {
      setLoginMethod('password')
    }
  }, [mode])

  if (!mode) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    const trimmedEmail = normalizeEmail(email)

    if (!trimmedEmail || !password.trim()) {
      setError('Please enter your email and password.')
      return
    }

    const accounts = loadStoredAccounts()

    if (mode === 'signup') {
      if (!name.trim()) {
        setError('Please enter your full name.')
        return
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setError('Please enter a valid email address.')
        return
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.')
        return
      }
      const signupRole: UserRole =
        loadAuthorizedAdminEmails().includes(trimmedEmail)
          ? 'admin'
          : role === 'builder'
            ? 'builder'
            : 'member'
      if (findAccountByEmail(trimmedEmail)) {
        setError('An account with this email already exists. Try logging in.')
        return
      }
      setPendingSignup({
        name: name.trim(),
        email: trimmedEmail,
        role: signupRole,
        password,
      })
      return
    }

    // Login mode (Password Login)
    if (supaAuth.configured) {
      setSubmitting(true)
      try {
        await supaAuth.signIn(trimmedEmail, password)
        const existingLocal = findAccountByEmail(trimmedEmail)
        setDone(true)
        onSuccess({
          name: existingLocal?.name || trimmedEmail.split('@')[0] || 'Member',
          email: trimmedEmail,
          phone: existingLocal?.phone,
          phoneVerified: existingLocal?.phoneVerified,
          role: loadAuthorizedAdminEmails().includes(trimmedEmail) ? 'admin' : 'member',
          provider: 'email',
        })
      } catch (caught) {
        setError(mapPasswordLoginError(caught))
      } finally {
        setSubmitting(false)
      }
      return
    }

    const found = accounts.find((a) => normalizeEmail(a.email) === trimmedEmail)
    if (!found) {
      setError('No account found for this email. Please sign up first.')
      return
    }
    if (found.password !== password) {
      setError('Incorrect password for this account.')
      return
    }
    const isAuthorizedAdmin = loadAuthorizedAdminEmails().includes(trimmedEmail)
    const resolvedRole: UserRole =
      normalizeRole(found.role) === 'admin' || isAuthorizedAdmin
        ? 'admin'
        : normalizeRole(found.role)
    const loggedInUser: AuthUser = {
      name: found.name,
      email: found.email,
      phone: found.phone,
      phoneVerified: found.phoneVerified,
      role: resolvedRole,
      provider: found.provider ?? 'email',
    }
    setDone(true)
    onSuccess(loggedInUser)
  }

  const handleVerifiedSignupPhone = async (verifiedPhone: string) => {
    if (!pendingSignup) return
    setError('')
    const res = registerVerifiedAccount({
      name: pendingSignup.name,
      email: pendingSignup.email,
      phone: verifiedPhone,
      phoneVerified: true,
      role: pendingSignup.role,
      provider: 'email',
      password: pendingSignup.password,
    })
    if (!res.ok || !res.account) {
      setError(res.error ?? 'Could not complete account registration.')
      return
    }
    if (supaAuth.configured) {
      try {
        await supaAuth.signUp(pendingSignup.name, pendingSignup.email, pendingSignup.password)
      } catch {
        // Local verified record saved; Supabase email signup is best-effort if already verified by phone
      }
    }
    setPendingSignup(null)
    setDone(true)
    onSuccess({
      name: res.account.name,
      email: res.account.email,
      phone: res.account.phone,
      phoneVerified: true,
      role: res.account.role,
      provider: 'phone',
    })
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

              {mode === 'signup' && pendingSignup ? (
                <>
                  {error && <p className="auth-error" role="alert">{error}</p>}
                  <PhoneOtpLogin
                    headingVariant="modal"
                    mode="signup"
                    onBack={() => {
                      setPendingSignup(null)
                      setError('')
                    }}
                    backLabel="Edit details"
                    onVerified={(verifiedPhone) => void handleVerifiedSignupPhone(verifiedPhone)}
                  />
                </>
              ) : mode === 'login' && loginMethod === 'otp' ? (
                <PhoneOtpLogin
                  headingVariant="modal"
                  mode="login"
                  onVerified={(verifiedPhone) => {
                    const matched = findAccountByPhone(verifiedPhone)
                    const resolvedEmail = matched?.email || verifiedPhone
                    const isAuthorizedAdmin = matched?.email
                      ? loadAuthorizedAdminEmails().includes(normalizeEmail(matched.email))
                      : false
                    setDone(true)
                    onSuccess({
                      name: matched?.name || maskPhoneNumber(verifiedPhone),
                      email: resolvedEmail,
                      phone: verifiedPhone,
                      phoneVerified: true,
                      role: isAuthorizedAdmin ? 'admin' : matched?.role ?? 'member',
                      provider: 'phone',
                    })
                  }}
                />
              ) : (
                <form className="modal-form" onSubmit={(e) => void handleSubmit(e)}>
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

                  {mode === 'login' && (
                    <div className="auth-forgot-row">
                      <Link className="auth-forgot-link" to="/forgot-password" onClick={onClose}>
                        Forgot password?
                      </Link>
                    </div>
                  )}

                  {error && <p className="auth-error" role="alert">{error}</p>}

                  <button className="solid-button" type="submit" disabled={submitting}>
                    {submitting
                      ? 'Logging in…'
                      : mode === 'login'
                        ? 'Log in'
                        : 'Create account'}{' '}
                    {!submitting && <ArrowRight size={15} strokeWidth={1.5} />}
                  </button>
                </form>
              )}
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
