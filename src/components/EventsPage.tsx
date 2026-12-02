import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  Award,
  CalendarDays,
  Camera,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  ImagePlus,
  Lock,
  MapPin,
  Plus,
  QrCode,
  RotateCcw,
  Settings2,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react'
import {
  ATTENDEES_STORAGE_KEY,
  defaultAttendees,
  generateTicketCode,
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
import { CheckInDesk } from './CheckInDesk'
import { DigitalPassCard } from './DigitalPassCard'
import { EventCalendar } from './EventCalendar'
import { EventGalleryModal, type GalleryTarget } from './EventGalleryModal'
import type { UserRole } from './AuthModal'

const STORAGE_KEY = 'innovanta-events-v1'
const PAST_STORAGE_KEY = 'innovanta-events-past-v1'
const ADMIN_SESSION_KEY = 'innovanta-admin-unlocked'
const ADMIN_PASSCODE = import.meta.env.VITE_ADMIN_PASSCODE || 'innovanta-admin'

type TimelineFilter = 'All' | 'Upcoming' | 'Past'
type StatusFilter = 'All' | RegistrationStatus

export function EventsPage({
  PageTitle,
  userRole,
}: {
  PageTitle: React.ComponentType<{
    eyebrow: string
    script?: string
    title: string
    intro: string
    children?: React.ReactNode
  }>
  userRole?: UserRole
}) {
  const [upcoming, setUpcoming] = useState<UpcomingEvent[]>(() => {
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
  const [attendees, setAttendees] = useState<Attendee[]>(() => {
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
  const [galleryTarget, setGalleryTarget] = useState<GalleryTarget | null>(null)
  const [adminOpen, setAdminOpen] = useState(false)
  const [isAdmin, setIsAdmin] = useState(() => {
    if (userRole === 'admin') return true
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true'
    } catch {
      return false
    }
  })

  useEffect(() => {
    if (userRole === 'admin') {
      setIsAdmin(true)
    } else if (userRole) {
      setIsAdmin(false)
    }
  }, [userRole])
  const [passcode, setPasscode] = useState('')
  const [authError, setAuthError] = useState('')
  const [copied, setCopied] = useState(false)

  // Admin form state
  const [newName, setNewName] = useState('')
  const [newDate, setNewDate] = useState('')
  const [newTime, setNewTime] = useState('')
  const [newFormat, setNewFormat] = useState<'In-Person' | 'Online' | 'Hybrid'>('In-Person')
  const [newVenue, setNewVenue] = useState('')
  const [newDeadline, setNewDeadline] = useState('')
  const [newStatus, setNewStatus] = useState<RegistrationStatus>('OPEN')
  const [newUrl, setNewUrl] = useState('')
  const [newPosterImage, setNewPosterImage] = useState('')
  const [newDesc, setNewDesc] = useState('')

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(upcoming))
    } catch {
      // ignore storage errors
    }
  }, [upcoming])

  useEffect(() => {
    try {
      localStorage.setItem(PAST_STORAGE_KEY, JSON.stringify(past))
    } catch {
      // ignore storage errors
    }
  }, [past])

  useEffect(() => {
    try {
      localStorage.setItem(ATTENDEES_STORAGE_KEY, JSON.stringify(attendees))
    } catch {
      // ignore storage errors
    }
  }, [attendees])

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

  const handleCheckInByCode = (code: string) => {
    const normalized = code.trim().toUpperCase()
    const match = attendees.find((a) => a.ticketCode.toUpperCase() === normalized)
    if (!match) {
      return { ok: false, message: `No pass found for ticket ${normalized}.` }
    }
    if (match.status === 'CHECKED_IN') {
      return { ok: true, message: `${match.name} (${match.ticketCode}) is already checked in.` }
    }
    setAttendees((prev) =>
      prev.map((a) =>
        a.id === match.id
          ? { ...a, status: 'CHECKED_IN', checkedInAt: new Date().toISOString() }
          : a,
      ),
    )
    return { ok: true, message: `Checked in ${match.name} (${match.ticketCode}).` }
  }

  const handleToggleCheckIn = (id: string) => {
    setAttendees((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status: a.status === 'CHECKED_IN' ? 'CONFIRMED' : 'CHECKED_IN',
              checkedInAt: a.status === 'CHECKED_IN' ? undefined : new Date().toISOString(),
            }
          : a,
      ),
    )
  }

  const handleAddMedia = (eventId: string, items: EventMediaItem[]) => {
    setPast((prev) =>
      prev.map((p) => (p.id === eventId ? { ...p, media: [...p.media, ...items] } : p)),
    )
    setUpcoming((prev) =>
      prev.map((u) => (u.id === eventId ? { ...u, media: [...(u.media ?? []), ...items] } : u)),
    )
  }

  const handleRemoveMedia = (eventId: string, mediaId: string) => {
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

  const getMediaForEvent = (eventId: string): EventMediaItem[] => {
    const pastMatch = past.find((p) => p.id === eventId)
    if (pastMatch) return pastMatch.media
    const upMatch = upcoming.find((u) => u.id === eventId)
    return upMatch?.media ?? []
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

  const updateEventPoster = (id: string, posterImage?: string) => {
    setUpcoming((prev) =>
      prev.map((ev) => (ev.id === id ? { ...ev, posterImage } : ev)),
    )
  }

  const handlePosterFile = (file: File | undefined, onLoaded: (dataUrl: string) => void) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoaded(reader.result)
    }
    reader.readAsDataURL(file)
  }

  const addEvent = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    const created: UpcomingEvent = {
      id: `${newName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
      name: newName.trim(),
      category: 'Community',
      posterTag: newDate.trim() || 'Upcoming',
      posterImage: newPosterImage.trim() || undefined,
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
          {isAdmin && (
            <button
              type="button"
              className="outline-button admin-trigger"
              onClick={() => setCheckInOpen(true)}
            >
              <QrCode size={16} strokeWidth={1.5} /> Check-in desk (
              {attendees.filter((a) => a.status === 'CHECKED_IN').length}/{attendees.length})
            </button>
          )}
          <button
            type="button"
            className="outline-button admin-trigger"
            onClick={() => setAdminOpen(true)}
          >
            <Settings2 size={16} strokeWidth={1.5} /> Manage events
          </button>
        </div>
      </div>

      {/* Interactive Event Calendar */}
      <EventCalendar
        upcoming={upcoming}
        past={past}
        onRegister={(ev) => {
          setIssuedPass(null)
          setSelectedEvent(ev)
        }}
        onOpenGallery={(target) => setGalleryTarget(target)}
      />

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
            {filteredUpcoming.map((event, i) => (
              <article
                className={`event-row ${event.posterImage ? 'has-banner' : ''}`}
                key={event.id}
              >
                <div className={`poster-card small poster-${i % 2} ${event.posterImage ? 'has-banner' : ''}`}>
                  <span className="poster-format-badge">{event.format}</span>
                  {event.posterImage ? (
                    <img
                      src={event.posterImage}
                      alt={`${event.name} banner`}
                      className="poster-banner-img"
                    />
                  ) : (
                    <>
                      <Camera size={22} strokeWidth={1.5} />
                      <span>{event.name}</span>
                      <small>{event.posterTag}</small>
                    </>
                  )}
                </div>

                <div className="event-row-info">
                  <div className="event-badges">
                    <span className={`status ${statusClass(event.status)}`}>
                      {formatStatusLabel(event.status)}
                    </span>
                    <span className="format-chip">
                      <Globe size={14} strokeWidth={1.5} /> {event.format}
                    </span>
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
                    event.registrationUrl && event.registrationUrl !== 'https://forms.gle/' ? (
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
                  {event.registrationPlatform && (
                    <span className="platform-note">via {event.registrationPlatform}</span>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Section 4.3 — Past Events & Highlights */}
      {(timeline === 'All' || timeline === 'Past') && (
        <section className="events-section-block past-events-block">
          <div className="events-subhead">
            <div>
              <span className="eyebrow">Archive and impact</span>
              <h2 className="events-block-title">Past events and highlights</h2>
            </div>
          </div>

          <div className="past-events-list">
            {past.map((item) => (
              <article key={item.id} className="past-event-card">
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
                    {isAdmin ? 'Manage event photos' : 'View event photos'} ({item.media.length})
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
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Registration Modal */}
      <AnimatePresence>
        {selectedEvent && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setSelectedEvent(null)}
          >
            <motion.div
              className="event-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`Register for ${selectedEvent.name}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="modal-close"
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Close modal"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
              {issuedPass ? (
                <DigitalPassCard
                  attendee={issuedPass}
                  onDone={() => {
                    setIssuedPass(null)
                    setSelectedEvent(null)
                  }}
                />
              ) : (
                <form
                  className="modal-form"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const pass = registerAttendee({
                      eventId: selectedEvent.id,
                      name: regName.trim(),
                      email: regEmail.trim(),
                      interest: regInterest.trim() || undefined,
                    })
                    setIssuedPass(pass)
                    setRegName('')
                    setRegEmail('')
                    setRegInterest('')
                  }}
                >
                  <span className="eyebrow">
                    Official registration · {selectedEvent.format}
                  </span>
                  <h3>{selectedEvent.name}</h3>
                  <p className="modal-meta">
                    {selectedEvent.date} · {selectedEvent.time}
                  </p>
                  <label>
                    Full name
                    <input
                      required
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
                      placeholder="you@domain.com"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                    />
                  </label>
                  <label>
                    What are you excited to build
                    <input
                      placeholder="AI, hardware, design, research"
                      value={regInterest}
                      onChange={(e) => setRegInterest(e.target.value)}
                    />
                  </label>
                  <button className="solid-button" type="submit">
                    Get digital event pass <ArrowRight size={15} strokeWidth={1.5} />
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Event Photo Gallery & Upload Modal */}
      <EventGalleryModal
        target={galleryTarget}
        media={galleryTarget ? getMediaForEvent(galleryTarget.eventId) : []}
        isAdmin={isAdmin}
        onClose={() => setGalleryTarget(null)}
        onAddMedia={handleAddMedia}
        onRemoveMedia={handleRemoveMedia}
      />

      {/* Admin Door Check-in Desk */}
      <CheckInDesk
        open={checkInOpen && isAdmin}
        events={upcoming}
        attendees={attendees}
        onClose={() => setCheckInOpen(false)}
        onCheckInByCode={handleCheckInByCode}
        onToggleCheckIn={handleToggleCheckIn}
        onAddAttendee={registerAttendee}
      />

      {/* Admin Content Workflow Drawer */}
      <AnimatePresence>
        {adminOpen && (
          <motion.div
            className="modal-backdrop"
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
                <form
                  className="admin-add-form"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (passcode === ADMIN_PASSCODE) {
                      setIsAdmin(true)
                      setAuthError('')
                      setPasscode('')
                      try {
                        sessionStorage.setItem(ADMIN_SESSION_KEY, 'true')
                      } catch {
                        // ignore
                      }
                    } else {
                      setAuthError('Incorrect admin passcode.')
                    }
                  }}
                >
                  <p className="admin-hint">
                    Admin access is required to edit events or add and remove event pictures.
                  </p>
                  <input
                    type="password"
                    required
                    placeholder="Enter admin passcode"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                  />
                  {authError && <p className="admin-hint" style={{ color: '#b45348' }}>{authError}</p>}
                  <button type="submit" className="solid-button">
                    <Unlock size={14} strokeWidth={1.5} /> Unlock admin mode
                  </button>
                </form>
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
                        setCheckInOpen(true)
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
                        setUpcoming(defaultUpcomingEvents)
                        setPast(defaultPastEvents)
                      }}
                    >
                      <RotateCcw size={14} strokeWidth={1.5} /> Reset
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => {
                        setIsAdmin(false)
                        try {
                          sessionStorage.removeItem(ADMIN_SESSION_KEY)
                        } catch {
                          // ignore
                        }
                      }}
                    >
                      <Lock size={14} strokeWidth={1.5} /> Lock
                    </button>
                  </div>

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
                        <div>
                          <strong>{ev.name}</strong>
                          <small>{ev.date}{ev.posterImage ? ' · Banner set' : ''}</small>
                        </div>
                        <div className="admin-item-controls">
                          <label
                            className="icon-button admin-upload-btn"
                            title={ev.posterImage ? 'Change banner image' : 'Upload banner image'}
                            aria-label={`Upload banner for ${ev.name}`}
                          >
                            <Camera size={14} strokeWidth={1.5} />
                            <input
                              type="file"
                              accept="image/*"
                              hidden
                              onChange={(e) =>
                                handlePosterFile(e.target.files?.[0], (url) =>
                                  updateEventPoster(ev.id, url),
                                )
                              }
                            />
                          </label>
                          {ev.posterImage && (
                            <button
                              type="button"
                              className="icon-button"
                              title="Remove banner image"
                              aria-label={`Remove banner for ${ev.name}`}
                              onClick={() => updateEventPoster(ev.id, undefined)}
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
                        onChange={(e) => setNewPosterImage(e.target.value)}
                      />
                      <label className="outline-button upload-label">
                        <Camera size={14} strokeWidth={1.5} />{' '}
                        {newPosterImage ? 'Banner ready' : 'Upload banner'}
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={(e) =>
                            handlePosterFile(e.target.files?.[0], (url) => setNewPosterImage(url))
                          }
                        />
                      </label>
                    </div>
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
    </PageTitle>
  )
}
