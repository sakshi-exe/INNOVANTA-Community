import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Award, CheckCircle2, Copy, Download, FileText, Mail, QrCode, RefreshCw, ShieldCheck, Smartphone, User, X } from 'lucide-react'
import { formatRoleLabel, normalizeRole, type AuthUser } from '../auth/identity'
import { useAuth } from '../auth/AuthProvider'
import { isAttendeeTicketActive, toAttendee, type Attendee, type AttendeeEvent } from '../data/attendees'
import { CertificateCard } from './CertificateCard'
import { DigitalPassCard } from './DigitalPassCard'
import {
  loadAttendees,
  loadNewsletterSubscribers,
  loadSubmissions,
} from '../lib/clubStore'
import {
  buildCertificateVerificationUrl,
  ensureMyCheckedInCertificate,
  fetchMyEventCertificates,
  type ParticipantCertificate,
} from '../lib/certificates'
import { loadEnquiries } from '../lib/formSecurity'
import { fetchEventRegistrations, fetchPublicEvents } from '../lib/publicData'
import { fetchProjectSubmissionsFromSupabase } from '../lib/siteSettings'
import { recoverAttendeePassesFromSupabase } from '../lib/ticketRecovery'
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase'
import { maskPhoneNumber, PhoneOtpLogin } from './PhoneOtpLogin'
import './AccountSection.css'
import './SubpagesAndModals.css'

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

type AccountTab = 'passes' | 'profile' | 'activity'

const ACCOUNT_TABS: ReadonlyArray<{ id: AccountTab; label: string }> = [
  { id: 'passes', label: 'Passes & Certificates' },
  { id: 'profile', label: 'Profile & Security' },
  { id: 'activity', label: 'Activity' },
]

function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'IN'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

export function AccountSection({ user }: AccountSectionProps) {
  const { user: supaUser } = useAuth()
  const currentPhone = user.phone ?? ''
  const isPhoneVerified = Boolean(user.phone && user.phoneVerified)
  const [activeTab, setActiveTab] = useState<AccountTab>('passes')
  const [showEmailEditor, setShowEmailEditor] = useState(false)
  const [showPhoneEditor, setShowPhoneEditor] = useState(false)
  const tabRefs = useRef<Record<AccountTab, HTMLButtonElement | null>>({
    passes: null,
    profile: null,
    activity: null,
  })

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
  const [myCertificates, setMyCertificates] = useState<ParticipantCertificate[]>([])
  const [certificatesError, setCertificatesError] = useState('')
  const [retryingCertRegId, setRetryingCertRegId] = useState<string | null>(null)
  const [activeCertificate, setActiveCertificate] = useState<ParticipantCertificate | null>(null)
  const [downloadingCertId, setDownloadingCertId] = useState<string | null>(null)
  const [passesRefreshing, setPassesRefreshing] = useState(false)
  const [expandedPassId, setExpandedPassId] = useState<string | null>(null)
  const [copiedCertId, setCopiedCertId] = useState<string | null>(null)

  const refreshAccountPasses = useCallback(
    async (showSpinner = false) => {
      if (!isSupabaseConfigured() || (!supaUser?.id && !user.email.trim())) return
      if (showSpinner) setPassesRefreshing(true)
      const cleanEmail = user.email.trim().toLowerCase()
      try {
        const [recovered, certsResult] = await Promise.all([
          recoverAttendeePassesFromSupabase({
            userId: supaUser?.id,
            userEmail: cleanEmail,
          }),
          fetchMyEventCertificates()
            .then((rows) => ({ ok: true as const, rows }))
            .catch((caught: unknown) => ({
              ok: false as const,
              message:
                caught instanceof Error ? caught.message : 'Certificates could not be loaded.',
            })),
        ])
        if (certsResult.ok) {
          setMyCertificates(certsResult.rows)
          setCertificatesError('')
        } else {
          setCertificatesError(certsResult.message)
        }
        if (recovered.length > 0) {
          setRemotePasses(recovered)
          return
        }
        if (!cleanEmail) {
          setRemotePasses([])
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
    if (!isSupabaseConfigured() || (!supaUser?.id && !user.email.trim())) return
    let active = true
    const cleanEmail = user.email.trim().toLowerCase()
    void Promise.all([
      cleanEmail ? fetchProjectSubmissionsFromSupabase().catch(() => null) : Promise.resolve(null),
      refreshAccountPasses(false),
    ]).then(([subs]) => {
      if (!active) return
      if (subs && cleanEmail) {
        setRemoteSubmissions(subs.filter((s) => s.proposerEmail.trim().toLowerCase() === cleanEmail))
      }
    })
    return () => {
      active = false
    }
  }, [refreshAccountPasses, supaUser?.id, user.email])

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

  const certificateByRegId = useMemo(() => {
    const map = new Map<string, ParticipantCertificate>()
    for (const cert of myCertificates) {
      map.set(cert.registrationId, cert)
    }
    return map
  }, [myCertificates])

  const issuedCertificates = useMemo(
    () => myCertificates.filter((cert) => cert.status === 'issued'),
    [myCertificates],
  )

  const handleCopyCertLink = async (cert: ParticipantCertificate) => {
    const url = buildCertificateVerificationUrl(cert.verificationToken)
    try {
      await navigator.clipboard.writeText(url)
      setCopiedCertId(cert.id)
      window.setTimeout(() => setCopiedCertId(null), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  const handleDownloadCertPdf = async (cert: ParticipantCertificate) => {
    if (downloadingCertId) return
    setDownloadingCertId(cert.id)
    setCertificatesError('')
    try {
      const { downloadCertificatePdf } = await import('../lib/certificatePdf')
      await downloadCertificatePdf(cert)
    } catch (caught) {
      setCertificatesError(
        caught instanceof Error ? caught.message : 'Certificate PDF could not be generated.',
      )
    } finally {
      setDownloadingCertId(null)
    }
  }

  const handleRetryCertificate = async (registrationId: string) => {
    if (retryingCertRegId) return
    setRetryingCertRegId(registrationId)
    setCertificatesError('')
    try {
      const issued = await ensureMyCheckedInCertificate(registrationId)
      setMyCertificates((prev) => [issued, ...prev.filter((item) => item.id !== issued.id)])
      setActiveCertificate(issued)
    } catch (caught) {
      setCertificatesError(
        caught instanceof Error
          ? caught.message
          : 'Certificate could not be issued right now. Please try again.',
      )
    } finally {
      setRetryingCertRegId(null)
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

  const handleVerifiedPhoneUpdate = async (verifiedPhone: string) => {
    setPhoneError('')
    setPhoneSuccess('')

    if (verifiedPhone.trim() === currentPhone.trim()) {
      setPhoneError('This mobile number is already linked to your account.')
      return
    }

    if (isSupabaseConfigured()) {
      await getSupabaseClient()
        .auth.refreshSession()
        .catch(() => null)
    }

    setPhoneSuccess(`Verified mobile number updated to ${maskPhoneNumber(verifiedPhone)}.`)
    setShowPhoneEditor(false)
    setPhoneKey((prev) => prev + 1)
  }

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const nextIndex =
      event.key === 'ArrowRight'
        ? (index + 1) % ACCOUNT_TABS.length
        : (index - 1 + ACCOUNT_TABS.length) % ACCOUNT_TABS.length
    const nextTab = ACCOUNT_TABS[nextIndex]
    setActiveTab(nextTab.id)
    tabRefs.current[nextTab.id]?.focus()
  }

  const shownName = displayName.trim() || user.name
  const passesBadgeCount = myPasses.length + issuedCertificates.length

  return (
    <main className="page-shell account-page" id="main-content">
      <header className="account-header">
        <div className="account-avatar" aria-hidden="true">
          {getUserInitials(shownName)}
        </div>
        <div className="account-identity">
          <div className="account-name-row">
            <h1>{shownName}</h1>
            <span className="account-role-pill">{formatRoleLabel(normalizeRole(user.role))}</span>
          </div>
          <div className="account-meta-row">
            <span>{user.email || 'No email linked'}</span>
            <span aria-hidden="true">·</span>
            <span className={`account-inline-status ${isPhoneVerified ? 'is-verified' : 'is-unverified'}`}>
              <ShieldCheck size={13} />
              {currentPhone
                ? `${maskPhoneNumber(currentPhone)}${isPhoneVerified ? ' · Verified' : ' · Unverified'}`
                : 'No mobile linked'}
            </span>
          </div>
        </div>
      </header>

      <nav className="account-tabs" role="tablist" aria-label="Account sections">
        {ACCOUNT_TABS.map((tab, index) => {
          const isSelected = activeTab === tab.id
          const count =
            tab.id === 'passes'
              ? passesBadgeCount
              : tab.id === 'activity'
                ? submittedForms.length
                : 0
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el
              }}
              id={`account-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`account-panel-${tab.id}`}
              tabIndex={isSelected ? 0 : -1}
              className={`account-tab ${isSelected ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <span>{tab.label}</span>
              {count > 0 && <span className="account-tab-count">{count}</span>}
            </button>
          )
        })}
      </nav>

      {activeTab === 'passes' && (
        <div
          id="account-panel-passes"
          role="tabpanel"
          aria-labelledby="account-tab-passes"
          className="account-stack"
        >
          <section className="account-panel">
            <div className="account-panel-head">
              <div className="account-panel-title">
                <QrCode size={18} aria-hidden="true" />
                <div>
                  <h2>Event passes</h2>
                  <p>Your entry QR passes and payment verification status.</p>
                </div>
              </div>
              {isSupabaseConfigured() && myPasses.length > 0 && (
                <button
                  type="button"
                  className="outline-button account-compact-btn"
                  disabled={passesRefreshing}
                  onClick={() => void refreshAccountPasses(true)}
                >
                  <RefreshCw size={14} className={passesRefreshing ? 'account-spin' : undefined} />
                  {passesRefreshing ? 'Refreshing…' : 'Refresh'}
                </button>
              )}
            </div>

            {myPasses.length === 0 ? (
              <div className="account-empty-box">
                <p>No event passes yet. Register for an upcoming event to get your QR entry pass.</p>
                <Link className="outline-button account-compact-btn" to="/events">
                  Browse events
                </Link>
              </div>
            ) : (
              <div className="account-list">
                {myPasses.map((pass) => {
                  const isOpen = expandedPassId === pass.id
                  const activePass = isAttendeeTicketActive(pass)
                  const cert = certificateByRegId.get(pass.id)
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
                  const toneClass =
                    pass.status === 'CHECKED_IN' || activePass
                      ? 'is-ok'
                      : pass.status === 'CANCELLED' ||
                          pass.paymentStatus === 'failed' ||
                          pass.paymentStatus === 'refunded'
                        ? 'is-muted'
                        : 'is-pending'

                  return (
                    <div key={pass.id} className="account-list-item">
                      <div className="account-list-row">
                        <div className="account-row-main">
                          <div className="account-row-title-line">
                            <strong>{pass.eventName}</strong>
                            <span className={`account-status-pill ${toneClass}`}>{rowStatus}</span>
                          </div>
                          <span className="account-row-meta">
                            {pass.eventDate || new Date(pass.registeredAt).toLocaleDateString()}
                            {pass.eventVenue ? ` · ${pass.eventVenue}` : ''}
                          </span>
                          <span className="account-row-code">Pass {pass.ticketCode}</span>
                        </div>
                        <div className="account-row-actions">
                          <button
                            type="button"
                            className="outline-button account-compact-btn"
                            onClick={() =>
                              setExpandedPassId((prev) => (prev === pass.id ? null : pass.id))
                            }
                          >
                            <QrCode size={14} />
                            {isOpen ? 'Hide pass' : activePass ? 'View QR pass' : 'Check status'}
                          </button>
                          {pass.status === 'CHECKED_IN' &&
                            (cert ? (
                              cert.status === 'issued' ? (
                                <button
                                  type="button"
                                  className="solid-button account-compact-btn"
                                  onClick={() => setActiveCertificate(cert)}
                                >
                                  <Award size={14} /> Certificate
                                </button>
                              ) : (
                                <span className="account-status-pill is-muted">Revoked</span>
                              )
                            ) : (
                              isSupabaseConfigured() && (
                                <button
                                  type="button"
                                  className="outline-button account-compact-btn"
                                  disabled={retryingCertRegId === pass.id}
                                  onClick={() => void handleRetryCertificate(pass.id)}
                                >
                                  <RefreshCw size={14} />
                                  {retryingCertRegId === pass.id ? 'Issuing…' : 'Get certificate'}
                                </button>
                              )
                            ))}
                        </div>
                      </div>
                      {isOpen && (
                        <div className="account-pass-drawer">
                          <DigitalPassCard
                            attendee={pass}
                            onRefreshStatus={
                              isSupabaseConfigured() ? () => void refreshAccountPasses(true) : undefined
                            }
                            refreshing={passesRefreshing}
                            onDone={() => setExpandedPassId(null)}
                          />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          <section className="account-panel">
            <div className="account-panel-head">
              <div className="account-panel-title">
                <Award size={18} aria-hidden="true" />
                <div>
                  <h2>Certificates</h2>
                  <p>Verified participation credentials issued after event check-in.</p>
                </div>
              </div>
            </div>

            {certificatesError && (
              <p className="auth-error" role="alert" style={{ marginBottom: 12 }}>
                {certificatesError}
              </p>
            )}

            {issuedCertificates.length === 0 ? (
              <div className="account-empty-box">
                <p>No certificates yet. Attend and check in at an event to unlock your credential.</p>
              </div>
            ) : (
              <div className="account-list">
                {issuedCertificates.map((cert) => (
                  <div key={cert.id} className="account-list-item">
                    <div className="account-list-row">
                      <div className="account-row-main">
                        <strong>{cert.eventName}</strong>
                        <span className="account-row-meta">
                          {cert.eventDate} · Issued{' '}
                          {new Date(cert.issuedAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                        <span className="account-row-code">{cert.certificateNumber}</span>
                      </div>
                      <div className="account-row-actions">
                        <button
                          type="button"
                          className="solid-button account-compact-btn"
                          onClick={() => setActiveCertificate(cert)}
                        >
                          <Award size={14} /> View
                        </button>
                        <button
                          type="button"
                          className="outline-button account-compact-btn"
                          disabled={downloadingCertId === cert.id}
                          onClick={() => void handleDownloadCertPdf(cert)}
                        >
                          <Download size={14} />
                          {downloadingCertId === cert.id ? 'Generating…' : 'PDF'}
                        </button>
                        <button
                          type="button"
                          className="outline-button account-compact-btn"
                          onClick={() => void handleCopyCertLink(cert)}
                        >
                          <Copy size={14} /> {copiedCertId === cert.id ? 'Copied' : 'Copy link'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'profile' && (
        <div
          id="account-panel-profile"
          role="tabpanel"
          aria-labelledby="account-tab-profile"
          className="account-stack"
        >
          <section className="account-panel">
            <div className="account-panel-head">
              <div className="account-panel-title">
                <User size={18} aria-hidden="true" />
                <div>
                  <h2>Personal details</h2>
                  <p>Set your display name and areas you want to follow.</p>
                </div>
              </div>
            </div>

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

              <div className="account-form-footer">
                <button className="solid-button" type="submit" disabled={profileSaving}>
                  {profileSaving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </section>

          <section className="account-panel">
            <div className="account-panel-head">
              <div className="account-panel-title">
                <ShieldCheck size={18} aria-hidden="true" />
                <div>
                  <h2>Sign-in &amp; contact</h2>
                  <p>Manage the email and phone number linked to your account.</p>
                </div>
              </div>
            </div>

            <div className="account-list">
              <div className="account-list-item">
                <div className="account-list-row">
                  <div className="account-row-main">
                    <div className="account-row-title-line">
                      <Mail size={15} aria-hidden="true" />
                      <strong>Email address</strong>
                    </div>
                    <span className="account-row-meta">
                      {user.email || 'No email address added yet'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="outline-button account-compact-btn"
                    onClick={() => {
                      setShowEmailEditor((prev) => !prev)
                      setEmailError('')
                      setEmailSuccess('')
                    }}
                  >
                    {showEmailEditor ? 'Cancel' : user.email ? 'Change email' : 'Add email'}
                  </button>
                </div>

                {emailSuccess && !showEmailEditor && (
                  <p className="account-success" role="status" style={{ marginTop: 12 }}>
                    <CheckCircle2 size={15} />
                    <span>{emailSuccess}</span>
                  </p>
                )}

                {showEmailEditor && (
                  <form className="account-inline-form" onSubmit={(e) => void handleEmailUpdate(e)}>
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
                    <div className="account-form-footer">
                      <button className="solid-button account-compact-btn" type="submit" disabled={emailSaving}>
                        {emailSaving ? 'Updating…' : 'Update email'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="account-list-item">
                <div className="account-list-row">
                  <div className="account-row-main">
                    <div className="account-row-title-line">
                      <Smartphone size={15} aria-hidden="true" />
                      <strong>Mobile number</strong>
                      <span className={`account-status-pill ${isPhoneVerified ? 'is-ok' : 'is-pending'}`}>
                        {isPhoneVerified ? 'OTP verified' : 'Unverified'}
                      </span>
                    </div>
                    <span className="account-row-meta">
                      {currentPhone ? maskPhoneNumber(currentPhone) : 'No mobile number added yet'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="outline-button account-compact-btn"
                    onClick={() => {
                      setShowPhoneEditor((prev) => !prev)
                      setPhoneError('')
                      setPhoneSuccess('')
                    }}
                  >
                    {showPhoneEditor ? 'Cancel' : currentPhone ? 'Change number' : 'Add & verify'}
                  </button>
                </div>

                {phoneSuccess && !showPhoneEditor && (
                  <p className="account-success" role="status" style={{ marginTop: 12 }}>
                    <CheckCircle2 size={15} />
                    <span>{phoneSuccess}</span>
                  </p>
                )}

                {showPhoneEditor && (
                  <div className="account-inline-form">
                    {phoneError && (
                      <p className="auth-error" role="alert">
                        {phoneError}
                      </p>
                    )}
                    <PhoneOtpLogin
                      key={phoneKey}
                      headingVariant="modal"
                      mode="phone_change"
                      title="Verify new phone number"
                      subtitle="Enter the mobile number you want to link (verified via 6-digit OTP)."
                      verifyButtonLabel="Verify & Update Phone"
                      onVerified={(verifiedPhone) => {
                        void handleVerifiedPhoneUpdate(verifiedPhone)
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'activity' && (
        <div
          id="account-panel-activity"
          role="tabpanel"
          aria-labelledby="account-tab-activity"
          className="account-stack"
        >
          <section className="account-panel">
            <div className="account-panel-head">
              <div className="account-panel-title">
                <FileText size={18} aria-hidden="true" />
                <div>
                  <h2>Submitted forms</h2>
                  <p>Proposals, event registrations, and enquiries sent with {user.email}.</p>
                </div>
              </div>
            </div>

            {submittedForms.length === 0 ? (
              <div className="account-empty-box">
                <p>No forms submitted with this account yet.</p>
                <div className="account-row-actions">
                  <Link className="outline-button account-compact-btn" to="/events">
                    Explore events
                  </Link>
                  <Link className="outline-button account-compact-btn" to="/submit">
                    Propose a project
                  </Link>
                </div>
              </div>
            ) : (
              <div className="account-list">
                {submittedForms.map((item) => (
                  <div key={item.id} className="account-list-item">
                    <div className="account-list-row">
                      <div className="account-row-main">
                        <strong>{item.title}</strong>
                        <span className="account-row-meta">
                          {item.formType} · {item.meta}
                        </span>
                      </div>
                      <span className="account-status-pill is-muted">{item.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <AnimatePresence>
        {activeCertificate && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveCertificate(null)}
          >
            <motion.div
              className="event-modal"
              style={{ width: 'min(860px, 100%)' }}
              role="dialog"
              aria-modal="true"
              aria-label={`Participation certificate for ${activeCertificate.eventName}`}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                className="modal-close"
                aria-label="Close certificate preview"
                onClick={() => setActiveCertificate(null)}
              >
                <X size={16} strokeWidth={1.5} />
              </button>
              <CertificateCard
                certificate={activeCertificate}
                onDone={() => setActiveCertificate(null)}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  )
}
