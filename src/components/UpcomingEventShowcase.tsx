import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  CalendarDays,
  Camera,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  QrCode,
  Ticket,
} from 'lucide-react'
import { isTbaValue, type RegistrationStatus, type UpcomingEvent } from '../data/events'
import { resolveEventRegistrationTarget } from '../lib/registrationFlow'
import { EventPosterVisual } from './EventPosterVisual'

interface UpcomingEventShowcaseProps {
  event: UpcomingEvent
  index: number
  isAdmin: boolean
  canRegister: boolean
  hasExistingPass: boolean
  registrationNotice?: string
  onRequireLogin?: (event: UpcomingEvent) => void
  onRegisterModal: (event: UpcomingEvent) => void
  onViewPass: (event: UpcomingEvent) => void
  onOpenGallery: (event: UpcomingEvent) => void
}

type ShowcaseTheme = 'after-hours' | 'tech' | 'editorial'

function resolveShowcaseTheme(event: UpcomingEvent): ShowcaseTheme {
  const name = event.name.toLowerCase()
  const cat = event.category.toLowerCase()
  if (/after\s*hours|night|lounge|unfiltered|social/.test(name)) {
    return 'after-hours'
  }
  if (/tech|ai|hack|code|build|systems|workshop|sprint/.test(`${name} ${cat}`)) {
    return 'tech'
  }
  return 'editorial'
}

function statusClass(status: RegistrationStatus): string {
  if (status === 'OPEN') return 'open'
  if (status === 'CLOSED') return 'closed'
  return 'soon'
}

function formatStatusLabel(status: RegistrationStatus): string {
  if (status === 'OPEN') return 'Registration open'
  if (status === 'CLOSED') return 'Registration closed'
  return 'Coming soon'
}

export function UpcomingEventShowcase({
  event,
  index,
  isAdmin,
  canRegister,
  hasExistingPass,
  registrationNotice,
  onRequireLogin,
  onRegisterModal,
  onViewPass,
  onOpenGallery,
}: UpcomingEventShowcaseProps) {
  const prefersReducedMotion = useReducedMotion()
  const [urlErrorState, setUrlErrorState] = useState<{
    eventId: string
    registrationUrl?: string
    message: string
  } | null>(null)
  const urlError =
    urlErrorState &&
    urlErrorState.eventId === event.id &&
    urlErrorState.registrationUrl === event.registrationUrl
      ? urlErrorState.message
      : ''
  const theme = resolveShowcaseTheme(event)
  const isReversed = index % 2 === 1
  const registrationTarget = resolveEventRegistrationTarget(event)
  const hasFee = Boolean(event.entryFeePaise && event.entryFeePaise > 0)
  const formattedFee = hasFee
    ? `₹${(event.entryFeePaise! / 100).toFixed(event.entryFeePaise! % 100 === 0 ? 0 : 2)}`
    : ''
  const canOpenPhotos = (event.media?.length ?? 0) > 0 || isAdmin
  const scheduleValue =
    isTbaValue(event.date) && isTbaValue(event.time)
      ? 'Date to be announced'
      : !isTbaValue(event.time)
        ? `${event.date} · ${event.time}`
        : event.date
  const venueValue = isTbaValue(event.venue) ? 'Venue to be announced' : event.venue
  const showCustomTag =
    Boolean(event.posterTag) &&
    event.posterTag.toUpperCase() !== event.status &&
    !isTbaValue(event.posterTag)

  return (
    <motion.article
      className={`ev-showcase ev-showcase--${theme} ${isReversed ? 'is-reversed' : ''}`}
      aria-labelledby={`ev-showcase-title-${event.id}`}
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
      whileInView={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{ duration: 0.58, delay: Math.min(index * 0.08, 0.24), ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="ev-showcase-aura" aria-hidden="true" />
      <div className="ev-showcase-sheen" aria-hidden="true" />

      <div className="ev-showcase-grid">
        {/* Artwork Column (~42% on desktop, adapts to portrait or landscape without voids) */}
        <div className="ev-showcase-artwork">
          <div className="ev-showcase-poster-surface">
            <EventPosterVisual
              name={event.name}
              category={event.category}
              posterTag={event.posterTag}
              posterImage={event.posterImage}
              variantIndex={index}
              onClick={canOpenPhotos ? () => onOpenGallery(event) : undefined}
            />
          </div>
        </div>

        {/* Editorial Content Column */}
        <div className="ev-showcase-content">
          <div className="ev-showcase-meta-bar">
            <span className="ev-showcase-category">{event.category}</span>
            <div className="ev-showcase-pills">
              {hasFee && (
                <span className="ev-showcase-chip is-fee">
                  <Ticket size={12} strokeWidth={1.6} aria-hidden="true" />
                  Pass {formattedFee}
                </span>
              )}
              {showCustomTag && <span className="ev-showcase-chip">{event.posterTag}</span>}
              <span className={`ev-showcase-status status ${statusClass(event.status)}`}>
                <span className="ev-status-dot" aria-hidden="true" />
                {formatStatusLabel(event.status)}
              </span>
            </div>
          </div>

          <h2 id={`ev-showcase-title-${event.id}`} className="ev-showcase-title">
            {event.name}
          </h2>

          <p className="ev-showcase-desc">{event.shortDescription || event.description}</p>

          <dl className="ev-showcase-details">
            <div className="ev-showcase-detail-item">
              <dt>
                <CalendarDays size={13} strokeWidth={1.6} aria-hidden="true" /> Schedule
              </dt>
              <dd>{scheduleValue}</dd>
            </div>
            <div className="ev-showcase-detail-item">
              <dt>
                <MapPin size={13} strokeWidth={1.6} aria-hidden="true" /> Location
              </dt>
              <dd>{venueValue}</dd>
            </div>
            <div className="ev-showcase-detail-item">
              <dt>
                <Globe size={13} strokeWidth={1.6} aria-hidden="true" /> Format
              </dt>
              <dd>{event.format}</dd>
            </div>
            {event.registrationDeadline && (
              <div className="ev-showcase-detail-item is-deadline">
                <dt>
                  <Clock size={13} strokeWidth={1.6} aria-hidden="true" /> Deadline
                </dt>
                <dd>{event.registrationDeadline}</dd>
              </div>
            )}
          </dl>

          <div className="ev-showcase-actions">
            {event.status === 'OPEN' ? (
              !canRegister ? (
                <button
                  type="button"
                  className="solid-button ev-showcase-cta"
                  onClick={() => onRequireLogin?.(event)}
                >
                  <span>Log in to register</span>
                  <ArrowRight size={15} strokeWidth={1.6} className="ev-cta-arrow" />
                </button>
              ) : registrationTarget.kind === 'external' ? (
                <a
                  className="solid-button ev-showcase-cta"
                  href={registrationTarget.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>Register now</span>
                  <ExternalLink size={15} strokeWidth={1.6} className="ev-cta-arrow" />
                </a>
              ) : registrationTarget.kind === 'invalid_external' ? (
                <button
                  type="button"
                  className="solid-button ev-showcase-cta"
                  onClick={() =>
                    setUrlErrorState({
                      eventId: event.id,
                      registrationUrl: event.registrationUrl,
                      message: registrationTarget.message,
                    })
                  }
                >
                  <span>Register now</span>
                  <ArrowRight size={15} strokeWidth={1.6} className="ev-cta-arrow" />
                </button>
              ) : (
                <button
                  type="button"
                  className="solid-button ev-showcase-cta"
                  onClick={() => onRegisterModal(event)}
                >
                  <span>Register now</span>
                  <ArrowRight size={15} strokeWidth={1.6} className="ev-cta-arrow" />
                </button>
              )
            ) : (
              <span className="ev-showcase-availability">
                {event.status === 'CLOSED'
                  ? 'Registrations closed for this edition'
                  : 'Registrations open soon'}
              </span>
            )}

            <div className="ev-showcase-secondary">
              {hasExistingPass && (
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => onViewPass(event)}
                >
                  <QrCode size={14} strokeWidth={1.5} /> View my pass
                </button>
              )}

              {canOpenPhotos && (
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => onOpenGallery(event)}
                >
                  <Camera size={15} strokeWidth={1.5} />{' '}
                  {isAdmin
                    ? `Manage photos (${event.media?.length ?? 0})`
                    : 'View photos'}
                </button>
              )}

              {event.status === 'OPEN' && event.registrationPlatform && (
                <span className="platform-note">via {event.registrationPlatform}</span>
              )}
            </div>
          </div>
          {(urlError || registrationNotice) && (
            <p className="registration-error" role="alert" style={{ marginTop: 10 }}>
              {urlError || registrationNotice}
            </p>
          )}
        </div>
      </div>
    </motion.article>
  )
}
