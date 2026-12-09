import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LEGACY_ACCOUNTS_KEY,
  LEGACY_ADMIN_ACCESS_KEY,
  LEGACY_ADMIN_EMAILS_KEY,
  LEGACY_ADMIN_KEY,
  LEGACY_PHONE_OTP_KEY,
  LEGACY_SESSION_KEY,
  clearLocalAuthSession,
  endAuthenticatedSession,
  purgeLegacyAuthStorage,
  resolveAdminAccess,
  resolveIdentity,
} from './identity'

function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
    removeItem: (key: string) => {
      data.delete(key)
    },
    clear: () => data.clear(),
    key: (index: number) => [...data.keys()][index] ?? null,
    get length() {
      return data.size
    },
  } as Storage
}

const configured = { configured: true, error: null }
const memberUser = { email: 'member@innovanta.org', email_confirmed_at: '2026-12-01T00:00:00Z' }
const unconfirmedAdminUser = { email: 'admin@innovanta.org', email_confirmed_at: null }
const confirmedAdminUser = { email: 'admin@innovanta.org', email_confirmed_at: '2026-12-01T00:00:00Z' }
const memberProfile = { role: 'member', full_name: 'Member' }
const adminProfile = { role: 'admin', full_name: 'Admin' }

let localStorageStub: Storage
let sessionStorageStub: Storage

beforeEach(() => {
  localStorageStub = memoryStorage()
  sessionStorageStub = memoryStorage()
  vi.stubGlobal('localStorage', localStorageStub)
  vi.stubGlobal('sessionStorage', sessionStorageStub)
  vi.stubGlobal('window', globalThis)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function forgeAdminAccess() {
  localStorageStub.setItem(
    LEGACY_SESSION_KEY,
    JSON.stringify({ name: 'Forged Admin', email: 'attacker@example.org', role: 'admin' }),
  )
  sessionStorageStub.setItem(LEGACY_ADMIN_KEY, 'true')
}

describe('forged client-side admin artifacts', () => {
  it('cannot create an identity', () => {
    forgeAdminAccess()
    expect(resolveIdentity(null, null)).toBeNull()
  })

  it('cannot grant admin access to a signed-out or member session', () => {
    forgeAdminAccess()

    expect(resolveAdminAccess({ ...configured, user: null, profile: null })).toMatchObject({
      allowed: false,
      reason: 'unauthenticated',
    })
    expect(
      resolveAdminAccess({ ...configured, user: memberUser, profile: memberProfile }),
    ).toMatchObject({ allowed: false, reason: 'forbidden' })
  })

  it('cannot override the role reported by the trusted profile', () => {
    forgeAdminAccess()
    expect(resolveIdentity(memberUser, memberProfile)).toMatchObject({
      email: 'member@innovanta.org',
      role: 'member',
    })
  })

  it('is purged from browser storage', () => {
    forgeAdminAccess()
    purgeLegacyAuthStorage()
    expect(localStorageStub.getItem(LEGACY_SESSION_KEY)).toBeNull()
    expect(sessionStorageStub.getItem(LEGACY_ADMIN_KEY)).toBeNull()
  })

  it('does not throw when one storage is inaccessible and still purges the other', () => {
    sessionStorageStub.setItem(LEGACY_ADMIN_KEY, 'true')
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('SecurityError: storage access denied')
      },
      sessionStorage: sessionStorageStub,
    })

    expect(() => purgeLegacyAuthStorage()).not.toThrow()
    expect(sessionStorageStub.getItem(LEGACY_ADMIN_KEY)).toBeNull()
  })
})

describe('legacy account records and passwords', () => {
  it('are removed from storage by the purge', () => {
    localStorageStub.setItem(
      LEGACY_ACCOUNTS_KEY,
      JSON.stringify([
        { name: 'Legacy Admin', email: 'admin@innovanta.org', role: 'admin', password: 'hunter2' },
      ]),
    )
    localStorageStub.setItem(LEGACY_ADMIN_EMAILS_KEY, JSON.stringify(['admin@innovanta.org']))
    localStorageStub.setItem(LEGACY_ADMIN_ACCESS_KEY, JSON.stringify({ tier: 'super_admin' }))
    sessionStorageStub.setItem(LEGACY_PHONE_OTP_KEY, JSON.stringify({ phone: '+911234567890' }))

    purgeLegacyAuthStorage()

    expect(localStorageStub.getItem(LEGACY_ACCOUNTS_KEY)).toBeNull()
    expect(localStorageStub.getItem(LEGACY_ADMIN_EMAILS_KEY)).toBeNull()
    expect(localStorageStub.getItem(LEGACY_ADMIN_ACCESS_KEY)).toBeNull()
    expect(sessionStorageStub.getItem(LEGACY_PHONE_OTP_KEY)).toBeNull()
    expect(localStorageStub.length).toBe(0)
    expect(sessionStorageStub.length).toBe(0)
  })

  it('never appear in a resolved identity', () => {
    localStorageStub.setItem(
      LEGACY_ACCOUNTS_KEY,
      JSON.stringify([{ email: 'member@innovanta.org', role: 'admin', password: 'hunter2' }]),
    )
    const identity = resolveIdentity(memberUser, memberProfile)
    expect(identity).not.toBeNull()
    expect(identity).not.toHaveProperty('password')
    expect(JSON.stringify(identity)).not.toContain('hunter2')
  })

  it('cannot self-promote through a forged account role', () => {
    localStorageStub.setItem(
      LEGACY_ACCOUNTS_KEY,
      JSON.stringify([
        { email: 'member@innovanta.org', role: 'admin', password: 'hunter2' },
      ]),
    )
    localStorageStub.setItem(LEGACY_ADMIN_EMAILS_KEY, JSON.stringify(['member@innovanta.org']))

    expect(resolveIdentity(memberUser, memberProfile)).toMatchObject({ role: 'member' })
    expect(
      resolveAdminAccess({ ...configured, user: memberUser, profile: memberProfile }),
    ).toMatchObject({ allowed: false, reason: 'forbidden' })
  })
})

describe('logout', () => {
  it('reports a confirmed server sign-out and clears local auth state', async () => {
    forgeAdminAccess()
    localStorageStub.setItem(LEGACY_ACCOUNTS_KEY, JSON.stringify([{ password: 'hunter2' }]))
    const signOut = vi.fn(async () => undefined)
    const clearLocalSession = vi.fn()

    const outcome = await endAuthenticatedSession(signOut, clearLocalSession)

    expect(outcome).toEqual({ serverSignedOut: true, error: null })
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(clearLocalSession).toHaveBeenCalledTimes(1)
    expect(localStorageStub.getItem(LEGACY_SESSION_KEY)).toBeNull()
    expect(localStorageStub.getItem(LEGACY_ACCOUNTS_KEY)).toBeNull()
    expect(sessionStorageStub.getItem(LEGACY_ADMIN_KEY)).toBeNull()
  })

  it('clears local auth state and does not claim server sign-out when it fails', async () => {
    forgeAdminAccess()
    const signOut = vi.fn(async () => {
      throw new Error('network down')
    })
    const clearLocalSession = vi.fn()

    const outcome = await endAuthenticatedSession(signOut, clearLocalSession)

    expect(outcome.serverSignedOut).toBe(false)
    expect(outcome.error).toBeInstanceOf(Error)
    expect(outcome.error?.message).toBe('network down')
    expect(clearLocalSession).toHaveBeenCalledTimes(1)
    expect(localStorageStub.getItem(LEGACY_SESSION_KEY)).toBeNull()
    expect(sessionStorageStub.getItem(LEGACY_ADMIN_KEY)).toBeNull()
  })

  it('still purges legacy auth state when local clearing fails', async () => {
    forgeAdminAccess()
    const signOut = vi.fn(async () => undefined)
    const clearLocalSession = vi.fn(async () => {
      throw new Error('storage unavailable')
    })

    await expect(endAuthenticatedSession(signOut, clearLocalSession)).rejects.toThrow(
      'storage unavailable',
    )
    expect(localStorageStub.getItem(LEGACY_SESSION_KEY)).toBeNull()
    expect(sessionStorageStub.getItem(LEGACY_ADMIN_KEY)).toBeNull()
  })

  it('wraps a non-Error sign-out failure without reporting success', async () => {
    const signOut = vi.fn(async () => {
      throw 'offline'
    })
    const clearLocalSession = vi.fn()

    const outcome = await endAuthenticatedSession(signOut, clearLocalSession)

    expect(outcome.serverSignedOut).toBe(false)
    expect(outcome.error).toBeInstanceOf(Error)
    expect(clearLocalSession).toHaveBeenCalledTimes(1)
  })
})

describe('local auth cleanup', () => {
  it('clears in-memory identity before persisted cleanup and resolves', async () => {
    const order: string[] = []
    const clearInMemory = vi.fn(() => order.push('memory'))
    const clearPersisted = vi.fn(async () => {
      order.push('persisted')
    })

    await clearLocalAuthSession(clearInMemory, clearPersisted)

    expect(clearInMemory).toHaveBeenCalledTimes(1)
    expect(clearPersisted).toHaveBeenCalledTimes(1)
    expect(order).toEqual(['memory', 'persisted'])
  })

  it('keeps in-memory identity cleared when persisted cleanup fails', async () => {
    const clearInMemory = vi.fn()
    const clearPersisted = vi.fn(async () => {
      throw new Error('storage unavailable')
    })

    await expect(clearLocalAuthSession(clearInMemory, clearPersisted)).resolves.toBeUndefined()
    expect(clearInMemory).toHaveBeenCalledTimes(1)
    expect(clearPersisted).toHaveBeenCalledTimes(1)
  })
})

describe('admin authorization from Supabase identity', () => {
  it('allows a confirmed admin', () => {
    expect(
      resolveAdminAccess({ ...configured, user: confirmedAdminUser, profile: adminProfile }),
    ).toEqual({ allowed: true })
  })

  it('blocks an unauthenticated visitor', () => {
    expect(resolveAdminAccess({ ...configured, user: null, profile: null })).toMatchObject({
      allowed: false,
      reason: 'unauthenticated',
    })
  })

  it('blocks a member', () => {
    expect(
      resolveAdminAccess({ ...configured, user: memberUser, profile: memberProfile }),
    ).toMatchObject({ allowed: false, reason: 'forbidden' })
  })

  it('blocks an admin whose email is not confirmed', () => {
    expect(
      resolveAdminAccess({ ...configured, user: unconfirmedAdminUser, profile: adminProfile }),
    ).toMatchObject({ allowed: false, reason: 'unverified' })
  })

  it('blocks admin access when the profile is missing (failed verification)', () => {
    expect(
      resolveAdminAccess({ ...configured, user: confirmedAdminUser, profile: null }),
    ).toMatchObject({ allowed: false, reason: 'profile-error' })
  })

  it('blocks admin access when profile verification returned an error', () => {
    expect(
      resolveAdminAccess({
        configured: true,
        error: 'Row level security denied the request.',
        user: confirmedAdminUser,
        profile: adminProfile,
      }),
    ).toMatchObject({ allowed: false, reason: 'profile-error' })
  })

  it('blocks admin access when Supabase is not configured', () => {
    expect(
      resolveAdminAccess({
        configured: false,
        error: null,
        user: confirmedAdminUser,
        profile: adminProfile,
      }),
    ).toMatchObject({ allowed: false, reason: 'unconfigured' })
  })

  it('treats a missing profile as member-level identity, never admin', () => {
    expect(resolveIdentity(confirmedAdminUser, null)?.role).toBe('member')
  })

  it('reads phone verification from the Supabase user, not browser storage', () => {
    const phoneUser = {
      email: 'member@innovanta.org',
      phone: '+911234567890',
      phone_confirmed_at: '2026-12-01T00:00:00Z',
      email_confirmed_at: '2026-12-01T00:00:00Z',
    }
    expect(resolveIdentity(phoneUser, memberProfile)).toMatchObject({
      phone: '+911234567890',
      phoneVerified: true,
    })
    expect(
      resolveIdentity({ ...phoneUser, phone_confirmed_at: null }, memberProfile),
    ).toMatchObject({ phoneVerified: false })
  })
})
