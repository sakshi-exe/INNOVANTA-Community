import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { AuthLoading } from './AuthPages'
import { useAuth } from './AuthProvider'

export function ProtectedRoute({
  children,
  requireAdmin = false,
  onRequestLogin,
}: {
  children: ReactNode
  requireAdmin?: boolean
  onRequestLogin?: () => void
}) {
  const { user, profile, loading, configured, error } = useAuth()
  const location = useLocation()

  if (loading) return <AuthLoading />
  if (!configured) {
    return <AccessMessage title="Backend setup required" message={error ?? 'Configure Supabase before accessing this page.'} />
  }
  if (error) {
    return <AccessMessage title="We could not verify your account" message={error} />
  }
  if (!user) {
    if (onRequestLogin) {
      return (
        <AccessMessage
          title="Sign in to continue"
          message="This section is available to signed-in INNOVANTA members."
          onRequestLogin={onRequestLogin}
        />
      )
    }
    return <Navigate to="/login" state={{ from: location }} replace />
  }
  if (!profile) {
    return <AccessMessage title="Profile unavailable" message="Your account profile could not be loaded. Contact an administrator for help." />
  }
  if (requireAdmin && !user.email_confirmed_at) {
    return <AccessMessage title="Verify your email" message="Confirm your email address before accessing the admin dashboard." />
  }
  if (requireAdmin && profile.role !== 'admin') {
    return <AccessMessage title="Admin access only" message="Your account does not have permission to access the admin dashboard." />
  }

  return children
}

function AccessMessage({
  title,
  message,
  onRequestLogin,
}: {
  title: string
  message: string
  onRequestLogin?: () => void
}) {
  return (
    <main className="auth-page">
      <section className="auth-card" role="alert">
        <span className="eyebrow">INNOVANTA / ACCESS</span>
        <h1>{title}</h1>
        <p className="auth-intro">{message}</p>
        {onRequestLogin && (
          <button type="button" className="solid-button" onClick={onRequestLogin}>
            Log in or sign up
          </button>
        )}
        <div className="auth-links"><Link to="/">Return to the public website</Link><Link to="/login">Sign in</Link></div>
      </section>
    </main>
  )
}
