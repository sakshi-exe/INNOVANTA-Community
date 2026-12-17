import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowRight,
  Award,
  CalendarDays,
  Camera,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  ImageOff,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  QrCode,
  RotateCcw,
  Settings2,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  ATTENDEES_STORAGE_KEY,
  defaultAttendees,
  generateTicketCode,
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
import { isValidImageUrl, probeImageLoad, uploadEventImage } from '../lib/imageUpload'
import {
  checkInEventAttendee,
  createAdminEventRegistration,
  fetchEventRegistrations,
  fetchPublicEvents,
  registerEventAttendee,
  saveEventMedia,
  saveEventPoster,
  setEventAttendeeCheckIn,
  submitEventUpiUtr,
} from '../lib/publicData'
import { fetchAdminEvents } from '../lib/adminData'
import {
  fetchDriveGalleryItems,
  getConfiguredDriveGalleryUrl,
  matchDriveItemsToEvent,
  mergeEventMedia,
  type DriveGalleryItem,
} from '../lib/driveGallery'
import { fetchSiteSetting, SITE_SETTINGS_UPDATED_EVENT } from '../lib/siteSettings'
import {
  buildUpiPaymentUri,
  defaultUpiPaymentConfig,
  validateUpiUtr,
  type EventFeesMap,
  type UpiPaymentConfig,
} from '../lib/upiPayments'
import { isSupabaseConfigured } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { CheckInDesk } from './CheckInDesk'
import { DigitalPassCard } from './DigitalPassCard'
import { EventAdminDrawer } from './EventAdminDrawer'
import { EventCalendar } from './EventCalendar'
import { EventGalleryModal, type GalleryTarget } from './EventGalleryModal'
import { EventPosterVisual } from './EventPosterVisual'
import { FeatureBoundary } from './FeatureBoundary'
import { PastEventSlideshow } from './PastEventSlideshow'
import { QrCodeSvg } from './QrCodeSvg'
import { TurnstileChallenge } from './TurnstileChallenge'
import { resolveAdminAccess } from '../auth/identity'

const STORAGE_KEY = 'innovanta-events-v1'
const PAST_STORAGE_KEY = 'innovanta-events-past-v1'

type TimelineFilter = 'All' | 'Upcoming' | 'Past'
type StatusFilter = 'All' | RegistrationStatus

export function EventsPage({
  PageTitle,
  isAuthenticated,
  onRequireLogin,
}: {
  PageTitle: React.ComponentType<{
    eyebrow: string
    script?: string
    title: string
    intro: string
    children?: React.ReactNode
  }>
  isAuthenticated?: boolean
  onRequireLogin?: () => void
}) {
  const supabaseEnabled = isSupabaseConfigured()
  const { profile, user, loading: authLoading, configured, error: authError } = useAuth()
  const canRegister = isAuthenticated !== undefined ? isAuthenticated : Boolean(user)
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
  const [registrationError, setRegistrationError] = useState('')
  const [registering, setRegistering] = useState(false)
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileError, setTurnstileError] = useState('')
  const [turnstileResetKey, setTurnstileResetKey] = useState(0)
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
  const [adminEvents, setAdminEvents] = useState<Awaited<ReturnType<typeof fetchAdminEvents>>>([])
  const [adminEventsError, setAdminEventsError] = useState('')
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false)
  const [galleryTarget, setGalleryTarget] = useState<GalleryTarget | null>(null)
  const [driveItems, setDriveItems] = useState<DriveGalleryItem[]>([])
  const [upiConfig, setUpiConfig] = useState<UpiPaymentConfig>(defaultUpiPaymentConfig)
  const [eventFees, setEventFees] = useState<EventFeesMap>({})
  const [regUtr, setRegUtr] = useState('')
  const [adminOpen, setAdminOpen] = useState(false)
  const [eventsLoading, setEventsLoading] = useState(supabaseEnabled)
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
      else if (selectedEvent) setSelectedEvent(null)
      else if (adminDrawerOpen) setAdminDrawerOpen(false)
      else if (adminOpen) setAdminOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [galleryTarget, checkInOpen, selectedEvent, adminDrawerOpen, adminOpen])

  useEffect(() => {
    let cancelled = false
    const loadDriveGallery = async () => {
      let endpoint = getConfiguredDriveGalleryUrl()
      if (!endpoint && supabaseEnabled) {
        const stored = await fetchSiteSetting<string>('drive_gallery_url', '')
        endpoint = getConfiguredDriveGalleryUrl(stored)
      }
      if (!endpoint) return
      const items = await fetchDriveGalleryItems(endpoint)
      if (!cancelled && items.length > 0) {
        setDriveItems(items)
      }
    }
    void loadDriveGallery()

    const loadPaymentSettings = async () => {
      if (!supabaseEnabled) return
      const [cfg, fees] = await Promise.all([
        fetchSiteSetting<UpiPaymentConfig>('upi_payment_config', defaultUpiPaymentConfig),
        fetchSiteSetting<EventFeesMap>('event_fees', {}),
      ])
      if (!cancelled) {
        if (cfg && typeof cfg.upiId === 'string') setUpiConfig(cfg)
        if (fees && typeof fees === 'object') setEventFees(fees)
      }
    }
    void loadPaymentSettings()

    const handleSettingsUpdate = () => {
      void loadPaymentSettings()
    }
    window.addEventListener(SITE_SETTINGS_UPDATED_EVENT, handleSettingsUpdate)

    return () => {
      cancelled = true
      window.removeEventListener(SITE_SETTINGS_UPDATED_EVENT, handleSettingsUpdate)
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
    void fetchPublicEvents()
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

  const getEventPaymentInfo = (eventItem: UpcomingEvent) => {
    const entry = eventFees[eventItem.id]
    const feeInr = Math.max(0, Number(entry?.feeInr ?? 0) || 0)
    const upiId = (entry?.upiId ?? upiConfig.upiId ?? '').trim()
    const payeeName = (entry?.payeeName ?? upiConfig.payeeName ?? 'INNOVANTA').trim() || 'INNOVANTA'
    const upiUri =
      feeInr > 0 && upiId
        ? buildUpiPaymentUri({
            upiId,
            payeeName,
            amountInr: feeInr,
            transactionNote: eventItem.name,
          })
        : ''
    return { feeInr, upiId, payeeName, upiUri }
  }

  const closeRegistration = () => {
    setSelectedEvent(null)
    setIssuedPass(null)
    setRegistrationError('')
    setRegUtr('')
    setTurnstileToken('')
    setTurnstileError('')
    setTurnstileResetKey((current) => current + 1)
  }

  const handleRegistration = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedEvent) return

    const paymentInfo = getEventPaymentInfo(selectedEvent)
    const requiresUpiPayment = paymentInfo.feeInr > 0 && Boolean(paymentInfo.upiId)
    if (requiresUpiPayment) {
      const utrError = validateUpiUtr(regUtr)
      if (utrError) {
        setRegistrationError(utrError)
        return
      }
    }

    if (supabaseEnabled && !turnstileToken) {
      setTurnstileError('Complete the security verification before registering.')
      return
    }

    setRegistering(true)
    setRegistrationError('')
    setTurnstileError('')
    try {
      const cleanUtr = regUtr.trim()
      const utrTag = requiresUpiPayment ? `[UPI UTR: ${cleanUtr} | ₹${paymentInfo.feeInr}]` : ''
      const combinedInterest = utrTag
        ? [regInterest.trim(), utrTag].filter(Boolean).join(' ').slice(0, 500)
        : regInterest.trim()

      if (supabaseEnabled) {
        let record = await registerEventAttendee({
          eventId: selectedEvent.id,
          name: regName.trim(),
          email: regEmail.trim(),
          interest: combinedInterest,
          details: { phone: regPhone, college: regCollege, city: regCity, course: regCourse, academic_year: regYear, linkedin_url: regLinkedIn, referral_source: regReferral },
          turnstileToken,
        })
        if (requiresUpiPayment) {
          const updated = await submitEventUpiUtr(
            record.ticket_code,
            cleanUtr,
            Math.round(paymentInfo.feeInr * 100),
          )
          if (updated) record = updated
        }
        setIssuedPass(toAttendee(record, {
          id: selectedEvent.id,
          name: selectedEvent.name,
          date: selectedEvent.date,
          venue: selectedEvent.venue,
        }))
      } else {
        const created = registerAttendee({
          eventId: selectedEvent.id,
          name: regName.trim(),
          email: regEmail.trim(),
          interest: combinedInterest || undefined,
        })
        if (requiresUpiPayment) {
          created.paymentStatus = 'payment_pending'
          created.paymentId = cleanUtr
          created.amountPaise = Math.round(paymentInfo.feeInr * 100)
        }
        setIssuedPass(created)
      }
      setRegName('')
      setRegEmail('')
      setRegInterest('')
      setRegUtr('')
      setRegPhone('')
      setRegCollege('')
      setRegCity('')
      setRegCourse('')
      setRegYear('')
      setRegLinkedIn('')
      setRegReferral('')
    } catch (caught) {
      setRegistrationError(
        caught instanceof Error
          ? caught.message
          : 'Registration could not be saved. Please try again later.',
      )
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
        venue: record.venue,
      }
    }
    const event = [...upcoming, ...past].find((item) => item.id === eventId)
    return event
      ? { id: event.id, name: event.name, date: event.date, venue: event.venue }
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

  const handleCheckInByCode = async (code: string): Promise<Attendee> => {
    if (supabaseEnabled) {
      if (!isAdmin) throw new Error('Admin access is required to check in attendees.')
      const record = await checkInEventAttendee(code)
      const attendee = toAttendee(record, eventDetails(record.event_id))
      setAttendees((current) => current.map((item) => item.id === attendee.id ? attendee : item))
      return attendee
    }
    const normalized = code.trim().toUpperCase()
    const match = attendees.find((a) => a.ticketCode.toUpperCase() === normalized)
    if (!match) throw new Error(`No pass found for ticket ${normalized}.`)
    const updated = match.status === 'CHECKED_IN'
      ? match
      : { ...match, status: 'CHECKED_IN' as const, checkedInAt: new Date().toISOString() }
    setAttendees((prev) => prev.map((attendee) => attendee.id === match.id ? updated : attendee))
    return updated
  }

  const handleToggleCheckIn = async (id: string, checkedIn: boolean): Promise<Attendee> => {
    if (supabaseEnabled) {
      if (!isAdmin) throw new Error('Admin access is required to update attendee check-in.')
      const record = await setEventAttendeeCheckIn(id, checkedIn)
      const attendee = toAttendee(record, eventDetails(record.event_id))
      setAttendees((current) => current.map((item) => item.id === attendee.id ? attendee : item))
      return attendee
    }
    const currentAttendee = attendees.find((attendee) => attendee.id === id)
    if (!currentAttendee) throw new Error('Attendee record was not found.')
    const updated = {
      ...currentAttendee,
      status: checkedIn ? 'CHECKED_IN' as const : 'CONFIRMED' as const,
      checkedInAt: checkedIn ? new Date().toISOString() : undefined,
    }
    setAttendees((prev) =>
      prev.map((attendee) => attendee.id === id ? updated : attendee),
    )
    return updated
  }

  const addAdminAttendee = async (payload: { eventId: string; name: string; email: string }) => {
    if (!isAdmin) throw new Error('Admin access is required to issue attendee passes.')
    if (!supabaseEnabled) return registerAttendee(payload)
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
      setAdminEvents(await fetchAdminEvents())
    } catch (caught) {
      setAdminEventsError(caught instanceof Error ? caught.message : 'Events could not be loaded.')
    }
  }

  const handleAdminDataChanged = async () => {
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

  const getMediaForEvent = (eventId: string): EventMediaItem[] => {
    const pastIdx = past.findIndex((p) => p.id === eventId)
    if (pastIdx >= 0) return getMergedPastMedia(past[pastIdx], pastIdx)
    const upMatch = upcoming.find((u) => u.id === eventId)
    return upMatch?.media ?? []
  }

  const handleAddMedia = async (eventId: string, items: EventMediaItem[]) => {
    const existing = getMediaForEvent(eventId)
    const nextMedia = [...existing, ...items]

    if (supabaseEnabled) {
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

  return (
    <>
    <PageTitle
      eyebrow="Events"
      script="Moments and memories"
      title="Gatherings that move ideas forward"
      intro="Centralized event details, official registrations, and highlights from across the INNOVANTA ecosystem."
    >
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
                <motion.span
                  layoutId="events-timeline-pill"
                  className="filter-pill-bg"
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                />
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
              setTimeline('Past')
              window.setTimeout(() => {
                document
                  .getElementById('past-events')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }, 60)
            }}
          >
            <Camera size={15} strokeWidth={1.5} /> Past events &amp; photos ({past.length})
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
          onRegister={(ev) => {
            if (!canRegister) {
              onRequireLogin?.()
              return
            }
            setIssuedPass(null)
            setRegistrationError('')
            setTurnstileError('')
            setSelectedEvent(ev)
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
            ) : filteredUpcoming.map((event, i) => {
              const existingPass = attendees.find(
                (a) =>
                  a.eventId === event.id &&
                  !defaultAttendees.some((d) => d.id === a.id),
              )
              return (
              <article className="event-row" key={event.id}>
                <EventPosterVisual
                  name={event.name}
                  category={event.category}
                  format={event.format}
                  posterTag={event.posterTag}
                  posterImage={event.posterImage}
                  variantIndex={i}
                  onClick={
                    (event.media?.length ?? 0) > 0 || isAdmin
                      ? () =>
                          setGalleryTarget({
                            eventId: event.id,
                            eventName: event.name,
                            eventDate: event.date,
                          })
                      : undefined
                  }
                />

                <div className="event-row-info">
                  <div className="event-badges">
                    <span className={`status ${statusClass(event.status)}`}>
                      {formatStatusLabel(event.status)}
                    </span>
                    <span className="format-chip">
                      <Globe size={14} strokeWidth={1.5} /> {event.format}
                    </span>
                    {(() => {
                      const payInfo = getEventPaymentInfo(event)
                      if (payInfo.feeInr > 0 && payInfo.upiId) {
                        return (
                          <span className="format-chip">
                            ₹{payInfo.feeInr} · UPI QR
                          </span>
                        )
                      }
                      return null
                    })()}
                  </div>

                  <h2>{event.name}</h2>
                  <p className="event-desc">{event.description}</p>

                  <div className="event-meta-grid">
                    <p>
                      <CalendarDays size={16} strokeWidth={1.5} /> {event.date} · {event.time}
                    </p>
                    <p>
                      <MapPin size={16} strokeWidth={1.5} /> {event.venue}
                    </p>
                    {event.registrationDeadline && (
                      <p className="deadline-row">
                        <Clock size={16} strokeWidth={1.5} /> Deadline: {event.registrationDeadline}
                      </p>
                    )}
                  </div>

                  {((event.media?.length ?? 0) > 0 || isAdmin) && (
                    <div className="event-below-actions">
                      <button
                        type="button"
                        className="outline-button"
                        onClick={() =>
                          setGalleryTarget({
                            eventId: event.id,
                            eventName: event.name,
                            eventDate: event.date,
                          })
                        }
                      >
                        <Camera size={15} strokeWidth={1.5} />{' '}
                        {isAdmin ? 'Manage event photos' : 'View event photos'} (
                        {event.media?.length ?? 0})
                      </button>
                    </div>
                  )}
                </div>

                <div className="event-cta-col">
                  {event.status === 'OPEN' ? (
                    !canRegister ? (
                      <button
                        type="button"
                        className="solid-button"
                        onClick={() => onRequireLogin?.()}
                      >
                        Log in to register <ArrowRight size={15} strokeWidth={1.5} />
                      </button>
                    ) : event.registrationUrl && event.registrationUrl !== 'https://forms.gle/' ? (
                      <a
                        className="solid-button"
                        href={event.registrationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Register now <ExternalLink size={15} strokeWidth={1.5} />
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="solid-button"
                        onClick={() => {
                          setIssuedPass(null)
                          setRegistrationError('')
                          setTurnstileError('')
                          setSelectedEvent(event)
                        }}
                      >
                        Register now <ArrowRight size={15} strokeWidth={1.5} />
                      </button>
                    )
                  ) : (
                    <button type="button" className="outline-button" disabled>
                      {event.status === 'CLOSED' ? 'Registration closed' : 'Coming soon'}
                    </button>
                  )}
                  {existingPass && (
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => {
                        setIssuedPass(existingPass)
                        setSelectedEvent(event)
                      }}
                    >
                      <QrCode size={14} strokeWidth={1.5} /> View my pass
                    </button>
                  )}
                  {event.registrationPlatform && (
                    <span className="platform-note">via {event.registrationPlatform}</span>
                  )}
                </div>
              </article>
              )
            })}
          </div>
        </section>
      )}

      {/* Section 4.3 — Past Events & Photo Archive */}
      {(timeline === 'All' || timeline === 'Past') && (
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
              return (
              <motion.article
                key={item.id}
                className="past-event-card"
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{ duration: 0.48, delay: Math.min(idx * 0.06, 0.24), ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="past-header">
                  <div>
                    <span className="eyebrow">
                      {item.date} · {item.venue}
                    </span>
                    <h3>{item.name}</h3>
                  </div>
                  <span className="status closed">Completed</span>
                </div>

                <p className="past-description">{item.description}</p>

                {mergedMedia.length > 0 && (
                  <PastEventSlideshow
                    eventName={item.name}
                    media={mergedMedia}
                    onOpenGallery={() =>
                      setGalleryTarget({
                        eventId: item.id,
                        eventName: item.name,
                        eventDate: item.date,
                      })
                    }
                  />
                )}

                <div className="past-photo-cta-row">
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() =>
                      setGalleryTarget({
                        eventId: item.id,
                        eventName: item.name,
                        eventDate: item.date,
                      })
                    }
                  >
                    <Camera size={15} strokeWidth={1.5} />{' '}
                    {isAdmin ? 'Manage event photos' : 'View event photos'} ({mergedMedia.length})
                  </button>
                </div>

                <div className="past-columns">
                  <div className="past-col">
                    <h4>Key highlights</h4>
                    <ul>
                      {item.highlights.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="past-col">
                    <h4>
                      <Users size={15} strokeWidth={1.5} /> Speakers and communities
                    </h4>
                    <div className="tag-group">
                      {[...item.speakers, ...item.collaborators, ...item.communities].map((tag) => (
                        <span key={tag} className="meta-tag">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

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
                </div>
              </motion.article>
              )
            })}
          </div>
        </section>
      )}
    </PageTitle>

      {/* Registration Modal */}
      <AnimatePresence>
        {selectedEvent && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeRegistration}
          >
            <motion.div
              className="event-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`Register for ${selectedEvent.name}`}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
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
              {issuedPass ? (
                <DigitalPassCard
                  attendee={issuedPass}
                  onDone={() => {
                    closeRegistration()
                  }}
                />
              ) : (
                <form className="modal-form" onSubmit={(event) => void handleRegistration(event)}>
                  <span className="eyebrow">
                    Official registration · {selectedEvent.format}
                  </span>
                  <h3>{selectedEvent.name}</h3>
                  <p className="modal-meta">
                    {selectedEvent.date} · {selectedEvent.time}
                  </p>
                  {registrationError && <p className="registration-error" role="alert">{registrationError}</p>}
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
                    College / Institution
                    <input maxLength={180} autoComplete="organization" placeholder="Your college" value={regCollege} onChange={(e) => setRegCollege(e.target.value)} />
                  </label>
                  <label>
                    City
                    <input maxLength={120} autoComplete="address-level2" placeholder="Your city" value={regCity} onChange={(e) => setRegCity(e.target.value)} />
                  </label>
                  <label>
                    Course / Branch
                    <input maxLength={160} placeholder="e.g. CSE - AI & ML" value={regCourse} onChange={(e) => setRegCourse(e.target.value)} />
                  </label>
                  <label>
                    Academic year
                    <input maxLength={40} placeholder="e.g. 2nd Year" value={regYear} onChange={(e) => setRegYear(e.target.value)} />
                  </label>
                  <label>
                    LinkedIn profile
                    <input type="url" maxLength={500} placeholder="https://linkedin.com/in/..." value={regLinkedIn} onChange={(e) => setRegLinkedIn(e.target.value)} />
                  </label>
                  <label>
                    How did you hear about INNOVANTA?
                    <input maxLength={160} placeholder="Instagram, friends, college..." value={regReferral} onChange={(e) => setRegReferral(e.target.value)} />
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
                  {(() => {
                    const payInfo = getEventPaymentInfo(selectedEvent)
                    if (payInfo.feeInr <= 0 || !payInfo.upiId || !payInfo.upiUri) return null
                    return (
                      <div className="upi-payment-box">
                        <div className="upi-payment-head">
                          <span className="eyebrow">UPI PAYMENT · 0% FEE</span>
                          <strong>₹{payInfo.feeInr} Registration Fee</strong>
                          <small>
                            Scan with GPay, PhonePe, Paytm, or any UPI app, then enter your 12-digit UTR below.
                          </small>
                        </div>
                        <div className="upi-payment-body">
                          <div className="upi-qr-frame">
                            <QrCodeSvg value={payInfo.upiUri} size={140} />
                          </div>
                          <div className="upi-payment-meta">
                            <div>
                              <span>Payee</span>
                              <strong>{payInfo.payeeName}</strong>
                            </div>
                            <div>
                              <span>UPI ID</span>
                              <code>{payInfo.upiId}</code>
                            </div>
                            <a className="outline-button" href={payInfo.upiUri}>
                              Open UPI App (₹{payInfo.feeInr})
                            </a>
                          </div>
                        </div>
                        <label>
                          UPI UTR / Transaction Reference ID
                          <input
                            required
                            maxLength={35}
                            placeholder="e.g. 435128904512"
                            value={regUtr}
                            onChange={(e) => setRegUtr(e.target.value)}
                          />
                        </label>
                      </div>
                    )
                  })()}
                  {supabaseEnabled && turnstileSiteKey ? (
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
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Event Photo Gallery & Upload Modal */}
      <FeatureBoundary feature="eventGallery" silent>
        <EventGalleryModal
          target={galleryTarget}
          media={galleryTarget ? getMediaForEvent(galleryTarget.eventId) : []}
          isAdmin={isAdmin}
          onClose={() => setGalleryTarget(null)}
          onAddMedia={handleAddMedia}
          onRemoveMedia={handleRemoveMedia}
        />
      </FeatureBoundary>

      {/* Admin Door Check-in Desk */}
      <FeatureBoundary feature="events">
        <CheckInDesk
          open={checkInOpen && isAdmin}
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
        />
      </FeatureBoundary>

      {/* Admin Content Workflow Drawer */}
      <AnimatePresence>
        {!supabaseEnabled && adminOpen && (
          <motion.div
            className="modal-backdrop admin-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setAdminOpen(false)}
          >
            <motion.aside
              className="admin-drawer"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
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
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {supabaseEnabled && (
        <EventAdminDrawer
          open={adminDrawerOpen}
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
      )}
    </>
  )
}
