import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { loadUpcomingEvents } from '../lib/clubStore'
import { fetchPublicEvents } from '../lib/publicData'
import { isSupabaseConfigured } from '../lib/supabase'
import './FeaturedEventsSection.css'

const MONTH_SHORT = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
]

function parseEventDateParts(calendarDate: string, fallbackDate: string) {
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(calendarDate.trim())
  if (isoMatch) {
    const year = isoMatch[1]
    const monthIndex = Number(isoMatch[2]) - 1
    const day = isoMatch[3]
    const month = MONTH_SHORT[monthIndex] ?? 'TBA'
    return { day, month, year }
  }

  const parts = fallbackDate.trim().split(/\s+/)
  return {
    day: parts[0] || '18',
    month: (parts[1] || 'OCT').slice(0, 3).toUpperCase(),
    year: parts[2] || '2026',
  }
}

function renderEventTitle(name: string) {
  const upper = name.toUpperCase()
  const ampIndex = upper.indexOf('&')
  if (ampIndex === -1) return upper
  return (
    <>
      {upper.slice(0, ampIndex)}
      <span className="event-ticket__amp">&amp;</span>
      {upper.slice(ampIndex + 1)}
    </>
  )
}

export function FeaturedEventsSection() {
  const [upcoming, setUpcoming] = useState(() => loadUpcomingEvents())

  useEffect(() => {
    if (!isSupabaseConfigured()) return
    let active = true
    void fetchPublicEvents().then((catalog) => {
      if (active && catalog) {
        setUpcoming(catalog.upcoming)
      }
    }).catch(() => {
      // keep fallback if Supabase fetch fails
    })
    return () => {
      active = false
    }
  }, [])

  const featuredEvent = upcoming.find((e) => e.status === 'OPEN') ?? upcoming[0]
  if (!featuredEvent) return null

  const { day, month, year } = parseEventDateParts(
    featuredEvent.calendarDate,
    featuredEvent.date,
  )
  const statusLabel =
    featuredEvent.status === 'OPEN'
      ? 'REGISTRATION OPEN'
      : featuredEvent.status === 'COMING SOON'
        ? 'COMING SOON'
        : 'REGISTRATION CLOSED'

  return (
    <section className="section featured-events" aria-labelledby="featured-events-heading">
      <div className="featured-events__frame">
        <div className="featured-events__header">
          <span className="featured-events__eyebrow">Featured events</span>
          <h2 id="featured-events-heading" className="featured-events__title">
            Gather, exchange, build
          </h2>
        </div>

        <motion.article
          className="event-ticket"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Left Side — Event Information */}
          <div className="event-ticket__main">
            <div className="event-ticket__top-meta">
              <span className="event-ticket__serial">NO. 001</span>
              <span className="event-ticket__status">
                <i className="event-ticket__status-dot" aria-hidden="true" />
                {statusLabel}
              </span>
            </div>

            <span className="event-ticket__kicker">an innovanta gathering</span>
            <h3 className="event-ticket__name">{renderEventTitle(featuredEvent.name)}</h3>
            <p className="event-ticket__desc">{featuredEvent.description}</p>

            <div className="event-ticket__meta-grid">
              <div className="event-ticket__meta-col">
                <span className="event-ticket__meta-label">TIME</span>
                <strong className="event-ticket__meta-value">{featuredEvent.time}</strong>
              </div>
              <div className="event-ticket__meta-col">
                <span className="event-ticket__meta-label">FORMAT</span>
                <strong className="event-ticket__meta-value">{featuredEvent.format}</strong>
              </div>
              <div className="event-ticket__meta-col">
                <span className="event-ticket__meta-label">VENUE</span>
                <strong className="event-ticket__meta-value">{featuredEvent.venue}</strong>
              </div>
            </div>
          </div>

          {/* Perforated Divider with Semicircular Ticket Cutouts */}
          <div className="event-ticket__divider" aria-hidden="true">
            <span className="event-ticket__notch event-ticket__notch--top" />
            <span className="event-ticket__notch event-ticket__notch--bottom" />
          </div>

          {/* Right Side — Ticket Stub */}
          <div className="event-ticket__stub">
            <span className="event-ticket__admit">ADMIT ONE</span>

            <div className="event-ticket__date-block">
              <span className="event-ticket__day">{day}</span>
              <span className="event-ticket__month">{month}</span>
              <span className="event-ticket__year">{year}</span>
            </div>

            <svg
              className="event-ticket__barcode"
              viewBox="0 0 180 42"
              fill="none"
              aria-hidden="true"
            >
              {[
                [0, 3], [6, 1.5], [10, 4], [17, 1.5], [22, 2.5], [28, 1.5],
                [33, 5], [41, 1.5], [46, 3], [52, 2], [58, 4.5], [66, 1.5],
                [71, 2.5], [77, 1.5], [82, 4], [89, 2], [95, 1.5], [100, 3.5],
                [107, 1.5], [112, 5], [120, 2], [125, 1.5], [130, 3], [137, 2],
                [143, 4], [150, 1.5], [155, 2.5], [161, 1.5], [166, 4.5], [174, 2.5],
              ].map(([x, w], idx) => (
                <rect key={idx} x={x} y="0" width={w} height="42" fill="currentColor" />
              ))}
            </svg>

            <Link className="event-ticket__cta" to="/events">
              <span>Explore Events</span>
              <ArrowRight size={15} strokeWidth={1.8} aria-hidden="true" />
            </Link>
          </div>
        </motion.article>

        <div className="featured-events__footer">
          <span className="featured-events__note">More gatherings coming soon</span>
          <Link className="featured-events__explore" to="/events">
            <span>Explore events</span>
            <ArrowUpRight size={15} strokeWidth={1.7} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}
