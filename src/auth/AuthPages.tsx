import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { useAuth } from './AuthProvider'
import { resolveAdminAccess } from './identity'
import { PhoneOtpLogin } from '../components/PhoneOtpLogin'
import './auth.css'

function AuthShell({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string
  title: string
  intro: string
  children: ReactNode
}) {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p className="auth-intro">{intro}</p>
        {children}
      </section>
    </main>
  )
}

function SupabaseSetupNotice() {
  const { configured, error } = useAuth()
  if (configured) return null
  return (
    <div className="auth-notice auth-error" role="alert">
      {error ?? 'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.'}
    </div>
  )
}

function FormMessage({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={`auth-notice ${error ? 'auth-error' : 'auth-success'}`} role={error ? 'alert' : 'status'}>{children}</div>
}

function useAuthDestination() {
  const location = useLocation()
  const state = location.state as { from?: { pathname?: unknown } } | null
  const path = state?.from?.pathname
  if (typeof path === 'string' && path.startsWith('/') && !path.startsWith('//')) return path
  return '/'
}

export function LoginPage() {
  const { signIn, user, profile, loading, configured, error: authError } = useAuth()
  const navigate = useNavigate()
  const destination = useAuthDestination()
  const [searchParams] = useSearchParams()
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const adminAccess = resolveAdminAccess({ configured, error: authError, user, profile })

  if (loading) return <AuthLoading />
  if (user && profile) return <Navigate to={adminAccess.allowed ? '/admin' : destination} replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const cleanEmail = email.trim().toLowerCase()
    setSubmitting(true)
    try {
      await signIn(cleanEmail, password)
      navigate(destination, { replace: true })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'We could not sign you in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell eyebrow="MEMBER ACCESS" title="Welcome back." intro="Sign in to your INNOVANTA account.">
      <SupabaseSetupNotice />
      {searchParams.get('verified') === '1' && (
        <FormMessage><CheckCircle2 size={17} /> Your email is verified. You can now sign in.</FormMessage>
      )}
      {searchParams.get('password_reset') === '1' && (
        <FormMessage><CheckCircle2 size={17} /> Your password has been updated. Sign in with the new password.</FormMessage>
      )}
      {error && <FormMessage error>{error}</FormMessage>}
      <div className="auth-method-tabs" role="tablist" aria-label="Login method" style={{ marginBottom: 16 }}>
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
      {loginMethod === 'otp' ? (
        <PhoneOtpLogin
          headingVariant="page"
          mode="login"
          onVerified={() => {
            navigate(destination, { replace: true })
          }}
        />
      ) : (
        <form className="auth-form" onSubmit={submit}>
          <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          <button className="solid-button" type="submit" disabled={!configured || submitting}>
            {submitting ? 'Signing in…' : 'Sign in'} <ArrowRight size={15} />
          </button>
        </form>
      )}
      <div className="auth-links"><Link to="/forgot-password">Forgot password?</Link><span>New here? <Link to="/signup">Create an account</Link></span></div>
    </AuthShell>
  )
}

export function SignupPage() {
  const { signUp, user, profile, loading, configured, error: authError } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const adminAccess = resolveAdminAccess({ configured, error: authError, user, profile })

  if (loading) return <AuthLoading />
  if (user && profile) return <Navigate to={adminAccess.allowed ? '/admin' : '/community'} replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const cleanEmail = email.trim().toLowerCase()
    if (!name.trim()) {
      setError('Please enter your full name.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      const hasSession = await signUp(name.trim(), cleanEmail, password)
      navigate(
        hasSession ? '/community' : `/verify-email?email=${encodeURIComponent(cleanEmail)}`,
        { replace: true },
      )
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'We could not create your account. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell eyebrow="JOIN THE COMMUNITY" title="Start with an idea." intro="Create your member account with email and password. You can verify your mobile number from your account page.">
      <SupabaseSetupNotice />
      {error && <FormMessage error>{error}</FormMessage>}
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        <label>Full name<input type="text" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={160} required /></label>
        <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required /></label>
        <label>Confirm password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={8} required /></label>
        <button className="solid-button" type="submit" disabled={!configured || submitting}>
          {submitting ? 'Creating account…' : 'Create account'} <ArrowRight size={15} />
        </button>
      </form>
      <div className="auth-links"><span>Already a member? <Link to="/login">Sign in</Link></span></div>
    </AuthShell>
  )
}

export function ForgotPasswordPage() {
  const { sendPasswordReset, configured } = useAuth()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await sendPasswordReset(email)
      setSent(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'We could not send the reset email. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell eyebrow="ACCOUNT RECOVERY" title="Reset your password." intro="We’ll send a secure password reset link to your email address.">
      <SupabaseSetupNotice />
      {error && <FormMessage error>{error}</FormMessage>}
      {sent ? (
        <FormMessage><CheckCircle2 size={17} /> If an account exists for that address, a reset link is on its way.</FormMessage>
      ) : (
        <form className="auth-form" onSubmit={submit}>
          <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <button className="solid-button" type="submit" disabled={!configured || submitting}>
            {submitting ? 'Sending…' : 'Send reset link'} <ArrowRight size={15} />
          </button>
        </form>
      )}
      <div className="auth-links"><Link to="/login">Return to sign in</Link></div>
    </AuthShell>
  )
}

export function ResetPasswordPage() {
  const { updatePassword, user, loading, configured } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (loading) return <AuthLoading />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!user) {
      setError('This reset link is invalid or expired. Request a new password reset email.')
      return
    }
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      await updatePassword(password)
      navigate('/login?password_reset=1', { replace: true })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'We could not update your password. Request a new reset link.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell eyebrow="ACCOUNT RECOVERY" title="Choose a new password." intro="Use at least 8 characters for your new password.">
      <SupabaseSetupNotice />
      {error && <FormMessage error>{error}</FormMessage>}
      <form className="auth-form" onSubmit={submit}>
        <label>New password<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required /></label>
        <label>Confirm new password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={8} required /></label>
        <button className="solid-button" type="submit" disabled={!configured || submitting}>
          {submitting ? 'Updating…' : 'Update password'} <ArrowRight size={15} />
        </button>
      </form>
    </AuthShell>
  )
}

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const email = searchParams.get('email')
  return (
    <AuthShell eyebrow="EMAIL VERIFICATION" title="Check your inbox." intro="Confirm your email address using the verification link we sent you.">
      <div className="auth-notice auth-success" role="status">
        <CheckCircle2 size={17} />
        <span>{email ? `A verification email was requested for ${email}.` : 'A verification email was requested for your account.'} Once verified, return to sign in.</span>
      </div>
      <div className="auth-links"><Link to="/login">Continue to sign in</Link></div>
    </AuthShell>
  )
}

export function AuthLoading() {
  return <main className="auth-page"><div className="auth-loading" role="status" aria-live="polite">Checking your session…</div></main>
}
