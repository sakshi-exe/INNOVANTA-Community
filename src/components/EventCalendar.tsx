import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
} from 'lucide-react'
import { isTbaValue, type PastEventHighlight, type RegistrationStatus, type UpcomingEvent } from '../data/events'
import { getDriveSizedImageUrl } from '../lib/driveGallery'
import { resolveEventRegistrationTarget } from '../lib/registrationFlow'
import type { GalleryTarget } from './EventGalleryModal'

type CalendarEntry =
  | { kind: 'upcoming'; event: UpcomingEvent; dateKey: string }
  | { kind: 'past'; event: PastEventHighlight; dateKey: string }

interface EventCalendarProps {
  upcoming: UpcomingEvent[]
  past: PastEventHighlight[]
  canRegister?: boolean
  onRequireLogin?: (event: UpcomingEvent) => void
  onRegister: (event: UpcomingEvent) => void
  onOpenGallery: (target: GalleryTarget) => void
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const FULL_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function parseDateKey(key?: string) {
  const safe = key && key.includes('-') ? key : '2026-10-18'
  const [y, m, d] = safe.split('-').map(Number)
  return { year: y || 2026, month: (m || 10) - 1, day: d || 1 }
}

function toDateKey(year: number, monthIndex: number, day: number) {
  const m = String(monthIndex + 1).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${year}-${m}-${d}`
}

interface TodaySnapshot {
  year: number
  month: number
  day: number
  weekday: string
  dateKey: string
  formattedDate: string
}

function getTodaySnapshot(date = new Date()): TodaySnapshot {
  const year = date.getFullYear()
  const month = date.getMonth()
  const day = date.getDate()
  const weekday = FULL_WEEKDAYS[date.getDay()]
  return {
    year,
    month,
    day,
    weekday,
    dateKey: toDateKey(year, month, day),
    formattedDate: `${weekday}, ${SHORT_MONTHS[month]} ${String(day).padStart(2, '0')}, ${year}`,
  }
}

function LiveClockReadout({ dateLabel }: { dateLabel: string }) {
  const [timeText, setTimeText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  )

  useEffect(() => {
    const updateClock = () => {
      setTimeText(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      )
    }
    updateClock()
    const id = window.setInterval(updateClock, 1000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="calendar-live-badge" aria-live="polite">
      <span className="calendar-live-dot" aria-hidden="true" />
      <span className="calendar-live-date">{dateLabel}</span>
      <span className="calendar-live-sep" aria-hidden="true">·</span>
      <span className="calendar-live-time">{timeText}</span>
    </div>
  )
}

const monthSlideVariants = {
  enter: (dir: number) => ({
    x: dir > 0 ? 24 : -24,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
  },
  exit: (dir: number) => ({
    x: dir > 0 ? -24 : 24,
    opacity: 0,
    transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] as const },
  }),
}

export function EventCalendar({
  upcoming,
  past,
  canRegister = true,
  onRequireLogin,
  onRegister,
  onOpenGallery,
}: EventCalendarProps) {
  const [today, setToday] = useState<TodaySnapshot>(() => getTodaySnapshot())
  const [calendarUrlErrorState, setCalendarUrlErrorState] = useState<{
    dateKey: string
    message: string
  } | null>(null)
  const prevTodayRef = useRef<TodaySnapshot>(today)

  const entries = useMemo<CalendarEntry[]>(() => {
    const up = upcoming
      .filter((e) => !isTbaValue(e.date) && Boolean(e.calendarDate))
      .map((e) => ({
        kind: 'upcoming' as const,
        event: e,
        dateKey: e.calendarDate,
      }))
    const pa = past
      .filter((e) => !isTbaValue(e.date) && Boolean(e.calendarDate))
      .map((e) => ({
        kind: 'past' as const,
        event: e,
        dateKey: e.calendarDate,
      }))
    return [...up, ...pa].sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || ''))
  }, [upcoming, past])

  const defaultEntry =
    entries.find((e) => e.kind === 'upcoming' && e.event.status === 'OPEN') ?? entries[0]

  const [viewYear, setViewYear] = useState(today.year)
  const [viewMonth, setViewMonth] = useState(today.month)
  const [direction, setDirection] = useState(1)
  const [selectedKey, setSelectedKey] = useState<string>(today.dateKey)
  const calendarUrlError =
    calendarUrlErrorState && calendarUrlErrorState.dateKey === selectedKey
      ? calendarUrlErrorState.message
      : ''

  useEffect(() => {
    let midnightTimer: number | undefined

    const syncToday = () => {
      const next = getTodaySnapshot()
      setToday((prev) => (prev.dateKey === next.dateKey ? prev : next))
    }

    const scheduleMidnightRollover = () => {
      const now = new Date()
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        0,
        50,
      )
      const msUntilMidnight = Math.max(250, nextMidnight.getTime() - now.getTime())
      midnightTimer = window.setTimeout(() => {
        syncToday()
        scheduleMidnightRollover()
      }, msUntilMidnight)
    }

    scheduleMidnightRollover()

    // Fallback check catches manual clock/timezone changes or wake-from-sleep transitions.
    const intervalId = window.setInterval(syncToday, 15000)
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') syncToday()
    }

    window.addEventListener('focus', onVisibilityOrFocus)
    document.addEventListener('visibilitychange', onVisibilityOrFocus)

    return () => {
      if (midnightTimer !== undefined) window.clearTimeout(midnightTimer)
      window.clearInterval(intervalId)
      window.removeEventListener('focus', onVisibilityOrFocus)
      document.removeEventListener('visibilitychange', onVisibilityOrFocus)
    }
  }, [])

  useEffect(() => {
    const prev = prevTodayRef.current
    if (prev.dateKey === today.dateKey) return
    prevTodayRef.current = today

    setSelectedKey((currentSelected) =>
      currentSelected === prev.dateKey ? today.dateKey : currentSelected,
    )

    if (viewYear === prev.year && viewMonth === prev.month) {
      const prevTotal = prev.year * 12 + prev.month
      const nextTotal = today.year * 12 + today.month
      setDirection(nextTotal >= prevTotal ? 1 : -1)
      setViewYear(today.year)
      setViewMonth(today.month)
    }
  }, [today, viewYear, viewMonth])

  const entriesByDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>()
    for (const entry of entries) {
      const list = map.get(entry.dateKey) ?? []
      list.push(entry)
      map.set(entry.dateKey, list)
    }
    return map
  }, [entries])

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()

  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  const prevMonth = () => {
    setDirection(-1)
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const nextMonth = () => {
    setDirection(1)
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const jumpToEntry = (entry: CalendarEntry) => {
    const { year, month } = parseDateKey(entry.dateKey)
    const currentTotal = viewYear * 12 + viewMonth
    const targetTotal = year * 12 + month
    setDirection(targetTotal >= currentTotal ? 1 : -1)
    setViewYear(year)
    setViewMonth(month)
    setSelectedKey(entry.dateKey)
  }

  const jumpToToday = () => {
    const currentTotal = viewYear * 12 + viewMonth
    const targetTotal = today.year * 12 + today.month
    setDirection(targetTotal >= currentTotal ? 1 : -1)
    setViewYear(today.year)
    setViewMonth(today.month)
    setSelectedKey(today.dateKey)
  }

  const isViewingToday =
    viewYear === today.year && viewMonth === today.month && selectedKey === today.dateKey
  const isSelectedToday = selectedKey === today.dateKey

  const selectedEntries = entriesByDate.get(selectedKey) ?? []
  const selectedParsed = parseDateKey(selectedKey)
  const seasonHighlights = useMemo(() => {
    const up = entries.filter((e) => e.kind === 'upcoming')
    const pa = [...entries.filter((e) => e.kind === 'past')].reverse()
    return [...up, ...pa].slice(0, 3)
  }, [entries])

  const getBadgeTone = (entry: CalendarEntry): RegistrationStatus | 'COMPLETED' =>
    entry.kind === 'upcoming' ? entry.event.status : 'COMPLETED'

  const formatStatusLabel = (status: RegistrationStatus | 'COMPLETED') => {
    if (status === 'OPEN') return 'Open'
    if (status === 'CLOSED') return 'Closed'
    if (status === 'COMING SOON') return 'Coming soon'
    return 'Completed'
  }

  const monthKey = `${viewYear}-${viewMonth}`

  return (
    <section className="events-section-block calendar-section" aria-label="Event calendar">
      <div className="calendar-top-bar">
        <div className="calendar-top-header">
          <div>
            <span className="eyebrow">{today.year} season</span>
            <h2 className="events-block-title">Event calendar</h2>
          </div>
          <LiveClockReadout dateLabel={today.formattedDate} />
        </div>
      </div>

      <div className="calendar-layout">
        {/* Left: Month Grid */}
        <div className="calendar-board">
          <div className="calendar-header">
            <div className="calendar-month-label">
              <CalendarDays size={16} strokeWidth={1.5} />
              <div className="calendar-title-mask">
                <AnimatePresence mode="wait" custom={direction}>
                  <motion.h3
                    key={monthKey}
                    custom={direction}
                    initial={{ y: direction > 0 ? 10 : -10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: direction > 0 ? -10 : 10, opacity: 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {MONTHS[viewMonth]} <span>{viewYear}</span>
                  </motion.h3>
                </AnimatePresence>
              </div>
            </div>

            <div className="calendar-nav-group">
              <button
                type="button"
                className={`jump-next-btn jump-today-btn ${isViewingToday ? 'is-active' : ''}`}
                onClick={jumpToToday}
              >
                Today
              </button>
              {defaultEntry && (
                <button
                  type="button"
                  className="jump-next-btn"
                  onClick={() => jumpToEntry(defaultEntry)}
                >
                  Next open
                </button>
              )}
              <div className="calendar-nav-btns">
                <button
                  type="button"
                  className="icon-button"
                  onClick={prevMonth}
                  aria-label="Previous month"
                >
                  <ChevronLeft size={16} strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  onClick={nextMonth}
                  aria-label="Next month"
                >
                  <ChevronRight size={16} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          </div>

          <div className="calendar-weekdays">
            {WEEKDAYS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="calendar-grid-viewport">
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={monthKey}
                className="calendar-grid"
                custom={direction}
                variants={monthSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
              >
                {cells.map((day, idx) => {
                  if (day === null) {
                    return <div key={`empty-${idx}`} className="calendar-cell empty" />
                  }
                  const key = toDateKey(viewYear, viewMonth, day)
                  const dayEntries = entriesByDate.get(key) ?? []
                  const isSelected = selectedKey === key
                  const isToday = key === today.dateKey
                  const hasEvents = dayEntries.length > 0
                  const primaryTone = dayEntries[0]
                    ? getBadgeTone(dayEntries[0]).toLowerCase().replace(/\s+/g, '-')
                    : ''

                  const ariaSummary = hasEvents
                    ? `${MONTHS[viewMonth]} ${day}, ${viewYear} — ${dayEntries.map((e) => e.event.name).join(', ')}`
                    : `${MONTHS[viewMonth]} ${day}, ${viewYear}`

                  return (
                    <button
                      type="button"
                      key={key}
                      className={`calendar-cell ${hasEvents ? `has-events tone-${primaryTone}` : ''} ${
                        isToday ? 'is-today' : ''
                      } ${isSelected ? 'selected' : ''}`}
                      onClick={() => setSelectedKey(key)}
                      aria-label={ariaSummary}
                      aria-current={isToday ? 'date' : undefined}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="calendar-active-ring"
                          className="calendar-active-ring"
                          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        />
                      )}

                      <div className="cell-top-row">
                        <span className="cell-day-num">{day}</span>
                        <div className="cell-indicators">
                          {isToday && <span className="cell-today-pill">Today</span>}
                          {hasEvents && <span className={`cell-status-dot tone-${primaryTone}`} />}
                        </div>
                      </div>

                      {hasEvents && (
                        <div className="cell-events">
                          {dayEntries.map((entry) => {
                            const tone = getBadgeTone(entry).toLowerCase().replace(/\s+/g, '-')
                            return (
                              <span key={entry.event.id} className={`cell-event-title tone-${tone}`}>
                                {entry.event.name}
                              </span>
                            )
                          })}
                        </div>
                      )}
                    </button>
                  )
                })}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="calendar-legend">
            <span><i className="chip-dot tone-today" /> Today</span>
            <span><i className="chip-dot tone-open" /> Open</span>
            <span><i className="chip-dot tone-coming-soon" /> Coming soon</span>
            <span><i className="chip-dot tone-closed" /> Closed</span>
            <span><i className="chip-dot tone-completed" /> Past</span>
          </div>
        </div>

        {/* Right: Event Spotlight */}
        <div className="calendar-spotlight">
          <div className="spotlight-top-bar">
            <span className="spotlight-date-badge">
              {SHORT_MONTHS[selectedParsed.month]} {String(selectedParsed.day).padStart(2, '0')},{' '}
              {selectedParsed.year}
            </span>
            <span className={`spotlight-live-pill ${isSelectedToday ? 'is-today' : ''}`}>
              {isSelectedToday ? (
                <>
                  <i className="calendar-live-dot" aria-hidden="true" /> Today
                </>
              ) : (
                'Event details'
              )}
            </span>
          </div>

          <AnimatePresence mode="wait">
            {selectedEntries.length > 0 ? (
              <motion.div
                key={selectedKey}
                className="spotlight-content"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                {selectedEntries.map((entry) => {
                  if (entry.kind === 'upcoming') {
                    const ev = entry.event
                    const registrationTarget = resolveEventRegistrationTarget(ev)
                    const statusCls =
                      ev.status === 'OPEN' ? 'open' : ev.status === 'CLOSED' ? 'closed' : 'soon'
                    return (
                      <div key={ev.id} className="spotlight-card">
                        <div className="spotlight-badges">
                          <span className={`spotlight-status ${statusCls}`}>
                            {formatStatusLabel(ev.status)}
                          </span>
                          <span className="spotlight-format">
                            <Globe size={14} strokeWidth={1.5} /> {ev.format}
                          </span>
                        </div>

                        <h3>{ev.name}</h3>
                        <p className="spotlight-desc">{ev.shortDescription || ev.description}</p>

                        <div className="spotlight-meta">
                          <div>
                            <CalendarDays size={16} strokeWidth={1.5} />
                            <span>
                              {ev.date} · {ev.time}
                            </span>
                          </div>
                          <div>
                            <MapPin size={16} strokeWidth={1.5} />
                            <span>{ev.venue}</span>
                          </div>
                          {ev.registrationDeadline && (
                            <div className="spotlight-deadline">
                              <Clock size={16} strokeWidth={1.5} />
                              <span>Register by {ev.registrationDeadline}</span>
                            </div>
                          )}
                        </div>

                        <div className="spotlight-actions">
                          {ev.status === 'OPEN' ? (
                            !canRegister ? (
                              <button
                                type="button"
                                className="spotlight-cta"
                                onClick={() => onRequireLogin?.(ev)}
                              >
                                Log in to register <ArrowRight size={15} strokeWidth={1.5} />
                              </button>
                            ) : registrationTarget.kind === 'external' ? (
                              <a
                                className="spotlight-cta"
                                href={registrationTarget.url}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Register now <ExternalLink size={15} strokeWidth={1.5} />
                              </a>
                            ) : registrationTarget.kind === 'invalid_external' ? (
                              <button
                                type="button"
                                className="spotlight-cta"
                                onClick={() =>
                                  setCalendarUrlErrorState({
                                    dateKey: selectedKey,
                                    message: registrationTarget.message,
                                  })
                                }
                              >
                                Register now <ArrowRight size={15} strokeWidth={1.5} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="spotlight-cta"
                                onClick={() => onRegister(ev)}
                              >
                                Register now <ArrowRight size={15} strokeWidth={1.5} />
                              </button>
                            )
                          ) : ev.status === 'CLOSED' ? (
                            <button
                              type="button"
                              className="spotlight-cta"
                              onClick={() =>
                                onOpenGallery({
                                  eventId: ev.id,
                                  eventName: ev.name,
                                  eventDate: ev.date,
                                })
                              }
                            >
                              <Camera size={15} strokeWidth={1.5} /> View photos
                            </button>
                          ) : (
                            <button type="button" className="spotlight-cta disabled" disabled>
                              Details coming soon
                            </button>
                          )}
                          {ev.registrationPlatform && (
                            <span className="spotlight-platform">via {ev.registrationPlatform}</span>
                          )}
                        </div>
                        {calendarUrlError && (
                          <p className="registration-error" role="alert" style={{ marginTop: 10 }}>
                            {calendarUrlError}
                          </p>
                        )}
                      </div>
                    )
                  }

                  const pe = entry.event
                  return (
                    <div key={pe.id} className="spotlight-card">
                      <div className="spotlight-badges">
                        <span className="spotlight-status completed">Completed</span>
                      </div>
                      <h3>{pe.name}</h3>
                      <p className="spotlight-desc">{pe.description}</p>
                      <div className="spotlight-meta">
                        <div>
                          <CalendarDays size={16} strokeWidth={1.5} />
                          <span>{pe.date}</span>
                        </div>
                        <div>
                          <MapPin size={16} strokeWidth={1.5} />
                          <span>{pe.venue}</span>
                        </div>
                      </div>
                      {pe.media.length > 0 && (
                        <div className="spotlight-photo-strip">
                          {pe.media.slice(0, 3).map((media, index) => (
                            <button
                              key={media.id}
                              type="button"
                              className="spotlight-photo-thumb"
                              onClick={() =>
                                onOpenGallery({
                                  eventId: pe.id,
                                  eventName: pe.name,
                                  eventDate: pe.date,
                                  initialIndex: index,
                                })
                              }
                              title={`${pe.name} photo`}
                            >
                              {media.url ? (
                                <img
                                  src={getDriveSizedImageUrl(media.url, 320)}
                                  alt={`${pe.name} photograph`}
                                  width={160}
                                  height={120}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <Camera size={14} strokeWidth={1.5} />
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="spotlight-actions">
                        <button
                          type="button"
                          className="spotlight-cta"
                          onClick={() =>
                            onOpenGallery({
                              eventId: pe.id,
                              eventName: pe.name,
                              eventDate: pe.date,
                            })
                          }
                        >
                          <Camera size={15} strokeWidth={1.5} /> View photos
                        </button>
                      </div>
                    </div>
                  )
                })}
              </motion.div>
            ) : (
              <motion.div
                key={`empty-${selectedKey}`}
                className="spotlight-empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                <div className="spotlight-empty-head">
                  <div className="spotlight-empty-icon">
                    <CalendarDays size={20} strokeWidth={1.5} />
                  </div>
                  <div>
                    <h4>{isSelectedToday ? 'Nothing scheduled today' : 'No gathering on this date'}</h4>
                    <p>
                      Select a marked date on the calendar or jump straight to a gathering below.
                    </p>
                  </div>
                </div>

                {seasonHighlights.length > 0 && (
                  <div className="spotlight-season-list" aria-label="Season gatherings">
                    <span className="spotlight-season-label">Highlighted dates</span>
                    {seasonHighlights.map((entry) => {
                      const tone = getBadgeTone(entry).toLowerCase().replace(/\s+/g, '-')
                      return (
                        <button
                          key={`${entry.kind}-${entry.event.id}`}
                          type="button"
                          className="spotlight-season-row"
                          onClick={() => jumpToEntry(entry)}
                        >
                          <span className="spotlight-season-main">
                            <i className={`chip-dot tone-${tone}`} aria-hidden="true" />
                            <span>
                              <strong>{entry.event.name}</strong>
                              <small>{entry.event.date}</small>
                            </span>
                          </span>
                          <span className="spotlight-season-action">
                            <span>{formatStatusLabel(getBadgeTone(entry))}</span>
                            <ArrowRight size={13} strokeWidth={1.6} />
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}
