import { useState, type FormEvent } from 'react'
import { CheckCircle2, Mail, ShieldCheck, Smartphone } from 'lucide-react'
import { formatRoleLabel, normalizeRole, type AuthUser } from './AuthModal'
import { maskPhoneNumber, PhoneOtpLogin } from './PhoneOtpLogin'
import {
  findAccountByEmail,
  loadStoredAccounts,
  normalizeEmail,
  updateAccountEmail,
  updateAccountVerifiedPhone,
} from '../lib/accountRegistry'
import { loadAuthorizedAdminEmails, saveAuthorizedAdminEmails } from '../lib/clubStore'
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase'
import './AccountSection.css'

interface AccountSectionProps {
  user: AuthUser
  onUpdateUser: (nextUser: AuthUser) => void
}

export function AccountSection({ user, onUpdateUser }: AccountSectionProps) {
  const stored = findAccountByEmail(user.email)
  const currentPhone = user.phone || stored?.phone || ''
  const isPhoneVerified = Boolean(user.phoneVerified || stored?.phoneVerified)

  const [newEmail, setNewEmail] = useState(user.email)
  const [emailSaving, setEmailSaving] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [emailSuccess, setEmailSuccess] = useState('')

  const [phoneError, setPhoneError] = useState('')
  const [phoneSuccess, setPhoneSuccess] = useState('')
  const [phoneKey, setPhoneKey] = useState(0)

  const handleEmailUpdate = async (e: FormEvent) => {
    e.preventDefault()
    if (emailSaving) return
    setEmailError('')
    setEmailSuccess('')

    const cleanNewEmail = normalizeEmail(newEmail)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanNewEmail)) {
      setEmailError('Please enter a valid email address.')
      return
    }
    if (cleanNewEmail === normalizeEmail(user.email)) {
      setEmailError('Enter a different email address to update.')
      return
    }

    setEmailSaving(true)
    try {
      const hasLocalRecord = loadStoredAccounts().some(
        (acc) => normalizeEmail(acc.email) === normalizeEmail(user.email),
      )

      if (hasLocalRecord) {
        const res = updateAccountEmail(user.email, cleanNewEmail)
        if (!res.ok) {
          setEmailError(res.error ?? 'Could not update email address.')
          return
        }
      }

      if (isSupabaseConfigured()) {
        const { error } = await getSupabaseClient().auth.updateUser({ email: cleanNewEmail })
        if (error) {
          setEmailError(error.message)
          return
        }
      }

      // Preserve admin authorization if an authorized admin updates their email
      const admins = loadAuthorizedAdminEmails()
      if (admins.includes(normalizeEmail(user.email))) {
        const nextAdmins = admins.map((item) =>
          item === normalizeEmail(user.email) ? cleanNewEmail : item,
        )
        saveAuthorizedAdminEmails(nextAdmins)
      }

      onUpdateUser({
        ...user,
        email: cleanNewEmail,
      })
      setNewEmail(cleanNewEmail)
      setEmailSuccess(`Email ID updated to ${cleanNewEmail}.`)
    } catch (caught) {
      setEmailError(caught instanceof Error ? caught.message : 'Unable to update email address.')
    } finally {
      setEmailSaving(false)
    }
  }

  const handleVerifiedPhoneUpdate = (verifiedPhone: string) => {
    setPhoneError('')
    setPhoneSuccess('')

    if (verifiedPhone.trim() === currentPhone.trim()) {
      setPhoneError('This mobile number is already linked to your account.')
      return
    }

    const res = updateAccountVerifiedPhone(user.email, verifiedPhone)
    if (!res.ok || !res.updatedPhone) {
      setPhoneError(res.error ?? 'Could not update mobile number.')
      return
    }

    onUpdateUser({
      ...user,
      phone: res.updatedPhone,
      phoneVerified: true,
    })
    setPhoneSuccess(`Verified mobile number updated to ${maskPhoneNumber(res.updatedPhone)}.`)
    setPhoneKey((prev) => prev + 1)
  }

  return (
    <main className="page-shell account-page" id="main-content">
      <section className="account-hero">
        <span className="eyebrow">USER ACCOUNT &amp; SECURITY</span>
        <h1>Manage your identity</h1>
        <p>
          Update your email ID freely anytime. Changing your mobile number requires SMS OTP verification
          to prevent fake accounts and bots.
        </p>
      </section>

      <section className="account-summary-card" aria-label="Account overview">
        <div className="account-summary-item">
          <span className="account-summary-label">Name</span>
          <strong>{user.name}</strong>
        </div>
        <div className="account-summary-item">
          <span className="account-summary-label">Role</span>
          <strong>{formatRoleLabel(normalizeRole(user.role))}</strong>
        </div>
        <div className="account-summary-item">
          <span className="account-summary-label">Current Email ID</span>
          <strong>{user.email}</strong>
        </div>
        <div className="account-summary-item">
          <span className="account-summary-label">Mobile Number</span>
          <div className="account-phone-status">
            <strong>{currentPhone ? maskPhoneNumber(currentPhone) : 'Not added yet'}</strong>
            <span className={`account-badge ${isPhoneVerified ? 'is-verified' : 'is-unverified'}`}>
              <ShieldCheck size={13} />
              {isPhoneVerified ? 'OTP Verified' : 'Unverified'}
            </span>
          </div>
        </div>
      </section>

      <div className="account-grid">
        <section className="account-card">
          <div className="account-card-head">
            <Mail size={18} />
            <div>
              <span className="eyebrow">FREE UPDATE</span>
              <h2>Change Email ID</h2>
            </div>
          </div>
          <p className="account-card-copy">
            You can update your email ID freely without OTP verification.
          </p>

          <form className="account-form" onSubmit={(e) => void handleEmailUpdate(e)}>
            <label>
              New email address
              <input
                required
                type="email"
                autoComplete="email"
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value)
                  if (emailError) setEmailError('')
                  if (emailSuccess) setEmailSuccess('')
                }}
                placeholder="you@domain.com"
                disabled={emailSaving}
              />
            </label>

            {emailError && (
              <p className="auth-error" role="alert">
                {emailError}
              </p>
            )}
            {emailSuccess && (
              <p className="account-success" role="status">
                <CheckCircle2 size={15} />
                <span>{emailSuccess}</span>
              </p>
            )}

            <button className="solid-button" type="submit" disabled={emailSaving}>
              {emailSaving ? 'Updating Email…' : 'Update Email ID'}
            </button>
          </form>
        </section>

        <section className="account-card">
          <div className="account-card-head">
            <Smartphone size={18} />
            <div>
              <span className="eyebrow">OTP PROTECTED · UNIQUE NUMBER</span>
              <h2>Change Mobile Number</h2>
            </div>
          </div>
          <p className="account-card-copy">
            Each mobile number can only belong to one account. Verify your new number with a 6-digit OTP to update it.
          </p>

          {phoneError && (
            <p className="auth-error" role="alert" style={{ marginBottom: 12 }}>
              {phoneError}
            </p>
          )}
          {phoneSuccess && (
            <p className="account-success" role="status" style={{ marginBottom: 12 }}>
              <CheckCircle2 size={15} />
              <span>{phoneSuccess}</span>
            </p>
          )}

          <PhoneOtpLogin
            key={phoneKey}
            headingVariant="modal"
            mode="phone_change"
            excludeEmail={user.email}
            title="Verify new phone number"
            subtitle="Enter the new mobile number you want to link to your account."
            verifyButtonLabel="Verify & Update Phone"
            onVerified={handleVerifiedPhoneUpdate}
          />
        </section>
      </div>
    </main>
  )
}
