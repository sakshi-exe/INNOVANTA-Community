import {
  ArrowRight,
  CalendarDays,
  Camera,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  QrCode,
  Sparkles,
} from 'lucide-react'
import type { RegistrationStatus, UpcomingEvent } from '../data/events'
import { EventPosterVisual } from './EventPosterVisual'

interface UpcomingEventShowcaseProps {
  event: UpcomingEvent
  index: number
  isAdmin: boolean
  canRegister: boolean
  hasExistingPass: boolean
  onRequireLogin?: () => void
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
  if (status === 'OPEN') return 'Open'
  if (status === 'CLOSED') return 'Closed'
  return 'Coming soon'
}

export function UpcomingEventShowcase({
  event,
  index,
  isAdmin,
  canRegister,
  hasExistingPass,
  onRequireLogin,
  onRegisterModal,
  onViewPass,
  onOpenGallery,
}: UpcomingEventShowcaseProps) {
  const theme = resolveShowcaseTheme(event)
  const isReversed = index % 2 === 1
  const hasFee = Boolean(event.entryFeePaise && event.entryFeePaise > 0)
  const formattedFee = hasFee
    ? `₹${(event.entryFeePaise! / 100).toFixed(event.entryFeePaise! % 100 === 0 ? 0 : 2)}`
    : ''
  const editionNumber = String(index + 1).padStart(2, '0')
  const canOpenPhotos = (event.media?.length ?? 0) > 0 || isAdmin

  return (
    <article
      className={`ev-showcase ev-showcase--${theme} ${isReversed ? 'is-reversed' : ''}`}
      aria-labelledby={`ev-showcase-title-${event.id}`}
    >
      <div className="ev-showcase-aura" aria-hidden="true" />
      <span className="ev-showcase-corner is-tl" aria-hidden="true" />
      <span className="ev-showcase-corner is-br" aria-hidden="true" />

      <div className="ev-showcase-grid">
        {/* Artwork Column (~42–45% on desktop) */}
        <div className="ev-showcase-artwork">
          <div className="ev-showcase-mat" aria-hidden="true" />
          <div className="ev-showcase-edition-stamp" aria-hidden="true">
            <span>ISSUE {editionNumber}</span>
            <span>{event.category}</span>
          </div>
          <EventPosterVisual
            name={event.name}
            category={event.category}
            format={event.format}
            posterTag={event.posterTag}
            posterImage={event.posterImage}
            variantIndex={index}
            onClick={canOpenPhotos ? () => onOpenGallery(event) : undefined}
          />
        </div>

        {/* Editorial Content Column (~55–58% on desktop) */}
        <div className="ev-showcase-content">
          <div className="ev-showcase-kicker-row">
            <span className="ev-showcase-kicker">
              <Sparkles size={12} strokeWidth={1.7} aria-hidden="true" />
              Featured gathering · {editionNumber}
            </span>
            <span className={`status ${statusClass(event.status)}`}>
              {formatStatusLabel(event.status)}
            </span>
          </div>

          <div className="ev-showcase-heading-wrap">
            <span className="ev-showcase-subcat">{event.category}</span>
            <h2 id={`ev-showcase-title-${event.id}`} className="ev-showcase-title">
              {event.name}
            </h2>
          </div>

          <p className="ev-showcase-desc">{event.description}</p>

          <div className="ev-showcase-chips">
            <span className="ev-showcase-chip">
              <Globe size={13} strokeWidth={1.6} /> {event.format}
            </span>
            {hasFee && <span className="ev-showcase-chip is-fee">Pass {formattedFee}</span>}
            {event.posterTag && event.posterTag !== event.status && (
              <span className="ev-showcase-chip">{event.posterTag}</span>
            )}
          </div>

          <dl className="ev-showcase-details">
            <div className="ev-showcase-detail-item">
              <dt>
                <CalendarDays size={14} strokeWidth={1.6} /> Date &amp; time
              </dt>
              <dd>
                {event.date}
                {event.time ? ` · ${event.time}` : ''}
              </dd>
            </div>
            <div className="ev-showcase-detail-item">
              <dt>
                <MapPin size={14} strokeWidth={1.6} /> Venue
              </dt>
              <dd>{event.venue}</dd>
            </div>
            {event.registrationDeadline && (
              <div className="ev-showcase-detail-item is-deadline">
                <dt>
                  <Clock size={14} strokeWidth={1.6} /> Deadline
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
                  onClick={() => onRequireLogin?.()}
                >
                  Log in to register <ArrowRight size={16} strokeWidth={1.6} />
                </button>
              ) : event.registrationUrl && event.registrationUrl !== 'https://forms.gle/' ? (
                <a
                  className="solid-button ev-showcase-cta"
                  href={event.registrationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Register now <ExternalLink size={16} strokeWidth={1.6} />
                </a>
              ) : (
                <button
                  type="button"
                  className="solid-button ev-showcase-cta"
                  onClick={() => onRegisterModal(event)}
                >
                  Register now <ArrowRight size={16} strokeWidth={1.6} />
                </button>
              )
            ) : (
              <button type="button" className="outline-button ev-showcase-cta is-disabled" disabled>
                {event.status === 'CLOSED' ? 'Registration closed' : 'Coming soon'}
              </button>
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

              {event.registrationPlatform && (
                <span className="platform-note">via {event.registrationPlatform}</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}
