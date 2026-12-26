import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { Award, CheckCircle2, Copy, FileText, Mail, QrCode, ShieldCheck, Smartphone, User } from 'lucide-react'
import { formatRoleLabel, normalizeRole, type AuthUser } from '../auth/identity'
import { useAuth } from '../auth/AuthProvider'
import { isAttendeeTicketActive, toAttendee, type Attendee, type AttendeeEvent } from '../data/attendees'
import { DigitalPassCard } from './DigitalPassCard'
import {
  loadAttendees,
  loadNewsletterSubscribers,
  loadSubmissions,
} from '../lib/clubStore'
import { loadEnquiries } from '../lib/formSecurity'
import { fetchEventRegistrations, fetchPublicEvents } from '../lib/publicData'
import { fetchProjectSubmissionsFromSupabase } from '../lib/siteSettings'
import { recoverAttendeePassesFromSupabase } from '../lib/ticketRecovery'
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase'
import { maskPhoneNumber, PhoneOtpLogin } from './PhoneOtpLogin'
import './AccountSection.css'

interface AccountSectionProps {
  user: AuthUser
}

const INTEREST_OPTIONS = [
  'AI & ML',
  'Web & Systems',
  'Hardware & IoT',
  'Design & Media',
  'Startups',
  'Community & Events',
  'Research',
] as const

interface SubmittedFormEntry {
  id: string
  formType: string
  title: string
  meta: string
  status: string
}

function prefsStorageKey(email: string): string {
  return `innovanta-user-prefs-v1:${email.trim().toLowerCase()}`
}

function loadSavedPrefs(email: string, fallbackName: string): { name: string; interests: string[] } {
  try {
    const raw = localStorage.getItem(prefsStorageKey(email))
    if (!raw) return { name: fallbackName, interests: [] }
    const parsed = JSON.parse(raw) as { name?: unknown; interests?: unknown }
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : fallbackName,
      interests: Array.isArray(parsed.interests)
        ? parsed.interests.filter((item): item is string => typeof item === 'string')
        : [],
    }
  } catch {
    return { name: fallbackName, interests: [] }
  }
}

export function AccountSection({ user }: AccountSectionProps) {
  const { user: supaUser } = useAuth()
  const currentPhone = user.phone ?? ''
  const isPhoneVerified = Boolean(user.phone && user.phoneVerified)

  const initialPrefs = useMemo(() => {
    const metaInterests = Array.isArray(supaUser?.user_metadata?.interests)
      ? (supaUser.user_metadata.interests as unknown[]).filter(
          (item): item is string => typeof item === 'string',
        )
      : null
    const saved = loadSavedPrefs(user.email, user.name)
    return {
      name: saved.name,
      interests: metaInterests && metaInterests.length > 0 ? metaInterests : saved.interests,
    }
  }, [supaUser?.user_metadata?.interests, user.email, user.name])

  const [displayName, setDisplayName] = useState(initialPrefs.name)
  const [interests, setInterests] = useState<string[]>(initialPrefs.interests)
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileSuccess, setProfileSuccess] = useState('')

  const [newEmail, setNewEmail] = useState(user.email)
  const [emailSaving, setEmailSaving] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [emailSuccess, setEmailSuccess] = useState('')

  const [phoneError, setPhoneError] = useState('')
  const [phoneSuccess, setPhoneSuccess] = useState('')
  const [phoneKey, setPhoneKey] = useState(0)

  const [remoteSubmissions, setRemoteSubmissions] = useState<ReturnType<typeof loadSubmissions> | null>(null)
  const [remotePasses, setRemotePasses] = useState<Attendee[] | null>(null)
  const [passesRefreshing, setPassesRefreshing] = useState(false)
  const [expandedPassId, setExpandedPassId] = useState<string | null>(null)
  const [copiedCertId, setCopiedCertId] = useState<string | null>(null)

  const refreshAccountPasses = useCallback(
    async (showSpinner = false) => {
      if (!isSupabaseConfigured() || !user.email.trim()) return
      if (showSpinner) setPassesRefreshing(true)
      const cleanEmail = user.email.trim().toLowerCase()
      try {
        const recovered = await recoverAttendeePassesFromSupabase({
          userId: supaUser?.id,
          userEmail: cleanEmail,
        })
        if (recovered.length > 0) {
          setRemotePasses(recovered)
          return
        }
        const [regs, eventsCatalog] = await Promise.all([
          fetchEventRegistrations().catch(() => null),
          fetchPublicEvents().catch(() => null),
        ])
        if (regs) {
          const eventsById = new Map<string, AttendeeEvent>()
          for (const ev of eventsCatalog?.upcoming ?? []) {
            eventsById.set(ev.id, { id: ev.id, name: ev.name, date: ev.date, venue: ev.venue })
          }
          for (const ev of eventsCatalog?.past ?? []) {
            eventsById.set(ev.id, { id: ev.id, name: ev.name, date: ev.date, venue: '' })
          }
          setRemotePasses(
            regs
              .filter((r) => r.attendee_email.trim().toLowerCase() === cleanEmail)
              .map((r) => toAttendee(r, eventsById.get(r.event_id))),
          )
        } else {
          setRemotePasses([])
        }
      } finally {
        if (showSpinner) setPassesRefreshing(false)
      }
    },
    [supaUser?.id, user.email],
  )

  useEffect(() => {
    if (!isSupabaseConfigured() || !user.email.trim()) return
    let active = true
    const cleanEmail = user.email.trim().toLowerCase()
    void Promise.all([
      fetchProjectSubmissionsFromSupabase().catch(() => null),
      refreshAccountPasses(false),
    ]).then(([subs]) => {
      if (!active) return
      if (subs) {
        setRemoteSubmissions(subs.filter((s) => s.proposerEmail.trim().toLowerCase() === cleanEmail))
      }
    })
    return () => {
      active = false
    }
  }, [refreshAccountPasses, user.email])

  const myPasses = useMemo<Attendee[]>(() => {
    if (remotePasses) return remotePasses
    const cleanEmail = user.email.trim().toLowerCase()
    if (!cleanEmail) return []
    return loadAttendees().filter((att) => att.email.trim().toLowerCase() === cleanEmail)
  }, [remotePasses, user.email])

  const hasPendingAccountPass = myPasses.some(
    (pass) => pass.paymentStatus === 'payment_pending' && !isAttendeeTicketActive(pass),
  )

  useEffect(() => {
    if (!isSupabaseConfigured() || !hasPendingAccountPass) return
    const handleFocus = () => {
      void refreshAccountPasses(false)
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshAccountPasses(false)
      }
    }
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibility)
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void refreshAccountPasses(false)
      }
    }, 5000)
    return () => {
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.clearInterval(intervalId)
    }
  }, [hasPendingAccountPass, refreshAccountPasses])

  const earnedCertificates = useMemo(
    () => myPasses.filter((pass) => pass.status === 'CHECKED_IN'),
    [myPasses],
  )

  const handleCopyCertLink = async (cert: Attendee) => {
    const url = `${window.location.origin}/verify?uid=${encodeURIComponent(cert.ticketCode)}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedCertId(cert.id)
      window.setTimeout(() => setCopiedCertId(null), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  const submittedForms = useMemo<SubmittedFormEntry[]>(() => {
    const cleanEmail = user.email.trim().toLowerCase()
    if (!cleanEmail) return []

    const entries: SubmittedFormEntry[] = []

    const subsSource = remoteSubmissions ?? loadSubmissions()
    for (const sub of subsSource) {
      if (sub.proposerEmail.trim().toLowerCase() === cleanEmail) {
        entries.push({
          id: `sub-${sub.id}`,
          formType: 'Project Proposal',
          title: sub.title,
          meta: `${sub.kind} · ${new Date(sub.submittedAt).toLocaleDateString()}`,
          status: sub.reviewStatus,
        })
      }
    }

    for (const reg of myPasses) {
      const regActive = isAttendeeTicketActive(reg)
      const regStatusLabel =
        reg.status === 'CHECKED_IN'
          ? 'Checked in'
          : reg.status === 'CANCELLED'
            ? 'Cancelled'
            : reg.paymentStatus === 'failed'
              ? 'Payment rejected'
              : reg.paymentStatus === 'refunded'
                ? 'Refunded'
                : reg.paymentStatus === 'payment_pending' || !regActive
                  ? 'Pending verification'
                  : 'Ticket active'
      entries.push({
        id: `att-${reg.id}`,
        formType: 'Event Registration',
        title: reg.eventName,
        meta: `Pass ${reg.ticketCode} · ${new Date(reg.registeredAt).toLocaleDateString()}`,
        status: regStatusLabel,
      })
    }

    for (const enq of loadEnquiries()) {
      if (enq.email.trim().toLowerCase() === cleanEmail) {
        entries.push({
          id: `enq-${enq.id}`,
          formType: enq.kind === 'collaboration' ? 'Collaboration Form' : 'Contact Form',
          title: enq.category || enq.organization || 'General enquiry',
          meta: new Date(enq.submittedAt).toLocaleDateString(),
          status: 'Submitted',
        })
      }
    }

    for (const news of loadNewsletterSubscribers()) {
      if (news.email.trim().toLowerCase() === cleanEmail) {
        entries.push({
          id: `news-${news.email}`,
          formType: 'Community Updates',
          title: news.interest || 'All Teams',
          meta: new Date(news.subscribedAt).toLocaleDateString(),
          status: 'Subscribed',
        })
      }
    }

    return entries
  }, [myPasses, remoteSubmissions, user.email])

  const toggleInterest = (topic: string) => {
    setProfileError('')
    setProfileSuccess('')
    setInterests((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic],
    )
  }

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault()
    if (profileSaving) return
    setProfileError('')
    setProfileSuccess('')

    const cleanName = displayName.trim()
    if (cleanName.length < 2) {
      setProfileError('Please enter your name (at least 2 characters).')
      return
    }

    setProfileSaving(true)
    try {
      try {
        localStorage.setItem(
          prefsStorageKey(user.email),
          JSON.stringify({ name: cleanName, interests }),
        )
      } catch {
        // ignore storage errors
      }

      if (isSupabaseConfigured() && supaUser) {
        const supabase = getSupabaseClient()
        const { error: authErr } = await supabase.auth.updateUser({
          data: { full_name: cleanName, interests },
        })
        if (authErr) {
          setProfileError(authErr.message)
          return
        }
        await supabase
          .from('profiles')
          .update({ full_name: cleanName })
          .eq('id', supaUser.id)
      }

      setProfileSuccess('Profile and interests saved.')
    } catch (caught) {
      setProfileError(caught instanceof Error ? caught.message : 'Could not save profile.')
    } finally {
      setProfileSaving(false)
    }
  }

  const handleEmailUpdate = async (e: FormEvent) => {
    e.preventDefault()
    if (emailSaving) return
    setEmailError('')
    setEmailSuccess('')

    const cleanNewEmail = newEmail.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanNewEmail)) {
      setEmailError('Please enter a valid email address.')
      return
    }
    if (cleanNewEmail === user.email.trim().toLowerCase()) {
      setEmailError('Enter a different email address to update.')
      return
    }

    setEmailSaving(true)
    try {
      if (!isSupabaseConfigured()) {
        setEmailError('Email changes require a configured Supabase backend.')
        return
      }
      const { error } = await getSupabaseClient().auth.updateUser({ email: cleanNewEmail })
      if (error) {
        setEmailError(error.message)
        return
      }
      setEmailSuccess(
        `Email update requested for ${cleanNewEmail}. Confirm it from the verification email if required.`,
      )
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

    setPhoneSuccess(`Verified mobile number updated to ${maskPhoneNumber(verifiedPhone)}.`)
    setPhoneKey((prev) => prev + 1)
  }

  return (
    <main className="page-shell account-page" id="main-content">
      <section className="account-hero">
        <span className="eyebrow">YOUR SPACE</span>
        <h1>Manage your profile</h1>
        <p>
          Update your name and interests anytime, and view the forms you have submitted across INNOVANTA.
        </p>
      </section>

      <motion.section
        className="account-summary-card"
        aria-label="Account overview"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="account-summary-item">
          <span className="account-summary-label">Name</span>
          <strong>{displayName || user.name}</strong>
        </div>
        <div className="account-summary-item">
          <span className="account-summary-label">Role</span>
          <strong>{formatRoleLabel(normalizeRole(user.role))}</strong>
        </div>
        <div className="account-summary-item">
          <span className="account-summary-label">Email</span>
          <strong>{user.email}</strong>
        </div>
        <div className="account-summary-item">
          <span className="account-summary-label">Interests</span>
          <strong>{interests.length > 0 ? interests.join(', ') : 'None selected'}</strong>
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
      </motion.section>

      <div className="account-grid">
        <motion.section
          className="account-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="account-card-head">
            <User size={18} />
            <div>
              <span className="eyebrow">PROFILE &amp; INTERESTS</span>
              <h2>Name &amp; Interests</h2>
            </div>
          </div>
          <p className="account-card-copy">
            Choose how your name appears and pick the topics you want to follow.
          </p>

          <form className="account-form" onSubmit={(e) => void handleProfileSave(e)}>
            <label>
              Full name
              <input
                required
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value)
                  if (profileError) setProfileError('')
                  if (profileSuccess) setProfileSuccess('')
                }}
                placeholder="Your full name"
                maxLength={120}
                disabled={profileSaving}
              />
            </label>

            <div>
              <span className="account-field-title">Interests</span>
              <div className="account-interests-row" role="group" aria-label="Select interests">
                {INTEREST_OPTIONS.map((topic) => {
                  const selected = interests.includes(topic)
                  return (
                    <button
                      key={topic}
                      type="button"
                      className={`account-interest-chip ${selected ? 'is-selected' : ''}`}
                      aria-pressed={selected}
                      onClick={() => toggleInterest(topic)}
                    >
                      {topic}
                    </button>
                  )
                })}
              </div>
            </div>

            {profileError && (
              <p className="auth-error" role="alert">
                {profileError}
              </p>
            )}
            {profileSuccess && (
              <p className="account-success" role="status">
                <CheckCircle2 size={15} />
                <span>{profileSuccess}</span>
              </p>
            )}

            <button className="solid-button" type="submit" disabled={profileSaving}>
              {profileSaving ? 'Saving…' : 'Save changes'}
            </button>
          </form>
        </motion.section>

        <motion.section
          className="account-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.09, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="account-card-head">
            <Award size={18} />
            <div>
              <span className="eyebrow">CREDENTIALS ({earnedCertificates.length})</span>
              <h2>My Certificates</h2>
            </div>
          </div>
          <p className="account-card-copy">
            Verified attendance certificates earned from checked-in INNOVANTA events.
          </p>

          {earnedCertificates.length === 0 ? (
            <p className="account-empty-note">
              No certificates yet. Check in at an INNOVANTA event to unlock your verifiable credential.
            </p>
          ) : (
            <div className="account-submissions-list">
              {earnedCertificates.map((cert) => (
                <div key={cert.id} className="account-submission-row">
                  <div className="account-submission-info">
                    <span className="account-submission-type">UID · {cert.ticketCode}</span>
                    <strong>{cert.eventName}</strong>
                    <small>
                      {cert.eventDate ||
                        (cert.checkedInAt ? new Date(cert.checkedInAt).toLocaleDateString() : '')}
                    </small>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Link
                      className="outline-button"
                      to={`/verify?uid=${encodeURIComponent(cert.ticketCode)}`}
                    >
                      Verify
                    </Link>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => void handleCopyCertLink(cert)}
                    >
                      <Copy size={13} /> {copiedCertId === cert.id ? 'Copied' : 'Copy link'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.section>

        <motion.section
          className="account-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="account-card-head">
            <QrCode size={18} />
            <div>
              <span className="eyebrow">PASS WALLET ({myPasses.length})</span>
              <h2>My Passes</h2>
            </div>
          </div>
          <p className="account-card-copy">
            Your upcoming QR Digital Passes and checked-in event history.
          </p>

          {myPasses.length === 0 ? (
            <p className="account-empty-note">No event passes yet. Register on the Events page to get your QR pass.</p>
          ) : (
            <div className="account-submissions-list">
              {myPasses.map((pass) => {
                const isOpen = expandedPassId === pass.id
                const activePass = isAttendeeTicketActive(pass)
                const rowStatus =
                  pass.status === 'CHECKED_IN'
                    ? 'Checked in'
                    : pass.status === 'CANCELLED'
                      ? 'Cancelled'
                      : pass.paymentStatus === 'failed'
                        ? 'Payment rejected'
                        : pass.paymentStatus === 'refunded'
                          ? 'Refunded'
                          : pass.paymentStatus === 'payment_pending' || !activePass
                            ? 'Verification pending'
                            : pass.paymentStatus === 'paid'
                              ? 'Payment verified'
                              : 'Ticket active'
                return (
                  <div key={pass.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className="account-submission-row">
                      <div className="account-submission-info">
                        <span className="account-submission-type">
                          {rowStatus} · {pass.ticketCode}
                        </span>
                        <strong>{pass.eventName}</strong>
                        <small>
                          {pass.eventDate || new Date(pass.registeredAt).toLocaleDateString()}
                          {pass.eventVenue ? ` · ${pass.eventVenue}` : ''}
                        </small>
                      </div>
                      <button
                        type="button"
                        className="outline-button"
                        onClick={() => setExpandedPassId((prev) => (prev === pass.id ? null : pass.id))}
                      >
                        <QrCode size={14} /> {isOpen ? 'Hide details' : activePass ? 'View QR Pass' : 'View Status'}
                      </button>
                    </div>
                    {isOpen && (
                      <DigitalPassCard
                        attendee={pass}
                        onRefreshStatus={isSupabaseConfigured() ? () => void refreshAccountPasses(true) : undefined}
                        refreshing={passesRefreshing}
                        onDone={() => setExpandedPassId(null)}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </motion.section>

        <motion.section
          className="account-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.09, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="account-card-head">
            <Award size={18} />
            <div>
              <span className="eyebrow">CREDENTIALS ({earnedCertificates.length})</span>
              <h2>My Certificates</h2>
            </div>
          </div>
          <p className="account-card-copy">
            Verified attendance certificates earned from checked-in INNOVANTA events.
          </p>

          {earnedCertificates.length === 0 ? (
            <p className="account-empty-note">
              No certificates yet. Check in at an INNOVANTA event to unlock your verifiable credential.
            </p>
          ) : (
            <div className="account-submissions-list">
              {earnedCertificates.map((cert) => (
                <div key={cert.id} className="account-submission-row">
                  <div className="account-submission-info">
                    <span className="account-submission-type">UID · {cert.ticketCode}</span>
                    <strong>{cert.eventName}</strong>
                    <small>
                      {cert.eventDate ||
                        (cert.checkedInAt ? new Date(cert.checkedInAt).toLocaleDateString() : '')}
                    </small>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Link
                      className="outline-button"
                      to={`/verify?uid=${encodeURIComponent(cert.ticketCode)}`}
                    >
                      Verify
                    </Link>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => void handleCopyCertLink(cert)}
                    >
                      <Copy size={13} /> {copiedCertId === cert.id ? 'Copied' : 'Copy link'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.section>

        <motion.section
          className="account-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="account-card-head">
            <FileText size={18} />
            <div>
              <span className="eyebrow">ACTIVITY ({submittedForms.length})</span>
              <h2>Submitted Forms</h2>
            </div>
          </div>
          <p className="account-card-copy">
            Forms, proposals, and event registrations submitted with {user.email}.
          </p>

          {submittedForms.length === 0 ? (
            <p className="account-empty-note">No forms submitted with this account yet.</p>
          ) : (
            <div className="account-submissions-list">
              {submittedForms.map((item) => (
                <div key={item.id} className="account-submission-row">
                  <div className="account-submission-info">
                    <span className="account-submission-type">{item.formType}</span>
                    <strong>{item.title}</strong>
                    <small>{item.meta}</small>
                  </div>
                  <span className="account-submission-status">{item.status}</span>
                </div>
              ))}
            </div>
          )}
        </motion.section>

        <motion.section
          className="account-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.09, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="account-card-head">
            <Award size={18} />
            <div>
              <span className="eyebrow">CREDENTIALS ({earnedCertificates.length})</span>
              <h2>My Certificates</h2>
            </div>
          </div>
          <p className="account-card-copy">
            Verified attendance certificates earned from checked-in INNOVANTA events.
          </p>

          {earnedCertificates.length === 0 ? (
            <p className="account-empty-note">
              No certificates yet. Check in at an INNOVANTA event to unlock your verifiable credential.
            </p>
          ) : (
            <div className="account-submissions-list">
              {earnedCertificates.map((cert) => (
                <div key={cert.id} className="account-submission-row">
                  <div className="account-submission-info">
                    <span className="account-submission-type">UID · {cert.ticketCode}</span>
                    <strong>{cert.eventName}</strong>
                    <small>
                      {cert.eventDate ||
                        (cert.checkedInAt ? new Date(cert.checkedInAt).toLocaleDateString() : '')}
                    </small>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Link
                      className="outline-button"
                      to={`/verify?uid=${encodeURIComponent(cert.ticketCode)}`}
                    >
                      Verify
                    </Link>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => void handleCopyCertLink(cert)}
                    >
                      <Copy size={13} /> {copiedCertId === cert.id ? 'Copied' : 'Copy link'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.section>

        <motion.section
          className="account-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        >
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
        </motion.section>

        <motion.section
          className="account-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.09, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="account-card-head">
            <Award size={18} />
            <div>
              <span className="eyebrow">CREDENTIALS ({earnedCertificates.length})</span>
              <h2>My Certificates</h2>
            </div>
          </div>
          <p className="account-card-copy">
            Verified attendance certificates earned from checked-in INNOVANTA events.
          </p>

          {earnedCertificates.length === 0 ? (
            <p className="account-empty-note">
              No certificates yet. Check in at an INNOVANTA event to unlock your verifiable credential.
            </p>
          ) : (
            <div className="account-submissions-list">
              {earnedCertificates.map((cert) => (
                <div key={cert.id} className="account-submission-row">
                  <div className="account-submission-info">
                    <span className="account-submission-type">UID · {cert.ticketCode}</span>
                    <strong>{cert.eventName}</strong>
                    <small>
                      {cert.eventDate ||
                        (cert.checkedInAt ? new Date(cert.checkedInAt).toLocaleDateString() : '')}
                    </small>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Link
                      className="outline-button"
                      to={`/verify?uid=${encodeURIComponent(cert.ticketCode)}`}
                    >
                      Verify
                    </Link>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => void handleCopyCertLink(cert)}
                    >
                      <Copy size={13} /> {copiedCertId === cert.id ? 'Copied' : 'Copy link'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.section>

        <motion.section
          className="account-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        >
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
            title="Verify new phone number"
            subtitle="Enter the new mobile number you want to link to your account."
            verifyButtonLabel="Verify & Update Phone"
            onVerified={handleVerifiedPhoneUpdate}
          />
        </motion.section>
      </div>
    </main>
  )
}
