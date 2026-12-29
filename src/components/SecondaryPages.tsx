import { useEffect, useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, Briefcase, CheckCircle2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  aboutMission,
  aboutVision,
  corePhilosophy,
  executiveTeam,
  founder,
  longTermPillars,
  longTermVisionStatement,
} from '../data/about'
import { opportunityCategories } from '../data/opportunities'
import { mapSupabaseOpportunityRow } from '../lib/adminSync'
import { trackEvent } from '../lib/analytics'
import { loadOpportunities } from '../lib/clubStore'
import { sanitizeHttpUrl, validateAndSaveEnquiry } from '../lib/formSecurity'
import { fetchPublicOpportunities } from '../lib/publicData'
import { isSupabaseConfigured } from '../lib/supabase'
import { ExecutiveIdentityCard, FounderIdentityCard } from './LeadershipCards'
import { TiltCard } from './MotionPrimitives'
import { PageTitle } from './PagePrimitives'
import './ProjectsHero.css'
import './CreativeHeroes.css'
import './SubpagesAndModals.css'

export function AboutPage() {
  return (
    <PageTitle
      eyebrow="ABOUT INNOVANTA"
      script="Identity & Direction"
      title="A COMMUNITY BUILT TO CREATE."
      intro="Explain the identity, philosophy, leadership, and long-term direction of the INNOVANTA student-led innovation ecosystem."
    >
      {/* Section 3.1 & 3.2 — Mission & Vision */}
      <section className="about-mv-grid" aria-label="Mission and Vision">
        <motion.article
          className="about-mv-card"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.16 }}
          transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
        >
          <span className="eyebrow">SECTION 3.1 · OUR MISSION</span>
          <h2>Empowering student builders</h2>
          <p>{aboutMission}</p>
        </motion.article>
        <motion.article
          className="about-mv-card"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.16 }}
          transition={{ duration: 0.48, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        >
          <span className="eyebrow">SECTION 3.2 · OUR VISION</span>
          <h2>Connecting talent, ideas &amp; technology</h2>
          <p>{aboutVision}</p>
        </motion.article>
      </section>

      {/* Section 3.3 — Core Philosophy */}
      <section className="about-block" aria-label="Core Philosophy">
        <div className="about-block-head">
          <span className="eyebrow">SECTION 3.3 · CORE PHILOSOPHY</span>
          <h2>MANIFEST. BUILD. IMPACT.</h2>
        </div>
        <div className="about-grid">
          {corePhilosophy.map((item, i) => (
            <TiltCard key={item.num} className="about-card" delay={i * 0.08}>
              <span>{item.num}</span>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </TiltCard>
          ))}
        </div>
      </section>

      {/* Section 3.4 — Executive Team */}
      <section className="about-block" aria-label="Executive Team">
        <div className="about-block-head">
          <span className="eyebrow">SECTION 3.4 · EXECUTIVE TEAM</span>
          <h2>Founding &amp; executive leadership</h2>
        </div>
        <div className="exec-leadership">
          <FounderIdentityCard member={founder} />
          {executiveTeam.map((leader, index) => (
            <ExecutiveIdentityCard key={leader.id} member={leader} index={index + 2} />
          ))}
        </div>
      </section>

      {/* Section 3.5 — Long-Term Vision */}
      <motion.section
        className="about-longterm"
        aria-label="Long-Term Vision"
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.16 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <span className="eyebrow">SECTION 3.5 · LONG-TERM VISION</span>
        <h2>Expanding student opportunities</h2>
        <p>{longTermVisionStatement}</p>
        <div className="about-longterm-tags">
          {longTermPillars.map((pillar) => (
            <span key={pillar} className="format-chip">{pillar}</span>
          ))}
        </div>
        <div className="about-longterm-actions">
          <Link className="solid-button" to="/community">
            Join INNOVANTA <ArrowRight size={15} strokeWidth={1.5} />
          </Link>
          <Link className="outline-button" to="/collaborate">
            Partner with Us <ArrowRight size={15} strokeWidth={1.5} />
          </Link>
        </div>
      </motion.section>
    </PageTitle>
  )
}

export function OpportunitiesPage() {
  const [filter, setFilter] = useState('All')
  const [opportunitiesList, setOpportunitiesList] = useState(loadOpportunities)

  useEffect(() => {
    if (!isSupabaseConfigured()) return
    let active = true
    void fetchPublicOpportunities()
      .then((rows) => {
        if (active && rows) {
          setOpportunitiesList(rows.map(mapSupabaseOpportunityRow))
        }
      })
      .catch(() => {
        // fallback to local list if offline
      })
    return () => {
      active = false
    }
  }, [])

  const categories = ['All', ...opportunityCategories.map((c) => c.title)]
  const visibleCategories =
    filter === 'All' ? opportunityCategories : opportunityCategories.filter((c) => c.title === filter)

  return (
    <main className="page-shell">
      <section className="pj-hero-wrap" aria-label="Opportunities hero">
        <div className="pj-hero-card">
          <div className="pj-hero-grid">
            <div className="pj-hero-copy">
              <div className="pj-pill-row">
                <span className="pj-pill">OPEN DOORS</span>
                <span className="pj-pill-line" aria-hidden="true" />
              </div>

              <h1 className="pj-hero-title">
                Make your next
                <br />
                step count<span className="pj-hero-dot">.</span>
              </h1>

              <p className="pj-hero-desc">
                Discover research, internships, competitions, workshops, and mentorship across the INNOVANTA ecosystem.
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="pj-submit-btn"
                  onClick={() => {
                    document
                      .getElementById('opportunities-list')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                >
                  <span>Explore opportunities</span>
                  <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" />
                </button>
                <Link className="community-quiet-link" to="/community">
                  Meet the teams <ArrowRight size={13} strokeWidth={1.6} />
                </Link>
              </div>
            </div>

            <div className="pj-hero-visual" aria-hidden="true">
              <div className="opp-stage">
                <div className="opp-ticket">
                  <div className="opp-ticket-top">
                    <span className="opp-ticket-tag">OPPORTUNITY PASS</span>
                    <span className="opp-ticket-year">2026</span>
                  </div>
                  <div className="opp-ticket-body">
                    <strong>Research · Grants · Roles</strong>
                    <div className="opp-ticket-lines">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                  <div className="opp-ticket-stub">
                    <span>INNOVANTA ACCESS</span>
                    <span className="opp-ticket-dot" />
                  </div>
                </div>

                <div className="opp-compass">
                  <div className="opp-compass-dial">
                    <span className="opp-compass-cardinal is-n">N</span>
                    <span className="opp-compass-cardinal is-e">E</span>
                    <span className="opp-compass-cardinal is-s">S</span>
                    <span className="opp-compass-cardinal is-w">W</span>
                    <div className="opp-compass-needle" />
                    <span className="opp-compass-pivot" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pj-hero-footer">
            <span className="pj-hero-footer-line" aria-hidden="true" />
            <p className="pj-hero-footer-text">
              <span>Research</span>
              <span aria-hidden="true">•</span>
              <span>Internships</span>
              <span aria-hidden="true">•</span>
              <span>Mentorship</span>
            </p>
            <span className="pj-hero-footer-line" aria-hidden="true" />
          </div>
        </div>
      </section>

      <div className="page-content" id="opportunities-list">
        <div className="filter-row">
          {categories.map((cat) => (
            <button
              className={filter === cat ? 'active' : ''}
              onClick={() => setFilter(cat)}
              key={cat}
              type="button"
            >
              {filter === cat && (
                <motion.span
                  layoutId="opp-filter-pill"
                  className="filter-pill-bg"
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                />
              )}
              <span className="filter-label">{cat}</span>
            </button>
          ))}
        </div>

        <div className="pillar-grid">
          {visibleCategories.map((cat, i) => {
            const isSelected = filter === cat.title
            return (
              <button
                type="button"
                key={cat.title}
                className={`pillar-card is-clickable ${isSelected ? 'is-active' : ''}`}
                aria-pressed={isSelected}
                onClick={() => setFilter((prev) => (prev === cat.title ? 'All' : cat.title))}
              >
                <TiltCard delay={i * 0.04}>
                  <span className="card-index">0{i + 1}</span>
                  <div className="pillar-icon-wrap">
                    <Briefcase size={22} strokeWidth={1.5} />
                  </div>
                  <h3>{cat.title}</h3>
                  <p className="opp-card-desc">{cat.description}</p>
                  <ArrowRight className="card-arrow" size={18} aria-hidden="true" />
                </TiltCard>
              </button>
            )
          })}
        </div>

        <div className="opp-featured-wrap">
          {opportunitiesList.map((item, idx) => (
            <motion.article
              key={item.id}
              className="past-event-card"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.46, delay: Math.min(idx * 0.06, 0.24), ease: [0.16, 1, 0.3, 1] }}
            >
              {idx === 0 && (
                <div className="opp-banner-frame">
                  <picture>
                    <source srcSet="/assets/opportunities-banner.webp" type="image/webp" />
                    <img
                      src="/assets/opportunities-banner.jpg"
                      alt="Student research, fellowships, and mentorship pathways at INNOVANTA"
                      width={1120}
                      height={630}
                      loading="lazy"
                      decoding="async"
                    />
                  </picture>
                </div>
              )}
              <div className="past-header">
                <div>
                  <span className="eyebrow">
                    {item.organization} · {item.category}
                  </span>
                  <h3>{item.title}</h3>
                </div>
                <span className={`status ${item.status === 'open' ? 'open' : item.status === 'closed' ? 'closed' : 'soon'}`}>
                  {item.status === 'open' ? 'Open' : item.status === 'closed' ? 'Closed' : 'Pending'}
                </span>
              </div>
              <p className="past-description">{item.description}</p>
              <div className="event-meta-grid">
                <p>Eligibility: {item.eligibility}</p>
                <p>Deadline: {item.deadline}</p>
              </div>
              {sanitizeHttpUrl(item.applicationUrl) && (
                <div className="event-below-actions">
                  <a className="solid-button" href={sanitizeHttpUrl(item.applicationUrl)} target="_blank" rel="noopener noreferrer">
                    Apply now <ArrowRight size={15} strokeWidth={1.5} />
                  </a>
                </div>
              )}
            </motion.article>
          ))}
        </div>
      </div>
    </main>
  )
}

export function ContactFormPage({ type }: { type: 'collaboration' | 'contact' }) {
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submittedRef, setSubmittedRef] = useState('')

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (submitting) return
    setError('')
    const form = e.currentTarget
    const data = new FormData(form)
    setSubmitting(true)
    try {
      const result = await validateAndSaveEnquiry({
        kind: type,
        name: String(data.get('name') ?? ''),
        email: String(data.get('email') ?? ''),
        phone: String(data.get('phone') ?? ''),
        organization: String(data.get('organization') ?? ''),
        designation: String(data.get('designation') ?? ''),
        category: String(data.get('type') ?? (type === 'collaboration' ? 'Institutional partnership' : 'General enquiry')),
        message: String(data.get('message') ?? ''),
        honeypot: String(data.get('company_website') ?? ''),
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      form.reset()
      trackEvent(`enquiry_${type}_submitted`)
      setSubmittedRef(result.record.id)
      setSent(true)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PageTitle
      eyebrow={type === 'collaboration' ? 'COLLABORATE' : 'CONTACT'}
      title={type === 'collaboration' ? 'START SOMETHING THAT MATTERS.' : 'LET’S BUILD THE CONVERSATION.'}
      intro={
        type === 'collaboration'
          ? 'Partner with INNOVANTA through institutions, sponsorships, venues, mentorship, or joint innovation.'
          : 'Send an enquiry or connect with INNOVANTA on official channels.'
      }
    >
      {sent ? (
        <motion.div className="success-message" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
          <CheckCircle2 />
          <h2>Enquiry received</h2>
          <p>
            Your enquiry was delivered to INNOVANTA and recorded under reference <code>{submittedRef}</code>.
          </p>
          <button className="outline-button" onClick={() => setSent(false)}>
            Send another response
          </button>
        </motion.div>
      ) : (
        <motion.form className="contact-form" onSubmit={(e) => void submit(e)} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} noValidate>
          <input
            type="text"
            name="company_website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="sr-only-honeypot"
          />
          <label>Name<input required maxLength={100} name="name" placeholder="Your name" /></label>
          {type === 'collaboration' && (
            <>
              <label>Organization<input required maxLength={120} name="organization" placeholder="Organization" /></label>
              <label>Designation<input maxLength={100} name="designation" placeholder="Your role" /></label>
            </>
          )}
          <label>Official email<input required maxLength={160} type="email" name="email" placeholder="name@organization.com" /></label>
          <label>Contact number<input maxLength={30} name="phone" type="tel" placeholder="+91 00000 00000" /></label>
          {type === 'collaboration' ? (
            <label>
              Collaboration type
              <select name="type">
                <option>Institutional partnership</option>
                <option>Event sponsorship</option>
                <option>Venue partnership</option>
                <option>Mentorship</option>
                <option>Joint innovation project</option>
              </select>
            </label>
          ) : (
            <label>
              Enquiry type
              <select name="type">
                <option>General enquiry</option>
                <option>Collaboration</option>
              </select>
            </label>
          )}
          <label className="full">Proposal description<textarea required maxLength={2000} name="message" rows={5} placeholder="Tell us what you would like to build together." /></label>
          {error && <p className="form-error full" role="alert">{error}</p>}
          <button className="solid-button full" type="submit" disabled={submitting}>
            {submitting ? 'Submitting…' : type === 'collaboration' ? 'Start a collaboration' : 'Send enquiry'} <ArrowRight size={16} />
          </button>
        </motion.form>
      )}
    </PageTitle>
  )
}

export function NotFoundPage() {
  return (
    <PageTitle
      eyebrow="404 · PAGE NOT FOUND"
      script="Off the blueprint"
      title="THIS PAGE COULD NOT BE FOUND."
      intro="The address you opened does not exist or may have moved inside INNOVANTA."
    >
      <section className="not-found-panel" aria-label="Page not found options">
        <h2>Explore INNOVANTA</h2>
        <p>
          Head back to the homepage or jump directly to our active events, projects, or community directory.
        </p>
        <div className="not-found-actions">
          <Link className="solid-button" to="/">
            Back to Home <ArrowRight size={15} strokeWidth={1.6} />
          </Link>
          <Link className="outline-button" to="/events">
            Browse Events
          </Link>
          <Link className="outline-button" to="/projects">
            Explore Projects
          </Link>
          <Link className="outline-button" to="/community">
            Meet Community
          </Link>
        </div>
      </section>
    </PageTitle>
  )
}
