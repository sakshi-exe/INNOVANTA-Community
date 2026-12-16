import { lazy, Suspense, useCallback, useEffect, useState, type ComponentType } from 'react'
import { flushSync } from 'react-dom'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import {
  ArrowRight, ArrowUp, Cpu, FlaskConical, GraduationCap,
  Lock, Mail, Menu, Moon, Search, Sun, Rocket, Users, Briefcase,
  CheckCircle2, X
} from 'lucide-react'
import { IntroSplash } from './components/IntroSplash'
import { BrandLogo } from './components/BrandLogo'
import { HeroSection } from './components/HeroSection'
import { AboutInnovantaSection } from './components/AboutInnovantaSection'
import { WhatWeDoSection } from './components/WhatWeDoSection'
import { FeaturedEventsSection } from './components/FeaturedEventsSection'
import { ExecutiveIdentityCard, FounderIdentityCard } from './components/LeadershipCards'
const CHUNK_RELOAD_KEY = 'innovanta-chunk-reload-ts'

function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '')
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed/i.test(
    msg,
  )
}

function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await loader()
    } catch (error) {
      if (typeof window !== 'undefined' && isChunkLoadError(error)) {
        const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0')
        if (!Number.isFinite(lastReload) || Date.now() - lastReload > 15_000) {
          window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()))
          window.location.reload()
          return new Promise<{ default: T }>(() => {})
        }
      }
      throw error
    }
  })
}

const GlobalSearchModal = lazyWithRetry(() =>
  import('./components/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal })),
)
const SiteAssistant = lazyWithRetry(() =>
  import('./components/SiteAssistant').then((m) => ({ default: m.SiteAssistant })),
)
const LoginGate = lazyWithRetry(() =>
  import('./components/LoginGate').then((m) => ({ default: m.LoginGate })),
)
import { FeatureBoundary } from './components/FeatureBoundary'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { useSiteControl, useSiteFeature } from './lib/siteControl'
import { installGlobalErrorCapture } from './lib/siteDiagnostics'
import {
  getAnalyticsConsent,
  isDoNotTrackEnabled,
  setAnalyticsConsent,
  trackEvent,
  trackPageView,
} from './lib/analytics'
import { validateAndSaveEnquiry, sanitizeHttpUrl } from './lib/formSecurity'

const EventsPage = lazyWithRetry(() =>
  import('./components/EventsPage').then((m) => ({ default: m.EventsPage })),
)
const ProjectsPage = lazyWithRetry(() =>
  import('./components/ProjectsPage').then((m) => ({ default: m.ProjectsPage })),
)
const CommunityPage = lazyWithRetry(() =>
  import('./components/CommunityPage').then((m) => ({ default: m.CommunityPage })),
)
const NoticeBoardPage = lazyWithRetry(() =>
  import('./components/NoticeBoardPage').then((m) => ({ default: m.NoticeBoardPage })),
)
const AdminCommandCenter = lazyWithRetry(() =>
  import('./components/admin/AdminCommandCenter').then((m) => ({ default: m.AdminCommandCenter })),
)
const AccountSection = lazyWithRetry(() =>
  import('./components/AccountSection').then((m) => ({ default: m.AccountSection })),
)
const LoginPage = lazyWithRetry(() =>
  import('./auth/AuthPages').then((m) => ({ default: m.LoginPage })),
)
const SignupPage = lazyWithRetry(() =>
  import('./auth/AuthPages').then((m) => ({ default: m.SignupPage })),
)
const ForgotPasswordPage = lazyWithRetry(() =>
  import('./auth/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })),
)
const ResetPasswordPage = lazyWithRetry(() =>
  import('./auth/AuthPages').then((m) => ({ default: m.ResetPasswordPage })),
)
const VerifyEmailPage = lazyWithRetry(() =>
  import('./auth/AuthPages').then((m) => ({ default: m.VerifyEmailPage })),
)
const CertificateVerifyPage = lazyWithRetry(() =>
  import('./components/CertificateVerifyPage').then((m) => ({ default: m.CertificateVerifyPage })),
)
import {
  addNewsletterSubscriber,
  loadClubBroadcast,
  loadOpportunities,
} from './lib/clubStore'
import { mapSupabaseOpportunityRow } from './lib/adminSync'
import { fetchPublicOpportunities } from './lib/publicData'
import {
  fetchNotices,
  isNoticeActive,
  loadLocalNotices,
  sortNotices,
  type NoticeItem,
} from './lib/noticeBoard'
import {
  fetchSiteSetting,
  SITE_SETTINGS_UPDATED_EVENT,
  submitNewsletterToSupabase,
  subscribeToSiteSettings,
} from './lib/siteSettings'
import { isSupabaseConfigured } from './lib/supabase'
import {
  endAuthenticatedSession,
  formatRoleLabel,
  normalizeRole,
  resolveAdminAccess,
  resolveIdentity,
  type AdminAccess,
  type AuthUser,
  type UserRole,
} from './auth/identity'
import { opportunityCategories } from './data/opportunities'
import {
  aboutMission,
  aboutVision,
  corePhilosophy,
  executiveTeam,
  founder,
  longTermPillars,
  longTermVisionStatement,
} from './data/about'
import { AuthModal } from './components/AuthModal'
import { InteractiveBlueprintCanvas } from './components/InteractiveBlueprintCanvas'
import { ScrollProgressBar, TiltCard } from './components/MotionPrimitives'
import { nav } from './data/nav'
import './App.css'
import './components/ProjectsHero.css'
import './components/CreativeHeroes.css'

function Logo() {
  return (
    <Link className="logo" to="/" aria-label="INNOVANTA home">
      <motion.span
        className="logo-motion"
        whileHover={{ rotate: 8, scale: 1.06 }}
        transition={{ type: 'spring', stiffness: 320, damping: 18 }}
      >
        <BrandLogo variant="symbol" className="logo-brand" decorative />
      </motion.span>
    </Link>
  )
}

function Blueprint({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return (
    <div className={`blueprint-section ${className}`}>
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
  isAdmin,
  onAuthSuccess,
  onLogout,
  onOpenSearch,
}: {
  user: AuthUser | null
  isAdmin: boolean
  onAuthSuccess: () => void
  onLogout: () => void
  onOpenSearch: () => void
}) {
  const visibleNavItems = nav.filter((item) => item.to !== '/admin' || isAdmin)
  const location = useLocation()
  const [dark, setDark] = useState(() => localStorage.getItem('innovanta-theme') === 'dark')
  const [authMode, setAuthMode] = useState<'login' | 'signup' | null>(null)
  const { enabled: globalSearchEnabled } = useSiteFeature('globalSearch')
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null)
  const mobileMenuOpen = mobileMenuPath === location.pathname

  useEffect(() => {
    if (!mobileMenuOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuPath(null)
    }
    const onResize = () => {
      if (window.innerWidth > 900) setMobileMenuPath(null)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
    }
  }, [mobileMenuOpen])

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
        <nav className="nav-links" aria-label="Primary navigation">
          {visibleNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="nav-actions">
          {globalSearchEnabled && (
            <button
              type="button"
              className="icon-button"
              onClick={onOpenSearch}
              aria-label="Search website (Ctrl+K)"
              title="Search website (Ctrl+K)"
            >
              <Search size={16} strokeWidth={1.6} />
            </button>
          )}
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
              <Link
                to="/account"
                className="user-pill"
                style={{ textDecoration: 'none' }}
                title={`${user.email} · Manage account`}
              >
                <span>{user.name}</span>
                <em className={`role-tag role-${normalizeRole(user.role)}`}>
                  {formatRoleLabel(normalizeRole(user.role))}
                </em>
              </Link>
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
          <button
            type="button"
            className="icon-button nav-menu-toggle"
            onClick={() => setMobileMenuPath((prev) => (prev === location.pathname ? null : location.pathname))}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X size={18} strokeWidth={1.7} /> : <Menu size={18} strokeWidth={1.7} />}
          </button>
        </div>
      </header>
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              className="nav-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileMenuPath(null)}
              aria-hidden="true"
            />
            <motion.nav
              id="mobile-nav-drawer"
              className="nav-drawer"
              aria-label="Mobile navigation"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {visibleNavItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) => `nav-drawer-link${isActive ? ' active' : ''}`}
                  onClick={() => setMobileMenuPath(null)}
                >
                  <span>{item.label}</span>
                  <ArrowRight size={14} strokeWidth={1.6} aria-hidden="true" />
                </NavLink>
              ))}
              {user && (
                <NavLink
                  to="/account"
                  className={({ isActive }) => `nav-drawer-link${isActive ? ' active' : ''}`}
                  onClick={() => setMobileMenuPath(null)}
                >
                  <span>Account &amp; Verification</span>
                  <ArrowRight size={14} strokeWidth={1.6} aria-hidden="true" />
                </NavLink>
              )}
            </motion.nav>
          </>
        )}
      </AnimatePresence>
      <AuthModal
        mode={authMode}
        onClose={() => setAuthMode(null)}
        onSwitchMode={setAuthMode}
        onSuccess={() => {
          setAuthMode(null)
          onAuthSuccess()
        }}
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

function HomePinnedNotice() {
  const [pinnedNotice, setPinnedNotice] = useState<NoticeItem | null>(() => {
    const active = sortNotices(loadLocalNotices()).filter((n) => n.pinned && isNoticeActive(n))
    return active[0] ?? null
  })

  useEffect(() => {
    let active = true
    const refresh = () => {
      void fetchNotices()
        .then((items) => {
          if (!active) return
          const top = sortNotices(items).find((n) => n.pinned && isNoticeActive(n)) ?? null
          setPinnedNotice(top)
        })
        .catch(() => {})
    }
    refresh()
    const unsubscribe = subscribeToSiteSettings(refresh)
    window.addEventListener(SITE_SETTINGS_UPDATED_EVENT, refresh)
    return () => {
      active = false
      unsubscribe()
      window.removeEventListener(SITE_SETTINGS_UPDATED_EVENT, refresh)
    }
  }, [])

  if (!pinnedNotice) return null

  return (
    <div className="home-pinned-notice-wrap">
      <div className="home-pinned-notice" role="region" aria-label="Pinned club notice">
        <div className="home-pinned-notice-copy">
          <span className="ticket-pill">{pinnedNotice.category}</span>
          <strong>{pinnedNotice.title}</strong>
          <span>{pinnedNotice.body}</span>
        </div>
        <div className="home-pinned-notice-actions">
          <Link className="text-link" to="/notices">
            Notice Board <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  )
}

function Home() {
  return <>
    <HeroSection />
    <HomePinnedNotice />

    <main id="main-content" tabIndex={-1} className="home-main">
      <AboutInnovantaSection />

      <section className="section">
        <SectionHeading eyebrow="The six pillars" title="Built around every way ideas grow" />
        <div className="pillar-grid">
          {pillars.map(([Icon, title, to], i) => {
            const IconComponent = Icon
            return (
              <Link className="pillar-card is-clickable" key={title} to={to}>
                <TiltCard delay={i * 0.05}>
                  <span className="card-index">0{i + 1}</span>
                  <motion.div
                    className="pillar-icon-wrap"
                    whileHover={{ rotate: 10, scale: 1.12 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 18 }}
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

      <WhatWeDoSection />

      <FeaturedEventsSection />

      <section className="join-banner">
        <div className="home-join-frame">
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
        </div>
      </section>
    </main>
  </>
}

function Events({
  isAuthenticated,
  onRequireLogin,
}: {
  isAuthenticated?: boolean
  onRequireLogin?: () => void
}) {
  return (
    <EventsPage
      PageTitle={PageTitle}
      isAuthenticated={isAuthenticated}
      onRequireLogin={onRequireLogin}
    />
  )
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
      {children && <main id="main-content" tabIndex={-1} className="page-content">{children}</main>}
    </Blueprint>
  )
}

function About() {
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

function Projects() {
  return <ProjectsPage Blueprint={Blueprint} InfinityArt={InfinityArt} />
}

function Opportunities() {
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
                  <img
                    src="/assets/opportunities-banner.jpg"
                    alt="Student research, fellowships, and mentorship pathways at INNOVANTA"
                    loading="lazy"
                  />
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

function Community({ isAdmin }: { isAdmin: boolean }) {
  return <CommunityPage PageTitle={PageTitle} isAdmin={isAdmin} />
}

function AdminHub() {
  return <AdminCommandCenter />
}

function FormPage({ type }: { type: 'collaboration' | 'contact' }) {
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [submittedRef, setSubmittedRef] = useState('')

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const data = new FormData(e.currentTarget)
    const result = validateAndSaveEnquiry({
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
    trackEvent(`enquiry_${type}_submitted`)
    setSubmittedRef(result.record.id)
    setSent(true)
  }

  return <PageTitle eyebrow={type === 'collaboration' ? 'COLLABORATE' : 'CONTACT'} title={type === 'collaboration' ? 'START SOMETHING THAT MATTERS.' : 'LET’S BUILD THE CONVERSATION.'} intro={type === 'collaboration' ? 'Partner with INNOVANTA through institutions, sponsorships, venues, mentorship, or joint innovation.' : 'Send an enquiry or connect with INNOVANTA on official channels.'}>
    {sent ? (
      <motion.div className="success-message" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <CheckCircle2 />
        <h2>Enquiry received</h2>
        <p>Your enquiry was validated, sanitized, and recorded under reference <code>{submittedRef}</code>.</p>
        <button className="outline-button" onClick={() => setSent(false)}>Send another response</button>
      </motion.div>
    ) : (
      <motion.form className="contact-form" onSubmit={submit} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} noValidate>
        <input
          type="text"
          name="company_website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="sr-only-honeypot"
        />
        <label>Name<input required maxLength={100} name="name" placeholder="Your name" /></label>
        {type === 'collaboration' && <><label>Organization<input required maxLength={120} name="organization" placeholder="Organization" /></label><label>Designation<input maxLength={100} name="designation" placeholder="Your role" /></label></>}
        <label>Official email<input required maxLength={160} type="email" name="email" placeholder="name@organization.com" /></label>
        <label>Contact number<input maxLength={30} name="phone" type="tel" placeholder="+91 00000 00000" /></label>
        {type === 'collaboration' ? <label>Collaboration type<select name="type"><option>Institutional partnership</option><option>Event sponsorship</option><option>Venue partnership</option><option>Mentorship</option><option>Joint innovation project</option></select></label> : <label>Enquiry type<select name="type"><option>General enquiry</option><option>Collaboration</option></select></label>}
        <label className="full">Proposal description<textarea required maxLength={2000} name="message" rows={5} placeholder="Tell us what you would like to build together." /></label>
        {error && <p className="form-error full" role="alert">{error}</p>}
        <button className="solid-button full" type="submit">{type === 'collaboration' ? 'Start a collaboration' : 'Send enquiry'} <ArrowRight size={16} /></button>
      </motion.form>
    )}
  </PageTitle>
}

function Footer({ onOpenSearch }: { onOpenSearch?: () => void }) {
  const [email, setEmail] = useState('')
  const [subscribed, setSubscribed] = useState(false)
  const [analyticsOn, setAnalyticsOn] = useState(() => getAnalyticsConsent())
  const dntActive = isDoNotTrackEnabled()
  const { enabled: globalSearchEnabled } = useSiteFeature('globalSearch')

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) return
    addNewsletterSubscriber(email, 'Website Footer')
    void submitNewsletterToSupabase(email, 'Website Footer').catch(() => {})
    trackEvent('newsletter_subscribed')
    setEmail('')
    setSubscribed(true)
  }

  const toggleAnalytics = () => {
    if (dntActive) return
    const next = !analyticsOn
    setAnalyticsConsent(next)
    setAnalyticsOn(next)
  }

  return (
    <footer>
      <div className="footer-inner">
        <div className="footer-brand">
          <Link to="/" aria-label="INNOVANTA home">
            <img src="/assets/innovanta-logo.png" alt="INNOVANTA — Manifest. Build. Impact." loading="lazy" decoding="async" />
          </Link>
          <p className="footer-tagline">
            A student-led ecosystem turning curiosity into real-world engineering, design, and ventures.
          </p>
          <span className="footer-news-label">Community Dispatch</span>
          <FeatureBoundary
            feature="newsletter"
            fallback={<p className="footer-tagline">Newsletter signups are temporarily paused.</p>}
          >
            {subscribed ? (
              <p className="footer-news-ok">Subscribed to INNOVANTA community updates.</p>
            ) : (
              <form className="footer-newsletter" onSubmit={handleSubscribe}>
                <input
                  type="email"
                  required
                  aria-label="Subscribe to INNOVANTA newsletter"
                  placeholder="you@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <button type="submit" className="outline-button">
                  Subscribe <ArrowRight size={13} />
                </button>
              </form>
            )}
          </FeatureBoundary>
        </div>

        <div className="footer-links">
          <div>
            <span>Explore</span>
            <Link to="/about">About</Link>
            <Link to="/events">Events</Link>
            <Link to="/projects">Projects</Link>
          </div>
          <div>
            <span>Ecosystem</span>
            <Link to="/community">Community</Link>
            <Link to="/collaborate">Collaborate</Link>
            <Link to="/contact">Contact</Link>
          </div>
          <div>
            <span>Quick Actions</span>
            {onOpenSearch && globalSearchEnabled && (
              <button type="button" className="footer-link-btn" onClick={onOpenSearch}>
                <Search size={13} /> Search site
              </button>
            )}
            <Link to="/community">Join a Team</Link>
            <Link to="/collaborate">Partner with Us</Link>
          </div>
        </div>

        <div className="footer-connect">
          <span>Connect</span>
          <div className="socials">
            <motion.a
              whileHover={{ y: -3, scale: 1.06 }}
              href="https://www.instagram.com/"
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram"
              title="Instagram"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
              </svg>
            </motion.a>
            <motion.a
              whileHover={{ y: -3, scale: 1.06 }}
              href="https://www.linkedin.com/"
              target="_blank"
              rel="noreferrer"
              aria-label="LinkedIn"
              title="LinkedIn"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                <rect x="2" y="9" width="4" height="12" />
                <circle cx="4" cy="4" r="2" />
              </svg>
            </motion.a>
            <motion.a
              whileHover={{ y: -3, scale: 1.06 }}
              href="mailto:hello@innovanta.org"
              aria-label="Email INNOVANTA"
              title="Email INNOVANTA"
            >
              <Mail size={16} strokeWidth={1.7} />
            </motion.a>
          </div>
          <button
            type="button"
            className="footer-top-btn"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            Back to top <ArrowUp size={13} />
          </button>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} INNOVANTA · MANIFEST. BUILD. IMPACT.</span>
        <span className="footer-bottom-meta">
          <button
            type="button"
            className="footer-privacy-btn"
            onClick={toggleAnalytics}
            disabled={dntActive}
            title={
              dntActive
                ? 'Browser Do Not Track is active — analytics disabled'
                : 'Toggle privacy-safe anonymous page-view analytics (no cookies or PII)'
            }
          >
            {dntActive ? 'Privacy: DNT Respected' : `Analytics: ${analyticsOn ? 'Anonymous On' : 'Opted Out'}`}
          </button>
          <i className="footer-live-dot" aria-hidden="true" />
          Student-led innovation collective
        </span>
      </div>
    </footer>
  )
}

const ROUTE_META: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'INNOVANTA — Manifest. Build. Impact.',
    description:
      'INNOVANTA is a student-led innovation ecosystem where builders, researchers, designers, and founders turn bold ideas into real-world impact.',
  },
  '/about': {
    title: 'About — INNOVANTA',
    description:
      'Learn about INNOVANTA’s student-led mission, multidisciplinary pillars, and builders-first culture.',
  },
  '/events': {
    title: 'Events — INNOVANTA',
    description:
      'Explore upcoming workshops, hackathons, speaker sessions, and event archives across INNOVANTA.',
  },
  '/projects': {
    title: 'Projects — INNOVANTA',
    description:
      'Discover student-built engineering, AI, research, and product prototypes inside INNOVANTA.',
  },
  '/opportunities': {
    title: 'Opportunities — INNOVANTA',
    description:
      'Browse fellowships, grants, competitions, and partner opportunities for student builders.',
  },
  '/community': {
    title: 'Join INNOVANTA — Teams & Community',
    description:
      'Explore 10 INNOVANTA departments, open student roles, and apply to join the community.',
  },
  '/collaborate': {
    title: 'Collaborate — INNOVANTA',
    description:
      'Partner with INNOVANTA through institutional collaborations, sponsorships, mentorship, and joint projects.',
  },
  '/contact': {
    title: 'Contact — INNOVANTA',
    description:
      'Get in touch with INNOVANTA for enquiries, partnerships, and student community questions.',
  },
  '/admin': {
    title: 'Admin Command Center — INNOVANTA',
    description: 'Manage INNOVANTA events, projects, applications, and community broadcasts.',
  },
  '/account': {
    title: 'Account & Verification — INNOVANTA',
    description: 'Update your email ID freely or change your verified mobile number via OTP.',
  },
  '/login': {
    title: 'Log In — INNOVANTA',
    description: 'Sign in to your INNOVANTA member or builder account.',
  },
  '/signup': {
    title: 'Sign Up — INNOVANTA',
    description: 'Create your INNOVANTA account to RSVP to events and collaborate.',
  },
  '/forgot-password': {
    title: 'Reset Password — INNOVANTA',
    description: 'Request a password reset link for your INNOVANTA account.',
  },
  '/reset-password': {
    title: 'Set New Password — INNOVANTA',
    description: 'Choose a new password for your INNOVANTA account.',
  },
  '/verify-email': {
    title: 'Verify Email — INNOVANTA',
    description: 'Confirm your email address to activate your INNOVANTA account.',
  },
}

function RouteMetaAndAnalytics() {
  const { pathname } = useLocation()
  useEffect(() => {
    const meta = ROUTE_META[pathname] ?? ROUTE_META['/']
    const canonicalUrl = `https://innovanta-community.vercel.app${pathname === '/' ? '/' : pathname}`
    const privateRoutes = new Set([
      '/admin',
      '/account',
      '/login',
      '/signup',
      '/forgot-password',
      '/reset-password',
      '/verify-email',
    ])
    const robots = privateRoutes.has(pathname) ? 'noindex, nofollow' : 'index, follow'

    document.title = meta.title

    const setMeta = (selector: string, attribute: string, value: string) => {
      let element = document.querySelector<HTMLMetaElement>(selector)
      if (!element) {
        element = document.createElement('meta')
        const match = selector.match(/\[(name|property)="([^"]+)"\]/)
        if (match) element.setAttribute(match[1], match[2])
        document.head.appendChild(element)
      }
      element.setAttribute(attribute, value)
    }

    setMeta('meta[name="description"]', 'content', meta.description)
    setMeta('meta[name="robots"]', 'content', robots)
    setMeta('meta[property="og:title"]', 'content', meta.title)
    setMeta('meta[property="og:description"]', 'content', meta.description)
    setMeta('meta[property="og:url"]', 'content', canonicalUrl)
    setMeta('meta[property="og:type"]', 'content', 'website')
    setMeta('meta[name="twitter:title"]', 'content', meta.title)
    setMeta('meta[name="twitter:description"]', 'content', meta.description)

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.appendChild(canonical)
    }
    canonical.href = canonicalUrl
    trackPageView(pathname)
  }, [pathname])
  return null
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function ProtectedRoute({
  user,
  allowedRoles,
  access,
  loading,
  onOpenLogin,
  children,
}: {
  user: AuthUser | null
  allowedRoles?: UserRole[]
  /** Trusted authorization verdict computed from the Supabase session and profile. */
  access?: AdminAccess
  loading: boolean
  onOpenLogin: () => void
  children: React.ReactNode
}) {
  if (loading) {
    return <div className="route-loading" role="status">Checking your session…</div>
  }

  if (access && !access.allowed) {
    return (
      <PageTitle
        eyebrow="Role-based access"
        title="Access restricted"
        intro={access.message}
      >
        <div className="empty-state">
          <Lock size={32} strokeWidth={1.5} />
          <h2>Admin workspace unavailable</h2>
          <p>{access.message}</p>
          <button type="button" className="solid-button" onClick={onOpenLogin}>
            Log in or sign up <ArrowRight size={15} strokeWidth={1.5} />
          </button>
        </div>
      </PageTitle>
    )
  }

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
  adminAccess,
  authLoading,
  onOpenLogin,
}: {
  user: AuthUser | null
  adminAccess: AdminAccess
  authLoading: boolean
  onOpenLogin: () => void
}) {
  const location = useLocation()
  const isAdmin = adminAccess.allowed
  return (
    <motion.div
      key={location.pathname}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
    >
      <Suspense fallback={<div className="route-loading" role="status">Loading…</div>}>
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route
              path="/events"
              element={
                <FeatureBoundary
                  feature="events"
                  title="Events & RSVP paused"
                  message="Event registration, schedules, and passes are temporarily paused."
                >
                  <Events
                    isAuthenticated={Boolean(user)}
                    onRequireLogin={onOpenLogin}
                  />
                </FeatureBoundary>
              }
            />
            <Route
              path="/projects"
              element={
                <FeatureBoundary
                  feature="projects"
                  title="Projects catalog paused"
                  message="The student Projects catalog and idea submissions are temporarily paused."
                >
                  <Projects />
                </FeatureBoundary>
              }
            />
            <Route
              path="/opportunities"
              element={
                <FeatureBoundary
                  feature="opportunities"
                  title="Opportunities board paused"
                  message="The Opportunities board is temporarily paused. Check back soon."
                >
                  <Opportunities />
                </FeatureBoundary>
              }
            />
            <Route
              path="/community"
              element={
                <FeatureBoundary
                  feature="communityDirectory"
                  title="Community directory paused"
                  message="The live Community directory and recruitment board are temporarily paused."
                >
                  <Community isAdmin={isAdmin} />
                </FeatureBoundary>
              }
            />
            <Route
              path="/notices"
              element={<NoticeBoardPage isAdmin={isAdmin} />}
            />
            <Route
              path="/collaborate"
              element={
                <FeatureBoundary
                  feature="contactForms"
                  title="Collaboration form paused"
                  message="Online collaboration enquiries are temporarily paused. Email hello@innovanta.org instead."
                >
                  <FormPage type="collaboration" />
                </FeatureBoundary>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute
                  user={user}
                  allowedRoles={['admin']}
                  access={adminAccess}
                  loading={authLoading}
                  onOpenLogin={onOpenLogin}
                >
                  <AdminHub />
                </ProtectedRoute>
              }
            />
            <Route
              path="/account"
              element={
                <ProtectedRoute user={user} allowedRoles={['member', 'builder', 'admin']} loading={authLoading} onOpenLogin={onOpenLogin}>
                  {user ? <AccountSection user={user} /> : null}
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/verify-certificate" element={<CertificateVerifyPage />} />
            <Route
              path="/contact"
              element={
                <FeatureBoundary
                  feature="contactForms"
                  title="Contact form paused"
                  message="Online contact enquiries are temporarily paused. Email hello@innovanta.org instead."
                >
                  <FormPage type="contact" />
                </FeatureBoundary>
              }
            />
          </Routes>
        </Suspense>
      </motion.div>
  )
}

function AppShellContent() {
  const location = useLocation()
  const navigate = useNavigate()
  const [introDone, setIntroDone] = useState(false)
  const [loginRequested, setLoginRequested] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const logoutNotice = logoutError
  const supaAuth = useAuth()
  const siteFlags = useSiteControl()
  const globalSearchEnabled = siteFlags.globalSearch.enabled
  const maintenanceActive = siteFlags.maintenanceMode.enabled
  const isControlOrAuthRoute =
    location.pathname.startsWith('/admin') ||
    ['/login', '/signup', '/forgot-password', '/reset-password', '/verify-email', '/verify-certificate'].includes(
      location.pathname,
    )
  const showMaintenanceScreen = maintenanceActive && !isControlOrAuthRoute

  useEffect(() => {
    return installGlobalErrorCapture()
  }, [])

  // Show a routed logout warning once, then strip only that key from history
  // state. Replacing the entry (keeping path, search, hash and other state)
  // means the effect cannot retrigger for the same warning.
  useEffect(() => {
    const state: unknown = location.state
    if (!state || typeof state !== 'object' || Array.isArray(state)) return
    const { logoutWarning, ...rest } = state as Record<string, unknown>
    if (typeof logoutWarning !== 'string') return

    setLogoutError(logoutWarning)
    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: true,
      state: Object.keys(rest).length > 0 ? rest : null,
    })
  }, [location.hash, location.pathname, location.search, location.state, navigate])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const prefetch = () => {
      void import('./components/EventsPage')
      void import('./components/CommunityPage')
      void import('./components/ProjectsPage')
    }
    const timer = window.setTimeout(prefetch, 600)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!globalSearchEnabled) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [globalSearchEnabled])

  // Admin authorization is resolved from the Supabase session and the profile row
  // loaded under RLS, and fails closed if identity verification is incomplete.
  const adminAccess = resolveAdminAccess({
    configured: supaAuth.configured,
    error: supaAuth.error,
    user: supaAuth.user,
    profile: supaAuth.profile,
  })

  const user: AuthUser | null = resolveIdentity(supaAuth.user, supaAuth.profile)
  const isAdmin = adminAccess.allowed

  const [broadcast, setBroadcast] = useState(() => loadClubBroadcast())

  useEffect(() => {
    let active = true
    const refreshBroadcast = () => {
      if (!isSupabaseConfigured()) {
        if (active) setBroadcast(loadClubBroadcast())
        return
      }
      void fetchSiteSetting('club_broadcast', loadClubBroadcast()).then((next) => {
        if (active) setBroadcast(next)
      })
    }
    refreshBroadcast()
    const unsubscribe = subscribeToSiteSettings(refreshBroadcast)
    const onLocalUpdate = () => refreshBroadcast()
    window.addEventListener(SITE_SETTINGS_UPDATED_EVENT, onLocalUpdate)
    return () => {
      active = false
      unsubscribe()
      window.removeEventListener(SITE_SETTINGS_UPDATED_EVENT, onLocalUpdate)
    }
  }, [])

  const handleAuthSuccess = () => {
    setLoginRequested(false)
  }

  const handleLogout = async () => {
    setLogoutError('')
    try {
      const outcome = await endAuthenticatedSession(
        supaAuth.signOut,
        supaAuth.clearLocalAuthState,
      )
      if (!outcome.serverSignedOut) {
        setLogoutError(
          'You have been signed out on this device, but the server could not confirm the session ended. Check your connection before signing in again.',
        )
      }
    } catch (caught) {
      setLogoutError(caught instanceof Error ? caught.message : 'Could not sign out. Please try again.')
    }
  }

  const handleIntroComplete = useCallback(() => {
    setIntroDone(true)
  }, [])

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <RouteMetaAndAnalytics />
      {maintenanceActive && (
        <div className="maintenance-banner" role="status">
          <span className="ticket-pill">MAINTENANCE MODE</span>
          <span>Public routes are currently in scheduled maintenance mode.</span>
          {isControlOrAuthRoute && <Link to="/admin">Manage in Admin</Link>}
        </div>
      )}
      <FeatureBoundary feature="introSplash" silent>
        <IntroSplash onComplete={handleIntroComplete} />
      </FeatureBoundary>
      {loginRequested && !showMaintenanceScreen && (introDone || !siteFlags.introSplash.enabled) && !supaAuth.loading && !user && (
        <Suspense fallback={null}>
          <LoginGate
            open
            onSuccess={handleAuthSuccess}
            onSkip={() => {
              setLoginRequested(false)
            }}
          />
        </Suspense>
      )}
      <ScrollProgressBar />
      <ScrollToTop />
      <Navbar
        user={user}
        isAdmin={isAdmin}
        onAuthSuccess={handleAuthSuccess}
        onLogout={() => { void handleLogout() }}
        onOpenSearch={() => setSearchOpen(true)}
      />
      {logoutNotice && <p className="auth-error" role="alert">{logoutNotice}</p>}
      {searchOpen && globalSearchEnabled && (
        <FeatureBoundary feature="globalSearch" silent>
          <Suspense fallback={null}>
            <GlobalSearchModal
              open
              onClose={() => setSearchOpen(false)}
              isAdmin={isAdmin}
            />
          </Suspense>
        </FeatureBoundary>
      )}
      {broadcast.active && (
        <div className="club-broadcast-bar" role="region" aria-label="Club announcement">
          <span className="ticket-pill">{broadcast.tag}</span>
          <strong>{broadcast.headline}</strong>
          <span>{broadcast.message}</span>
          <Link to={broadcast.ctaPath}>
            {broadcast.ctaLabel} <ArrowRight size={13} />
          </Link>
        </div>
      )}
      {!showMaintenanceScreen && (
        <div className="home-motion-bg blueprint" aria-hidden="true">
          <div className="grain" />
          <FeatureBoundary feature="blueprintCanvas" silent>
            <InteractiveBlueprintCanvas />
          </FeatureBoundary>
        </div>
      )}
      {!showMaintenanceScreen && (
        <FeatureBoundary feature="siteAssistant" silent>
          <Suspense fallback={null}>
            <SiteAssistant isAdmin={isAdmin} />
          </Suspense>
        </FeatureBoundary>
      )}
      {showMaintenanceScreen ? (
        <main id="main-content" tabIndex={-1} className="maintenance-screen" role="status">
          <span className="eyebrow">SCHEDULED MAINTENANCE</span>
          <h1>INNOVANTA is updating its workspace.</h1>
          <p>
            Public sections are temporarily paused while our team performs maintenance. Check back shortly, or
            sign in if you are an administrator.
          </p>
          <div className="feature-boundary-actions">
            <Link className="outline-button" to="/login">
              Admin sign in
            </Link>
          </div>
        </main>
      ) : (
        <AnimatedRoutes
          user={user}
          adminAccess={adminAccess}
          authLoading={supaAuth.loading}
          onOpenLogin={() => {
            setLoginRequested(true)
          }}
        />
      )}
      <Footer onOpenSearch={() => setSearchOpen(true)} />
    </>
  )
}

function AppShell() {
  return (
    <BrowserRouter>
      <AppShellContent />
    </BrowserRouter>
  )
}

function App() {
  return (
    <MotionConfig reducedMotion="user" transition={{ ease: [0.22, 1, 0.36, 1] }}>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </MotionConfig>
  )
}

export default App
