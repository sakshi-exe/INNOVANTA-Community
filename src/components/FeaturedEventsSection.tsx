
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { loadUpcomingEvents } from '../lib/clubStore'
import { fetchFeaturedUpcomingEvents } from '../lib/publicData'
import { isSupabaseConfigured } from '../lib/supabase'
import './FeaturedEventsSection.css'

const MONTH_SHORT = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
]

function parseEventDateParts(calendarDate: string, fallbackDate: string) {
  const isTba = (value: string) =>
    /^(tba|tbd|date to be announced|to be announced|coming soon)?$/i.test(
      value.trim(),
    )

  if (isTba(fallbackDate) || isTba(calendarDate)) return null

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(calendarDate.trim())

  if (!match) return null

  const year = match[1]
  const monthIndex = Number(match[2]) - 1
  const day = match[3]

  if (monthIndex < 0 || monthIndex > 11) return null

  return { day, month: MONTH_SHORT[monthIndex], year }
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

    void fetchFeaturedUpcomingEvents()
      .then((rows) => {
        if (active && rows) {
          setUpcoming(rows)
        }
      })
      .catch(() => {
        // Keep fallback events if Supabase fetch fails.
      })

    return () => {
      active = false
    }
  }, [])

  const featuredEvent =
    upcoming.find((event) => event.status === 'OPEN') ?? upcoming[0]

  if (!featuredEvent) return null

  const dateParts = parseEventDateParts(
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
    <section
      className="section featured-events"
      aria-labelledby="featured-events-heading"
    >
      <div className="featured-events__frame">
        <header className="featured-events__header">
          <div>
            <span className="featured-events__eyebrow">
              THE INNOVANTA EXPERIENCE · 001
            </span>

            <h2
              id="featured-events-heading"
              className="featured-events__title"
            >
              Not just events.
              <br />
              <span>Experiences.</span>
            </h2>
          </div>

          <span className="featured-events__header-note">
            IDEAS MEET PEOPLE.
            <br />
            PEOPLE MAKE THINGS HAPPEN.
          </span>
        </header>

        <motion.article
          className="event-ticket"
          initial={{ opacity: 0, y: 28, rotate: -0.5 }}
          whileInView={{ opacity: 1, y: 0, rotate: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{
            duration: 0.7,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {/* Decorative paper layers */}
          <div className="event-ticket__layer event-ticket__layer--one" />
          <div className="event-ticket__layer event-ticket__layer--two" />

          {/* Main ticket */}
          <div className="event-ticket__paper">
            <aside className="event-ticket__spine">
              <span>INNOVANTA</span>
              <span>EST. 2026</span>
              <span>ADMIT ONE</span>
            </aside>

            <div className="event-ticket__main">
              <div className="event-ticket__top-meta">
                <span className="event-ticket__serial">
                  INVITATION NO. 001
                </span>

                <span className="event-ticket__status">
                  <i
                    className="event-ticket__status-dot"
                    aria-hidden="true"
                  />
                  {statusLabel}
                </span>
              </div>

              <span className="event-ticket__kicker">
                an innovanta gathering
              </span>

              <h3 className="event-ticket__name">
                {renderEventTitle(featuredEvent.name)}
              </h3>

              <div className="event-ticket__title-rule">
                <span />
                <span>YOU'RE INVITED</span>
                <span />
              </div>

              <p className="event-ticket__desc">
                {featuredEvent.description}
              </p>

              <div className="event-ticket__meta-grid">
                <div className="event-ticket__meta-col">
                  <span className="event-ticket__meta-label">TIME</span>
                  <strong className="event-ticket__meta-value">
                    {featuredEvent.time}
                  </strong>
                </div>

                <div className="event-ticket__meta-col">
                  <span className="event-ticket__meta-label">FORMAT</span>
                  <strong className="event-ticket__meta-value">
                    {featuredEvent.format}
                  </strong>
                </div>

                <div className="event-ticket__meta-col">
                  <span className="event-ticket__meta-label">LOCATION</span>
                  <strong className="event-ticket__meta-value">
                    {featuredEvent.venue}
                  </strong>
                </div>
              </div>

              <div className="event-ticket__bottom-line">
                <span>CREATE · CONNECT · COLLABORATE</span>
                <span>IN / 001</span>
              </div>
            </div>

            {/* Perforated divider */}
            <div className="event-ticket__divider" aria-hidden="true">
              <span className="event-ticket__notch event-ticket__notch--top" />
              <span className="event-ticket__notch event-ticket__notch--bottom" />
            </div>

            {/* Ticket stub */}
            <div className="event-ticket__stub">
              <span className="event-ticket__admit">YOUR PASS</span>

              <div
                className={`event-ticket__date-block ${!dateParts ? 'is-tba' : ''}`}
              >
                {dateParts ? (
                  <>
                    <span className="event-ticket__day">
                      {dateParts.day}
                    </span>
                    <span className="event-ticket__month">
                      {dateParts.month}
                    </span>
                    <span className="event-ticket__year">
                      {dateParts.year}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="event-ticket__tba-label">
                      THE DATE
                    </span>
                    <span className="event-ticket__tba-text">
                      TO BE
                    </span>
                    <span className="event-ticket__tba-text">
                      REVEALED
                    </span>
                  </>
                )}
              </div>

              <div className="event-ticket__stub-divider" />

              <div className="event-ticket__barcode-wrap">
                <svg
                  className="event-ticket__barcode"
                  viewBox="0 0 180 42"
                  fill="none"
                  aria-hidden="true"
                >
                  {[
                    [0, 3], [6, 1.5], [10, 4], [17, 1.5],
                    [22, 2.5], [28, 1.5], [33, 5], [41, 1.5],
                    [46, 3], [52, 2], [58, 4.5], [66, 1.5],
                    [71, 2.5], [77, 1.5], [82, 4], [89, 2],
                    [95, 1.5], [100, 3.5], [107, 1.5], [112, 5],
                    [120, 2], [125, 1.5], [130, 3], [137, 2],
                    [143, 4], [150, 1.5], [155, 2.5], [161, 1.5],
                    [166, 4.5], [174, 2.5],
                  ].map(([x, w], index) => (
                    <rect
                      key={index}
                      x={x}
                      y="0"
                      width={w}
                      height="42"
                      fill="currentColor"
                    />
                  ))}
                </svg>

                <span>INNOVANTA · NAGPUR</span>
              </div>

              <Link className="event-ticket__cta" to="/events">
                <span>EXPLORE EVENT</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>

              <span className="event-ticket__stub-number">
                00—001
              </span>
            </div>
          </div>
        </motion.article>

        <footer className="featured-events__footer">
          <span className="featured-events__note">
            A little something is always in the making.
          </span>

          <Link className="featured-events__explore" to="/events">
            <span>VIEW ALL EVENTS</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </footer>
      </div>
    </section>
  )
}