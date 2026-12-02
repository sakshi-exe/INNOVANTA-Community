import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  Award,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Globe,
  MapPin,
  Users,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import {
  defaultPastEvents,
  defaultUpcomingEvents,
  type EventMediaItem,
  type PastEventHighlight,
  type RegistrationStatus,
  type UpcomingEvent,
} from '../data/events'
import { fetchPublicEvents, saveEventMedia } from '../lib/publicData'
import { EventCalendar } from './EventCalendar'
import { EventGalleryModal, type GalleryTarget } from './EventGalleryModal'

type TimelineFilter = 'All' | 'Upcoming' | 'Past'
type StatusFilter = 'All' | RegistrationStatus

export function EventsPage({
  PageTitle,
}: {
  PageTitle: React.ComponentType<{
    eyebrow: string
    script?: string
    title: string
    intro: string
    children?: React.ReactNode
  }>
}) {
  const [upcoming, setUpcoming] = useState<UpcomingEvent[]>(defaultUpcomingEvents)
  const [past, setPast] = useState<PastEventHighlight[]>(defaultPastEvents)
  const [timeline, setTimeline] = useState<TimelineFilter>('All')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All')
  const [selectedEvent, setSelectedEvent] = useState<UpcomingEvent | null>(null)
  const [registered, setRegistered] = useState(false)
  const [galleryTarget, setGalleryTarget] = useState<GalleryTarget | null>(null)
  const [dataError, setDataError] = useState('')
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    let active = true
    void fetchPublicEvents()
      .then((catalog) => {
        if (!active || !catalog) return
        setUpcoming(catalog.upcoming)
        setPast(catalog.past)
      })
      .catch((caught: unknown) => {
        if (active) setDataError(caught instanceof Error ? `Live events could not be loaded. Showing the event catalog instead. ${caught.message}` : 'Live events could not be loaded. Showing the event catalog instead.')
      })
    return () => { active = false }
  }, [])

  const getMediaForEvent = (eventId: string): EventMediaItem[] => {
    const pastMatch = past.find((p) => p.id === eventId)
    if (pastMatch) return pastMatch.media
    const upMatch = upcoming.find((u) => u.id === eventId)
    return upMatch?.media ?? []
  }

  const filteredUpcoming =
    statusFilter === 'All' ? upcoming : upcoming.filter((e) => e.status === statusFilter)

  const handleAddMedia = async (eventId: string, items: EventMediaItem[]) => {
    if (!isAdmin) throw new Error('Admin access is required to add event media.')
    const updated = [...getMediaForEvent(eventId), ...items]
    await saveEventMedia(eventId, updated)
    setPast((prev) => prev.map((item) => item.id === eventId ? { ...item, media: updated } : item))
    setUpcoming((prev) => prev.map((item) => item.id === eventId ? { ...item, media: updated } : item))
  }

  const handleRemoveMedia = async (eventId: string, mediaId: string) => {
    if (!isAdmin) throw new Error('Admin access is required to remove event media.')
    const updated = getMediaForEvent(eventId).filter((item) => item.id !== mediaId)
    await saveEventMedia(eventId, updated)
    setPast((prev) => prev.map((item) => item.id === eventId ? { ...item, media: updated } : item))
    setUpcoming((prev) => prev.map((item) => item.id === eventId ? { ...item, media: updated } : item))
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
      {dataError && <p className="events-data-warning" role="status">{dataError}</p>}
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

        {isAdmin && <Link className="outline-button admin-trigger" to="/admin/events">Manage events <ArrowRight size={14} /></Link>}
      </div>

      {/* Interactive Event Calendar */}
      <EventCalendar
        upcoming={upcoming}
        past={past}
        onRegister={(ev) => {
          setRegistered(false)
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
              <motion.article
                className="event-row"
                key={event.id}
                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.08 }}
                transition={{ duration: reduceMotion ? 0 : 0.32, delay: reduceMotion ? 0 : Math.min(i * 0.04, 0.16) }}
              >
                <div className={`poster-card small poster-${i % 2}`}>
                  <span className="poster-format-badge">{event.format}</span>
                  <Camera size={22} strokeWidth={1.5} />
                  <span>{event.name}</span>
                  <small>{event.posterTag}</small>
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
                          setRegistered(false)
                          setSelectedEvent(event)
                        }}
                      >
                        Register now <ArrowRight size={15} strokeWidth={1.5} />
                      </button>
                    )
                  ) : event.status === 'CLOSED' ? (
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
                      <Camera size={15} strokeWidth={1.5} /> {isAdmin ? 'View & add pictures' : 'View pictures'}
                    </button>
                  ) : (
                    <button type="button" className="outline-button" disabled>
                      Coming soon
                    </button>
                  )}
                  {event.registrationPlatform && (
                    <span className="platform-note">via {event.registrationPlatform}</span>
                  )}
                </div>
              </motion.article>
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
            {past.map((item, i) => (
              <motion.article
                key={item.id}
                className="past-event-card"
                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.08 }}
                transition={{ duration: reduceMotion ? 0 : 0.32, delay: reduceMotion ? 0 : Math.min(i * 0.04, 0.16) }}
              >
                <div className="past-header">
                  <div>
                    <span className="eyebrow">
                      {item.date} · {item.venue}
                    </span>
                    <h3>{item.name}</h3>
                  </div>
                  <div className="past-header-actions">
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
                      <Camera size={15} strokeWidth={1.5} /> {isAdmin ? 'View & add pictures' : 'View pictures'} ({item.media.length})
                    </button>
                    <span className="status closed">Completed</span>
                  </div>
                </div>

                <p className="past-description">{item.description}</p>

                <div className="media-strip">
                  {item.media.map((m, idx) => (
                    <button
                      key={m.id ?? m.title}
                      type="button"
                      className={`media-tile media-${m.type}`}
                      onClick={() =>
                        setGalleryTarget({
                          eventId: item.id,
                          eventName: item.name,
                          eventDate: item.date,
                          initialIndex: idx,
                        })
                      }
                    >
                      {m.url && (
                        <div className="media-tile-preview">
                          <img src={m.url} alt={m.title} />
                        </div>
                      )}
                      <div className="media-tile-top">
                        {m.type === 'video' ? (
                          <Film size={16} strokeWidth={1.5} />
                        ) : (
                          <Camera size={16} strokeWidth={1.5} />
                        )}
                        <span>0{idx + 1} · {m.type === 'video' ? 'Video' : 'Photo'}</span>
                      </div>
                      <strong>{m.title}</strong>
                      <small>{m.caption}</small>
                    </button>
                  ))}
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
              {registered ? (
                <div className="modal-success">
                  <CheckCircle2 size={32} strokeWidth={1.5} />
                  <h3>Spot reserved for {selectedEvent.name}</h3>
                  <p>
                    Your registration for {selectedEvent.date} ({selectedEvent.venue}) is confirmed
                    locally. Official updates will follow.
                  </p>
                  <button
                    type="button"
                    className="solid-button"
                    onClick={() => setSelectedEvent(null)}
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form
                  className="modal-form"
                  onSubmit={(e) => {
                    e.preventDefault()
                    setRegistered(true)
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
                    <input required placeholder="Your name" />
                  </label>
                  <label>
                    Email address
                    <input required type="email" placeholder="you@domain.com" />
                  </label>
                  <label>
                    What are you excited to build
                    <input placeholder="AI, hardware, design, research" />
                  </label>
                  <button className="solid-button" type="submit">
                    Confirm registration <ArrowRight size={15} strokeWidth={1.5} />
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

    </PageTitle>
  )
}
