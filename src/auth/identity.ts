export type UserRole = 'member' | 'builder' | 'admin'

export interface AuthUser {
  name: string
  email: string
  phone?: string
  phoneVerified?: boolean
  role: UserRole
  provider?: 'google' | 'email' | 'phone'
}

/** Legacy keys written by the pre-Supabase client-side auth flow. */
export const LEGACY_SESSION_KEY = 'innovanta-session-v1'
export const LEGACY_ADMIN_KEY = 'innovanta-admin-unlocked'
export const LEGACY_ACCOUNTS_KEY = 'innovanta-accounts-v1'
export const LEGACY_ADMIN_EMAILS_KEY = 'innovanta-admin-emails-v1'
export const LEGACY_ADMIN_ACCESS_KEY = 'innovanta-admin-access-v1'
export const LEGACY_PHONE_OTP_KEY = 'innovanta-pending-phone-otp-v1'

export const LEGACY_LOCAL_STORAGE_KEYS = [
  LEGACY_SESSION_KEY,
  LEGACY_ACCOUNTS_KEY,
  LEGACY_ADMIN_EMAILS_KEY,
  LEGACY_ADMIN_ACCESS_KEY,
] as const

export const LEGACY_SESSION_STORAGE_KEYS = [
  LEGACY_ADMIN_KEY,
  LEGACY_PHONE_OTP_KEY,
] as const

export interface AuthUserLike {
  email?: string | null
  phone?: string | null
  email_confirmed_at?: string | null
  phone_confirmed_at?: string | null
  app_metadata?: { provider?: string }
}

export interface ProfileLike {
  role?: string | null
  full_name?: string | null
}

export type AdminDenialReason =
  | 'unconfigured'
  | 'profile-error'
  | 'unauthenticated'
  | 'unverified'
  | 'forbidden'

export type AdminAccess =
  | { allowed: true }
  | { allowed: false; reason: AdminDenialReason; message: string }

export function normalizeRole(raw?: string | null): UserRole {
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

/**
 * Builds the UI identity from the trusted Supabase session and profile only.
 * No localStorage/sessionStorage value is consulted, so a forged browser
 * value can never produce an identity or elevate a role.
 */
export function resolveIdentity(
  user: AuthUserLike | null,
  profile: ProfileLike | null,
): AuthUser | null {
  if (!user) return null
  const provider = user.app_metadata?.provider
  return {
    name: profile?.full_name || user.email?.split('@')[0] || user.phone || 'Member',
    email: user.email ?? '',
    phone: user.phone ?? undefined,
    phoneVerified: Boolean(user.phone && user.phone_confirmed_at),
    role: normalizeRole(profile?.role),
    provider: provider === 'google' ? 'google' : provider === 'phone' ? 'phone' : 'email',
  }
}

/**
 * Admin authorization is derived from the Supabase session and the profile row
 * returned under RLS. Anything else (missing profile, fetch error, unconfirmed
 * email, non-admin role, unconfigured backend) fails closed.
 */
export function resolveAdminAccess(input: {
  configured: boolean
  error: string | null
  user: AuthUserLike | null
  profile: ProfileLike | null
}): AdminAccess {
  if (!input.configured) {
    return {
      allowed: false,
      reason: 'unconfigured',
      message: 'Admin access requires a configured and reachable Supabase backend.',
    }
  }
  if (input.error) {
    return {
      allowed: false,
      reason: 'profile-error',
      message: `We could not verify your account: ${input.error}`,
    }
  }
  if (!input.user) {
    return {
      allowed: false,
      reason: 'unauthenticated',
      message: 'Sign in with an administrator account to access this workspace.',
    }
  }
  if (!input.profile) {
    return {
      allowed: false,
      reason: 'profile-error',
      message: 'Your account profile could not be verified. Contact an administrator for help.',
    }
  }
  if (!input.user.email_confirmed_at) {
    return {
      allowed: false,
      reason: 'unverified',
      message: 'Confirm your email address before accessing the admin dashboard.',
    }
  }
  if (input.profile.role !== 'admin') {
    return {
      allowed: false,
      reason: 'forbidden',
      message: 'Your account does not have permission to access the admin dashboard.',
    }
  }
  return { allowed: true }
}

function removeStoredKeys(storage: Storage, keys: readonly string[]): void {
  for (const key of keys) {
    try {
      storage.removeItem(key)
    } catch {
      // storage may be unavailable (private mode, disabled cookies)
    }
  }
}

/**
 * Removes every legacy client-side auth artifact, including stored account
 * records that held plaintext passwords. Safe to call on every app boot.
 */
export function purgeLegacyAuthStorage(): void {
  if (typeof window === 'undefined') return
  try {
    removeStoredKeys(window.localStorage, LEGACY_LOCAL_STORAGE_KEYS)
  } catch {
    // storage may be unavailable (private mode, disabled cookies)
  }
  try {
    removeStoredKeys(window.sessionStorage, LEGACY_SESSION_STORAGE_KEYS)
  } catch {
    // storage may be unavailable (private mode, disabled cookies)
  }
}

/**
 * Clears in-memory identity before attempting the fallible local persistence
 * cleanup. A failure in the persisted-session removal must never leave React
 * state (and therefore admin UI) authenticated, so it is swallowed after the
 * in-memory state has already been dropped.
 */
export async function clearLocalAuthSession(
  clearInMemory: () => void,
  clearPersisted: () => Promise<void>,
): Promise<void> {
  clearInMemory()
  try {
    await clearPersisted()
  } catch {
    // In-memory state is already cleared; nothing else can be done locally.
  }
}

export interface LogoutOutcome {
  /** True only when Supabase confirmed the session was revoked server-side. */
  serverSignedOut: boolean
  /** The revocation failure, or null when the server confirmed sign-out. */
  error: Error | null
}

/**
 * Ends the Supabase session and always clears local auth state, even when the
 * server-side revocation fails. A failed network call must never leave an
 * authenticated UI, cached profile or admin access behind in this browser.
 * The outcome reports whether the server actually confirmed the sign-out, so
 * callers can avoid claiming a successful remote logout.
 */
export async function endAuthenticatedSession(
  signOut: () => Promise<void>,
  clearLocalSession: () => void | Promise<void>,
): Promise<LogoutOutcome> {
  let serverSignedOut = true
  let error: Error | null = null

  try {
    await signOut()
  } catch (caught) {
    serverSignedOut = false
    error = caught instanceof Error ? caught : new Error('The server could not confirm sign-out.')
  }

  try {
    await clearLocalSession()
  } finally {
    purgeLegacyAuthStorage()
  }

  return { serverSignedOut, error }
}
