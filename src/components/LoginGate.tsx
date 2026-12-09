import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, X } from 'lucide-react'
import {
  normalizeRole,
  type AuthUser,
  type UserRole,
} from './AuthModal'
import {
  findAccountByEmail,
  findAccountByPhone,
  loadStoredAccounts,
  normalizeEmail,
  registerVerifiedAccount,
} from '../lib/accountRegistry'
import { loadAuthorizedAdminEmails } from '../lib/clubStore'
import { maskPhoneNumber, PhoneOtpLogin } from './PhoneOtpLogin'

interface LoginGateProps {
  open: boolean
  onSuccess: (user: AuthUser) => void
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
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password')
  const [googleMode, setGoogleMode] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('builder')
  const [error, setError] = useState('')
  const [pendingSignup, setPendingSignup] = useState<{
    name: string
    email: string
    role: UserRole
    password: string
  } | null>(null)

  if (!open) return null

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next)
    setGoogleMode(false)
    setPendingSignup(null)
    setError('')
    if (next === 'signup') setLoginMethod('password')
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const trimmedEmail = normalizeEmail(email)
    const trimmedName = name.trim()

    if (!trimmedEmail) {
      setError('Please enter your email address.')
      return
    }

    if (googleMode) {
      if (!trimmedName) {
        setError('Please enter your name for Google sign-in.')
        return
      }
      onSuccess({
        name: trimmedName,
        email: trimmedEmail,
        role: 'member',
        provider: 'google',
      })
      return
    }

    if (!password.trim()) {
      setError('Please enter your password.')
      return
    }

    const accounts = loadStoredAccounts()

    if (mode === 'signup') {
      if (!trimmedName) {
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
        setError('An account with this email already exists. Switch to Log in.')
        return
      }
      setPendingSignup({
        name: trimmedName,
        email: trimmedEmail,
        role: signupRole,
        password,
      })
      return
    }

    // Login mode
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
    const loggedIn: AuthUser = {
      name: found.name,
      email: found.email,
      phone: found.phone,
      phoneVerified: found.phoneVerified,
      role: resolvedRole,
      provider: found.provider ?? 'email',
    }
    onSuccess(loggedIn)
  }

  const handleVerifiedSignupPhone = (verifiedPhone: string) => {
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
    setPendingSignup(null)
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

          {!googleMode && (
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
          )}

          {!googleMode && mode === 'login' && (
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

          {!googleMode ? (
            <>
              <button
                type="button"
                className="google-login-btn"
                onClick={() => {
                  setError('')
                  setGoogleMode(true)
                }}
              >
                <GoogleMark />
                <span>Continue with Google</span>
              </button>

              <div className="login-divider">
                <span>or use email</span>
              </div>
            </>
          ) : (
            <div className="google-banner-note">
              <GoogleMark />
              <span>Google sign-in — enter your Google name and email</span>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setError('')
                  setGoogleMode(false)
                }}
              >
                Back
              </button>
            </div>
          )}

          {!googleMode && mode === 'signup' && pendingSignup ? (
            <>
              {error && <p className="auth-error">{error}</p>}
              <PhoneOtpLogin
                headingVariant="modal"
                mode="signup"
                onBack={() => {
                  setPendingSignup(null)
                  setError('')
                }}
                backLabel="Edit details"
                onVerified={handleVerifiedSignupPhone}
              />
            </>
          ) : !googleMode && mode === 'login' && loginMethod === 'otp' ? (
            <PhoneOtpLogin
              headingVariant="modal"
              mode="login"
              onVerified={(verifiedPhone) => {
                const matched = findAccountByPhone(verifiedPhone)
                const resolvedEmail = matched?.email || verifiedPhone
                const isAuthorizedAdmin = matched?.email
                  ? loadAuthorizedAdminEmails().includes(normalizeEmail(matched.email))
                  : false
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
            <form className="modal-form" onSubmit={handleSubmit}>
            {(googleMode || mode === 'signup') && (
              <label>
                Full name
                <input
                  required
                  placeholder="Your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}

            <label>
              {googleMode ? 'Google email ID' : 'Email address'}
              <input
                required
                type="email"
                placeholder={googleMode ? 'you@gmail.com' : 'you@domain.com'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            {!googleMode && mode === 'signup' && (
              <label>
                Role
                <select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
                  <option value="member">Member (Events &amp; Community)</option>
                  <option value="builder">Builder (Projects &amp; Collaboration)</option>
                </select>
              </label>
            )}

            {!googleMode && (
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
            )}

            {error && <p className="auth-error">{error}</p>}

            <button type="submit" className="solid-button">
              {googleMode
                ? 'Sign in with Google'
                : mode === 'login'
                  ? 'Log in'
                  : 'Create account'}{' '}
              <ArrowRight size={15} strokeWidth={1.5} />
            </button>
            </form>
          )}

          <button type="button" className="login-skip-link" onClick={onSkip}>
            Browse public pages without signing in
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
