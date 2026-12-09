export type UserRole = 'member' | 'builder' | 'admin'

export interface AuthUser {
  name: string
  email: string
  phone?: string
  phoneVerified?: boolean
  role: UserRole
  provider?: 'google' | 'email' | 'phone'
}

/** Legacy keys written by the pre-Supabase client-side admin bypass. */
export const LEGACY_SESSION_KEY = 'innovanta-session-v1'
export const LEGACY_ADMIN_KEY = 'innovanta-admin-unlocked'

export interface AuthUserLike {
  email?: string | null
  email_confirmed_at?: string | null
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
 * value can never produce an identity.
 */
export function resolveIdentity(
  user: AuthUserLike | null,
  profile: ProfileLike | null,
): AuthUser | null {
  if (!user) return null
  const provider = user.app_metadata?.provider
  return {
    name: profile?.full_name || user.email?.split('@')[0] || 'Member',
    email: user.email ?? '',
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

/** Removes the legacy client-side session/admin keys if a browser still holds them. */
export function purgeLegacyAuthStorage(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(LEGACY_SESSION_KEY)
  } catch {
    // storage may be unavailable (private mode, disabled cookies)
  }
  try {
    window.sessionStorage.removeItem(LEGACY_ADMIN_KEY)
  } catch {
    // storage may be unavailable (private mode, disabled cookies)
  }
}
