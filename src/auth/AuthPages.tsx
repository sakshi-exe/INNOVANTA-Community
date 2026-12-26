import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Smartphone } from 'lucide-react'
import { PhoneOtpLogin } from '../components/PhoneOtpLogin'
import { useAuth } from './AuthProvider'
import { resolveAdminAccess } from './identity'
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

function AuthAccessView({ intent }: { intent: 'login' | 'signup' }) {
  const { signInWithGoogle, user, profile, loading, configured, error: authError } = useAuth()
  const destination = useAuthDestination()
  const navigate = useNavigate()
  const [method, setMethod] = useState<'google' | 'phone'>('google')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const adminAccess = resolveAdminAccess({ configured, error: authError, user, profile })

  if (loading) return <AuthLoading />
  if (user && profile) return <Navigate to={adminAccess.allowed ? '/admin' : destination} replace />

  async function handleGoogle() {
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      await signInWithGoogle()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Google sign-in failed. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      eyebrow="MEMBER ACCESS"
      title={intent === 'signup' ? 'Create your account.' : 'Sign in to INNOVANTA.'}
      intro="Continue with your Google account or verify your mobile number via 6-digit SMS OTP."
    >
      <SupabaseSetupNotice />
      {error && <FormMessage error>{error}</FormMessage>}
      {method === 'phone' ? (
        <PhoneOtpLogin
          headingVariant="modal"
          mode={intent}
          backLabel="Back to Google sign-in"
          onBack={() => {
            setError('')
            setMethod('google')
          }}
          onVerified={() => {
            navigate(destination, { replace: true })
          }}
        />
      ) : (
        <div className="auth-form">
          <button
            type="button"
            className="google-login-btn"
            onClick={() => void handleGoogle()}
            disabled={!configured || submitting}
          >
            <GoogleMark />
            <span>{submitting ? 'Connecting to Google…' : 'Continue with Google'}</span>
          </button>
          <button
            type="button"
            className="outline-button"
            onClick={() => {
              setError('')
              setMethod('phone')
            }}
            disabled={!configured || submitting}
          >
            <Smartphone size={15} strokeWidth={1.6} />
            <span>{intent === 'signup' ? 'Sign up with Mobile OTP' : 'Sign in with Mobile OTP'}</span>
          </button>
        </div>
      )}
    </AuthShell>
  )
}

export function LoginPage() {
  return <AuthAccessView intent="login" />
}

export function SignupPage() {
  return <AuthAccessView intent="signup" />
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
