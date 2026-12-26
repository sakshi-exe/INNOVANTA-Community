import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Smartphone, X } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { PhoneOtpLogin } from './PhoneOtpLogin'
import './SubpagesAndModals.css'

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

export function AuthModal({ mode, onClose, onSwitchMode: _onSwitchMode, onSuccess }: AuthModalProps) {
  const { signInWithGoogle, configured } = useAuth()
  const [method, setMethod] = useState<'google' | 'phone'>('google')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    setMethod('google')
    setError('')
    setDone(false)
    setSubmitting(false)
  }, [mode])

  if (!mode) return null

  const handleGoogle = async () => {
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
          aria-label="Sign in to INNOVANTA"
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
              <h3>Signed in</h3>
              <p>Welcome to INNOVANTA. Your session is active in this browser.</p>
              <button type="button" className="solid-button" onClick={onClose}>
                Continue
              </button>
            </div>
          ) : method === 'phone' ? (
            <div className="modal-form">
              <PhoneOtpLogin
                headingVariant="modal"
                mode={mode === 'signup' ? 'signup' : 'login'}
                backLabel="Back to Google sign-in"
                onBack={() => setMethod('google')}
                onVerified={() => {
                  setDone(true)
                  onSuccess()
                }}
              />
            </div>
          ) : (
            <div className="modal-form">
              <span className="eyebrow">MEMBER ACCESS</span>
              <h3>{mode === 'signup' ? 'Join INNOVANTA' : 'Sign in to INNOVANTA'}</h3>
              <p className="studio-muted" style={{ margin: '0 0 8px' }}>
                Continue with Google or verify your mobile number via 6-digit SMS OTP.
              </p>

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
                <span>{mode === 'signup' ? 'Sign up with Mobile OTP' : 'Sign in with Mobile OTP'}</span>
              </button>

              {!configured && (
                <p className="auth-error" role="alert">
                  Authentication is unavailable until Supabase is configured.
                </p>
              )}
              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
