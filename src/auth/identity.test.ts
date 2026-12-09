import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LEGACY_ADMIN_KEY,
  LEGACY_SESSION_KEY,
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
})
