import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight, CalendarDays, Cpu, FlaskConical, GraduationCap,
  Lock, Moon, Sun, Rocket, Users, Briefcase,
  MapPin, CheckCircle2
} from 'lucide-react'
import { IntroSplash } from './components/IntroSplash'
import { EventsPage } from './components/EventsPage'
import { ProjectsPage } from './components/ProjectsPage'
import { RadialNav } from './components/RadialNav'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import {
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignupPage,
  VerifyEmailPage,
} from './auth/AuthPages'
import { AdminDashboard } from './components/admin/AdminDashboard'
import { isSupabaseConfigured } from './lib/supabase'
import { communityDepartments } from './data/communityDepartments'
import { defaultUpcomingEvents } from './data/events'
import { featuredOpportunities, opportunityCategories } from './data/opportunities'
import { recruitmentStatus } from './data/recruitmentStatus'
import {
  AuthModal,
  formatRoleLabel,
  normalizeRole,
  type AuthUser,
  type UserRole,
} from './components/AuthModal'
import { LoginGate } from './components/LoginGate'
import { InteractiveBlueprintCanvas } from './components/InteractiveBlueprintCanvas'
import { ScrollProgressBar, TiltCard } from './components/MotionPrimitives'
import './App.css'

function Logo() {
  return (
    <Link className="logo" to="/" aria-label="INNOVANTA home">
      <motion.img
        src="/assets/innovanta-symbol.png"
        alt=""
        whileHover={{ rotate: 8, scale: 1.06 }}
        transition={{ type: 'spring', stiffness: 320, damping: 18 }}
      />
    </Link>
  )
}

function Blueprint({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return (
    <div className={`blueprint ${className}`}>
      <div className="grain" />
      <InteractiveBlueprintCanvas />
      {children}
    </div>
  )
}

function InfinityArt({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`infinity-art ${compact ? 'compact' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 700 390" fill="none">
        <ellipse cx="350" cy="195" rx="292" ry="292" stroke="currentColor" strokeOpacity=".12" />
        <ellipse cx="350" cy="195" rx="220" ry="220" stroke="currentColor" strokeOpacity=".1" strokeDasharray="3 8" />
        <path
          d="M350 195C292 85 186 67 109 122C31 178 43 296 146 314C252 333 300 263 350 195C400 127 448 57 554 76C660 95 668 214 590 268C512 322 408 305 350 195Z"
          stroke="#b99be8"
          strokeWidth="42"
          strokeLinecap="round"
          opacity=".7"
        />
        <path
          d="M350 195C292 85 186 67 109 122C31 178 43 296 146 314C252 333 300 263 350 195C400 127 448 57 554 76C660 95 668 214 590 268C512 322 408 305 350 195Z"
          stroke="#d9a34e"
          strokeWidth="38"
          strokeLinecap="round"
          opacity=".38"
          transform="translate(34 18)"
        />
        <path
          d="M350 195C292 85 186 67 109 122C31 178 43 296 146 314C252 333 300 263 350 195C400 127 448 57 554 76C660 95 668 214 590 268C512 322 408 305 350 195Z"
          stroke="currentColor"
          strokeOpacity=".18"
          strokeWidth="2"
          strokeDasharray="7 9"
        />
        <path d="M350 195L350 24M350 195L350 366M350 195L105 195M350 195L595 195" stroke="currentColor" strokeOpacity=".16" />
        <circle cx="350" cy="195" r="8" fill="#b99be8" />
        <circle cx="350" cy="195" r="3" fill="#302019" />
      </svg>
    </div>
  )
}

function Navbar({
  user,
  onAuthSuccess,
  onLogout,
}: {
  user: AuthUser | null
  onAuthSuccess: (user: AuthUser) => void
  onLogout: () => void
}) {
  const [dark, setDark] = useState(() => localStorage.getItem('innovanta-theme') === 'dark')
  const [authMode, setAuthMode] = useState<'login' | 'signup' | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('innovanta-theme', dark ? 'dark' : 'light')
  }, [dark])

  const toggleTheme = (e: React.MouseEvent<HTMLButtonElement>) => {
    const nextDark = !dark
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> }
    }

    if (!doc.startViewTransition || reduced) {
      document.documentElement.classList.add('theme-transitioning')
      setDark(nextDark)
      window.setTimeout(() => {
        document.documentElement.classList.remove('theme-transitioning')
      }, 450)
      return
    }

    const rect = e.currentTarget.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    )

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        setDark(nextDark)
      })
      document.documentElement.dataset.theme = nextDark ? 'dark' : 'light'
    })

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 550,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      )
    })
  }

  return (
    <>
      <header className="navbar">
        <Logo />
        <div className="nav-actions">
          <motion.button
            className="icon-button theme-toggle"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            whileTap={{ scale: 0.9 }}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={dark ? 'sun' : 'moon'}
                initial={{ opacity: 0, rotate: -45, scale: 0.7 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 45, scale: 0.7 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                style={{ display: 'inline-flex' }}
              >
                {dark ? <Sun size={17} strokeWidth={1.5} /> : <Moon size={17} strokeWidth={1.5} />}
              </motion.span>
            </AnimatePresence>
          </motion.button>
          {user ? (
            <>
              {normalizeRole(user.role) === 'admin' && (
                <Link className="text-button" to="/admin">
                  Admin
                </Link>
              )}
              <span className="user-pill" title={`${user.email} (${formatRoleLabel(normalizeRole(user.role))})`}>
                <span>{user.name}</span>
                <em className={`role-tag role-${normalizeRole(user.role)}`}>
                  {formatRoleLabel(normalizeRole(user.role))}
                </em>
              </span>
              <button type="button" className="outline-button" onClick={onLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <button type="button" className="text-button" onClick={() => setAuthMode('login')}>
                Log in
              </button>
              <button type="button" className="outline-button" onClick={() => setAuthMode('signup')}>
                Sign up
              </button>
            </>
          )}
        </div>
      </header>
      <AuthModal
        mode={authMode}
        onClose={() => setAuthMode(null)}
        onSwitchMode={setAuthMode}
        onSuccess={onAuthSuccess}
      />
    </>
  )
}

const pillars = [
  [Cpu, 'Technology & AI', '/projects'],
  [Rocket, 'Innovation & Projects', '/projects'],
  [FlaskConical, 'Research & Knowledge', '/about'],
  [Briefcase, 'Entrepreneurship', '/opportunities'],
  [Users, 'Events & Community', '/events'],
  [GraduationCap, 'Partnerships & Outreach', '/collaborate'],
] as const

function SectionHeading({ eyebrow, title, script }: { eyebrow: string; title: string; script?: string }) {
  return (
    <motion.div
      className="section-heading"
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
    >
      {script && <span className="script">{script}</span>}
      <span className="eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
    </motion.div>
  )
}

function Home() {
  return <>
    <Blueprint className="hero">
      <div className="parallax-infinity-wrap">
        <InfinityArt />
      </div>
      <motion.div
        className="hero-copy"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <img
          className="hero-official-logo"
          src="/assets/innovanta-logo.png"
          alt="INNOVANTA — Manifest. Build. Impact."
        />
        <span className="eyebrow">An open innovation ecosystem</span>
        <h1>
          Ideas into action,<br />
          <em>innovation</em> into impact
        </h1>
        <p>A space where curious minds collaborate, experiment, build meaningful projects, explore opportunities, and create what comes next.</p>
        <div className="hero-actions">
          <Link className="solid-button" to="/community">Join the community <ArrowRight size={16} strokeWidth={1.5} /></Link>
          <Link className="text-link" to="/about">Explore INNOVANTA <ArrowRight size={15} strokeWidth={1.5} /></Link>
        </div>
        <div className="manifest">Manifest · <b>Build</b> · Impact</div>
      </motion.div>
    </Blueprint>

    <main>
      <section className="intro section">
        <SectionHeading eyebrow="About INNOVANTA" script="An ecosystem for the curious" title="Where vision meets execution" />
        <motion.p
          className="intro-text"
          initial={{ opacity: 0, x: 24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.7, delay: 0.12 }}
        >
          INNOVANTA is a student-led innovation ecosystem for technology enthusiasts, researchers, builders, entrepreneurs, and creative minds. We turn shared curiosity into real-world experiences.
        </motion.p>
      </section>

      <section className="section">
        <SectionHeading eyebrow="The six pillars" title="Built around every way ideas grow" />
        <div className="pillar-grid">
          {pillars.map(([Icon, title, to], i) => {
            const IconComponent = Icon
            return (
              <Link className="pillar-card" key={title} to={to}>
                <TiltCard delay={i * 0.06}>
                  <span className="card-index">0{i + 1}</span>
                  <motion.div
                    className="pillar-icon-wrap"
                    whileHover={{ rotate: 12, scale: 1.15 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 16 }}
                  >
                    <IconComponent size={24} strokeWidth={1.5} />
                  </motion.div>
                  <h3>{title}</h3>
                  <ArrowRight className="card-arrow" size={18} />
                </TiltCard>
              </Link>
            )
          })}
        </div>
      </section>

      <section className="section feature-section">
        <div>
          <SectionHeading eyebrow="What we do" title="Make ideas impossible to ignore" />
          <div className="activity-list">
            {['Build projects', 'Conduct research', 'Host events', 'Develop communities', 'Connect innovators', 'Create opportunities'].map((item, i) => (
              <motion.div
                key={item}
                initial={{ opacity: 0, x: -18 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: i * 0.06, duration: 0.45 }}
              >
                <span>0{i + 1}</span>{item}
              </motion.div>
            ))}
          </div>
        </div>
        <TiltCard className="orbital-card">
          <InfinityArt compact />
          <motion.div
            className="orbital-label"
            animate={{ opacity: [0.55, 1, 0.55] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          >
            IDEA / EXPERIMENT / IMPACT
          </motion.div>
        </TiltCard>
      </section>

      <section className="section">
        <SectionHeading eyebrow="Featured events" script="Moments and memories" title="Gather, exchange, build" />
        {(() => {
          const featuredEvent =
            defaultUpcomingEvents.find((e) => e.status === 'OPEN') ?? defaultUpcomingEvents[0]
          return (
            <motion.div
              className="event-preview"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.65 }}
            >
              <article className="poster-card brew">
                <motion.div
                  className="poster-orb"
                  animate={{ scale: [1, 1.18, 1], rotate: [0, 90, 0] }}
                  transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
                />
                <span>an innovanta gathering</span>
                <h3>BREW <b>&amp;</b> BUILD</h3>
                <small>{featuredEvent.posterTag}</small>
              </article>
              <div className="event-detail">
                <span className="status open"><i className="pulse-dot" />{featuredEvent.status}</span>
                <span className="eyebrow">UPCOMING GATHERING</span>
                <h3>{featuredEvent.name}</h3>
                <p>{featuredEvent.description}</p>
                <div className="detail-row"><CalendarDays size={17} /> {featuredEvent.date} · {featuredEvent.time}</div>
                <div className="detail-row"><MapPin size={17} /> {featuredEvent.format} · {featuredEvent.venue}</div>
                <Link className="outline-button" to="/events">Explore events <ArrowRight size={16} /></Link>
              </div>
            </motion.div>
          )
        })()}
      </section>

      <section className="join-banner">
        <Blueprint>
          <InfinityArt compact />
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.65 }}
          >
            <span className="eyebrow">Join the movement</span>
            <h2>Your ideas deserve<br />a platform</h2>
            <div style={{ display: 'inline-block' }}>
              <Link className="solid-button" to="/community">Join INNOVANTA <ArrowRight size={16} strokeWidth={1.5} /></Link>
            </div>
          </motion.div>
        </Blueprint>
      </section>
    </main>
  </>
}

function Events({ userRole }: { userRole?: UserRole }) {
  return <EventsPage PageTitle={PageTitle} userRole={userRole} />
}

function PageTitle({ eyebrow, script, title, intro, children }: { eyebrow: string; script?: string; title: string; intro: string; children?: React.ReactNode }) {
  return (
    <Blueprint className="page-title">
      <motion.div
        className="page-title-inner"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="eyebrow">{eyebrow}</span>
        {script && <span className="script">{script}</span>}
        <h1>{title}</h1>
        <p>{intro}</p>
      </motion.div>
      {children && <div className="page-content">{children}</div>}
    </Blueprint>
  )
}

function About() {
  return <PageTitle eyebrow="ABOUT INNOVANTA" script="Our story" title="A COMMUNITY BUILT TO CREATE." intro="INNOVANTA brings together people who believe meaningful progress starts with curiosity, collaboration, and action.">
    <div className="about-grid">
      {[
        ['01', 'Manifest', 'Imagine possibilities. Give shape to ambitious ideas and make room for experimentation.'],
        ['02', 'Build', 'Turn ideas into action through projects, research, events, and interdisciplinary collaboration.'],
        ['03', 'Impact', 'Create meaningful change in communities, institutions, and the wider innovation ecosystem.'],
      ].map(([num, heading, body], i) => (
        <TiltCard key={num} className="about-card" delay={i * 0.1}>
          <span>{num}</span>
          <h2>{heading}</h2>
          <p>{body}</p>
        </TiltCard>
      ))}
    </div>
  </PageTitle>
}

function Projects({ userRole }: { userRole?: UserRole }) {
  return <ProjectsPage Blueprint={Blueprint} InfinityArt={InfinityArt} userRole={userRole} />
}

function Opportunities() {
  const [filter, setFilter] = useState('All')
  const categories = ['All', ...opportunityCategories.map((c) => c.title)]
  const visibleCategories =
    filter === 'All' ? opportunityCategories : opportunityCategories.filter((c) => c.title === filter)

  return (
    <PageTitle
      eyebrow="Opportunities"
      title="Make your next step mean something"
      intro="Discover research, internships, competitions, workshops, and mentorship across the INNOVANTA ecosystem."
    >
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
        {visibleCategories.map((cat, i) => (
          <TiltCard className="pillar-card" key={cat.title} delay={i * 0.04}>
            <span className="card-index">0{i + 1}</span>
            <div className="pillar-icon-wrap">
              <Briefcase size={22} strokeWidth={1.5} />
            </div>
            <h3>{cat.title}</h3>
            <p className="opp-card-desc">{cat.description}</p>
          </TiltCard>
        ))}
      </div>

      <div className="opp-featured-wrap">
        {featuredOpportunities.map((item) => (
          <article key={item.id} className="past-event-card">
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
            {item.applicationUrl && (
              <div className="event-below-actions">
                <a className="solid-button" href={item.applicationUrl} target="_blank" rel="noopener noreferrer">
                  Apply now <ArrowRight size={15} strokeWidth={1.5} />
                </a>
              </div>
            )}
          </article>
        ))}
      </div>
    </PageTitle>
  )
}

function Community() {
  const communitySignupUrl =
    'https://docs.google.com/forms/d/e/1FAIpQLSczCWey4lBtcnEA6KGtdr54m03EU6zxE84C6eJOOj3pQwy7nQ/viewform?usp=header'

  return (
    <PageTitle
      eyebrow="Community and departments"
      script="There is a place for you here"
      title="Bring your curiosity, build with others"
      intro="Join the wider ecosystem or explore departments and team roles across INNOVANTA."
    >
      <section className="pillar-grid">
        {communityDepartments.map(({ icon: Icon, title, description }, i) => (
          <TiltCard key={title} className="pillar-card" delay={i * 0.04}>
            <span className="card-index">0{i + 1}</span>
            <div className="pillar-icon-wrap">
              <Icon size={22} strokeWidth={1.5} />
            </div>
            <h3>{title}</h3>
            <p className="opp-card-desc">{description}</p>
          </TiltCard>
        ))}
      </section>

      <div className="recruit-banner">
        <div>
          <span className={`status ${recruitmentStatus.state === 'open' ? 'open' : recruitmentStatus.state === 'closed' ? 'closed' : 'soon'}`}>
            {recruitmentStatus.state === 'open'
              ? 'Recruitment open'
              : recruitmentStatus.state === 'closed'
                ? 'Recruitment closed'
                : 'To be announced'}
          </span>
          <h2 className="recruit-title">Team recruitment</h2>
          <p className="past-description">
            We are looking for curious minds across engineering, design, research, and community
            operations who want to build and create impact.
          </p>
        </div>
        <a
          className="solid-button"
          href={communitySignupUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Join the team <ArrowRight size={16} strokeWidth={1.5} />
        </a>
      </div>
    </PageTitle>
  )
}

function AdminHub() {
  if (isSupabaseConfigured()) {
    return <AdminDashboard />
  }
  return (
    <PageTitle
      eyebrow="Admin workspace"
      title="Admin control hub"
      intro="Manage events, door check-in passes, project submissions, or connect Supabase for multi-device sync."
    >
      <div className="admin-hub-grid">
        <article className="project-card">
          <span className="eyebrow">Events and check-in</span>
          <h3>Events, gallery and passes</h3>
          <p className="project-summary">
            Manage upcoming events, upload uncropped banners and event photos, and run the live QR
            check-in desk.
          </p>
          <Link className="solid-button" to="/events">
            Open events manager <ArrowRight size={15} strokeWidth={1.5} />
          </Link>
        </article>
        <article className="project-card">
          <span className="eyebrow">Projects and ideas</span>
          <h3>Project submissions</h3>
          <p className="project-summary">
            Review community collaboration proposals, edit project statuses, and manage contributor
            LinkedIn/GitHub profiles.
          </p>
          <Link className="solid-button" to="/projects">
            Open projects manager <ArrowRight size={15} strokeWidth={1.5} />
          </Link>
        </article>
      </div>
    </PageTitle>
  )
}

function FormPage({ type }: { type: 'collaboration' | 'contact' }) {
  const [sent, setSent] = useState(false)
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSent(true)
  }
  return <PageTitle eyebrow={type === 'collaboration' ? 'COLLABORATE' : 'CONTACT'} title={type === 'collaboration' ? 'START SOMETHING THAT MATTERS.' : 'LET’S BUILD THE CONVERSATION.'} intro={type === 'collaboration' ? 'Partner with INNOVANTA through institutions, sponsorships, venues, mentorship, or joint innovation.' : 'Send an enquiry or connect with INNOVANTA on official channels.'}>
    {sent ? (
      <motion.div className="success-message" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <CheckCircle2 />
        <h2>Enquiry prepared</h2>
        <p>This demo form is ready for backend delivery. No data has been transmitted.</p>
        <button className="outline-button" onClick={() => setSent(false)}>Send another response</button>
      </motion.div>
    ) : (
      <motion.form className="contact-form" onSubmit={submit} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <label>Name<input required name="name" placeholder="Your name" /></label>
        {type === 'collaboration' && <><label>Organization<input required name="organization" placeholder="Organization" /></label><label>Designation<input name="designation" placeholder="Your role" /></label></>}
        <label>Official email<input required type="email" name="email" placeholder="name@organization.com" /></label>
        <label>Contact number<input name="phone" type="tel" placeholder="+91 00000 00000" /></label>
        {type === 'collaboration' ? <label>Collaboration type<select name="type"><option>Institutional partnership</option><option>Event sponsorship</option><option>Venue partnership</option><option>Mentorship</option><option>Joint innovation project</option></select></label> : <label>Enquiry type<select><option>General enquiry</option><option>Collaboration</option></select></label>}
        <label className="full">Proposal description<textarea required name="message" rows={5} placeholder="Tell us what you would like to build together." /></label>
        <button className="solid-button full" type="submit">{type === 'collaboration' ? 'Start a collaboration' : 'Send enquiry'} <ArrowRight size={16} /></button>
      </motion.form>
    )}
  </PageTitle>
}

function Footer() {
  return (
    <footer>
      <div className="footer-brand">
        <Link to="/" aria-label="INNOVANTA home">
          <img src="/assets/innovanta-logo.png" alt="INNOVANTA — Manifest. Build. Impact." />
        </Link>
      </div>
      <div className="footer-links">
        <div><span>Explore</span><Link to="/about">About</Link><Link to="/events">Events</Link><Link to="/projects">Projects</Link></div>
        <div><span>Connect</span><Link to="/community">Community</Link><Link to="/collaborate">Collaborate</Link><Link to="/contact">Contact</Link></div>
      </div>
      <div className="socials">
        <motion.a whileHover={{ y: -3, scale: 1.08 }} href="https://www.instagram.com/" aria-label="Instagram">IG</motion.a>
        <motion.a whileHover={{ y: -3, scale: 1.08 }} href="https://www.linkedin.com/" aria-label="LinkedIn">IN</motion.a>
      </div>
    </footer>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function ProtectedRoute({
  user,
  allowedRoles,
  onOpenLogin,
  children,
}: {
  user: AuthUser | null
  allowedRoles?: UserRole[]
  onOpenLogin: () => void
  children: React.ReactNode
}) {
  if (!user) {
    return (
      <PageTitle
        eyebrow="Protected route"
        title="Sign in to continue"
        intro="This section is available to signed-in INNOVANTA members, builders, and admins."
      >
        <div className="empty-state">
          <Lock size={32} strokeWidth={1.5} />
          <h2>Authentication required</h2>
          <p>Log in with Google or create an account to access this workspace.</p>
          <button type="button" className="solid-button" onClick={onOpenLogin}>
            Log in or sign up <ArrowRight size={15} strokeWidth={1.5} />
          </button>
        </div>
      </PageTitle>
    )
  }

  const currentRole = normalizeRole(user.role)
  if (allowedRoles && !allowedRoles.includes(currentRole)) {
    return (
      <PageTitle
        eyebrow="Role-based access"
        title="Access restricted"
        intro={`Your current role (${formatRoleLabel(currentRole)}) does not have permission to view this page.`}
      >
        <div className="empty-state">
          <Lock size={32} strokeWidth={1.5} />
          <h2>Insufficient role permissions</h2>
          <p>Required role: {allowedRoles.map(formatRoleLabel).join(' or ')}.</p>
        </div>
      </PageTitle>
    )
  }

  return <>{children}</>
}

function AnimatedRoutes({
  user,
  onOpenLogin,
}: {
  user: AuthUser | null
  onOpenLogin: () => void
}) {
  const location = useLocation()
  const role = user ? normalizeRole(user.role) : undefined
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -12 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        <Routes location={location}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route
            path="/events"
            element={
              <ProtectedRoute user={user} onOpenLogin={onOpenLogin}>
                <Events userRole={role} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/projects"
            element={
              <ProtectedRoute user={user} onOpenLogin={onOpenLogin}>
                <Projects userRole={role} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/opportunities"
            element={
              <ProtectedRoute user={user} onOpenLogin={onOpenLogin}>
                <Opportunities />
              </ProtectedRoute>
            }
          />
          <Route
            path="/community"
            element={
              <ProtectedRoute user={user} onOpenLogin={onOpenLogin}>
                <Community />
              </ProtectedRoute>
            }
          />
          <Route
            path="/collaborate"
            element={
              <ProtectedRoute user={user} onOpenLogin={onOpenLogin}>
                <FormPage type="collaboration" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute user={user} allowedRoles={['admin']} onOpenLogin={onOpenLogin}>
                <AdminHub />
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/contact" element={<FormPage type="contact" />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  )
}

function AppShell() {
  const [introDone, setIntroDone] = useState(false)
  const [gateDismissed, setGateDismissed] = useState(false)
  const supaAuth = useAuth()
  const [localUser, setLocalUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem('innovanta-session-v1')
      return saved ? (JSON.parse(saved) as AuthUser) : null
    } catch {
      return null
    }
  })

  const user: AuthUser | null =
    isSupabaseConfigured() && supaAuth.user
      ? {
          name:
            supaAuth.profile?.full_name ||
            supaAuth.user.email?.split('@')[0] ||
            'Member',
          email: supaAuth.user.email ?? '',
          role: normalizeRole(supaAuth.profile?.role),
          provider: 'email',
        }
      : localUser

  const handleAuthSuccess = (nextUser: AuthUser) => {
    const normalized: AuthUser = { ...nextUser, role: normalizeRole(nextUser.role) }
    setLocalUser(normalized)
    setGateDismissed(true)
    try {
      localStorage.setItem('innovanta-session-v1', JSON.stringify(normalized))
      if (normalized.role === 'admin') {
        sessionStorage.setItem('innovanta-admin-unlocked', 'true')
      } else {
        sessionStorage.removeItem('innovanta-admin-unlocked')
      }
    } catch {
      // ignore
    }
  }

  const handleLogout = () => {
    setLocalUser(null)
    if (isSupabaseConfigured() && supaAuth.user) {
      void supaAuth.signOut()
    }
    try {
      localStorage.removeItem('innovanta-session-v1')
      sessionStorage.removeItem('innovanta-admin-unlocked')
    } catch {
      // ignore
    }
  }

  return (
    <BrowserRouter>
      <IntroSplash onComplete={() => setIntroDone(true)} />
      <LoginGate
        open={introDone && !user && !gateDismissed}
        onSuccess={handleAuthSuccess}
        onSkip={() => setGateDismissed(true)}
      />
      <ScrollProgressBar />
      <ScrollToTop />
      <Navbar user={user} onAuthSuccess={handleAuthSuccess} onLogout={handleLogout} />
      <RadialNav />
      <AnimatedRoutes user={user} onOpenLogin={() => setGateDismissed(false)} />
      <Footer />
    </BrowserRouter>
  )
}

function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  )
}

export default App
