import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Award,
  CalendarDays,
  Camera,
  Copy,
  ExternalLink,
  ImageOff,
  ImagePlus,
  Loader2,
  Plus,
  QrCode,
  RotateCcw,
  Settings2,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  ATTENDEES_STORAGE_KEY,
  defaultAttendees,
  generateTicketCode,
  isAttendeeTicketActive,
  ticketStatusToAttendee,
  toAttendee,
  type AttendeeEvent,
  type Attendee,
} from '../data/attendees'
import {
  defaultPastEvents,
  defaultUpcomingEvents,
  type EventMediaItem,
  type PastEventHighlight,
  type RegistrationStatus,
  type UpcomingEvent,
} from '../data/events'
import { isValidImageUrl, probeImageLoad } from '../lib/imageUrlValidation'
import {
  fetchDriveGalleryItems,
  getConfiguredDriveGalleryUrl,
  matchDriveItemsToEvent,
  mergeEventMedia,
  type DriveGalleryItem,
} from '../lib/driveGallery'
import { isSupabaseConfigured } from '../lib/supabaseConfig'
import {
  buildUpiPaymentUri,
  formatInrFromPaise,
  OFFICIAL_EVENT_PAYEE_NAME,
  OFFICIAL_EVENT_UPI_ID,
  OFFICIAL_EVENT_UPI_QR_ASSET,
  validateUpiUtr,
} from '../lib/upiPayments'
import {
  clearPendingEventRegistration,
  EVENT_OCCUPATION_OPTIONS,
  normalizeReferralCode,
  readPendingEventRegistration,
  resolveEventRegistrationTarget,
  resolveRegistrationOutcome,
  savePendingEventRegistration,
  type PendingUpiPaymentState,
} from '../lib/registrationFlow'
import {
  mergeRecoveredAttendees,
  resolveRecoverableEmail,
  saveTicketRecoveryRef,
} from '../lib/ticketRecoveryStorage'
import { useAuth } from '../auth/AuthProvider'
import { ContinuousPhotoWall, resolveEventMediaThumb, type PhotoWallEntry } from './ContinuousPhotoWall'
import { EventCalendar } from './EventCalendar'
import type { GalleryTarget } from './EventGalleryModal'
import { FeatureBoundary } from './FeatureBoundary'
import { PastEventSlideshow } from './PastEventSlideshow'
import { SupportContactBlock } from './SupportContactBlock'
import { UpcomingEventShowcase } from './UpcomingEventShowcase'
import {
  formatUserFacingPaymentError,
  formatUserFacingRegistrationError,
} from '../lib/support'

const LazyQRCodeSVG = lazy(() =>
  import('qrcode.react').then((m) => ({ default: m.QRCodeSVG })),
)
const TurnstileChallenge = lazy(() =>
  import('./TurnstileChallenge').then((m) => ({ default: m.TurnstileChallenge })),
)
const CheckInDesk = lazy(() =>
  import('./CheckInDesk').then((m) => ({ default: m.CheckInDesk })),
)
const DigitalPassCard = lazy(() =>
  import('./DigitalPassCard').then((m) => ({ default: m.DigitalPassCard })),
)
const EventAdminDrawer = lazy(() =>
  import('./EventAdminDrawer').then((m) => ({ default: m.EventAdminDrawer })),
)
const EventGalleryModal = lazy(() =>
  import('./EventGalleryModal').then((m) => ({ default: m.EventGalleryModal })),
)
import { resolveAdminAccess } from '../auth/identity'
import './EventsShared.css'
import './EventsPage.css'

const loadPublicData = () => import('../lib/publicData')
const loadAdminData = () => import('../lib/adminData')
const loadSiteSettings = () => import('../lib/siteSettings')
const loadImageUpload = () => import('../lib/imageUpload')
const loadTicketRecovery = () => import('../lib/ticketRecovery')
const isMaskedEmail = (email: string): boolean => email.includes('***')

const STORAGE_KEY = 'innovanta-events-v1'
const PAST_STORAGE_KEY = 'innovanta-events-past-v1'

type TimelineFilter = 'All' | 'Upcoming' | 'Past'
type StatusFilter = 'All' | RegistrationStatus

export function EventsPage({
  PageTitle,
  omitHero = false,
  isAuthenticated,
  onRequireLogin,
}: {
  PageTitle?: React.ComponentType<{
    eyebrow: string
    script?: string
    title: string
    intro: string
    className?: string
    children?: React.ReactNode
  }>
  omitHero?: boolean
  isAuthenticated?: boolean
  onRequireLogin?: (event?: UpcomingEvent) => void
}) {
  const supabaseEnabled = isSupabaseConfigured()
  const { profile, user, loading: authLoading, configured, error: authError } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const canRegister = isAuthenticated !== undefined ? isAuthenticated : Boolean(user)
  const pendingAuthEventIdRef = useRef<string | null>(null)
  const [externalPrompt, setExternalPrompt] = useState<{ event: UpcomingEvent; url: string } | null>(null)
  const [registrationNotice, setRegistrationNotice] = useState<{ eventId: string; message: string } | null>(null)
  const [upcoming, setUpcoming] = useState<UpcomingEvent[]>(() => {
    if (supabaseEnabled) return defaultUpcomingEvents
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as UpcomingEvent[]
        if (Array.isArray(parsed)) {
          return parsed.map((ev) => {
            const def = defaultUpcomingEvents.find((d) => d.id === ev.id)
            return {
              ...ev,
              calendarDate: ev.calendarDate || def?.calendarDate || '2026-10-18',
              media: ev.media ?? def?.media,
            }
          })
        }
      }
    } catch {
      // ignore storage errors
    }
    return defaultUpcomingEvents
  })
  const [past, setPast] = useState<PastEventHighlight[]>(() => {
    if (supabaseEnabled) return defaultPastEvents
    try {
      const saved = localStorage.getItem(PAST_STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as PastEventHighlight[]
        if (Array.isArray(parsed)) return parsed
      }
    } catch {
      // ignore storage errors
    }
    return defaultPastEvents
  })
  const [timeline, setTimeline] = useState<TimelineFilter>('All')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All')
  const [selectedEvent, setSelectedEvent] = useState<UpcomingEvent | null>(null)
  const [issuedPass, setIssuedPass] = useState<Attendee | null>(null)
  const [pendingPayment, setPendingPayment] = useState<PendingUpiPaymentState | null>(null)
  const [pendingPaymentEmail, setPendingPaymentEmail] = useState('')
  const [upiTransactionRef, setUpiTransactionRef] = useState('')
  const [upiFieldTouched, setUpiFieldTouched] = useState(false)
  const [upiSubmitted, setUpiSubmitted] = useState(false)
  const [upiSubmitting, setUpiSubmitting] = useState(false)
  const [upiCopied, setUpiCopied] = useState(false)
  const [regName, setRegName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regInterest, setRegInterest] = useState('')
  const [regPhone, setRegPhone] = useState('')
  const [regCollege, setRegCollege] = useState('')
  const [regCity, setRegCity] = useState('')
  const [regCourse, setRegCourse] = useState('')
  const [regYear, setRegYear] = useState('')
  const [regLinkedIn, setRegLinkedIn] = useState('')
  const [regReferral, setRegReferral] = useState('')
  const [regOccupation, setRegOccupation] = useState('')
  const [regReferralCode, setRegReferralCode] = useState('')
  const [registrationError, setRegistrationError] = useState('')
  const [registering, setRegistering] = useState(false)
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileError, setTurnstileError] = useState('')
  const [turnstileResetKey, setTurnstileResetKey] = useState(0)
  const [statusLookupOpen, setStatusLookupOpen] = useState(false)
  const [lookupTicketCode, setLookupTicketCode] = useState('')
  const [lookupEmail, setLookupEmail] = useState('')
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError, setLookupError] = useState('')
  const [lookupResult, setLookupResult] = useState<Attendee | null>(null)
  const [ticketRefreshing, setTicketRefreshing] = useState(false)
  const [dataError, setDataError] = useState('')
  const [attendees, setAttendees] = useState<Attendee[]>(() => {
    if (supabaseEnabled) return []
    try {
      const saved = localStorage.getItem(ATTENDEES_STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as Attendee[]
        if (Array.isArray(parsed)) return parsed
      }
    } catch {
      // ignore storage errors
    }
    return defaultAttendees
  })
  const [checkInOpen, setCheckInOpen] = useState(false)
  const [attendeesError, setAttendeesError] = useState('')
  const [adminEvents, setAdminEvents] = useState<
    Awaited<ReturnType<typeof import('../lib/adminData').fetchAdminEvents>>
  >([])
  const [adminEventsError, setAdminEventsError] = useState('')
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false)
  const [galleryTarget, setGalleryTarget] = useState<GalleryTarget | null>(null)
  const [driveItems, setDriveItems] = useState<DriveGalleryItem[]>([])
  const [adminOpen, setAdminOpen] = useState(false)
  const [eventsLoading, setEventsLoading] = useState(supabaseEnabled)
  const [belowFoldReady, setBelowFoldReady] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setBelowFoldReady(true), 450)
    return () => window.clearTimeout(timer)
  }, [])
  const adminAccess = resolveAdminAccess({ configured, error: authError, user, profile })
  const isAdmin = !authLoading && adminAccess.allowed
  const adminDeniedMessage = adminAccess.allowed
    ? 'Admin access is required to edit events.'
    : adminAccess.message

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (galleryTarget) setGalleryTarget(null)
      else if (checkInOpen) setCheckInOpen(false)
      else if (statusLookupOpen) setStatusLookupOpen(false)
      else if (externalPrompt) setExternalPrompt(null)
      else if (selectedEvent) closeRegistration()
      else if (adminDrawerOpen) setAdminDrawerOpen(false)
      else if (adminOpen) setAdminOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    galleryTarget,
    checkInOpen,
    statusLookupOpen,
    externalPrompt,
    selectedEvent,
    adminDrawerOpen,
    adminOpen,
  ])

  useEffect(() => {
    let cancelled = false
    const loadDriveGallery = async () => {
      let endpoint = getConfiguredDriveGalleryUrl()
      if (!endpoint && supabaseEnabled) {
        const { fetchSiteSetting } = await loadSiteSettings()
        const stored = await fetchSiteSetting<string>('drive_gallery_url', '')
        endpoint = getConfiguredDriveGalleryUrl(stored)
      }
      if (!endpoint) return
      const items = await fetchDriveGalleryItems(endpoint)
      if (!cancelled && items.length > 0) {
        setDriveItems(items)
      }
    }
    const timer = window.setTimeout(() => {
      void loadDriveGallery()
    }, 450)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [supabaseEnabled])
  const [copied, setCopied] = useState(false)

  // Admin form & image upload state
  const [newName, setNewName] = useState('')
  const [newDate, setNewDate] = useState('')
  const [newTime, setNewTime] = useState('')
  const [newFormat, setNewFormat] = useState<'In-Person' | 'Online' | 'Hybrid'>('In-Person')
  const [newVenue, setNewVenue] = useState('')
  const [newDeadline, setNewDeadline] = useState('')
  const [newStatus, setNewStatus] = useState<RegistrationStatus>('OPEN')
  const [newUrl, setNewUrl] = useState('')
  const [newPosterImage, setNewPosterImage] = useState('')
  const [newPosterPreviewStatus, setNewPosterPreviewStatus] = useState<
    'idle' | 'loading' | 'loaded' | 'error'
  >('idle')
  const [newPosterUploading, setNewPosterUploading] = useState(false)
  const [uploadingPosterId, setUploadingPosterId] = useState<string | null>(null)
  const [posterError, setPosterError] = useState('')
  const [newDesc, setNewDesc] = useState('')

  useEffect(() => {
    if (!supabaseEnabled) return
    let active = true
    void loadPublicData()
      .then(({ fetchPublicEvents }) => fetchPublicEvents())
      .then((catalog) => {
        if (!active || !catalog) return
        setUpcoming(catalog.upcoming)
        setPast(catalog.past)
        setDataError('')
      })
      .catch((caught: unknown) => {
        if (!active) return
        const message = caught instanceof Error ? caught.message : 'Could not load events from Supabase.'
        setDataError(message)
        setPosterError(message)
      })
      .finally(() => {
        if (active) setEventsLoading(false)
      })
    return () => {
      active = false
    }
  }, [supabaseEnabled])

  useEffect(() => {
    const trimmed = newPosterImage.trim()
    if (!trimmed || !isValidImageUrl(trimmed)) {
      setNewPosterPreviewStatus('idle')
      return
    }
    let cancelled = false
    setNewPosterPreviewStatus('loading')
    probeImageLoad(trimmed, 7000)
      .then(() => {
        if (!cancelled) setNewPosterPreviewStatus('loaded')
      })
      .catch(() => {
        if (!cancelled) setNewPosterPreviewStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [newPosterImage])

  useEffect(() => {
    if (supabaseEnabled) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(upcoming))
    } catch {
      setPosterError(
        'Browser storage is full. Remove an older image or use smaller files so changes persist across reloads.',
      )
    }
  }, [upcoming, supabaseEnabled])

  useEffect(() => {
    if (supabaseEnabled) return
    try {
      localStorage.setItem(PAST_STORAGE_KEY, JSON.stringify(past))
    } catch {
      setPosterError(
        'Browser storage is full. Remove an older image or use smaller files so changes persist across reloads.',
      )
    }
  }, [past, supabaseEnabled])

  useEffect(() => {
    if (supabaseEnabled) return
    try {
      localStorage.setItem(ATTENDEES_STORAGE_KEY, JSON.stringify(attendees))
    } catch {
      // ignore storage errors
    }
  }, [attendees, supabaseEnabled])

  const userIdRef = useRef<string | null>(null)

  const upcomingRef = useRef(upcoming)
  useEffect(() => {
    upcomingRef.current = upcoming
  }, [upcoming])

  const applyRecoveredAttendees = useCallback((recovered: Attendee[]) => {
    if (recovered.length === 0) return
    const enriched = recovered.map((item) => {
      const ev = upcomingRef.current.find((u) => u.id === item.eventId)
      if (!ev) return item
      return {
        ...item,
        eventName: item.eventName || ev.name,
        eventDate: item.eventDate || ev.date,
        eventTime: item.eventTime || ev.time,
        eventVenue: item.eventVenue || ev.venue,
      }
    })
    const byId = new Map(enriched.map((item) => [item.id, item]))
    const byTicket = new Map(enriched.map((item) => [item.ticketCode.toLowerCase(), item]))
    const findMatch = (id?: string, ticketCode?: string) =>
      (id ? byId.get(id) : undefined) ??
      (ticketCode ? byTicket.get(ticketCode.toLowerCase()) : undefined)

    setAttendees((prev) => mergeRecoveredAttendees(prev, enriched))
    setIssuedPass((current) => {
      if (!current) return current
      return findMatch(current.id, current.ticketCode) ?? current
    })
    setLookupResult((current) => {
      if (!current) return current
      return findMatch(current.id, current.ticketCode) ?? current
    })
    setPendingPayment((current) => {
      if (!current) return current
      const match = findMatch(current.id, current.ticketCode)
      if (!match) return current
      if (
        isAttendeeTicketActive(match) ||
        match.paymentStatus === 'failed' ||
        match.paymentStatus === 'refunded' ||
        match.status === 'CANCELLED'
      ) {
        setUpiSubmitted(false)
        setIssuedPass(match)
        return null
      }
      if (match.upiTransactionRef && match.upiTransactionRef !== current.submittedUtr) {
        setUpiSubmitted(true)
        return { ...current, submittedUtr: match.upiTransactionRef }
      }
      return current
    })
  }, [])

  const refreshMyTickets = useCallback(
    async (showSpinner = false) => {
      if (!supabaseEnabled) return
      if (showSpinner) setTicketRefreshing(true)
      try {
        const { recoverAttendeePassesFromSupabase } = await loadTicketRecovery()
        const recovered = await recoverAttendeePassesFromSupabase({
          userId: user?.id,
          userEmail: user?.email,
        })
        applyRecoveredAttendees(recovered)
      } finally {
        if (showSpinner) setTicketRefreshing(false)
      }
    },
    [applyRecoveredAttendees, supabaseEnabled, user?.email, user?.id],
  )

  useEffect(() => {
    const previousUserId = userIdRef.current
    userIdRef.current = user?.id ?? null
    if (previousUserId && !user?.id) {
      setAttendees([])
      setIssuedPass(null)
      setPendingPayment(null)
      setLookupResult(null)
    }
    if (!supabaseEnabled || authLoading) return
    void refreshMyTickets(false)
  }, [authLoading, refreshMyTickets, supabaseEnabled, user?.id])

  const hasOpenPendingModal = Boolean(
    pendingPayment ||
      (issuedPass &&
        !isAttendeeTicketActive(issuedPass) &&
        issuedPass.paymentStatus === 'payment_pending') ||
      (lookupResult &&
        !isAttendeeTicketActive(lookupResult) &&
        lookupResult.paymentStatus === 'payment_pending'),
  )
  const hasPendingAttendee = attendees.some(
    (a) => a.paymentStatus === 'payment_pending' && !isAttendeeTicketActive(a),
  )

  useEffect(() => {
    if (!supabaseEnabled || (!hasOpenPendingModal && !hasPendingAttendee)) return
    const pollMs = hasOpenPendingModal ? 4500 : 12000
    const handleFocus = () => {
      void refreshMyTickets(false)
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshMyTickets(false)
      }
    }
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibility)
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void refreshMyTickets(false)
      }
    }, pollMs)
    return () => {
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.clearInterval(intervalId)
    }
  }, [hasOpenPendingModal, hasPendingAttendee, refreshMyTickets, supabaseEnabled])

  const registerAttendee = (payload: {
    eventId: string
    name: string
    email: string
    interest?: string
  }): Attendee => {
    const ev = upcoming.find((u) => u.id === payload.eventId) ?? upcoming[0]
    const created: Attendee = {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ticketCode: generateTicketCode(ev?.name ?? 'INNOVANTA'),
      eventId: ev?.id ?? payload.eventId,
      eventName: ev?.name ?? 'INNOVANTA Event',
      eventDate: ev?.date ?? 'Date to be announced',
      eventVenue: ev?.venue ?? 'Venue to be announced',
      name: payload.name,
      email: payload.email,
      interest: payload.interest,
      registeredAt: new Date().toISOString(),
      status: 'CONFIRMED',
    }
    setAttendees((prev) => [created, ...prev])
    return created
  }

  const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() ?? ''

  const openRegistrationModal = useCallback(
    (ev: UpcomingEvent) => {
      const target = resolveEventRegistrationTarget(ev)
      if (target.kind === 'external') {
        setRegistrationNotice(null)
        setExternalPrompt({ event: ev, url: target.url })
        return
      }
      if (target.kind === 'invalid_external') {
        setRegistrationNotice({ eventId: ev.id, message: target.message })
        return
      }
      setRegistrationNotice(null)
      setExternalPrompt(null)
      setIssuedPass(null)
      setPendingPayment(null)
      setPendingPaymentEmail('')
      setUpiTransactionRef('')
      setUpiFieldTouched(false)
      setUpiSubmitted(false)
      setUpiCopied(false)
      setRegistrationError('')
      setTurnstileError('')
      setRegReferralCode('')
      const defaultName =
        profile?.full_name?.trim() ||
        (typeof user?.user_metadata?.full_name === 'string'
          ? user.user_metadata.full_name.trim()
          : '')
      const defaultEmail = user?.email?.trim() || ''
      setRegName((current) => current || defaultName)
      setRegEmail((current) => current || defaultEmail)
      setSelectedEvent(ev)
    },
    [profile?.full_name, user?.email, user?.user_metadata],
  )

  const handleRequireLoginForEvent = useCallback(
    (targetEvent?: UpcomingEvent) => {
      void import('./AuthModal')
      if (targetEvent) {
        savePendingEventRegistration({
          eventId: targetEvent.id,
          eventName: targetEvent.name,
          returnPath: '/events',
        })
        pendingAuthEventIdRef.current = targetEvent.id
      }
      if (onRequireLogin) {
        onRequireLogin(targetEvent)
        return
      }
      setRegistrationNotice({
        eventId: targetEvent?.id ?? '',
        message: 'Please sign in with Google to continue registering for this event.',
      })
    },
    [onRequireLogin],
  )

  useEffect(() => {
    if (!canRegister || eventsLoading) return
    const queryEventId = searchParams.get('register')?.trim() || ''
    const storedIntent = readPendingEventRegistration()
    const targetId =
      queryEventId || pendingAuthEventIdRef.current || storedIntent?.eventId || ''
    if (!targetId) return

    clearPendingEventRegistration()
    pendingAuthEventIdRef.current = null
    if (queryEventId) {
      navigate('/events', { replace: true })
    }

    const matched =
      upcoming.find((ev) => ev.id === targetId) ??
      (storedIntent?.eventName
        ? upcoming.find(
            (ev) => ev.name.trim().toLowerCase() === storedIntent.eventName!.trim().toLowerCase(),
          )
        : undefined)

    if (!matched) return
    if (matched.status !== 'OPEN') {
      setRegistrationNotice({
        eventId: matched.id,
        message: `${matched.name} is currently ${matched.status === 'CLOSED' ? 'closed for registration' : 'opening soon'}.`,
      })
      return
    }
    openRegistrationModal(matched)
  }, [
    canRegister,
    eventsLoading,
    navigate,
    openRegistrationModal,
    searchParams,
    upcoming,
  ])

  const closeRegistration = () => {
    setSelectedEvent(null)
    setIssuedPass(null)
    setPendingPayment(null)
    setPendingPaymentEmail('')
    setUpiTransactionRef('')
    setUpiFieldTouched(false)
    setUpiSubmitted(false)
    setUpiCopied(false)
    setRegistrationError('')
    setTurnstileToken('')
    setTurnstileError('')
    setTurnstileResetKey((current) => current + 1)
  }

  const handleRegistration = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedEvent || registering) return

    const trimmedPhone = regPhone.trim()
    if (trimmedPhone && trimmedPhone.replace(/\D/g, '').length < 10) {
      setRegistrationError('Please enter a valid 10+ digit phone / WhatsApp number.')
      return
    }

    if (supabaseEnabled && !turnstileToken) {
      setTurnstileError('Complete the security verification before registering.')
      return
    }

    setRegistering(true)
    setRegistrationError('')
    setTurnstileError('')
    try {
      if (supabaseEnabled) {
        const cleanEmail = regEmail.trim().toLowerCase()
        const isStudent = regOccupation === 'Student'
        const { registerEventAttendee } = await loadPublicData()
        const record = await registerEventAttendee({
          eventId: selectedEvent.id,
          name: regName.trim(),
          email: cleanEmail,
          interest: regInterest.trim(),
          details: {
            phone: trimmedPhone,
            occupation: regOccupation.trim(),
            college: isStudent ? regCollege.trim() : '',
            city: regCity.trim(),
            course: isStudent ? regCourse.trim() : '',
            academic_year: isStudent ? regYear.trim() : '',
            linkedin_url: regLinkedIn.trim(),
            referral_source: regReferral.trim(),
            referral_code: normalizeReferralCode(regReferralCode),
          },
          turnstileToken,
        })
        const outcome = resolveRegistrationOutcome({
          record,
          eventId: selectedEvent.id,
          eventName: selectedEvent.name,
          eventDate: selectedEvent.date,
          eventVenue: selectedEvent.venue,
          fallbackEmail: cleanEmail,
          catalogFeePaise: selectedEvent.entryFeePaise ?? 0,
        })
        const resolvedBase = outcome.kind === 'upi_payment' ? outcome.attendee : outcome.pass
        const resolvedAttendee: Attendee = {
          ...resolvedBase,
          ...(selectedEvent.time ? { eventTime: selectedEvent.time } : {}),
        }
        saveTicketRecoveryRef({
          registrationId: resolvedAttendee.id,
          eventId: selectedEvent.id,
          ticketCode: resolvedAttendee.ticketCode,
          email: cleanEmail,
          ownerUserId: user?.id,
        })
        setAttendees((prev) => [resolvedAttendee, ...prev.filter((item) => item.id !== resolvedAttendee.id)])
        setUpiSubmitted(false)
        setUpiTransactionRef('')
        if (outcome.kind === 'upi_payment') {
          setIssuedPass(null)
          setPendingPayment(outcome.pendingPayment)
        } else {
          setPendingPayment(null)
          setIssuedPass(outcome.pass)
        }
      } else {
        const localFeePaise = selectedEvent.entryFeePaise ?? 0
        const created = registerAttendee({
          eventId: selectedEvent.id,
          name: regName.trim(),
          email: regEmail.trim(),
          interest: regInterest.trim() || undefined,
        })
        if (localFeePaise > 0) {
          const pendingAttendee: Attendee = {
            ...created,
            paymentStatus: 'payment_pending',
            ticketActive: false,
            amountPaise: localFeePaise,
          }
          setAttendees((prev) =>
            prev.map((item) => (item.id === pendingAttendee.id ? pendingAttendee : item)),
          )
          setIssuedPass(null)
          setUpiSubmitted(false)
          setUpiTransactionRef('')
          setPendingPayment({
            id: pendingAttendee.id,
            ticketCode: pendingAttendee.ticketCode,
            email: pendingAttendee.email,
            amountPaise: localFeePaise,
            eventName: selectedEvent.name,
          })
        } else {
          setPendingPayment(null)
          setIssuedPass(created)
        }
      }
      setRegName('')
      setRegEmail('')
      setRegInterest('')
      setRegPhone('')
      setRegCollege('')
      setRegCity('')
      setRegCourse('')
      setRegYear('')
      setRegLinkedIn('')
      setRegReferral('')
    } catch (caught) {
      setRegistrationError(formatUserFacingRegistrationError(caught))
      setTurnstileToken('')
      setTurnstileResetKey((current) => current + 1)
    } finally {
      setRegistering(false)
    }
  }

  const eventDetails = (eventId: string): AttendeeEvent | undefined => {
    const record = adminEvents.find((event) => event.id === eventId)
    if (record) {
      return {
        id: record.id,
        name: record.name,
        date: record.date_label,
        time: record.start_time,
        venue: record.venue,
      }
    }
    const event = [...upcoming, ...past].find((item) => item.id === eventId)
    return event
      ? {
          id: event.id,
          name: event.name,
          date: event.date,
          ...('time' in event && event.time ? { time: event.time } : {}),
          venue: event.venue,
        }
      : undefined
  }

  const openCheckInDesk = async () => {
    if (!isAdmin) return
    setAdminOpen(false)
    setAdminDrawerOpen(false)
    setCheckInOpen(true)
    setAttendeesError('')
    if (!supabaseEnabled) return

    try {
      const [{ fetchAdminEvents }, { fetchEventRegistrations }] = await Promise.all([
        loadAdminData(),
        loadPublicData(),
      ])
      const currentEvents = adminEvents.length > 0 ? adminEvents : await fetchAdminEvents()
      setAdminEvents(currentEvents)
      const records = await fetchEventRegistrations()
      const detailsById = new Map<string, AttendeeEvent>(
        currentEvents.map((event) => [event.id, {
          id: event.id,
          name: event.name,
          date: event.date_label,
          venue: event.venue,
        }]),
      )
      setAttendees(records.map((record) => toAttendee(record, detailsById.get(record.event_id))))
    } catch (caught) {
      setAttendees([])
      setAttendeesError(
        caught instanceof Error
          ? caught.message
          : 'Attendee records could not be loaded from Supabase.',
      )
    }
  }

  const handleReviewPayment = async (id: string, approve: boolean): Promise<Attendee> => {
    if (!isAdmin || !supabaseEnabled) throw new Error('Admin access is required to review payments.')
    const { reviewEventUpiPayment } = await loadPublicData()
    const record = await reviewEventUpiPayment(id, approve)
    const attendee = toAttendee(record, eventDetails(record.event_id))
    setAttendees((current) => current.map((item) => item.id === attendee.id ? attendee : item))
    return attendee
  }

  const handleCheckInByCode = async (code: string): Promise<Attendee> => {
    if (supabaseEnabled) {
      if (!isAdmin) throw new Error('Admin access is required to check in attendees.')
      const { checkInEventAttendee } = await loadPublicData()
      const record = await checkInEventAttendee(code)
      const attendee = toAttendee(record, eventDetails(record.event_id))
      setAttendees((current) => current.map((item) => item.id === attendee.id ? attendee : item))
      return attendee
    }
    const normalized = code.trim().toUpperCase()
    const match = attendees.find((a) => a.ticketCode.toUpperCase() === normalized)
    if (!match) throw new Error(`No pass found for ticket ${normalized}.`)
    if (match.status === 'CANCELLED') throw new Error('A cancelled registration cannot be checked in.')
    if (match.status === 'CHECKED_IN') throw new Error('This ticket has already been checked in and cannot be reused.')
    if (!isAttendeeTicketActive(match)) {
      throw new Error('Payment is not verified. This ticket is inactive.')
    }
    const updated = { ...match, status: 'CHECKED_IN' as const, checkedInAt: new Date().toISOString() }
    setAttendees((prev) => prev.map((attendee) => attendee.id === match.id ? updated : attendee))
    return updated
  }

  const handleToggleCheckIn = async (id: string, checkedIn: boolean): Promise<Attendee> => {
    if (!checkedIn) {
      throw new Error('Check-in is single-use and cannot be reversed once recorded.')
    }
    if (supabaseEnabled) {
      if (!isAdmin) throw new Error('Admin access is required to update attendee check-in.')
      const { setEventAttendeeCheckIn } = await loadPublicData()
      const record = await setEventAttendeeCheckIn(id, true)
      const attendee = toAttendee(record, eventDetails(record.event_id))
      setAttendees((current) => current.map((item) => item.id === attendee.id ? attendee : item))
      return attendee
    }
    const currentAttendee = attendees.find((attendee) => attendee.id === id)
    if (!currentAttendee) throw new Error('Attendee record was not found.')
    if (currentAttendee.status === 'CANCELLED' || currentAttendee.status === 'CHECKED_IN') {
      throw new Error(
        currentAttendee.status === 'CANCELLED'
          ? 'Cancelled registrations cannot be checked in.'
          : 'This ticket has already been checked in.',
      )
    }
    if (!isAttendeeTicketActive(currentAttendee)) {
      throw new Error('Payment is not verified. This ticket is inactive.')
    }
    const updated = {
      ...currentAttendee,
      status: 'CHECKED_IN' as const,
      checkedInAt: new Date().toISOString(),
    }
    setAttendees((prev) =>
      prev.map((attendee) => attendee.id === id ? updated : attendee),
    )
    return updated
  }

  const addAdminAttendee = async (payload: { eventId: string; name: string; email: string }) => {
    if (!isAdmin) throw new Error('Admin access is required to issue attendee passes.')
    if (!supabaseEnabled) return registerAttendee(payload)
    const { createAdminEventRegistration } = await loadPublicData()
    const record = await createAdminEventRegistration(payload)
    const attendee = toAttendee(record, eventDetails(record.event_id))
    setAttendees((current) => [attendee, ...current])
    return attendee
  }

  const openAdminManager = async () => {
    if (!isAdmin) return
    if (!supabaseEnabled) {
      setAdminOpen(true)
      return
    }
    setAdminDrawerOpen(true)
    setAdminEventsError('')
    try {
      const { fetchAdminEvents } = await loadAdminData()
      setAdminEvents(await fetchAdminEvents())
    } catch (caught) {
      setAdminEventsError(caught instanceof Error ? caught.message : 'Events could not be loaded.')
    }
  }

  const handleAdminDataChanged = async () => {
    const [{ fetchPublicEvents }, { fetchAdminEvents }] = await Promise.all([
      loadPublicData(),
      loadAdminData(),
    ])
    const [catalog, records] = await Promise.all([fetchPublicEvents(), fetchAdminEvents()])
    if (catalog) {
      setUpcoming(catalog.upcoming)
      setPast(catalog.past)
    }
    setAdminEvents(records)
    setAdminEventsError('')
  }

  const getMergedPastMedia = (item: PastEventHighlight, index: number): EventMediaItem[] => {
    const driveMatched = matchDriveItemsToEvent(driveItems, item.id, item.name, index === 0)
    return mergeEventMedia(item.media, driveMatched)
  }

  const photoWallEntries = useMemo<PhotoWallEntry[]>(() => {
    const entries: PhotoWallEntry[] = []
    const seen = new Set<string>()

    const appendFrom = (
      eventId: string,
      eventName: string,
      eventDate: string,
      items: EventMediaItem[],
    ) => {
      for (const item of items) {
        const resolvedUrl = resolveEventMediaThumb(item)
        if (!resolvedUrl) continue
        const dedupKey = `${resolvedUrl}::${item.id}`
        if (seen.has(dedupKey)) continue
        seen.add(dedupKey)
        entries.push({
          ...item,
          eventId,
          eventName,
          eventDate,
          wallIndex: entries.length,
          resolvedUrl,
        })
      }
    }

    past.forEach((item, idx) => {
      const merged = mergeEventMedia(
        item.media,
        matchDriveItemsToEvent(driveItems, item.id, item.name, idx === 0),
      )
      appendFrom(item.id, item.name, item.date, merged)
    })

    upcoming.forEach((event) => {
      if (event.media?.length) {
        appendFrom(event.id, event.name, event.date, event.media)
      }
    })

    return entries
  }, [past, upcoming, driveItems])

  const getMediaForEvent = (eventId: string): EventMediaItem[] => {
    if (eventId === '__photo-wall__') {
      return photoWallEntries.map((entry) => ({
        id: entry.id,
        type: entry.type,
        title: entry.eventName,
        caption: entry.eventDate,
        url: entry.resolvedUrl ?? entry.url,
      }))
    }
    const pastIdx = past.findIndex((p) => p.id === eventId)
    if (pastIdx >= 0) return getMergedPastMedia(past[pastIdx], pastIdx)
    const upMatch = upcoming.find((u) => u.id === eventId)
    return upMatch?.media ?? []
  }

  const handleAddMedia = async (eventId: string, items: EventMediaItem[]) => {
    const existing = getMediaForEvent(eventId)
    const nextMedia = [...existing, ...items]

    if (supabaseEnabled) {
      const { saveEventMedia } = await loadPublicData()
      await saveEventMedia(eventId, nextMedia)
    }

    setPast((prev) =>
      prev.map((p) => (p.id === eventId ? { ...p, media: [...p.media, ...items] } : p)),
    )
    setUpcoming((prev) =>
      prev.map((u) => (u.id === eventId ? { ...u, media: [...(u.media ?? []), ...items] } : u)),
    )
  }

  const handleRemoveMedia = async (eventId: string, mediaId: string) => {
    const existing = getMediaForEvent(eventId)
    const nextMedia = existing.filter((m) => m.id !== mediaId)

    if (supabaseEnabled) {
      const { saveEventMedia } = await loadPublicData()
      await saveEventMedia(eventId, nextMedia)
    }

    setPast((prev) =>
      prev.map((p) =>
        p.id === eventId ? { ...p, media: p.media.filter((m) => m.id !== mediaId) } : p,
      ),
    )
    setUpcoming((prev) =>
      prev.map((u) =>
        u.id === eventId
          ? { ...u, media: (u.media ?? []).filter((m) => m.id !== mediaId) }
          : u,
      ),
    )
  }

  const filteredUpcoming =
    statusFilter === 'All' ? upcoming : upcoming.filter((e) => e.status === statusFilter)

  const cycleStatus = (id: string) => {
    const order: RegistrationStatus[] = ['OPEN', 'COMING SOON', 'CLOSED']
    setUpcoming((prev) =>
      prev.map((ev) => {
        if (ev.id !== id) return ev
        const next = order[(order.indexOf(ev.status) + 1) % order.length]
        return { ...ev, status: next }
      }),
    )
  }

  const removeEvent = (id: string) => {
    setUpcoming((prev) => prev.filter((ev) => ev.id !== id))
  }

  const updateEventPoster = async (id: string, posterImage?: string) => {
    setPosterError('')
    try {
      if (supabaseEnabled) {
        const { saveEventPoster } = await loadPublicData()
        await saveEventPoster(id, posterImage ?? null)
      }
      setUpcoming((prev) =>
        prev.map((ev) => (ev.id === id ? { ...ev, posterImage } : ev)),
      )
    } catch (caught) {
      setPosterError(
        caught instanceof Error
          ? caught.message
          : 'Could not update the event banner. Please try again.',
      )
    }
  }

  const handleExistingPosterUpload = async (
    eventId: string,
    input: HTMLInputElement,
  ) => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    setPosterError('')
    setUploadingPosterId(eventId)
    try {
      const { uploadEventImage } = await loadImageUpload()
      const uploadedUrl = await uploadEventImage(file, {
        eventId,
        folder: 'posters',
      })
      await updateEventPoster(eventId, uploadedUrl)
    } catch (caught) {
      setPosterError(
        caught instanceof Error
          ? caught.message
          : 'Could not upload the banner image. Please try again.',
      )
    } finally {
      setUploadingPosterId(null)
    }
  }

  const handleNewPosterUpload = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    setPosterError('')
    setNewPosterUploading(true)
    try {
      const { uploadEventImage } = await loadImageUpload()
      const uploadedUrl = await uploadEventImage(file, {
        eventId: newName.trim() || 'upcoming-event',
        folder: 'posters',
      })
      setNewPosterImage(uploadedUrl)
    } catch (caught) {
      setPosterError(
        caught instanceof Error
          ? caught.message
          : 'Could not upload the banner image. Please try again.',
      )
    } finally {
      setNewPosterUploading(false)
    }
  }

  const addEvent = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    const trimmedPoster = newPosterImage.trim()
    if (trimmedPoster && !isValidImageUrl(trimmedPoster)) {
      setPosterError('Enter a valid banner image URL (https://... or /assets/...) or upload a file.')
      return
    }
    if (trimmedPoster && newPosterPreviewStatus === 'error') {
      setPosterError('The banner image URL could not be loaded. Fix the URL or clear it.')
      return
    }
    setPosterError('')
    const created: UpcomingEvent = {
      id: `${newName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
      name: newName.trim(),
      category: 'Community',
      posterTag: newDate.trim() || 'Upcoming',
      posterImage: trimmedPoster || undefined,
      calendarDate: /^\d{4}-\d{2}-\d{2}$/.test(newDate.trim()) ? newDate.trim() : '2026-10-25',
      date: newDate.trim() || 'Date to be announced',
      time: newTime.trim() || 'Time to be announced',
      format: newFormat,
      venue: newVenue.trim() || 'Venue to be announced',
      description: newDesc.trim() || 'Community gathering and collaborative build session.',
      registrationDeadline: newDeadline.trim() || undefined,
      status: newStatus,
      registrationUrl: newUrl.trim() || undefined,
      registrationPlatform: newUrl.trim() ? 'Official Registration Form' : 'INNOVANTA RSVP',
    }
    setUpcoming((prev) => [created, ...prev])
    setNewName('')
    setNewDate('')
    setNewTime('')
    setNewVenue('')
    setNewDeadline('')
    setNewUrl('')
    setNewPosterImage('')
    setNewDesc('')
  }

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(upcoming, null, 2))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback ignored
    }
  }

  const statusClass = (status: RegistrationStatus) =>
    status === 'OPEN' ? 'open' : status === 'CLOSED' ? 'closed' : 'soon'

  const formatStatusLabel = (status: RegistrationStatus) => {
    if (status === 'OPEN') return 'Open'
    if (status === 'CLOSED') return 'Closed'
    return 'Coming soon'
  }

  const shellContent = (
    <div className="events-page-shell">
          <div className="events-toolbar">
            <div className="filter-row">
              {(['All', 'Upcoming', 'Past'] as TimelineFilter[]).map((tab) => (
                <button
                  className={timeline === tab ? 'active' : ''}
                  onClick={() => setTimeline(tab)}
                  key={tab}
                  type="button"
                >
                  {timeline === tab && (
                    <span className="filter-pill-bg" aria-hidden="true" />
                  )}
                  <span className="filter-label">{tab === 'All' ? 'All events' : `${tab} events`}</span>
                </button>
              ))}
            </div>

            <div className="events-toolbar-actions">
              <button
                type="button"
                className="outline-button"
                onClick={() => {
                  setLookupError('')
                  setLookupResult(null)
                  setStatusLookupOpen(true)
                }}
              >
                <Ticket size={15} strokeWidth={1.5} /> Check pass status
              </button>
              <button
                type="button"
                className="outline-button"
                onClick={() => {
                  setTimeline('Past')
                  window.setTimeout(() => {
                    document
                      .getElementById('past-events')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }, 60)
                }}
              >
                <Camera size={15} strokeWidth={1.5} /> Past events &amp; photos
              </button>
              {isAdmin && (
                <>
                  <button
                    type="button"
                    className="outline-button admin-trigger"
                    onClick={() => void openCheckInDesk()}
                  >
                    <QrCode size={16} strokeWidth={1.5} /> Check-in desk (
                    {attendees.filter((a) => a.status === 'CHECKED_IN').length}/{attendees.length})
                  </button>
                  <button
                    type="button"
                    className="outline-button admin-trigger"
                    onClick={() => void openAdminManager()}
                  >
                    <Settings2 size={16} strokeWidth={1.5} /> Manage events
                  </button>
                  <Link className="outline-button admin-trigger" to="/admin">
                    <Settings2 size={16} strokeWidth={1.5} /> Admin Studio
                  </Link>
                </>
              )}
            </div>
          </div>

          {dataError && <p className="registration-error" role="status">{dataError}</p>}

          {/* Interactive Event Calendar */}
          <FeatureBoundary feature="events">
            <EventCalendar
              upcoming={upcoming}
              past={past}
              canRegister={canRegister}
              onRequireLogin={(ev) => handleRequireLoginForEvent(ev)}
              onRegister={(ev) => {
                if (!canRegister) {
                  handleRequireLoginForEvent(ev)
                  return
                }
                openRegistrationModal(ev)
              }}
              onOpenGallery={(target) => setGalleryTarget(target)}
            />
          </FeatureBoundary>

          {/* Section 4.1 & 4.2 — Upcoming Events & Registration Links */}
          {(timeline === 'All' || timeline === 'Upcoming') && (
            <section className="events-section-block">
              <div className="events-subhead">
                <div>
                  <span className="eyebrow">Upcoming and registrations</span>
                  <h2 className="events-block-title">Upcoming events</h2>
                </div>

                <div className="status-filter-row">
                  {(['All', 'OPEN', 'COMING SOON', 'CLOSED'] as StatusFilter[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={statusFilter === s ? 'active' : ''}
                      onClick={() => setStatusFilter(s)}
                    >
                      {s === 'All' ? 'All' : formatStatusLabel(s)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="event-list">
                {eventsLoading && filteredUpcoming.length === 0 ? (
                  <div className="skeleton-grid" role="status" aria-label="Loading upcoming events">
                    {[0, 1].map((idx) => (
                      <div key={idx} className="skeleton-card" aria-hidden="true">
                        <div className="skeleton-line is-tall" />
                        <div className="skeleton-line is-short" />
                        <div className="skeleton-line is-title" />
                        <div className="skeleton-line" />
                      </div>
                    ))}
                  </div>
                ) : filteredUpcoming.length === 0 ? (
                  <div className="empty-state">
                    <CalendarDays size={32} strokeWidth={1.5} />
                    <h2>No events match this filter</h2>
                    <p>No upcoming gatherings currently have status “{formatStatusLabel(statusFilter as RegistrationStatus)}”.</p>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => setStatusFilter('All')}
                    >
                      Show all events
                    </button>
                  </div>
                ) : (
                  <div className="ev-showcase-list">
                    {filteredUpcoming.map((event, i) => {
                      const existingPass = attendees.find(
                        (a) =>
                          a.eventId === event.id &&
                          !defaultAttendees.some((d) => d.id === a.id),
                      )
                      return (
                        <UpcomingEventShowcase
                          key={event.id}
                          event={event}
                          index={i}
                          isAdmin={isAdmin}
                          canRegister={canRegister}
                          hasExistingPass={Boolean(existingPass)}
                          registrationNotice={
                            registrationNotice?.eventId === event.id
                              ? registrationNotice.message
                              : undefined
                          }
                          onRequireLogin={(targetEvent) => handleRequireLoginForEvent(targetEvent)}
                          onRegisterModal={(targetEvent) => {
                            openRegistrationModal(targetEvent)
                          }}
                          onViewPass={(targetEvent) => {
                            if (!existingPass) return
                            if (
                              existingPass.paymentStatus === 'payment_pending' &&
                              !existingPass.upiTransactionRef &&
                              (existingPass.amountPaise ?? 0) > 0
                            ) {
                              openRegistrationModal(targetEvent)
                              setPendingPayment({
                                id: existingPass.id,
                                ticketCode: existingPass.ticketCode,
                                email: resolveRecoverableEmail(existingPass, {
                                  authUserEmail: user?.email,
                                  currentUserId: user?.id,
                                }),
                                amountPaise: existingPass.amountPaise ?? 0,
                                eventName: targetEvent.name,
                              })
                              return
                            }
                            setPendingPayment(null)
                            setIssuedPass(existingPass)
                            setSelectedEvent(targetEvent)
                          }}
                          onOpenGallery={(targetEvent) =>
                            setGalleryTarget({
                              eventId: targetEvent.id,
                              eventName: targetEvent.name,
                              eventDate: targetEvent.date,
                            })
                          }
                        />
                      )
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Section 4.2b — Continuous Event Photo Wall */}
          {(timeline === 'All' || timeline === 'Past') && (
            belowFoldReady ? (
              <FeatureBoundary feature="eventGallery" silent>
                <ContinuousPhotoWall
                  photos={photoWallEntries}
                  isAdmin={isAdmin}
                  onOpenPhoto={(wallIndex) =>
                    setGalleryTarget({
                      eventId: '__photo-wall__',
                      eventName: 'INNOVANTA Event Photo Wall',
                      eventDate: 'Community Archive',
                      initialIndex: wallIndex,
                    })
                  }
                />
              </FeatureBoundary>
            ) : (
              <div style={{ minHeight: 360 }} aria-hidden="true" />
            )
          )}

          {/* Section 4.3 — Past Events & Photo Archive */}
          {(timeline === 'All' || timeline === 'Past') && belowFoldReady && (
            <section id="past-events" className="events-section-block past-events-block">
              <div className="events-subhead">
                <div>
                  <span className="eyebrow">Past Events &amp; Photo Archive</span>
                  <h2 className="events-block-title">Past events and photos</h2>
                </div>
              </div>

              <div className="past-events-list">
                {past.map((item, idx) => {
                  const mergedMedia = getMergedPastMedia(item, idx)
                  const peopleTags = [...item.speakers, ...item.collaborators, ...item.communities]
                  const hasColumns =
                    item.highlights.length > 0 || peopleTags.length > 0 || item.outcomes.length > 0
                  return (
                    <article key={item.id} className="ev-past-card">
                      <div className="ev-past-head">
                        <div>
                          <span className="eyebrow">
                            {item.date} · {item.venue}
                          </span>
                          <h3>{item.name}</h3>
                        </div>
                        <div className="ev-past-head-meta">
                          <span className="status completed">Completed</span>
                          {isAdmin && (
                            <button
                              type="button"
                              className="outline-button ev-past-manage-btn"
                              onClick={() =>
                                setGalleryTarget({
                                  eventId: item.id,
                                  eventName: item.name,
                                  eventDate: item.date,
                                })
                              }
                            >
                              <Camera size={14} strokeWidth={1.6} /> Manage photos ({mergedMedia.length})
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="ev-past-desc">{item.description}</p>

                      {mergedMedia.length > 0 ? (
                        <PastEventSlideshow
                          eventName={item.name}
                          media={mergedMedia}
                          isAdmin={isAdmin}
                          onOpenGallery={(initialIndex = 0) =>
                            setGalleryTarget({
                              eventId: item.id,
                              eventName: item.name,
                              eventDate: item.date,
                              initialIndex,
                            })
                          }
                        />
                      ) : isAdmin ? (
                        <div className="ev-gallery-empty-note">
                          <Camera size={15} strokeWidth={1.5} />
                          <span>No photos uploaded yet for this gathering.</span>
                        </div>
                      ) : null}

                      {hasColumns && (
                        <div className="ev-past-cols">
                          {item.highlights.length > 0 && (
                            <div className="past-col">
                              <h4>Key highlights</h4>
                              <ul>
                                {item.highlights.map((h) => (
                                  <li key={h}>{h}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {peopleTags.length > 0 && (
                            <div className="past-col">
                              <h4>
                                <Users size={15} strokeWidth={1.5} /> Speakers and communities
                              </h4>
                              <div className="tag-group">
                                {peopleTags.map((tag) => (
                                  <span key={tag} className="meta-tag">
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {item.outcomes.length > 0 && (
                            <div className="past-col">
                              <h4>
                                <Award size={15} strokeWidth={1.5} /> Achievements and outcomes
                              </h4>
                              <ul>
                                {item.outcomes.map((o) => (
                                  <li key={o}>{o}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  )
                })}
              </div>
            </section>
          )}

          <SupportContactBlock variant="section" />
        </div>
  )

  return (
    <>
      {omitHero || !PageTitle ? (
        shellContent
      ) : (
        <PageTitle
          eyebrow="Events"
          script="Moments and memories"
          title="Gatherings that move ideas forward"
          intro="Centralized event details, official registrations, and highlights from across the INNOVANTA ecosystem."
          className="page-title--events"
        >
          {shellContent}
        </PageTitle>
      )}

      {/* External Registration Continuation Modal */}
      {externalPrompt && (
          <div
            className="modal-backdrop"
            onClick={() => setExternalPrompt(null)}
          >
            <div
              className="event-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`Continue registration for ${externalPrompt.event.name}`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="modal-close"
                type="button"
                onClick={() => setExternalPrompt(null)}
                aria-label="Close modal"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
              <div className="modal-form">
                <span className="eyebrow">External registration</span>
                <h3>{externalPrompt.event.name}</h3>
                <p>
                  You are signed in. Continue to the official external registration page below to
                  complete your entry.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
                  <a
                    className="solid-button"
                    href={externalPrompt.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setExternalPrompt(null)}
                  >
                    <span>Open registration link</span>
                    <ExternalLink size={15} strokeWidth={1.5} />
                  </a>
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => setExternalPrompt(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
      )}

      {/* Registration Modal */}
      {selectedEvent && (
          <div
            className="modal-backdrop"
            onClick={closeRegistration}
          >
            <div
              className="event-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`Register for ${selectedEvent.name}`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="modal-close"
                type="button"
                onClick={closeRegistration}
                aria-label="Close modal"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
              {pendingPayment ? (
                <div className="modal-form">
                  <span className="eyebrow">Official UPI payment · manual verification</span>
                  <h3>Complete your event payment</h3>
                  <p className="modal-meta">
                    {pendingPayment.eventName} · {formatInrFromPaise(pendingPayment.amountPaise)}
                  </p>
                  <p>
                    Scan this official INNOVANTA UPI QR code using any UPI app (GPay, PhonePe, Paytm, BHIM) and pay{' '}
                    <strong>{formatInrFromPaise(pendingPayment.amountPaise)}</strong>, then submit your 8–35 character
                    UTR / transaction reference below.
                  </p>
                  <div style={{ display: 'grid', justifyItems: 'center', gap: 12, padding: 18, border: '1px solid var(--border, #d9c7ad)', borderRadius: 14 }}>
                    {OFFICIAL_EVENT_UPI_QR_ASSET ? (
                      <img
                        src={OFFICIAL_EVENT_UPI_QR_ASSET}
                        alt={`Official INNOVANTA UPI QR for ${OFFICIAL_EVENT_UPI_ID}`}
                        style={{ width: 220, height: 220, objectFit: 'contain', borderRadius: 10, background: '#fff', padding: 8 }}
                      />
                    ) : (
                      <Suspense fallback={<div style={{ width: 220, height: 220 }} aria-hidden="true" />}>
                        <LazyQRCodeSVG
                          value={buildUpiPaymentUri({
                            upiId: OFFICIAL_EVENT_UPI_ID,
                            payeeName: OFFICIAL_EVENT_PAYEE_NAME,
                            amountInr: pendingPayment.amountPaise / 100,
                            transactionNote: pendingPayment.eventName,
                            transactionRef: pendingPayment.ticketCode,
                          })}
                          size={220}
                          level="M"
                          includeMargin
                        />
                      </Suspense>
                    )}
                    <strong>{OFFICIAL_EVENT_UPI_ID}</strong>
                    <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.55, color: 'var(--muted)', textAlign: 'left', width: '100%' }}>
                      <li>Scan the QR above or tap <strong>Open UPI app</strong> to pay <strong>{formatInrFromPaise(pendingPayment.amountPaise)}</strong>.</li>
                      <li>Copy your 8–35 character UPI UTR / transaction reference ID from your payment receipt.</li>
                      <li>Submit the UTR below—our team verifies it before activating your entry QR.</li>
                    </ol>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                      <a
                        className="outline-button"
                        href={buildUpiPaymentUri({
                          upiId: OFFICIAL_EVENT_UPI_ID,
                          payeeName: OFFICIAL_EVENT_PAYEE_NAME,
                          amountInr: pendingPayment.amountPaise / 100,
                          transactionNote: pendingPayment.eventName,
                          transactionRef: pendingPayment.ticketCode,
                        })}
                      >
                        <ExternalLink size={14} /> Open UPI app
                      </a>
                      <button
                        type="button"
                        className="outline-button"
                        onClick={() => {
                          void navigator.clipboard
                            .writeText(OFFICIAL_EVENT_UPI_ID)
                            .then(() => {
                              setUpiCopied(true)
                              window.setTimeout(() => setUpiCopied(false), 1800)
                            })
                            .catch(() => setRegistrationError(`Copy the UPI ID manually: ${OFFICIAL_EVENT_UPI_ID}`))
                        }}
                      >
                        <Copy size={14} /> {upiCopied ? 'Copied UPI ID' : 'Copy UPI ID'}
                      </button>
                    </div>
                  </div>
                  {upiSubmitted ? (
                    <div className="modal-pass-success" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <p className="admin-request-notice" role="status">
                        Your registration has been received and payment verification is pending. Your entry ticket
                        will be issued after successful payment verification by the INNOVANTA team.
                      </p>
                      <div style={{ fontSize: 12, fontFamily: 'var(--mono)', display: 'grid', gap: 6, padding: 12, borderRadius: 10, border: '1px solid var(--border)' }}>
                        <span>Reference ID: <strong>{pendingPayment.ticketCode}</strong></span>
                        <span>Submitted UTR: <strong>{pendingPayment.submittedUtr}</strong></span>
                        <span>Status: <strong>Pending Verification (No active QR ticket yet)</strong></span>
                      </div>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="outline-button"
                          onClick={() => void refreshMyTickets(true)}
                          disabled={ticketRefreshing}
                        >
                          {ticketRefreshing ? 'Checking approval…' : 'Check approval status'}
                        </button>
                        <button type="button" className="solid-button" onClick={closeRegistration}>
                          Done
                        </button>
                      </div>
                      <SupportContactBlock
                        variant="inline"
                        heading="Payment verification help?"
                        summary="Contact INNOVANTA support with your UTR if you need verification assistance:"
                      />
                    </div>
                  ) : (() => {
                    const upiUtrValidationError = validateUpiUtr(upiTransactionRef)
                    const needsEmailConfirmation =
                      !pendingPayment.email.trim() || isMaskedEmail(pendingPayment.email)
                    const resolvedPaymentEmail = (
                      needsEmailConfirmation ? pendingPaymentEmail : pendingPayment.email
                    )
                      .trim()
                      .toLowerCase()
                    const visibleUtrError =
                      registrationError || (upiFieldTouched ? (upiUtrValidationError ?? '') : '')
                    return (
                      <form noValidate onSubmit={(event) => {
                        event.preventDefault()
                        if (upiSubmitting) return
                        setUpiFieldTouched(true)
                        const trimmedUtr = upiTransactionRef.trim().toUpperCase()
                        if (trimmedUtr !== upiTransactionRef) {
                          setUpiTransactionRef(trimmedUtr)
                        }
                        const validationError = validateUpiUtr(trimmedUtr)
                        if (validationError) {
                          setRegistrationError(validationError)
                          return
                        }
                        if (
                          !resolvedPaymentEmail ||
                          isMaskedEmail(resolvedPaymentEmail) ||
                          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedPaymentEmail)
                        ) {
                          setRegistrationError(
                            'Please enter the full registered email address used for this registration.',
                          )
                          return
                        }
                        setUpiSubmitting(true)
                        setRegistrationError('')
                        if (!supabaseEnabled) {
                          setAttendees((prev) =>
                            prev.map((item) =>
                              item.id === pendingPayment.id
                                ? {
                                    ...item,
                                    paymentStatus: 'payment_pending',
                                    ticketActive: false,
                                    upiTransactionRef: trimmedUtr,
                                    paymentId: trimmedUtr,
                                    paymentSubmittedAt: new Date().toISOString(),
                                  }
                                : item,
                            ),
                          )
                          setPendingPayment((prev) =>
                            prev ? { ...prev, email: resolvedPaymentEmail, submittedUtr: trimmedUtr } : prev,
                          )
                          setUpiSubmitted(true)
                          setUpiSubmitting(false)
                          return
                        }
                        void loadPublicData()
                          .then(({ submitEventUpiUtr }) =>
                            submitEventUpiUtr({
                              ticketCode: pendingPayment.ticketCode,
                              email: resolvedPaymentEmail,
                              utr: trimmedUtr,
                              expectedAmountPaise: pendingPayment.amountPaise,
                            }),
                          )
                          .then((receipt) => {
                            const recordedUtr = receipt.upi_transaction_ref ?? trimmedUtr
                            saveTicketRecoveryRef({
                              registrationId: pendingPayment.id,
                              eventId: selectedEvent.id,
                              ticketCode: pendingPayment.ticketCode,
                              email: resolvedPaymentEmail,
                              ownerUserId: user?.id,
                            })
                            setAttendees((prev) =>
                              prev.map((item) =>
                                item.id === pendingPayment.id
                                  ? {
                                      ...item,
                                      paymentStatus: 'payment_pending',
                                      ticketActive: false,
                                      upiTransactionRef: recordedUtr,
                                      paymentId: recordedUtr,
                                      paymentSubmittedAt: receipt.payment_submitted_at ?? new Date().toISOString(),
                                    }
                                  : item,
                              ),
                            )
                            setPendingPayment((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    email: resolvedPaymentEmail,
                                    amountPaise: receipt.amount_paise ?? prev.amountPaise,
                                    submittedUtr: recordedUtr,
                                  }
                                : prev,
                            )
                            setUpiSubmitted(true)
                          })
                          .catch((error: unknown) => {
                            setUpiSubmitted(false)
                            setRegistrationError(formatUserFacingPaymentError(error))
                          })
                          .finally(() => setUpiSubmitting(false))
                      }}>
                        {needsEmailConfirmation && (
                          <label>Registered email address
                            <input
                              type="email"
                              required
                              autoComplete="email"
                              value={pendingPaymentEmail}
                              style={{ fontSize: '16px' }}
                              onChange={(event) => {
                                setRegistrationError('')
                                setPendingPaymentEmail(event.target.value)
                              }}
                              placeholder="Enter the email used during registration"
                              disabled={upiSubmitting}
                            />
                          </label>
                        )}
                        <label>UPI transaction reference / UTR
                          <input
                            required
                            minLength={8}
                            maxLength={35}
                            pattern="[A-Za-z0-9]{8,35}"
                            inputMode="text"
                            autoCapitalize="characters"
                            autoCorrect="off"
                            spellCheck={false}
                            value={upiTransactionRef}
                            aria-invalid={upiFieldTouched && Boolean(upiUtrValidationError)}
                            aria-describedby="upi-utr-validation-msg"
                            style={{ fontSize: '16px' }}
                            onChange={(event) => {
                              setUpiFieldTouched(true)
                              setRegistrationError('')
                              setUpiTransactionRef(event.target.value)
                            }}
                            onBlur={() => {
                              setUpiFieldTouched(true)
                              setUpiTransactionRef((prev) => prev.trim())
                            }}
                            placeholder="Enter UTR or UPI transaction reference"
                            disabled={upiSubmitting}
                          />
                        </label>
                        {visibleUtrError && (
                          <p id="upi-utr-validation-msg" className="registration-error" role="alert">
                            {visibleUtrError}
                          </p>
                        )}
                        <button
                          type="submit"
                          className="solid-button"
                          disabled={upiSubmitting || Boolean(upiUtrValidationError)}
                        >
                          {upiSubmitting ? 'Submitting…' : 'Submit payment reference'}
                        </button>
                        <SupportContactBlock
                          variant="inline"
                          heading="Having trouble with UPI or UTR?"
                          summary="Contact INNOVANTA support directly:"
                        />
                      </form>
                    )
                  })()}
                </div>
              ) : issuedPass ? (
                <Suspense fallback={<div className="route-loading" role="status">Loading event pass…</div>}>
                  <DigitalPassCard
                    attendee={issuedPass}
                    onRefreshStatus={supabaseEnabled ? () => void refreshMyTickets(true) : undefined}
                    refreshing={ticketRefreshing}
                    onDone={() => {
                      closeRegistration()
                    }}
                  />
                </Suspense>
              ) : (
                <form className="modal-form" onSubmit={(event) => void handleRegistration(event)}>
                  <span className="eyebrow">
                    Official registration · {selectedEvent.format}
                  </span>
                  <h3>{selectedEvent.name}</h3>
                  <p className="modal-meta">
                    {selectedEvent.date} · {selectedEvent.time}
                  </p>
                  {registrationError && (
                    <>
                      <p className="registration-error" role="alert">{registrationError}</p>
                      <SupportContactBlock variant="inline" />
                    </>
                  )}
                  <label>
                    Full name
                    <input
                      required
                      maxLength={120}
                      autoComplete="name"
                      placeholder="Your name"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                    />
                  </label>
                  <label>
                    Email address
                    <input
                      required
                      type="email"
                      maxLength={254}
                      autoComplete="email"
                      placeholder="you@domain.com"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                    />
                  </label>
                  <label>
                    Phone / WhatsApp
                    <input type="tel" maxLength={30} autoComplete="tel" placeholder="+91 ..." value={regPhone} onChange={(e) => setRegPhone(e.target.value)} />
                  </label>
                  <label>
                    Profile / Occupation
                    <select
                      required
                      value={regOccupation}
                      onChange={(e) => setRegOccupation(e.target.value)}
                    >
                      <option value="">Select your profile</option>
                      {EVENT_OCCUPATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {regOccupation === 'Student' && (
                    <>
                      <label>
                        College / Institution
                        <input maxLength={180} autoComplete="organization" placeholder="Your college (if applicable)" value={regCollege} onChange={(e) => setRegCollege(e.target.value)} />
                      </label>
                      <label>
                        Course / Branch
                        <input maxLength={160} placeholder="e.g. CSE - AI & ML" value={regCourse} onChange={(e) => setRegCourse(e.target.value)} />
                      </label>
                      <label>
                        Academic year
                        <input maxLength={40} placeholder="e.g. 2nd Year" value={regYear} onChange={(e) => setRegYear(e.target.value)} />
                      </label>
                    </>
                  )}
                  <label>
                    City
                    <input maxLength={120} autoComplete="address-level2" placeholder="Your city" value={regCity} onChange={(e) => setRegCity(e.target.value)} />
                  </label>
                  <label>
                    LinkedIn profile
                    <input type="url" maxLength={500} placeholder="https://linkedin.com/in/..." value={regLinkedIn} onChange={(e) => setRegLinkedIn(e.target.value)} />
                  </label>
                  <label>
                    How did you hear about INNOVANTA?
                    <input maxLength={160} placeholder="Instagram, friends, community..." value={regReferral} onChange={(e) => setRegReferral(e.target.value)} />
                  </label>
                  <label>
                    Referral Code
                    <input
                      maxLength={64}
                      placeholder="Enter referral code (if any)"
                      autoCapitalize="characters"
                      value={regReferralCode}
                      onChange={(e) => setRegReferralCode(e.target.value.toUpperCase())}
                    />
                  </label>
                  <label>
                    What are you excited to build
                    <input
                      placeholder="AI, hardware, design, research"
                      maxLength={500}
                      value={regInterest}
                      onChange={(e) => setRegInterest(e.target.value)}
                    />
                  </label>
                  {supabaseEnabled && turnstileSiteKey ? (
                    <Suspense fallback={<div style={{ minHeight: 65 }} aria-hidden="true" />}>
                      <TurnstileChallenge
                        key={turnstileResetKey}
                        siteKey={turnstileSiteKey}
                        resetKey={turnstileResetKey}
                        onToken={(token) => {
                          setTurnstileToken(token)
                          setTurnstileError('')
                        }}
                        onError={setTurnstileError}
                      />
                    </Suspense>
                  ) : supabaseEnabled ? (
                    <p className="registration-error" role="alert">
                      Secure guest registration is not configured. Please contact the event organizers.
                    </p>
                  ) : null}
                  {turnstileError && <p className="registration-error" role="alert">{turnstileError}</p>}
                  <button
                    className="solid-button"
                    type="submit"
                    disabled={registering || (supabaseEnabled && (!turnstileSiteKey || !turnstileToken))}
                  >
                    {registering ? 'Saving registration…' : supabaseEnabled ? 'Confirm registration' : 'Get digital event pass'}
                    {!registering && <ArrowRight size={15} strokeWidth={1.5} />}
                  </button>
                </form>
              )}
            </div>
          </div>
      )}

      {/* Secure Attendee Pass & Payment Verification Status Lookup */}
      {statusLookupOpen && (
          <div
            className="modal-backdrop"
            onClick={() => setStatusLookupOpen(false)}
          >
            <div
              className="event-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Check event ticket and payment status"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                className="modal-close"
                aria-label="Close pass status lookup"
                onClick={() => setStatusLookupOpen(false)}
              >
                <X size={16} strokeWidth={1.5} />
              </button>

              {lookupResult ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <Suspense fallback={<div className="route-loading" role="status">Loading event pass…</div>}>
                    <DigitalPassCard
                      attendee={lookupResult}
                    onRefreshStatus={
                      supabaseEnabled
                        ? () => {
                            const emailToCheck = resolveRecoverableEmail(lookupResult, {
                              authUserEmail: lookupEmail.trim() || user?.email,
                              currentUserId: user?.id,
                            })
                            setTicketRefreshing(true)
                            void loadPublicData()
                              .then(({ lookupEventTicketStatus }) =>
                                lookupEventTicketStatus(lookupResult.ticketCode, emailToCheck),
                              )
                              .then((row) => {
                                const updated = ticketStatusToAttendee(row)
                                setLookupResult(updated)
                                setAttendees((prev) => mergeRecoveredAttendees(prev, [updated]))
                              })
                              .catch((caught: unknown) =>
                                setLookupError(
                                  caught instanceof Error
                                    ? caught.message
                                    : 'Registration status could not be checked right now.',
                                ),
                              )
                              .finally(() => setTicketRefreshing(false))
                          }
                        : undefined
                    }
                    refreshing={ticketRefreshing}
                    onDone={() => setStatusLookupOpen(false)}
                  />
                  {supabaseEnabled &&
                    lookupResult.paymentStatus === 'payment_pending' &&
                    !lookupResult.upiTransactionRef &&
                    (lookupResult.amountPaise ?? 0) > 0 && (
                      <button
                        type="button"
                        className="solid-button"
                        onClick={() => {
                          setStatusLookupOpen(false)
                          const matchingEvent =
                            upcoming.find((ev) => ev.id === lookupResult.eventId) ?? upcoming[0]
                          if (matchingEvent) {
                            setSelectedEvent(matchingEvent)
                          }
                          setPendingPayment({
                            id: lookupResult.id,
                            ticketCode: lookupResult.ticketCode,
                            email: lookupEmail.trim().toLowerCase() || lookupResult.email,
                            amountPaise: lookupResult.amountPaise ?? 0,
                            eventName: lookupResult.eventName,
                          })
                          setUpiSubmitted(false)
                          setUpiTransactionRef('')
                        }}
                      >
                        Complete UPI Payment &amp; Submit UTR <ArrowRight size={15} strokeWidth={1.5} />
                      </button>
                    )}
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => {
                      setLookupResult(null)
                      setLookupError('')
                    }}
                  >
                    Check another registration
                  </button>
                  </Suspense>
                </div>
              ) : (
                <form
                  className="modal-form"
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (lookupLoading) return
                    setLookupLoading(true)
                    setLookupError('')
                    if (!supabaseEnabled) {
                      const cleanCode = lookupTicketCode.trim().toLowerCase()
                      const cleanEmail = lookupEmail.trim().toLowerCase()
                      const localMatch = attendees.find(
                        (a) =>
                          a.ticketCode.toLowerCase() === cleanCode &&
                          a.email.trim().toLowerCase() === cleanEmail,
                      )
                      if (localMatch) {
                        setLookupResult(localMatch)
                      } else {
                        setLookupError('No matching registration was found for that ticket ID and email.')
                      }
                      setLookupLoading(false)
                      return
                    }
                    void loadPublicData()
                      .then(({ lookupEventTicketStatus }) =>
                        lookupEventTicketStatus(lookupTicketCode, lookupEmail),
                      )
                      .then((row) => {
                        const recovered = ticketStatusToAttendee(row)
                        saveTicketRecoveryRef({
                          registrationId: recovered.id,
                          eventId: recovered.eventId,
                          ticketCode: recovered.ticketCode,
                          email: lookupEmail.trim().toLowerCase(),
                          ownerUserId: user?.id,
                        })
                        setLookupResult(recovered)
                        setAttendees((prev) => mergeRecoveredAttendees(prev, [recovered]))
                      })
                      .catch((caught: unknown) =>
                        setLookupError(
                          caught instanceof Error
                            ? caught.message
                            : 'Registration status could not be checked right now.',
                        ),
                      )
                      .finally(() => setLookupLoading(false))
                  }}
                >
                  <span className="eyebrow">Pass &amp; payment verification</span>
                  <h3>Check ticket status</h3>
                  <p className="modal-meta">
                    Enter your Registration Reference / Ticket ID and registered email to inspect your payment status or
                    view your verified QR pass.
                  </p>
                  {lookupError && (
                    <>
                      <p className="registration-error" role="alert">{lookupError}</p>
                      <SupportContactBlock variant="inline" />
                    </>
                  )}
                  <label>
                    Ticket ID / Reference ID
                    <input
                      required
                      placeholder="e.g. 9b1deb4d-3b7d-4bad-..."
                      value={lookupTicketCode}
                      onChange={(e) => setLookupTicketCode(e.target.value)}
                    />
                  </label>
                  <label>
                    Registered email
                    <input
                      required
                      type="email"
                      placeholder="you@domain.com"
                      value={lookupEmail}
                      onChange={(e) => setLookupEmail(e.target.value)}
                    />
                  </label>
                  <button type="submit" className="solid-button" disabled={lookupLoading}>
                    {lookupLoading ? 'Checking status…' : 'Verify registration status'}
                    {!lookupLoading && <ArrowRight size={15} strokeWidth={1.5} />}
                  </button>
                </form>
              )}
            </div>
          </div>
      )}

      {/* Event Photo Gallery & Upload Modal */}
      {galleryTarget && (
        <FeatureBoundary feature="eventGallery" silent>
          <Suspense fallback={null}>
            <EventGalleryModal
              target={galleryTarget}
              media={getMediaForEvent(galleryTarget.eventId)}
              isAdmin={isAdmin && galleryTarget.eventId !== '__photo-wall__'}
              onClose={() => setGalleryTarget(null)}
              onAddMedia={handleAddMedia}
              onRemoveMedia={handleRemoveMedia}
            />
          </Suspense>
        </FeatureBoundary>
      )}

      {/* Admin Door Check-in Desk */}
      {isAdmin && checkInOpen && (
        <FeatureBoundary feature="events">
          <Suspense fallback={null}>
            <CheckInDesk
              open
              events={supabaseEnabled
                ? adminEvents
                  .filter((event) => event.content_status === 'published' && event.registration_status !== 'completed')
                  .map((event) => ({
                    id: event.id,
                    name: event.name,
                    date: event.date_label,
                    venue: event.venue,
                  }))
                : upcoming.map((event) => ({
                  id: event.id,
                  name: event.name,
                  date: event.date,
                  venue: event.venue,
                }))}
              attendees={attendees}
              loadError={attendeesError}
              onClose={() => setCheckInOpen(false)}
              onCheckInByCode={handleCheckInByCode}
              onToggleCheckIn={handleToggleCheckIn}
              onAddAttendee={addAdminAttendee}
              onReviewPayment={handleReviewPayment}
            />
          </Suspense>
        </FeatureBoundary>
      )}

      {/* Admin Content Workflow Drawer */}
      {!supabaseEnabled && adminOpen && (
          <div
            className="modal-backdrop admin-backdrop"
            onClick={() => setAdminOpen(false)}
          >
            <aside
              className="admin-drawer"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="admin-drawer-head">
                <div>
                  <span className="eyebrow">Content workflow</span>
                  <h3>Manage events</h3>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setAdminOpen(false)}
                  aria-label="Close manager"
                >
                  <X size={16} strokeWidth={1.5} />
                </button>
              </div>

              {!isAdmin ? (
                <div className="admin-add-form" role="alert">
                  <p className="admin-hint">{adminDeniedMessage}</p>
                </div>
              ) : (
                <>
                  <p className="admin-hint">
                    Add events, cycle statuses, or upload pictures to past events. Export JSON to save into{' '}
                    <code>src/data/events.ts</code>.
                  </p>

                  <div className="admin-actions-bar">
                    <button
                      type="button"
                      className="solid-button"
                      onClick={() => {
                        setAdminOpen(false)
                        void openCheckInDesk()
                      }}
                    >
                      <QrCode size={14} strokeWidth={1.5} /> Open check-in desk
                    </button>
                    <button type="button" className="outline-button" onClick={copyJson}>
                      <Copy size={14} strokeWidth={1.5} /> {copied ? 'Copied JSON' : 'Copy events JSON'}
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => {
                        if (!window.confirm('Reset all local event edits to the default catalog?')) return
                        setUpcoming(defaultUpcomingEvents)
                        setPast(defaultPastEvents)
                      }}
                    >
                      <RotateCcw size={14} strokeWidth={1.5} /> Reset
                    </button>
                  </div>

                  {posterError && (
                    <div className="upload-feedback error" role="alert">
                      <AlertCircle size={15} strokeWidth={1.6} />
                      <span>{posterError}</span>
                    </div>
                  )}

                  <div className="admin-existing-list">
                    {past.map((pe) => (
                      <div key={pe.id} className="admin-item">
                        <div>
                          <strong>{pe.name}</strong>
                          <small>{pe.media.length} pictures</small>
                        </div>
                        <button
                          type="button"
                          className="outline-button"
                          onClick={() => {
                            setAdminOpen(false)
                            setGalleryTarget({
                              eventId: pe.id,
                              eventName: pe.name,
                              eventDate: pe.date,
                            })
                          }}
                        >
                          <Camera size={14} strokeWidth={1.5} /> Add pictures
                        </button>
                      </div>
                    ))}
                    {upcoming.map((ev) => (
                      <div key={ev.id} className="admin-item">
                        <div className="admin-item-lead">
                          <div className="admin-poster-thumb">
                            {ev.posterImage ? (
                              <img
                                src={ev.posterImage}
                                alt={`${ev.name} banner`}
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none'
                                }}
                              />
                            ) : (
                              <ImagePlus size={14} strokeWidth={1.5} />
                            )}
                          </div>
                          <div>
                            <strong>{ev.name}</strong>
                            <small>
                              {ev.date}
                              {uploadingPosterId === ev.id
                                ? ' · Uploading…'
                                : ev.posterImage
                                  ? ' · Banner set'
                                  : ''}
                            </small>
                          </div>
                        </div>
                        <div className="admin-item-controls">
                          <label
                            className={`icon-button admin-upload-btn ${uploadingPosterId === ev.id ? 'is-busy' : ''}`}
                            title={ev.posterImage ? 'Change banner image' : 'Upload banner image'}
                            aria-label={`Upload banner for ${ev.name}`}
                          >
                            {uploadingPosterId === ev.id ? (
                              <Loader2 size={14} className="spin-icon" />
                            ) : (
                              <Camera size={14} strokeWidth={1.5} />
                            )}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              disabled={uploadingPosterId === ev.id}
                              hidden
                              onChange={(e) => void handleExistingPosterUpload(ev.id, e.currentTarget)}
                            />
                          </label>
                          {ev.posterImage && (
                            <button
                              type="button"
                              className="icon-button"
                              disabled={uploadingPosterId === ev.id}
                              title="Remove banner image"
                              aria-label={`Remove banner for ${ev.name}`}
                              onClick={() => void updateEventPoster(ev.id, undefined)}
                            >
                              <X size={14} strokeWidth={1.5} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-button"
                            title="Add or manage event photos"
                            aria-label={`Manage photos for ${ev.name}`}
                            onClick={() => {
                              setAdminOpen(false)
                              setGalleryTarget({
                                eventId: ev.id,
                                eventName: ev.name,
                                eventDate: ev.date,
                              })
                            }}
                          >
                            <ImagePlus size={14} strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            className={`status ${statusClass(ev.status)}`}
                            onClick={() => cycleStatus(ev.id)}
                            title="Click to cycle status"
                          >
                            {formatStatusLabel(ev.status)}
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            onClick={() => removeEvent(ev.id)}
                            aria-label={`Remove ${ev.name}`}
                          >
                            <Trash2 size={14} strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form className="admin-add-form" onSubmit={addEvent}>
                    <h4>
                      <Plus size={14} strokeWidth={1.5} /> Add upcoming event
                    </h4>
                    <input
                      required
                      placeholder="Event name"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                    />
                    <div className="admin-two-col">
                      <input
                        placeholder="Date (YYYY-MM-DD)"
                        value={newDate}
                        onChange={(e) => setNewDate(e.target.value)}
                      />
                      <input
                        placeholder="Time (e.g. 5:00 PM IST)"
                        value={newTime}
                        onChange={(e) => setNewTime(e.target.value)}
                      />
                    </div>
                    <div className="admin-two-col">
                      <select
                        value={newFormat}
                        onChange={(e) =>
                          setNewFormat(e.target.value as 'In-Person' | 'Online' | 'Hybrid')
                        }
                      >
                        <option value="In-Person">In-Person</option>
                        <option value="Online">Online</option>
                        <option value="Hybrid">Hybrid</option>
                      </select>
                      <select
                        value={newStatus}
                        onChange={(e) => setNewStatus(e.target.value as RegistrationStatus)}
                      >
                        <option value="OPEN">Open</option>
                        <option value="COMING SOON">Coming soon</option>
                        <option value="CLOSED">Closed</option>
                      </select>
                    </div>
                    <input
                      placeholder="Venue or platform"
                      value={newVenue}
                      onChange={(e) => setNewVenue(e.target.value)}
                    />
                    <input
                      placeholder="Registration deadline (optional)"
                      value={newDeadline}
                      onChange={(e) => setNewDeadline(e.target.value)}
                    />
                    <input
                      placeholder="Official registration URL (https://...)"
                      value={newUrl}
                      onChange={(e) => setNewUrl(e.target.value)}
                    />
                    <div className="admin-two-col">
                      <input
                        placeholder="Banner image URL (optional)"
                        value={newPosterImage}
                        onChange={(e) => {
                          setPosterError('')
                          setNewPosterImage(e.target.value)
                        }}
                      />
                      <label className="outline-button upload-label">
                        {newPosterUploading ? (
                          <Loader2 size={14} className="spin-icon" />
                        ) : (
                          <Camera size={14} strokeWidth={1.5} />
                        )}{' '}
                        {newPosterUploading
                          ? 'Uploading…'
                          : newPosterImage
                            ? 'Replace banner'
                            : 'Upload banner'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={newPosterUploading}
                          hidden
                          onChange={(e) => void handleNewPosterUpload(e.currentTarget)}
                        />
                      </label>
                    </div>
                    {newPosterImage.trim() && (
                      <div className="admin-poster-preview-box">
                        {!isValidImageUrl(newPosterImage) || newPosterPreviewStatus === 'error' ? (
                          <div className="admin-poster-preview-status is-error">
                            <ImageOff size={15} />
                            <span>Could not load banner preview</span>
                          </div>
                        ) : newPosterPreviewStatus === 'loading' ? (
                          <div className="admin-poster-preview-status">
                            <Loader2 size={15} className="spin-icon" />
                            <span>Loading preview…</span>
                          </div>
                        ) : (
                          <img src={newPosterImage.trim()} alt="New event banner preview" />
                        )}
                        <button
                          type="button"
                          className="admin-poster-clear"
                          onClick={() => setNewPosterImage('')}
                          aria-label="Clear banner image"
                          title="Clear banner image"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    )}
                    <textarea
                      rows={2}
                      placeholder="Short event description"
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                    />
                    <button type="submit" className="solid-button">
                      Add event <Plus size={15} strokeWidth={1.5} />
                    </button>
                  </form>
                </>
              )}
            </aside>
          </div>
      )}

      {supabaseEnabled && isAdmin && adminDrawerOpen && (
        <Suspense fallback={null}>
          <EventAdminDrawer
            open
            isAdmin={isAdmin}
            userId={user?.id ?? null}
            events={adminEvents}
            loadError={adminEventsError}
            onClose={() => setAdminDrawerOpen(false)}
            onEventsLoaded={(records) => {
              setAdminEvents(records)
              setAdminEventsError('')
            }}
            onDataChanged={handleAdminDataChanged}
            onOpenGallery={(target) => {
              setAdminDrawerOpen(false)
              setGalleryTarget(target)
            }}
            onOpenCheckIn={() => void openCheckInDesk()}
          />
        </Suspense>
      )}
    </>
  )
}
