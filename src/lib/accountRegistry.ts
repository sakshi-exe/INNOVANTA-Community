import type { AuthUser, UserRole } from '../components/AuthModal'
import { ensureDefaultAdminAccounts, loadAuthorizedAdminEmails } from './clubStore'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'

export const ACCOUNTS_STORAGE_KEY = 'innovanta-accounts-v1'
export const SESSION_STORAGE_KEY = 'innovanta-session-v1'
export const SESSION_UPDATED_EVENT = 'innovanta-session-updated'
const LOCAL_OTP_KEY = 'innovanta-pending-phone-otp-v1'
const OTP_TTL_MS = 5 * 60 * 1000
const MAX_OTP_ATTEMPTS = 5

export interface StoredAccount {
  name: string
  email: string
  phone?: string
  phoneVerified?: boolean
  role: UserRole
  provider?: 'google' | 'email' | 'phone'
  password: string
  createdAt?: string
}

interface PendingLocalOtp {
  phone: string
  code: string
  expiresAt: number
  attempts: number
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

export function normalizeE164(countryCode: string, rawPhone: string): string {
  const trimmed = rawPhone.trim()
  if (trimmed.startsWith('+')) {
    return `+${trimmed.slice(1).replace(/\D/g, '')}`
  }
  const digits = trimmed.replace(/\D/g, '').replace(/^0+/, '')
  return `${countryCode}${digits}`
}

export function loadStoredAccounts(): StoredAccount[] {
  ensureDefaultAdminAccounts(ACCOUNTS_STORAGE_KEY)
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as StoredAccount[]) : []
  } catch {
    return []
  }
}

export function saveStoredAccounts(accounts: StoredAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts))
  } catch {
    // ignore storage quota errors
  }
}

export function isPhoneNumberTaken(phone: string, excludeEmail?: string): boolean {
  const target = phone.trim()
  if (!target) return false
  const exclude = excludeEmail ? normalizeEmail(excludeEmail) : ''
  return loadStoredAccounts().some(
    (acc) =>
      acc.phone?.trim() === target &&
      (!exclude || normalizeEmail(acc.email) !== exclude),
  )
}

export function findAccountByPhone(phone: string): StoredAccount | undefined {
  const target = phone.trim()
  if (!target) return undefined
  return loadStoredAccounts().find((acc) => acc.phone?.trim() === target)
}

export function findAccountByEmail(email: string): StoredAccount | undefined {
  const target = normalizeEmail(email)
  if (!target) return undefined
  return loadStoredAccounts().find((acc) => normalizeEmail(acc.email) === target)
}

export function registerVerifiedAccount(account: StoredAccount): {
  ok: boolean
  error?: string
  account?: StoredAccount
} {
  const cleanEmail = normalizeEmail(account.email)
  const cleanPhone = account.phone?.trim() ?? ''
  if (!cleanPhone) {
    return { ok: false, error: 'A verified mobile number is required to create an account.' }
  }
  const accounts = loadStoredAccounts()
  if (accounts.some((a) => normalizeEmail(a.email) === cleanEmail)) {
    return { ok: false, error: 'An account with this email already exists. Try logging in.' }
  }
  if (accounts.some((a) => a.phone?.trim() === cleanPhone)) {
    return {
      ok: false,
      error: 'This mobile number is already registered. Each phone number can only be used once.',
    }
  }
  const created: StoredAccount = {
    ...account,
    email: cleanEmail,
    phone: cleanPhone,
    phoneVerified: true,
    createdAt: account.createdAt ?? new Date().toISOString(),
  }
  saveStoredAccounts([...accounts, created])
  return { ok: true, account: created }
}

export function updateAccountEmail(
  currentEmail: string,
  nextEmailRaw: string,
): { ok: boolean; error?: string; updatedEmail?: string } {
  const oldEmail = normalizeEmail(currentEmail)
  const nextEmail = normalizeEmail(nextEmailRaw)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' }
  }
  if (oldEmail === nextEmail) {
    return { ok: false, error: 'New email address matches your current email.' }
  }

  const accounts = loadStoredAccounts()
  if (accounts.some((a) => normalizeEmail(a.email) === nextEmail)) {
    return { ok: false, error: 'Another account already uses this email address.' }
  }

  const updated = accounts.map((acc) =>
    normalizeEmail(acc.email) === oldEmail ? { ...acc, email: nextEmail } : acc,
  )
  saveStoredAccounts(updated)
  return { ok: true, updatedEmail: nextEmail }
}

export function updateAccountVerifiedPhone(
  currentEmail: string,
  verifiedPhoneRaw: string,
): { ok: boolean; error?: string; updatedPhone?: string } {
  const email = normalizeEmail(currentEmail)
  const verifiedPhone = verifiedPhoneRaw.trim()
  if (!/^\+[1-9]\d{7,14}$/.test(verifiedPhone)) {
    return { ok: false, error: 'Please enter a valid mobile number with country code.' }
  }
  if (isPhoneNumberTaken(verifiedPhone, email)) {
    return {
      ok: false,
      error: 'This mobile number is already used by another account. Phone numbers cannot repeat.',
    }
  }

  const accounts = loadStoredAccounts()
  const idx = accounts.findIndex((a) => normalizeEmail(a.email) === email)
  if (idx >= 0) {
    accounts[idx] = {
      ...accounts[idx],
      phone: verifiedPhone,
      phoneVerified: true,
    }
    saveStoredAccounts(accounts)
  }
  return { ok: true, updatedPhone: verifiedPhone }
}

export function saveLocalSessionUser(user: AuthUser): void {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user))
    if (user.role === 'admin') {
      sessionStorage.setItem('innovanta-admin-unlocked', 'true')
    } else {
      sessionStorage.removeItem('innovanta-admin-unlocked')
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT))
    }
  } catch {
    // ignore storage errors
  }
}

export function authenticateLocalAccount(
  emailRaw: string,
  password: string,
): { ok: true; user: AuthUser } | { ok: false; error: string } {
  const cleanEmail = normalizeEmail(emailRaw)
  const accounts = loadStoredAccounts()
  const found = accounts.find((a) => normalizeEmail(a.email) === cleanEmail)
  if (!found) {
    return { ok: false, error: 'No account found for this email. Please sign up first.' }
  }
  if (found.password !== password) {
    return { ok: false, error: 'Incorrect password for this account.' }
  }
  const isAuthorizedAdmin = loadAuthorizedAdminEmails().includes(cleanEmail)
  const resolvedRole: UserRole =
    found.role === 'admin' || isAuthorizedAdmin
      ? 'admin'
      : found.role === 'builder'
        ? 'builder'
        : 'member'
  return {
    ok: true,
    user: {
      name: found.name,
      email: found.email,
      phone: found.phone,
      phoneVerified: found.phoneVerified,
      role: resolvedRole,
      provider: found.provider ?? 'email',
    },
  }
}

export async function dispatchPhoneVerificationOtp(
  phone: string,
  options?: { allowUnregistered?: boolean; mode?: 'login' | 'signup' | 'phone_change' },
): Promise<{ devCode?: string }> {
  const cleanPhone = phone.trim()
  const mode = options?.mode ?? 'login'

  if ((mode === 'signup' || mode === 'phone_change') && isPhoneNumberTaken(cleanPhone)) {
    throw new Error('This mobile number is already registered. Each phone number can only be used once.')
  }

  if (mode === 'login' && !options?.allowUnregistered && !isSupabaseConfigured()) {
    const existing = findAccountByPhone(cleanPhone)
    if (!existing) {
      throw new Error('No registered account found for this mobile number. Please sign up first.')
    }
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient()
    if (mode === 'phone_change') {
      const { error } = await supabase.auth.updateUser({ phone: cleanPhone })
      if (error) throw error
      return {}
    }
    const { error } = await supabase.auth.signInWithOtp({
      phone: cleanPhone,
      options: {
        shouldCreateUser: mode === 'signup',
      },
    })
    if (error) throw error
    return {}
  }

  // Local / preview fallback: generate a 6-digit verification code in sessionStorage
  const array = new Uint32Array(1)
  crypto.getRandomValues(array)
  const code = String(100000 + (array[0] % 900000))
  const payload: PendingLocalOtp = {
    phone: cleanPhone,
    code,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  }
  try {
    sessionStorage.setItem(LOCAL_OTP_KEY, JSON.stringify(payload))
  } catch {
    // ignore storage errors
  }
  return { devCode: code }
}

export async function verifyPhoneVerificationOtp(
  phone: string,
  token: string,
  mode: 'login' | 'signup' | 'phone_change' = 'login',
): Promise<void> {
  const cleanPhone = phone.trim()
  const cleanToken = token.trim()

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient()
    const { error } = await supabase.auth.verifyOtp({
      phone: cleanPhone,
      token: cleanToken,
      type: mode === 'phone_change' ? 'phone_change' : 'sms',
    })
    if (error) throw error
    return
  }

  let pending: PendingLocalOtp | null = null
  try {
    const raw = sessionStorage.getItem(LOCAL_OTP_KEY)
    if (raw) pending = JSON.parse(raw) as PendingLocalOtp
  } catch {
    pending = null
  }

  if (!pending || pending.phone !== cleanPhone) {
    throw new Error('No active verification code for this number. Please request a new OTP.')
  }
  if (Date.now() > pending.expiresAt) {
    sessionStorage.removeItem(LOCAL_OTP_KEY)
    throw new Error('This verification code has expired. Please request a new code.')
  }
  if (pending.attempts >= MAX_OTP_ATTEMPTS) {
    sessionStorage.removeItem(LOCAL_OTP_KEY)
    throw new Error('Too many incorrect attempts. Please request a new OTP.')
  }
  if (pending.code !== cleanToken) {
    pending.attempts += 1
    try {
      sessionStorage.setItem(LOCAL_OTP_KEY, JSON.stringify(pending))
    } catch {
      // ignore
    }
    throw new Error('The verification code is incorrect. Please check the 6 digits and try again.')
  }

  try {
    sessionStorage.removeItem(LOCAL_OTP_KEY)
  } catch {
    // ignore
  }
}
