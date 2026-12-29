import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import type { Tables } from '../lib/database.types'
import { getSupabaseClientAsync, isSupabaseConfigured } from '../lib/supabaseConfig'
import { clearTicketRecoveryRefs } from '../lib/ticketRecoveryStorage'
import { clearLocalAuthSession, purgeLegacyAuthStorage } from './identity'

interface AuthContextValue {
  user: User | null
  session: Session | null
  profile: Tables<'profiles'> | null
  loading: boolean
  configured: boolean
  error: string | null
  signUp: (name: string, email: string, password: string) => Promise<boolean>
  signIn: (email: string, password: string) => Promise<void>
  sendPhoneOtp: (phoneE164: string) => Promise<void>
  verifyPhoneOtp: (phoneE164: string, token: string) => Promise<void>
  requestPhoneLinkOtp: (phoneE164: string) => Promise<void>
  verifyPhoneLinkOtp: (phoneE164: string, token: string) => Promise<void>
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
  /** Clears this browser's session and in-memory identity without a server call. */
  clearLocalAuthState: () => Promise<void>
  sendPasswordReset: (email: string) => Promise<void>
  updatePassword: (password: string) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'An unexpected authentication error occurred.'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isSupabaseConfigured()
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Tables<'profiles'> | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [configurationError, setConfigurationError] = useState<string | null>(null)

  // Delete legacy localStorage accounts, passwords and admin flags on boot.
  // Supabase Auth is the only identity source from here on.
  useEffect(() => {
    purgeLegacyAuthStorage()
  }, [])

  useEffect(() => {
    if (!configured) {
      setAuthLoading(false)
      return
    }

    let active = true
    let unsubscribe: (() => void) | null = null

    void getSupabaseClientAsync()
      .then((supabase) => {
        if (!active) return
        setConfigurationError(null)
        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, nextSession) => {
          if (!active) return
          setSession(nextSession)
          setError(null)
          setProfile(null)
        })
        unsubscribe = () => subscription.unsubscribe()

        return supabase.auth.getSession().then(({ data, error: sessionError }) => {
          if (!active) return
          if (sessionError) {
            setError(sessionError.message)
          } else {
            setSession(data.session)
          }
          setAuthLoading(false)
        })
      })
      .catch((caught: unknown) => {
        if (!active) return
        setConfigurationError(errorMessage(caught))
        setAuthLoading(false)
      })

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [configured])

  useEffect(() => {
    if (authLoading) return
    if (!configured || !session) {
      setProfile(null)
      setProfileLoading(false)
      return
    }

    let active = true
    setProfileLoading(true)
    setError(null)
    void (async () => {
      try {
        const supabase = await getSupabaseClientAsync()
        const { data, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle()
        if (!active) return
        if (profileError) {
          setError(profileError.message)
        } else if (!data) {
          setError('Your account profile was not found. Contact an administrator for help.')
        } else {
          setProfile(data)
        }
      } catch (caught) {
        if (active) setError(errorMessage(caught))
      } finally {
        if (active) setProfileLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [authLoading, configured, session])

  // Local-only sign-out used when Supabase cannot revoke the session. It clears
  // in-memory identity first, then removes the persisted token so a reload
  // cannot restore the failed session.
  const clearLocalAuthState = useCallback(
    () => {
      clearTicketRecoveryRefs()
      return clearLocalAuthSession(
        () => {
          setSession(null)
          setProfile(null)
          setError(null)
        },
        async () => {
          if (!configured) return
          const supabase = await getSupabaseClientAsync()
          await supabase.auth.signOut({ scope: 'local' })
        },
      )
    },
    [configured],
  )

  const value = useMemo<AuthContextValue>(() => ({
    user: session?.user ?? null,
    session,
    profile,
    loading: authLoading || profileLoading || Boolean(session && !profile && !error && !configurationError),
    configured: configured && !configurationError,
    error: configurationError ?? error,
    signUp: async (name, email, password) => {
      const supabase = await getSupabaseClientAsync()
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name.trim() },
          emailRedirectTo: `${window.location.origin}/login?verified=1`,
        },
      })
      if (signUpError) throw signUpError
      return Boolean(data.session)
    },
    signIn: async (email, password) => {
      const supabase = await getSupabaseClientAsync()
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (signInError) throw signInError
    },
    sendPhoneOtp: async (phoneE164) => {
      const supabase = await getSupabaseClientAsync()
      const { error: otpError } = await supabase.auth.signInWithOtp({
        phone: phoneE164.trim(),
        options: {
          shouldCreateUser: false,
        },
      })
      if (otpError) throw otpError
    },
    verifyPhoneOtp: async (phoneE164, token) => {
      const supabase = await getSupabaseClientAsync()
      const { error: verifyError } = await supabase.auth.verifyOtp({
        phone: phoneE164.trim(),
        token: token.trim(),
        type: 'sms',
      })
      if (verifyError) throw verifyError
    },
    signInWithGoogle: async () => {
      const supabase = await getSupabaseClientAsync()
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/login` },
      })
      if (oauthError) throw oauthError
    },
    requestPhoneLinkOtp: async (phoneE164) => {
      const supabase = await getSupabaseClientAsync()
      const { error: linkError } = await supabase.auth.updateUser({
        phone: phoneE164.trim(),
      })
      if (linkError) throw linkError
    },
    verifyPhoneLinkOtp: async (phoneE164, token) => {
      const supabase = await getSupabaseClientAsync()
      const { error: verifyError } = await supabase.auth.verifyOtp({
        phone: phoneE164.trim(),
        token: token.trim(),
        type: 'phone_change',
      })
      if (verifyError) throw verifyError
    },
    signOut: async () => {
      clearTicketRecoveryRefs()
      const supabase = await getSupabaseClientAsync()
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) throw signOutError
    },
    clearLocalAuthState,
    sendPasswordReset: async (email) => {
      const supabase = await getSupabaseClientAsync()
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: `${window.location.origin}/reset-password` },
      )
      if (resetError) throw resetError
    },
    updatePassword: async (password) => {
      const supabase = await getSupabaseClientAsync()
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError
    },
  }), [authLoading, clearLocalAuthState, configurationError, configured, error, profile, profileLoading, session])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider.')
  return context
}
